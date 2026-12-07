// Checks which Gemini models answer on your key, and how fast, using the same kind of request the app sends.
//
// Run from the project folder:
//   PowerShell:  $env:GEMINI_API_KEY="your-key"; node scripts/gemini-check.mjs
//   Mac/Linux:   GEMINI_API_KEY="your-key" node scripts/gemini-check.mjs
// To test other models:  $env:GEMINI_CHECK_MODELS="gemini-3.5-flash-lite,gemini-3.6-flash"
// Needs Node 18 or newer. The key is never printed.

const key = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
if (!key) {
  console.error("No key found. Set GEMINI_API_KEY first (see the top of this file).");
  process.exit(1);
}
const BASE = process.env.GEMINI_BASE_URL || "https://generativelanguage.googleapis.com";
const LIMIT_MS = Number(process.env.GEMINI_CHECK_LIMIT_MS || 30_000);
const MODELS = (process.env.GEMINI_CHECK_MODELS || "gemini-4-hydrogen,gemini-3.8-flash,gemini-3.5-flash-lite,gemini-3.6-flash")
  .split(",").map((m) => m.trim()).filter(Boolean);
const REPLY_RUNS = 3;

// The same shape as the official's "Draft a reply" request: short facts in, a short JSON letter out.
const REPLY_SYSTEM =
  "You help a city official write a short, kind reply to citizens about a problem they reported. " +
  "Write in plain English, in words a 12-year-old can read. 70 to 120 words, in short paragraphs. " +
  "Say thank you, that the team has looked at it, what happens next, and the repair date to promise. " +
  "Use only the facts supplied. Never say the problem is already fixed. End with the signOffLine exactly as given.";
const REPLY_FACTS = JSON.stringify({
  reportCode: "CT-ISS-020", title: "Unlit pedestrian underpass", place: "North Gate pedestrian underpass",
  howManyPeopleReported: 10, cameBackAfterRepair: true, team: "Roads & Safety",
  repairDateToPromise: "29 Jul 2025", signOffLine: "— Engr. Example, Executive Engineer",
  citizenReportText: "The underpass lights are off again after the rain. It is dark and people feel unsafe.",
});
const REPLY_SCHEMA = { type: "object", properties: { reply: { type: "string" } }, required: ["reply"] };

async function call(model, kind) {
  const body = { model, store: false, generation_config: { thinking_level: "low" } };
  if (kind === "tiny") {
    body.input = "Reply with the single word: ready";
  } else {
    body.system_instruction = REPLY_SYSTEM;
    body.input = REPLY_FACTS;
    body.response_format = { type: "text", mime_type: "application/json", schema: REPLY_SCHEMA };
  }
  const started = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), LIMIT_MS);
  try {
    const res = await fetch(`${BASE}/v1beta/interactions`, {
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
      return { ok: false, seconds, note: `ERROR ${res.status}: ${String(msg).replace(/\s+/g, " ").slice(0, 100)}` };
    }
    return { ok: true, seconds };
  } catch (error) {
    const seconds = (Date.now() - started) / 1000;
    return { ok: false, seconds, note: error?.name === "AbortError" ? `no answer after ${LIMIT_MS / 1000}s` : `FAILED: ${String(error?.cause?.code || error?.message).slice(0, 80)}` };
  } finally {
    clearTimeout(timer);
  }
}

async function testModel(model) {
  const tiny = await call(model, "tiny");
  const replies = [];
  for (let i = 0; i < REPLY_RUNS; i += 1) replies.push(await call(model, "reply"));
  return { model, tiny, replies };
}

console.log(`Testing ${MODELS.length} models (thinking level low, ${REPLY_RUNS} reply-style requests each, waits up to ${LIMIT_MS / 1000}s per call)...\n`);
const results = await Promise.all(MODELS.map(testModel));
const pad = (s, n) => String(s).padEnd(n);
console.log(pad("MODEL", 22) + pad("TINY TEST", 18) + pad("REPLY-STYLE ANSWERED", 22) + "SECONDS (each try)   VERDICT");
for (const r of results) {
  const answered = r.replies.filter((x) => x.ok);
  const tiny = r.tiny.ok ? `ok ${r.tiny.seconds.toFixed(1)}s` : "FAILED";
  const times = r.replies.map((x) => (x.ok ? x.seconds.toFixed(1) : "x")).join(" / ");
  const slowest = Math.max(...answered.map((x) => x.seconds), 0);
  let verdict = "good";
  if (answered.length === 0) verdict = "DOES NOT ANSWER";
  else if (answered.length < REPLY_RUNS) verdict = "unreliable";
  else if (slowest > 9) verdict = "too slow for a 9s slot";
  console.log(pad(r.model, 22) + pad(tiny, 18) + pad(`${answered.length} of ${REPLY_RUNS}`, 22) + pad(times, 21) + verdict);
}
const problems = results.flatMap((r) => [r.tiny, ...r.replies].filter((x) => !x.ok).map((x) => `${r.model}: ${x.note}`));
if (problems.length) {
  console.log("\nWhat went wrong:");
  for (const p of [...new Set(problems)]) console.log("  " + p);
}
