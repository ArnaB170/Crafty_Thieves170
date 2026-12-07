// Checks whether your Gemini key answers, how fast, and whether "thinking" is the slow part.
// Run:  PowerShell:  $env:GEMINI_API_KEY="your-key"; node scripts/gemini-check.mjs
//       Mac/Linux:   GEMINI_API_KEY="your-key" node scripts/gemini-check.mjs
// Needs Node 18 or newer. The key is never printed.

const key = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
if (!key) {
  console.error('No key found. Set GEMINI_API_KEY first (see the top of this file).');
  process.exit(1);
}
const BASE = process.env.GEMINI_BASE_URL || "https://generativelanguage.googleapis.com";
const LIMIT_MS = 60_000;

const MODELS = ["gemini-4-hydrogen", "gemini-3.8-flash"];
const VERSIONS = ["v1", "v1beta"]; // v1 is what the SDK may use by default; v1beta is what Google's examples show

const schema = {
  type: "object",
  properties: { headline: { type: "string" }, points: { type: "array", items: { type: "string" } } },
  required: ["headline", "points"],
};

function jobs() {
  const list = [];
  for (const version of VERSIONS) {
    for (const model of MODELS) {
      for (const thinking of ["default", "low"]) {
        list.push({ version, model, thinking, kind: "tiny" });
      }
    }
  }
  // The shape /api/investigate sends: a system instruction plus a JSON schema.
  for (const version of VERSIONS) {
    list.push({ version, model: MODELS[0], thinking: "low", kind: "json" });
  }
  return list;
}

async function run(job) {
  const body = {
    model: job.model,
    input: job.kind === "tiny"
      ? "Reply with the single word: ready"
      : "Write a headline and three short points about a road repair that was reported finished but is still cracked.",
    store: false,
  };
  if (job.kind === "json") {
    body.system_instruction = "You write short plain-English summaries.";
    body.response_format = { type: "text", mime_type: "application/json", schema };
  }
  if (job.thinking !== "default") body.generation_config = { thinking_level: job.thinking };

  const started = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), LIMIT_MS);
  try {
    const res = await fetch(`${BASE}/${job.version}/interactions`, {
      method: "POST",
      headers: { "x-goog-api-key": key, "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const text = await res.text();
    const seconds = (Date.now() - started) / 1000;
    if (!res.ok) {
      let msg = text;
      try { msg = JSON.parse(text).error?.message ?? text; } catch {}
      return { ...job, result: `ERROR ${res.status}`, seconds, note: String(msg).replace(/\s+/g, " ").slice(0, 110) };
    }
    let answer = "";
    try { const j = JSON.parse(text); answer = j.output_text ?? j.outputs?.at?.(-1)?.text ?? ""; } catch {}
    return { ...job, result: "ANSWERED", seconds, note: String(answer).replace(/\s+/g, " ").slice(0, 60) || "(answer arrived, text not shown)" };
  } catch (error) {
    const seconds = (Date.now() - started) / 1000;
    const timedOut = error?.name === "AbortError";
    return { ...job, result: timedOut ? "NO ANSWER" : "FAILED", seconds, note: timedOut ? `nothing after ${LIMIT_MS / 1000}s` : String(error?.cause?.code || error?.message).slice(0, 110) };
  } finally {
    clearTimeout(timer);
  }
}

console.log(`Testing ${jobs().length} calls at once (waits up to ${LIMIT_MS / 1000}s)...\n`);
const results = await Promise.all(jobs().map(run));
const pad = (s, n) => String(s).padEnd(n);
console.log(pad("API", 7) + pad("MODEL", 19) + pad("THINKING", 9) + pad("TEST", 6) + pad("RESULT", 11) + pad("SECONDS", 8) + "NOTE");
for (const r of results) {
  console.log(pad(r.version, 7) + pad(r.model, 19) + pad(r.thinking, 9) + pad(r.kind, 6) + pad(r.result, 11) + pad(r.seconds.toFixed(1), 8) + r.note);
}
