import { createSupabaseAdminClient } from "./supabase/server";

/**
 * The admin audit log: append-only (the database refuses edits and deletes,
 * even with the service key). Role changes are logged inside the database
 * functions themselves; this helper logs the other admin actions.
 */

export interface AuditEntry {
  adminId: string;
  action: string;
  targetType: string;
  targetId: string;
  previousValues?: Record<string, unknown> | null;
  newValues?: Record<string, unknown> | null;
  reason?: string | null;
}

export async function writeAuditLog(entry: AuditEntry): Promise<boolean> {
  const db = createSupabaseAdminClient();
  if (!db) return false;
  const { error } = await db.from("admin_audit_logs").insert({
    admin_id: entry.adminId,
    action: entry.action,
    target_type: entry.targetType,
    target_id: entry.targetId,
    previous_values: entry.previousValues ?? null,
    new_values: entry.newValues ?? null,
    reason: entry.reason ?? null,
  });
  if (error) console.error(`[audit] "${entry.action}" not logged:`, error.message);
  return !error;
}

export interface AuditLogView {
  id: string;
  actorName: string;
  actorLabel: string;
  action: string;
  targetType: string;
  targetId: string;
  previousValues: Record<string, unknown> | null;
  newValues: Record<string, unknown> | null;
  reason: string | null;
  createdAt: string;
}

export function mapAuditRow(row: Record<string, unknown>, nameById: Map<string, string>): AuditLogView {
  const adminId = (row.admin_id as string | null) ?? null;
  const label = (row.actor_label as string | null) ?? "admin";
  return {
    id: row.id as string,
    actorName: adminId ? (nameById.get(adminId) ?? "Administrator") : label === "operator" ? "Setup script" : "System",
    actorLabel: label,
    action: row.action as string,
    targetType: row.target_type as string,
    targetId: row.target_id as string,
    previousValues: (row.previous_values as Record<string, unknown> | null) ?? null,
    newValues: (row.new_values as Record<string, unknown> | null) ?? null,
    reason: (row.reason as string | null) ?? null,
    createdAt: row.created_at as string,
  };
}
