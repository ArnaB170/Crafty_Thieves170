#!/usr/bin/env node
/**
 * Removes the test entries typed into the live demo (two test reports and a
 * joke timeline note) and repairs "Â·"-style encoding glitches. Everything else,
 * including every real citizen report, is left as it is.
 *
 * Dry run by default: it prints every change it would make and changes nothing.
 *
 *   node scripts/clean-demo-junk.mjs --env=.env.prod            # see what would change
 *   node scripts/clean-demo-junk.mjs --env=.env.prod --apply    # make the changes
 *
 * Needs SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (from the env file or the
 * environment). Writes are safe against a request saving at the same moment:
 * a row that changed since it was read is read again and cleaned again.
 * What is removed and why: scripts/clean-demo-junk-core.mjs.
 */
import fs from "node:fs";
import { cleanStores } from "./clean-demo-junk-core.mjs";

const args = process.argv.slice(2);
const envArg = args.find((arg) => arg.startsWith("--env="));
const envFile = envArg ? envArg.slice("--env=".length) : ".env.local";
const apply = args.includes("--apply");

function loadEnvFile(file) {
  if (!fs.existsSync(file)) return false;
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const match = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/.exec(line);
    if (!match || line.trimStart().startsWith("#")) continue;
    let value = match[2];
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (process.env[match[1]] === undefined) process.env[match[1]] = value;
  }
  return true;
}

if (envArg && !fs.existsSync(envFile)) {
  console.error(`Env file not found: ${envFile}`);
  process.exit(1);
}
loadEnvFile(envFile);

const url = process.env.SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !serviceKey) {
  console.error(`No SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY in the environment or ${envFile}.`);
  process.exit(1);
}

const { createClient } = await import("@supabase/supabase-js");
const supabase = createClient(url, serviceKey, { auth: { persistSession: false } });
const host = new URL(url).host;

async function readRow(key) {
  const { data, error } = await supabase.from("app_state").select("data, version").eq("key", key).maybeSingle();
  if (error) throw error;
  return data ? { data: data.data ?? {}, version: data.version ?? 0 } : null;
}

async function writeRow(key, data, version) {
  const { data: saved, error } = await supabase
    .from("app_state")
    .update({ data, version: version + 1, updated_at: new Date().toISOString() })
    .eq("key", key)
    .eq("version", version)
    .select("key");
  if (error) throw error;
  return Boolean(saved && saved.length > 0);
}

console.log(`${apply ? "Cleaning" : "Dry run on"} Supabase project ${host}\n`);

for (let attempt = 0; attempt < 5; attempt += 1) {
  const issuesRow = await readRow("issues");
  const governanceRow = await readRow("governance");
  const result = cleanStores({ issues: issuesRow?.data, governance: governanceRow?.data });

  if (attempt === 0) {
    if (result.log.length === 0) {
      console.log("Nothing to clean. The test entries are already gone.");
      process.exit(0);
    }
    for (const entry of result.log) {
      console.log(`- ${entry.action}: ${entry.path}`);
      console.log(`    ${entry.before}${entry.after ? `\n    → ${entry.after}` : ""}`);
    }
    console.log(`\n${result.log.length} change(s). Test reports found: ${result.removedIssueIds.join(", ") || "none"}.`);
    const manual = result.log.filter((entry) => entry.action === "needs a manual fix");
    if (manual.length > 0) console.log(`${manual.length} place(s) need a manual fix (listed above); they are left as they are.`);
    if (!apply) {
      console.log("\nNothing was changed. Run again with --apply to make these changes.");
      process.exit(0);
    }
  }

  const issuesSaved = issuesRow ? await writeRow("issues", result.issues, issuesRow.version) : true;
  if (!issuesSaved) continue; // changed since we read it: read again and clean again
  const governanceSaved = governanceRow ? await writeRow("governance", result.governance, governanceRow.version) : true;
  if (!governanceSaved) continue;
  console.log("\nDone. Reload the site to see the cleaned records.");
  process.exit(0);
}

console.error("The data kept changing while cleaning. Try again in a quiet moment.");
process.exit(1);
