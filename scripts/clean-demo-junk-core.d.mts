export const JUNK_ISSUES: Record<string, string>;
export const JUNK_PHRASES: RegExp[];
export const MOJIBAKE: Array<[string, string]>;
export interface CleanLogEntry {
  action: "removed" | "fixed encoding" | "needs a manual fix" | "kept (title changed)";
  path: string;
  before: string;
  after?: string;
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Store = any;
export function confirmedJunkIds(issuesStore: Store): { confirmed: string[]; skipped: Array<{ id: string; title: unknown }> };
export function cleanStores(stores: { issues?: Store; governance?: Store }): {
  issues: Store;
  governance: Store;
  removedIssueIds: string[];
  log: CleanLogEntry[];
};
