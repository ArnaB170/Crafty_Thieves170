import { GoogleGenAI } from "@google/genai";
import type { AiAttemptNote } from "@/types/citytrace";

/**
 * One place for every Gemini call: model choice, retries and the backup model.
 *
 * How one call runs:
 *   1. The main model (GEMINI_MODEL) is asked first.
 *   2. The backup model (GEMINI_FALLBACK_MODEL) is asked as soon as the main
 *      model shows trouble: a request that failed, or no answer yet after 35 %
 *      of the time budget. The main model is NOT cancelled. Both keep working
 *      and the first answer wins. (Before, a slow main model was abandoned at
 *      half the budget, so one slow answer plus a backup that never answers
 *      meant no AI answer at all.)
 *   3. Each model retries "busy" errors (HTTP 429/5xx, network drops) up to
 *      2 times, waiting ~1 s then ~2 s (plus a little jitter).
 *   4. When no model answers in time, the call throws GeminiCallError and the
 *      route falls back to the rules engine.
 *
 * A model that refuses the request (400, 401/403, 404) does not stop the other
 * one: the refusal may be about that model only (it does not exist for this
 * key, it rejects one setting). If both refuse, the call fails.
 *
 * Same API key and SDK for both models. The model that actually answered is
 * returned, together with a note of every request sent, so responses and the
 * public transparency log can say honestly what happened.
 */

export const DEFAULT_GEMINI_MODEL = "gemini-4-hydrogen";
/**
 * The backup is chosen for speed: it only matters when the main model is
 * slow or busy. (gemini-3.8-flash was the backup until 8 Dec 2026; on this
 * project's log it never answered within 35 s, and Google's forum has the same
 * reports. Set GEMINI_FALLBACK_MODEL to use another model.)
 */
export const DEFAULT_GEMINI_FALLBACK_MODEL = "gemini-3.5-flash-lite";

const RETRIES_PER_MODEL = 2;
const RETRY_DELAYS_MS = [1_000, 2_000];
const MAX_JITTER_MS = 300;
/** Don't start an attempt with less time than this left in the budget. */
const MIN_ATTEMPT_MS = 1_500;
/** The backup is also asked when the main model has been silent this long (share of the budget). */
const HEDGE_SHARE = 0.35;
const MIN_HEDGE_MS = 2_500;

type InteractionRequest = Parameters<GoogleGenAI["interactions"]["create"]>[0];
export type GeminiInteraction = Exclude<
  Awaited<ReturnType<GoogleGenAI["interactions"]["create"]>>,
  AsyncIterable<unknown>
>;

/**
 * The request fields CityTrace sends (everything except the model, which this
 * module chooses). Declared here rather than derived from the SDK's parameter
 * type, so it does not depend on how the SDK models its request variants.
 */
export interface GeminiRequest {
  system_instruction: string;
  input: string | Array<Record<string, unknown>>;
  store?: boolean;
  response_format?: Record<string, unknown>;
  generation_config?: Record<string, unknown>;
}

/**
 * How long the model may "think" before it starts writing. Gemini 4 Hydrogen
 * defaults to "high" and Gemini 3.8 Flash to "medium"; the call is not
 * streamed, so nothing comes back until the model has finished, and a long
 * think looks exactly like a hang.
 * (Both models accept low / medium / high; "minimal" is rejected by Hydrogen.)
 */
export type ThinkingLevel = "low" | "medium" | "high";

/**
 * Used when a call doesn't ask for a level. Every CityTrace job writes up,
 * translates or transcribes facts that the app already computed, so a short
 * think is enough, and it keeps answers inside the time limits (on 7 Dec the
 * default level timed out on most calls; "low" answered in about 11 s).
 */
export const DEFAULT_THINKING_LEVEL: ThinkingLevel = "low";

/**
 * Picks the level for one call. `GEMINI_THINKING_LEVEL` (low | medium | high)
 * changes it for every call without a code change; "default" removes the cap
 * and lets the model choose, which is slow. Anything else in the variable is
 * ignored (Hydrogen rejects "minimal", so it must never be passed through).
 * Otherwise the call's own request wins, then DEFAULT_THINKING_LEVEL.
 */
export function resolveThinkingLevel(
  requested: ThinkingLevel | undefined,
  env: string | undefined = process.env.GEMINI_THINKING_LEVEL
): ThinkingLevel | undefined {
  const value = env?.trim().toLowerCase();
  if (value === "default") return undefined;
  if (value === "low" || value === "medium" || value === "high") return value;
  return requested ?? DEFAULT_THINKING_LEVEL;
}

/** Returns the request with `generation_config.thinking_level` set; unchanged when no level is given. */
export function withThinkingLevel(request: GeminiRequest, level: ThinkingLevel | undefined): GeminiRequest {
  if (!level) return request;
  return { ...request, generation_config: { ...request.generation_config, thinking_level: level } };
}

export type GeminiErrorKind =
  | "busy"
  | "not_found"
  | "auth"
  | "bad_request"
  | "budget"
  | "unknown";

export interface GeminiCallResult {
  interaction: GeminiInteraction;
  /** Model that produced the answer (as reported by the API when available). */
  modelUsed: string;
  /** Total requests sent, across both models. */
  attempts: number;
  /** True when the backup model (not the main one) produced the answer. */
  usedFallback: boolean;
  /** Every request this call sent and how it ended; the one that answered is marked "answered". */
  tried: AiAttemptNote[];
}

export class GeminiCallError extends Error {
  constructor(
    message: string,
    readonly kind: GeminiErrorKind,
    readonly attempts: number,
    /** True when the backup model was asked as well. */
    readonly usedFallback: boolean,
    readonly lastModel: string,
    /** Every request this call sent and how it ended. */
    readonly tried: AiAttemptNote[] = []
  ) {
    super(message);
    this.name = "GeminiCallError";
  }
}

/**
 * What to add to a log entry: the per-request notes, but only when something
 * other than one clean answer happened (a failure, a slow model, a backup).
 */
export function triedForLog(tried: AiAttemptNote[] | undefined): { tried?: AiAttemptNote[] } {
  if (!tried || tried.length === 0) return {};
  if (tried.length === 1 && tried[0].result === "answered") return {};
  return { tried: tried.slice(0, 6) };
}

export function geminiApiKey(): string | undefined {
  return process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || undefined;
}

/** Main and backup model names from the environment ("none" disables the backup). */
export function geminiModels(): { primary: string; fallback: string | null } {
  const primary = process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;
  const configured = process.env.GEMINI_FALLBACK_MODEL?.trim();
  const fallback =
    configured === undefined || configured === ""
      ? DEFAULT_GEMINI_FALLBACK_MODEL
      : configured.toLowerCase() === "none"
        ? null
        : configured;
  return { primary, fallback: fallback && fallback !== primary ? fallback : null };
}

/* ------------------------------------------------------------------ */
/* Error classification                                                */
/* ------------------------------------------------------------------ */

class AttemptTimeout extends Error {}

/** One model that could not answer: which one, why, and the underlying error. */
class ModelFailure extends Error {
  constructor(
    readonly model: string,
    readonly kind: GeminiErrorKind,
    readonly reason: unknown
  ) {
    super(reason instanceof Error ? reason.message : String(reason));
    this.name = "ModelFailure";
  }
}

function statusOf(error: unknown): number | undefined {
  if (!error || typeof error !== "object") return undefined;
  const record = error as Record<string, unknown>;
  for (const value of [record.status, record.code, record.statusCode]) {
    if (typeof value === "number" && value >= 100 && value < 600) return value;
    if (typeof value === "string" && /^\d{3}$/.test(value)) return Number(value);
  }
  return undefined;
}

/**
 * Sorts an SDK error into a retry decision. Defensive on purpose: the SDK's
 * error class is minified in production builds (logs show "iV: 503 ..."), so
 * the numeric status, the gRPC status name and the message text are all checked.
 */
export function classifyGeminiError(error: unknown): GeminiErrorKind {
  if (error instanceof AttemptTimeout) return "busy";
  const status = statusOf(error);
  const text = [
    error instanceof Error ? error.message : String(error),
    error && typeof error === "object" ? String((error as Record<string, unknown>).status ?? "") : "",
  ].join(" ");

  if (status === 503 || status === 429 || status === 500 || status === 502 || status === 504) return "busy";
  if (status === 404) return "not_found";
  if (status === 401 || status === 403) return "auth";
  if (status === 400) return "bad_request";

  if (/\b(503|429|500|502|504)\b|UNAVAILABLE|RESOURCE_EXHAUSTED|DEADLINE_EXCEEDED|overloaded|high demand|try again later|rate limit/i.test(text)) return "busy";
  if (/\b404\b|NOT_FOUND|not found|no longer available|is not supported/i.test(text)) return "not_found";
  if (/\b(401|403)\b|PERMISSION_DENIED|UNAUTHENTICATED|API key not valid|invalid api key/i.test(text)) return "auth";
  if (/\b400\b|INVALID_ARGUMENT/i.test(text)) return "bad_request";
  // Network failures (fetch failed, ECONNRESET, ETIMEDOUT, socket hang up …) are worth retrying.
  if (/fetch failed|network|ECONN|ETIMEDOUT|ENOTFOUND|EAI_AGAIN|socket hang up|aborted/i.test(text)) return "busy";
  return "unknown";
}

/** The short label that goes in the public log for a failed request. */
function noteResult(error: unknown, kind: GeminiErrorKind): Exclude<AiAttemptNote["result"], "answered" | "slow"> {
  if (error instanceof AttemptTimeout) return "timeout";
  if (kind === "busy" || kind === "not_found" || kind === "auth" || kind === "bad_request") return kind;
  return "error";
}

/* ------------------------------------------------------------------ */
/* The call                                                            */
/* ------------------------------------------------------------------ */

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new AttemptTimeout(`Timed out after ${ms} ms`)), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      }
    );
  });
}

function reportedModel(interaction: GeminiInteraction, requested: string): string {
  const model = (interaction as unknown as { model?: unknown }).model;
  return typeof model === "string" && model.trim() ? model.trim().replace(/^models\//, "") : requested;
}

/** True when `input` carries non-text content blocks (`image`, `document`, etc.), which `@google/genai` rejects on `v1`. */
export function hasNonTextInput(input: GeminiRequest["input"]): boolean {
  return (
    Array.isArray(input) &&
    input.some((part) => typeof part?.type === "string" && part.type !== "text")
  );
}

/** Extracts the required preview API version when `v1` or `v1beta` says a field is only available in `v1beta`/`v1alpha`. */
export function suggestedApiVersion(
  error: unknown,
  currentVersion: string | undefined
): "v1beta" | "v1alpha" | null {
  const text = error instanceof Error ? error.message : String(error);
  const clause = /\bavailable in\s+([^.\n]+)/i.exec(text)?.[1];
  if (!clause) return null;
  const available = new Set(
    [...clause.matchAll(/\b(v1beta|v1alpha)\b/gi)].map((m) => m[1].toLowerCase())
  );
  for (const candidate of ["v1beta", "v1alpha"] as const) {
    if (available.has(candidate) && candidate !== currentVersion) return candidate;
  }
  return null;
}

/** Sends one request to one model. Replaced in tests; the default uses the SDK. */
export type GeminiSend = (model: string, request: GeminiRequest) => Promise<GeminiInteraction>;

/**
 * Calls Gemini with retries and the backup model, never exceeding `timeoutMs`
 * in total. Throws GeminiCallError when no model produced an answer.
 *
 * `preferFast`: ask the backup model first and keep the main model as the
 * second choice (the roles of the two models swap).
 *
 * `thinkingLevel`: how long the model thinks before it answers (see
 * resolveThinkingLevel; "low" unless GEMINI_THINKING_LEVEL says otherwise).
 *
 * `hedgeAfterMs`: how long the first model may stay silent before the second
 * is also asked. Default: 35 % of `timeoutMs` (at least 2.5 s).
 */
export async function callGemini(
  request: GeminiRequest,
  options: {
    timeoutMs: number;
    apiKey?: string;
    apiVersion?: string;
    preferFast?: boolean;
    /** Thinking time for this call; omit to use the default ("low"). */
    thinkingLevel?: ThinkingLevel;
    hedgeAfterMs?: number;
    /** For tests only: replaces the real API request. */
    send?: GeminiSend;
  }
): Promise<GeminiCallResult> {
  const apiKey = options.apiKey ?? geminiApiKey();
  const { primary, fallback } = geminiModels();
  const thinkingLevel = resolveThinkingLevel(options.thinkingLevel);
  request = withThinkingLevel(request, thinkingLevel);
  if (!apiKey) throw new GeminiCallError("No Gemini API key configured", "auth", 0, false, primary);

  const explicitApiVersion =
    options.apiVersion ?? (process.env.GOOGLE_GENAI_API_VERSION?.trim() || undefined);
  // SDK v3.6+ defaults Interactions API to `v1`, where `document` and `image` input blocks require `v1beta`.
  // Google documents `generation_config.thinking_level` on `v1beta`, so a request that sets it uses `v1beta` too.
  let activeApiVersion =
    explicitApiVersion ??
    (hasNonTextInput(request.input) || thinkingLevel ? "v1beta" : undefined);
  const getClient = (version: string | undefined) =>
    new GoogleGenAI(version ? { apiKey, apiVersion: version } : { apiKey });
  // Created on first use, and again after a switch of API version.
  let client: ReturnType<typeof getClient> | null = null;
  const send: GeminiSend =
    options.send ??
    ((model, req) => {
      client ??= getClient(activeApiVersion);
      return client.interactions.create({ ...req, model } as unknown as InteractionRequest) as Promise<GeminiInteraction>;
    });

  const deadline = Date.now() + options.timeoutMs;
  const models = fallback ? (options.preferFast ? [fallback, primary] : [primary, fallback]) : [primary];
  const hedgeAfterMs =
    options.hedgeAfterMs ?? Math.max(MIN_HEDGE_MS, Math.floor(options.timeoutMs * HEDGE_SHARE));

  let attempts = 0;
  let settled = false;
  let sequence = 0;
  const finished: Array<AiAttemptNote & { startedAt: number }> = [];
  const inFlight = new Map<number, { model: string; startedAt: number }>();

  /** Every request so far, oldest first; a request still running is shown as "slow". */
  const triedNow = (): AiAttemptNote[] => {
    const now = Date.now();
    const running: Array<AiAttemptNote & { startedAt: number }> = [...inFlight.values()].map((a) => ({
      model: a.model,
      result: "slow",
      ms: now - a.startedAt,
      startedAt: a.startedAt,
    }));
    return [...finished, ...running]
      .sort((a, b) => a.startedAt - b.startedAt)
      .map((n) => ({
        model: n.model,
        result: n.result,
        ...(n.status !== undefined ? { status: n.status } : {}),
        ms: n.ms,
      }));
  };

  /**
   * One request, plus the two fix-ups the API sometimes asks for: a different
   * API version ("available in v1beta"), and a model that rejects the thinking
   * level (asked again without it). Each is tried once.
   */
  const sendOnce = async (model: string): Promise<GeminiInteraction> => {
    let req = request;
    for (let fixes = 0; ; fixes += 1) {
      const versionUsed = activeApiVersion;
      try {
        return await withTimeout(send(model, req), deadline - Date.now());
      } catch (error) {
        if (error instanceof AttemptTimeout || fixes >= 2) throw error;
        const version = explicitApiVersion ? null : suggestedApiVersion(error, versionUsed);
        const thinking = req.generation_config && "thinking_level" in req.generation_config;
        if (version) {
          activeApiVersion = version;
          client = null;
        } else if (
          thinking &&
          classifyGeminiError(error) === "bad_request" &&
          /thinking/i.test(error instanceof Error ? error.message : String(error))
        ) {
          const { thinking_level: _unsupported, ...rest } = req.generation_config ?? {};
          void _unsupported;
          req = { ...req, generation_config: rest };
        } else {
          throw error;
        }
        if (deadline - Date.now() < MIN_ATTEMPT_MS) throw error;
        attempts += 1;
      }
    }
  };

  /** Asks one model, retrying "busy" errors; throws a ModelFailure when it cannot answer. */
  const runModel = async (
    model: string,
    onTrouble: () => void
  ): Promise<{ interaction: GeminiInteraction; model: string }> => {
    let failure: ModelFailure | null = null;
    for (let retry = 0; retry <= RETRIES_PER_MODEL; retry += 1) {
      if (retry > 0) {
        const wait = RETRY_DELAYS_MS[retry - 1] + Math.floor(Math.random() * MAX_JITTER_MS);
        // Not enough time to wait and try again.
        if (deadline - Date.now() < wait + MIN_ATTEMPT_MS) break;
        await sleep(wait);
      }
      // Another model already answered: no more requests.
      if (settled || deadline - Date.now() < MIN_ATTEMPT_MS) break;

      attempts += 1;
      const id = (sequence += 1);
      const startedAt = Date.now();
      inFlight.set(id, { model, startedAt });
      try {
        const interaction = await sendOnce(model);
        inFlight.delete(id);
        finished.push({ model, result: "answered", ms: Date.now() - startedAt, startedAt });
        return { interaction, model };
      } catch (error) {
        inFlight.delete(id);
        const kind = classifyGeminiError(error);
        const status = statusOf(error);
        finished.push({
          model,
          result: noteResult(error, kind),
          ...(status !== undefined ? { status } : {}),
          ms: Date.now() - startedAt,
          startedAt,
        });
        // A request that fails after another model already answered is not news.
        if (!settled) {
          console.warn(
            `Gemini ${model} attempt ${attempts} failed (${kind}):`,
            error instanceof Error ? error.message : error
          );
        }
        failure = new ModelFailure(model, kind, error);
        onTrouble();
        // Only a busy model is worth asking again, and not after it ran out of time.
        if (kind !== "busy" || error instanceof AttemptTimeout) break;
      }
    }
    throw failure ?? new ModelFailure(model, "budget", new Error(`No time left to ask ${model}`));
  };

  return new Promise<GeminiCallResult>((resolve, reject) => {
    let active = 0;
    let secondStarted = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const failures: ModelFailure[] = [];

    const settle = () => {
      settled = true;
      if (timer) clearTimeout(timer);
    };

    const failAll = () => {
      const last = failures[failures.length - 1];
      // If any model was merely slow or busy, that is the honest reason to report.
      const kind: GeminiErrorKind = failures.some((f) => f.kind === "busy") ? "busy" : last.kind;
      reject(
        new GeminiCallError(
          last.message,
          kind,
          attempts,
          failures.some((f) => f.model !== primary),
          last.model,
          triedNow()
        )
      );
    };

    const start = (model: string) => {
      active += 1;
      runModel(model, model === models[0] ? askSecond : () => undefined).then(
        (answer) => {
          active -= 1;
          if (settled) return;
          settle();
          resolve({
            interaction: answer.interaction,
            modelUsed: reportedModel(answer.interaction, answer.model),
            attempts,
            usedFallback: answer.model !== primary,
            tried: triedNow(),
          });
        },
        (failure: ModelFailure) => {
          active -= 1;
          failures.push(failure);
          if (settled) return;
          askSecond();
          if (active === 0) {
            settle();
            failAll();
          }
        }
      );
    };

    /** Starts the second model, once, when there is one. */
    function askSecond() {
      if (settled || secondStarted || models.length < 2) return;
      secondStarted = true;
      start(models[1]);
    }

    start(models[0]);
    if (models.length > 1) timer = setTimeout(askSecond, hedgeAfterMs);
  });
}
