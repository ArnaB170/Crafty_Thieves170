import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  GeminiCallError,
  callGemini,
  triedForLog,
  type GeminiInteraction,
  type GeminiRequest,
  type GeminiSend,
} from "@/lib/gemini";

/**
 * callGemini() with a fake API: no network, no key. The fake `send` decides
 * how each model behaves (fast, slow, refusing), so the tests show exactly
 * what happens when the main model is slow or the backup is dead.
 */

const MAIN = "main-model";
const BACKUP = "backup-model";
const base: GeminiRequest = { system_instruction: "s", input: "i", store: false };

const delay = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const answer = (model: string) => ({ model, output_text: "{}" }) as unknown as GeminiInteraction;
const never = () => new Promise<never>(() => undefined);
const refuse = (status: number, text: string) =>
  Promise.reject(Object.assign(new Error(`${status} ${text}`), { status }));

type Behaviour = (request: GeminiRequest, call: number) => Promise<GeminiInteraction>;

/** A fake `send`: one behaviour per model; remembers every request it got. */
function fake(behaviours: Record<string, Behaviour>) {
  const calls: Array<{ model: string; request: GeminiRequest }> = [];
  const send: GeminiSend = (model, request) => {
    calls.push({ model, request });
    const count = calls.filter((c) => c.model === model).length;
    return (behaviours[model] ?? (() => never()))(request, count);
  };
  return { send, calls, count: (model: string) => calls.filter((c) => c.model === model).length };
}

async function failureOf(promise: Promise<unknown>): Promise<GeminiCallError> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof GeminiCallError) return error;
    throw error;
  }
  throw new Error("expected the call to fail, but it answered");
}

const ENV_KEYS = [
  "GEMINI_MODEL",
  "GEMINI_FALLBACK_MODEL",
  "GEMINI_THINKING_LEVEL",
  "GEMINI_API_KEY",
  "GOOGLE_API_KEY",
  "GOOGLE_GENAI_API_VERSION",
] as const;
const saved: Record<string, string | undefined> = {};

beforeEach(() => {
  for (const key of ENV_KEYS) saved[key] = process.env[key];
  process.env.GEMINI_MODEL = MAIN;
  process.env.GEMINI_FALLBACK_MODEL = BACKUP;
  delete process.env.GEMINI_THINKING_LEVEL;
  delete process.env.GOOGLE_GENAI_API_VERSION;
});
afterEach(() => {
  for (const key of ENV_KEYS) {
    if (saved[key] === undefined) delete process.env[key];
    else process.env[key] = saved[key];
  }
});

describe("callGemini: normal case", () => {
  it("asks only the main model when it answers quickly", async () => {
    const api = fake({ [MAIN]: async () => answer(MAIN) });
    const result = await callGemini(base, { timeoutMs: 2_000, apiKey: "k", send: api.send, hedgeAfterMs: 200 });
    expect(result.modelUsed).toBe(MAIN);
    expect(result.usedFallback).toBe(false);
    expect(result.attempts).toBe(1);
    expect(api.count(BACKUP)).toBe(0);
    expect(result.tried).toEqual([{ model: MAIN, result: "answered", ms: result.tried[0].ms }]);
    expect(triedForLog(result.tried)).toEqual({});
  });

  it("sends the thinking level to both models", async () => {
    const api = fake({ [MAIN]: async () => answer(MAIN) });
    await callGemini(base, { timeoutMs: 2_000, apiKey: "k", send: api.send });
    expect(api.calls[0].request.generation_config?.thinking_level).toBe("low");
  });
});

describe("callGemini: a slow main model", () => {
  it("keeps waiting for the main model while also asking the backup, and takes the first answer", async () => {
    const api = fake({
      [MAIN]: async () => {
        await delay(260);
        return answer(MAIN);
      },
      [BACKUP]: () => never(),
    });
    const result = await callGemini(base, { timeoutMs: 2_500, apiKey: "k", send: api.send, hedgeAfterMs: 80 });
    expect(result.modelUsed).toBe(MAIN);
    expect(result.usedFallback).toBe(false);
    expect(api.count(BACKUP)).toBe(1);
    expect(result.attempts).toBe(2);
    expect(result.tried.map((t) => `${t.model}:${t.result}`)).toEqual([`${MAIN}:answered`, `${BACKUP}:slow`]);
    expect(triedForLog(result.tried).tried).toHaveLength(2);
  });

  it("uses the backup when the main model never answers", async () => {
    const api = fake({
      [MAIN]: () => never(),
      [BACKUP]: async () => {
        await delay(40);
        return answer(BACKUP);
      },
    });
    const started = Date.now();
    const result = await callGemini(base, { timeoutMs: 2_000, apiKey: "k", send: api.send, hedgeAfterMs: 100 });
    expect(result.modelUsed).toBe(BACKUP);
    expect(result.usedFallback).toBe(true);
    expect(Date.now() - started).toBeLessThan(900);
    expect(result.tried.map((t) => `${t.model}:${t.result}`)).toEqual([`${MAIN}:slow`, `${BACKUP}:answered`]);
  });

  it("still answers when the backup is also slow but the main model finishes late in the budget", async () => {
    // The old behaviour gave the main model half the budget and then abandoned it.
    const api = fake({
      [MAIN]: async () => {
        await delay(1_200);
        return answer(MAIN);
      },
      [BACKUP]: () => never(),
    });
    const result = await callGemini(base, { timeoutMs: 2_000, apiKey: "k", send: api.send, hedgeAfterMs: 100 });
    expect(result.modelUsed).toBe(MAIN);
  });
});

describe("callGemini: a main model that fails", () => {
  it("asks the backup at once when the main model is busy (503), without waiting for the slow-timer", async () => {
    const api = fake({
      [MAIN]: () => refuse(503, "overloaded"),
      [BACKUP]: async () => answer(BACKUP),
    });
    const started = Date.now();
    const result = await callGemini(base, { timeoutMs: 5_000, apiKey: "k", send: api.send, hedgeAfterMs: 4_000 });
    expect(result.modelUsed).toBe(BACKUP);
    expect(result.usedFallback).toBe(true);
    expect(Date.now() - started).toBeLessThan(500);
    expect(result.tried[0]).toEqual({ model: MAIN, result: "busy", status: 503, ms: result.tried[0].ms });
  });

  it("goes to the backup when the main model does not exist (404) and does not ask it again", async () => {
    const api = fake({ [MAIN]: () => refuse(404, "model not found"), [BACKUP]: async () => answer(BACKUP) });
    const result = await callGemini(base, { timeoutMs: 2_000, apiKey: "k", send: api.send });
    expect(result.modelUsed).toBe(BACKUP);
    expect(api.count(MAIN)).toBe(1);
  });

  it("goes to the backup when the main model rejects the request (400)", async () => {
    const api = fake({ [MAIN]: () => refuse(400, "INVALID_ARGUMENT: bad field"), [BACKUP]: async () => answer(BACKUP) });
    const result = await callGemini(base, { timeoutMs: 2_000, apiKey: "k", send: api.send });
    expect(result.modelUsed).toBe(BACKUP);
    expect(result.tried[0].result).toBe("bad_request");
  });

  it("asks a model again without the thinking level when it rejects that setting", async () => {
    const api = fake({
      [MAIN]: async (request) => {
        if (request.generation_config && "thinking_level" in request.generation_config) {
          return refuse(400, "INVALID_ARGUMENT: thinking_level low is not supported for this model");
        }
        return answer(MAIN);
      },
    });
    const result = await callGemini(base, { timeoutMs: 2_000, apiKey: "k", send: api.send });
    expect(result.modelUsed).toBe(MAIN);
    expect(result.attempts).toBe(2);
    expect("thinking_level" in (api.calls[1].request.generation_config ?? {})).toBe(false);
  });

  it("switches API version once when the API says a field is only in v1beta", async () => {
    process.env.GEMINI_THINKING_LEVEL = "default"; // no thinking level, so the first request has no version
    const api = fake({
      [MAIN]: async (_request, call) =>
        call === 1 ? refuse(400, "The value 'x' is not supported in v1, it is available in v1beta") : answer(MAIN),
    });
    const result = await callGemini(base, { timeoutMs: 2_000, apiKey: "k", send: api.send });
    expect(result.modelUsed).toBe(MAIN);
    expect(result.attempts).toBe(2);
  });
});

describe("callGemini: nothing answers", () => {
  it("fails with kind busy when both models are too slow, and says so for each", async () => {
    const api = fake({ [MAIN]: () => never(), [BACKUP]: () => never() });
    const started = Date.now();
    const error = await failureOf(callGemini(base, { timeoutMs: 1_800, apiKey: "k", send: api.send, hedgeAfterMs: 120 }));
    expect(error.kind).toBe("busy");
    expect(error.usedFallback).toBe(true);
    expect(error.attempts).toBe(2);
    expect(error.tried.map((t) => `${t.model}:${t.result}`)).toEqual([`${MAIN}:timeout`, `${BACKUP}:timeout`]);
    expect(Date.now() - started).toBeLessThan(2_600);
  });

  it("reports busy even when the backup does not exist, because the main model was only slow", async () => {
    const api = fake({ [MAIN]: () => never(), [BACKUP]: () => refuse(404, "model not found") });
    const error = await failureOf(callGemini(base, { timeoutMs: 1_800, apiKey: "k", send: api.send, hedgeAfterMs: 100 }));
    expect(error.kind).toBe("busy");
    expect(error.tried.map((t) => `${t.model}:${t.result}`)).toEqual([`${MAIN}:timeout`, `${BACKUP}:not_found`]);
  });

  it("fails with the API's reason when both models refuse", async () => {
    const api = fake({ [MAIN]: () => refuse(403, "PERMISSION_DENIED"), [BACKUP]: () => refuse(403, "PERMISSION_DENIED") });
    const error = await failureOf(callGemini(base, { timeoutMs: 2_000, apiKey: "k", send: api.send }));
    expect(error.kind).toBe("auth");
    expect(error.attempts).toBe(2);
    expect(error.tried.map((t) => t.result)).toEqual(["auth", "auth"]);
  });

  it("uses only the main model when the backup is turned off", async () => {
    process.env.GEMINI_FALLBACK_MODEL = "none";
    const api = fake({ [MAIN]: () => refuse(404, "model not found") });
    const error = await failureOf(callGemini(base, { timeoutMs: 2_000, apiKey: "k", send: api.send }));
    expect(error.kind).toBe("not_found");
    expect(error.usedFallback).toBe(false);
    expect(api.count(BACKUP)).toBe(0);
  });

  it("fails at once, asking nothing, when there is no API key", async () => {
    delete process.env.GEMINI_API_KEY;
    delete process.env.GOOGLE_API_KEY;
    const api = fake({});
    const error = await failureOf(callGemini(base, { timeoutMs: 500, send: api.send }));
    expect(error.kind).toBe("auth");
    expect(error.attempts).toBe(0);
    expect(api.calls).toHaveLength(0);
  });
});

describe("callGemini: preferFast", () => {
  it("asks the backup model first and the main model second", async () => {
    const api = fake({ [MAIN]: async () => answer(MAIN), [BACKUP]: () => refuse(503, "overloaded") });
    const result = await callGemini(base, { timeoutMs: 2_000, apiKey: "k", send: api.send, preferFast: true });
    expect(api.calls[0].model).toBe(BACKUP);
    expect(result.modelUsed).toBe(MAIN);
    expect(result.usedFallback).toBe(false);
  });
});

describe("triedForLog", () => {
  it("leaves out a single clean answer and keeps anything else", () => {
    expect(triedForLog(undefined)).toEqual({});
    expect(triedForLog([])).toEqual({});
    expect(triedForLog([{ model: MAIN, result: "answered", ms: 900 }])).toEqual({});
    expect(triedForLog([{ model: MAIN, result: "timeout", ms: 9000 }]).tried).toHaveLength(1);
  });

  it("keeps at most six notes", () => {
    const many = Array.from({ length: 9 }, () => ({ model: MAIN, result: "busy" as const, ms: 1 }));
    expect(triedForLog(many).tried).toHaveLength(6);
  });
});
