/**
 * Pure cleaning logic for scripts/clean-demo-junk.mjs (no network, no files),
 * so it can be tested. Removes test entries typed into the live demo and fixes
 * "Â·"-style encoding glitches, and nothing else.
 *
 *  - Two test reports, removed only if the title still matches, so a real
 *    report that later took the same id is never touched.
 *  - Anything that points at those reports (evidence, links, notifications,
 *    follows, votes) is removed with them.
 *  - Timeline entries, notes or replies containing the test phrases are removed.
 *    A whole report is never removed because of a phrase: that is reported for
 *    a manual decision instead.
 *  - Text mangled by a wrong encoding ("Â·", "â€”" …) is repaired.
 */

/** Test reports to remove: id → the title it must still have. */
export const JUNK_ISSUES = {
  "ISS-023": "not enough space in the road",
  "ISS-025": "Very deep issue",
};

/** Phrases that only appear in test entries. */
export const JUNK_PHRASES = [/great job guys/i, /earn some money/i, /\bhe he he\b/i];

/** UTF-8 text that was read as Latin-1 at some point, and what it should say. */
export const MOJIBAKE = [
  ["Â·", "·"],
  ["â€”", "—"],
  ["â€“", "–"],
  ["â€™", "’"],
  ["â€˜", "‘"],
  ["â€œ", "“"],
  ["â€\u009d", "”"],
  ["â€¦", "…"],
  ["Â ", " "],
  ["à§³", "৳"],
];

const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const snippet = (value) => {
  const text = typeof value === "string" ? value : JSON.stringify(value);
  return text.length > 90 ? `${text.slice(0, 87)}…` : text;
};

function hasJunkPhrase(text) {
  return JUNK_PHRASES.some((pattern) => pattern.test(text));
}

function looksLikeIssue(value) {
  return isObject(value) && typeof value.id === "string" && /^ISS-/.test(value.id) && "title" in value && "status" in value;
}

function pointsAt(text, ids) {
  return ids.some((id) => text === id || text.includes(`/civic-issues/${id}`));
}

/** True when an array element should go: it is, or directly points at, a removed report, or directly holds a test phrase. */
function shouldDrop(element, removedIds) {
  if (typeof element === "string") return pointsAt(element, removedIds) || hasJunkPhrase(element);
  if (!isObject(element)) return false;
  const own = Object.values(element).filter((value) => typeof value === "string");
  if (own.some((text) => pointsAt(text, removedIds))) return true;
  if (looksLikeIssue(element)) return false; // never drop a whole report over a phrase
  return own.some(hasJunkPhrase);
}

function walk(value, path, removedIds, log) {
  if (typeof value === "string") {
    let fixed = value;
    for (const [bad, good] of MOJIBAKE) fixed = fixed.split(bad).join(good);
    if (fixed !== value) log.push({ action: "fixed encoding", path, before: snippet(value), after: snippet(fixed) });
    if (hasJunkPhrase(fixed)) log.push({ action: "needs a manual fix", path, before: snippet(fixed) });
    return fixed;
  }
  if (Array.isArray(value)) {
    const kept = [];
    value.forEach((element, index) => {
      const here = `${path}[${index}]`;
      if (shouldDrop(element, removedIds)) {
        log.push({ action: "removed", path: here, before: snippet(element) });
        return;
      }
      kept.push(walk(element, here, removedIds, log));
    });
    return kept;
  }
  if (isObject(value)) {
    const out = {};
    for (const [key, child] of Object.entries(value)) {
      const here = path ? `${path}.${key}` : key;
      if (removedIds.includes(key)) {
        log.push({ action: "removed", path: here, before: snippet(child) });
        continue;
      }
      out[key] = walk(child, here, removedIds, log);
    }
    return out;
  }
  return value;
}

/** Ids from JUNK_ISSUES that exist in this issues store with the expected title. */
export function confirmedJunkIds(issuesStore) {
  const created = Array.isArray(issuesStore?.created) ? issuesStore.created : [];
  const overrides = isObject(issuesStore?.overrides) ? Object.values(issuesStore.overrides) : [];
  const confirmed = [];
  const skipped = [];
  for (const [id, title] of Object.entries(JUNK_ISSUES)) {
    const found = [...created, ...overrides].find((issue) => issue?.id === id);
    if (!found) continue;
    if (String(found.title ?? "").trim().toLowerCase() === title.toLowerCase()) confirmed.push(id);
    else skipped.push({ id, title: found.title });
  }
  return { confirmed, skipped };
}

/**
 * Cleans both stores. Returns the cleaned copies and a log of every change;
 * the inputs are not modified.
 */
export function cleanStores({ issues, governance }) {
  const { confirmed, skipped } = confirmedJunkIds(issues ?? {});
  const log = skipped.map((entry) => ({
    action: "kept (title changed)",
    path: entry.id,
    before: snippet(entry.title),
  }));
  const cleanIssues = issues ? walk(issues, "issues", confirmed, log) : issues;
  const cleanGovernance = governance ? walk(governance, "governance", confirmed, log) : governance;
  return { issues: cleanIssues, governance: cleanGovernance, removedIssueIds: confirmed, log };
}
