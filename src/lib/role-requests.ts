import { randomUUID } from "node:crypto";
import { SECTORS } from "@/data";
import type { PublicUser } from "@/types/citytrace";
import { getDepartment } from "./departments";
import { dispatchAccountabilityNotifications } from "./governance-store";
import { createSupabaseAdminClient } from "./supabase/server";

/**
 * Applying to be a verifier or an official.
 *
 * Every account starts as a citizen. A citizen applies here; an administrator
 * approves or rejects through the logged database function
 * `review_role_request`. Applying never changes a role by itself.
 */

export const ROLE_DOCUMENTS_BUCKET = "role-documents";
export const MAX_ROLE_DOC_BYTES = 5 * 1024 * 1024;

export type RoleRequestStatus = "pending" | "approved" | "rejected" | "withdrawn";

export interface RoleRequest {
  id: string;
  userId: string;
  applicantName?: string;
  applicantEmail?: string;
  requestedRole: "verifier" | "official";
  requestedDepartment?: string;
  designation?: string;
  organization?: string;
  registrationNo?: string;
  justification: string;
  supportingInfo?: string;
  hasDocument: boolean;
  status: RoleRequestStatus;
  createdAt: string;
  reviewedAt?: string;
  reviewerName?: string;
  decisionNotes?: string;
}

export interface RoleRequestRow {
  id: string;
  user_id: string;
  requested_role: "verifier" | "official";
  requested_department: string | null;
  designation: string | null;
  organization: string | null;
  registration_no: string | null;
  justification: string;
  supporting_info: string | null;
  supporting_doc_path: string | null;
  status: RoleRequestStatus;
  created_at: string;
  reviewed_at: string | null;
  reviewed_by: string | null;
  decision_notes: string | null;
}

/** The storage path is never sent to the browser; documents open through a 60-second link. */
export function mapRoleRequestRow(
  row: RoleRequestRow,
  peopleById?: Map<string, { name: string; email: string }>
): RoleRequest {
  const applicant = peopleById?.get(row.user_id);
  const reviewer = row.reviewed_by ? peopleById?.get(row.reviewed_by) : undefined;
  return {
    id: row.id,
    userId: row.user_id,
    ...(applicant ? { applicantName: applicant.name, applicantEmail: applicant.email } : {}),
    requestedRole: row.requested_role,
    ...(row.requested_department ? { requestedDepartment: row.requested_department } : {}),
    ...(row.designation ? { designation: row.designation } : {}),
    ...(row.organization ? { organization: row.organization } : {}),
    ...(row.registration_no ? { registrationNo: row.registration_no } : {}),
    justification: row.justification,
    ...(row.supporting_info ? { supportingInfo: row.supporting_info } : {}),
    hasDocument: Boolean(row.supporting_doc_path),
    status: row.status,
    createdAt: row.created_at,
    ...(row.reviewed_at ? { reviewedAt: row.reviewed_at } : {}),
    ...(reviewer ? { reviewerName: reviewer.name } : {}),
    ...(row.decision_notes ? { decisionNotes: row.decision_notes } : {}),
  };
}

type DocMime = "application/pdf" | "image/jpeg" | "image/png" | "image/webp";
const DOC_EXT: Record<DocMime, string> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

/** Checks the file's first bytes, not its name or the type the browser claims. */
export function detectDocumentMime(bytes: Uint8Array): DocMime | null {
  const ascii = (start: number, end: number) => String.fromCharCode(...bytes.subarray(start, end));
  if (bytes.length >= 5 && ascii(0, 5) === "%PDF-") return "application/pdf";
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (bytes.length >= 8 && png.every((b, i) => bytes[i] === b)) return "image/png";
  if (bytes.length >= 12 && ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "image/webp";
  return null;
}

type Failure = { ok: false; error: string; status: number };

async function uploadPrivateRoleDocument(authUserId: string, bytes: Uint8Array): Promise<{ ok: true; path: string } | Failure> {
  if (bytes.length === 0) return { ok: false, error: "The file is empty.", status: 422 };
  if (bytes.length > MAX_ROLE_DOC_BYTES) return { ok: false, error: "The document must be under 5 MB.", status: 422 };
  const mime = detectDocumentMime(bytes);
  if (!mime) return { ok: false, error: "Upload a PDF, JPEG, PNG or WebP file.", status: 422 };
  const admin = createSupabaseAdminClient();
  if (!admin) return { ok: false, error: "Document storage is not set up on this server.", status: 503 };
  const path = `${authUserId}/${randomUUID()}.${DOC_EXT[mime]}`;
  const { error } = await admin.storage.from(ROLE_DOCUMENTS_BUCKET).upload(path, bytes, { contentType: mime, upsert: false });
  if (error) {
    console.error("[role-documents] upload failed:", error.message);
    return { ok: false, error: "The document could not be uploaded. Try again.", status: 502 };
  }
  return { ok: true, path };
}

export async function createSignedRoleDocumentUrl(path: string, expiresInSeconds = 60): Promise<string | null> {
  const admin = createSupabaseAdminClient();
  if (!admin) return null;
  const { data, error } = await admin.storage.from(ROLE_DOCUMENTS_BUCKET).createSignedUrl(path, expiresInSeconds);
  return error || !data?.signedUrl ? null : data.signedUrl;
}

export async function readRoleRequestRow(requestId: string): Promise<RoleRequestRow | null> {
  const admin = createSupabaseAdminClient();
  if (!admin || !/^[0-9a-f-]{36}$/i.test(requestId)) return null;
  const { data } = await admin.from("role_requests").select("*").eq("id", requestId).maybeSingle();
  return (data as RoleRequestRow | null) ?? null;
}

export async function listUserRoleRequests(authUserId: string): Promise<RoleRequest[]> {
  const admin = createSupabaseAdminClient();
  if (!admin) return [];
  const { data, error } = await admin
    .from("role_requests")
    .select("*")
    .eq("user_id", authUserId)
    .order("created_at", { ascending: false })
    .limit(20);
  if (error || !Array.isArray(data)) return [];
  const reviewerIds = [...new Set((data as RoleRequestRow[]).map((r) => r.reviewed_by).filter(Boolean))] as string[];
  const people = new Map<string, { name: string; email: string }>();
  if (reviewerIds.length > 0) {
    const { data: rows } = await admin.from("profiles").select("id, full_name").in("id", reviewerIds);
    for (const p of rows ?? []) people.set(p.id as string, { name: p.full_name as string, email: "" });
  }
  return (data as RoleRequestRow[]).map((r) => mapRoleRequestRow(r, people));
}

export interface RoleApplicationInput {
  requestedRole: string;
  requestedDepartment?: string;
  designation?: string;
  organization?: string;
  registrationNo?: string;
  justification: string;
  supportingInfo?: string;
  document?: Uint8Array;
}

const clean = (value: string | undefined, max: number) => {
  const v = (value ?? "").trim().replace(/\s+/g, " ").slice(0, max);
  return v.length > 0 ? v : null;
};

/** Validates the form; returns field errors keyed by field name. */
export function validateRoleApplication(input: RoleApplicationInput): Record<string, string> {
  const errors: Record<string, string> = {};
  if (input.requestedRole !== "verifier" && input.requestedRole !== "official") {
    errors.requestedRole = "Choose verifier or official.";
  }
  if (input.requestedRole === "official" && !getDepartment(input.requestedDepartment)) {
    errors.requestedDepartment = "Choose the department you work for.";
  }
  if (input.requestedRole === "verifier" && !clean(input.organization, 120)) {
    errors.organization = "Enter the organisation you check work for.";
  }
  const justification = (input.justification ?? "").trim();
  if (justification.length < 15 || justification.length > 1500) {
    errors.justification = "Write between 15 and 1,500 characters.";
  }
  if ((input.supportingInfo ?? "").trim().length > 600) {
    errors.supportingInfo = "Keep this under 600 characters.";
  }
  return errors;
}

export async function submitRoleRequest(
  user: PublicUser,
  authUserId: string,
  input: RoleApplicationInput
): Promise<{ ok: true; request: RoleRequest } | (Failure & { fields?: Record<string, string> })> {
  if (user.isAdmin) return { ok: false, error: "Administrators don't apply for roles.", status: 403 };
  if (user.role !== "citizen") {
    return { ok: false, error: `You already have the ${user.role} role. Ask an administrator to change it.`, status: 409 };
  }
  const fields = validateRoleApplication(input);
  if (Object.keys(fields).length > 0) {
    return { ok: false, error: "Check the highlighted fields.", status: 422, fields };
  }

  const admin = createSupabaseAdminClient();
  if (!admin) return { ok: false, error: "Applications are not set up on this server yet.", status: 503 };

  const { data: pending, error: checkErr } = await admin
    .from("role_requests")
    .select("id")
    .eq("user_id", authUserId)
    .eq("status", "pending")
    .maybeSingle();
  if (checkErr) return { ok: false, error: "Could not check your applications. Try again.", status: 503 };
  if (pending) return { ok: false, error: "You already have an application waiting for review.", status: 409 };

  let docPath: string | null = null;
  if (input.document && input.document.length > 0) {
    const upload = await uploadPrivateRoleDocument(authUserId, input.document);
    if (!upload.ok) return upload;
    docPath = upload.path;
  }

  const official = input.requestedRole === "official";
  const { data: inserted, error } = await admin
    .from("role_requests")
    .insert({
      user_id: authUserId,
      requested_role: input.requestedRole,
      requested_department: official ? getDepartment(input.requestedDepartment)!.id : null,
      designation: clean(input.designation, 80),
      organization: official ? null : clean(input.organization, 120),
      registration_no: official ? null : clean(input.registrationNo, 60),
      justification: input.justification.trim(),
      supporting_info: clean(input.supportingInfo, 600),
      supporting_doc_path: docPath,
      status: "pending",
    })
    .select("*")
    .single();

  if (error || !inserted) {
    if (docPath) await admin.storage.from(ROLE_DOCUMENTS_BUCKET).remove([docPath]).catch(() => undefined);
    const duplicate = error?.code === "23505";
    return {
      ok: false,
      error: duplicate ? "You already have an application waiting for review." : "Your application could not be sent. Try again.",
      status: duplicate ? 409 : 500,
    };
  }

  // Tell every active administrator. A failure here never fails the application.
  try {
    const { data: admins } = await admin
      .from("profiles")
      .select("id, public_id")
      .eq("role", "admin")
      .eq("account_status", "active");
    const adminIds = (admins ?? []).map((a) => (a.public_id as string) || (a.id as string));
    if (adminIds.length > 0) {
      await dispatchAccountabilityNotifications({
        dedupeKey: `role_request:${inserted.id}`,
        category: "status_update",
        title: `New ${input.requestedRole} application`,
        message: `${user.name} applied to be a ${input.requestedRole === "official" ? "government official" : "civic verifier"}.`,
        href: "/admin?tab=applications",
        explicitUserIds: adminIds,
        excludeUserId: user.id,
        at: new Date().toISOString().slice(0, 10),
      });
    }
  } catch (err) {
    console.error("[role-requests] admin notification failed:", err);
  }

  return { ok: true, request: mapRoleRequestRow(inserted as RoleRequestRow) };
}

export async function withdrawRoleRequest(
  requestId: string,
  authUserId: string
): Promise<{ ok: true; request: RoleRequest } | Failure> {
  const admin = createSupabaseAdminClient();
  if (!admin) return { ok: false, error: "Applications are not set up on this server yet.", status: 503 };
  const existing = await readRoleRequestRow(requestId);
  if (!existing) return { ok: false, error: "Application not found.", status: 404 };
  if (existing.user_id !== authUserId) return { ok: false, error: "You can only withdraw your own application.", status: 403 };
  if (existing.status !== "pending") return { ok: false, error: "Only an application waiting for review can be withdrawn.", status: 409 };
  const { data: updated, error } = await admin
    .from("role_requests")
    .update({ status: "withdrawn" })
    .eq("id", requestId)
    .eq("user_id", authUserId)
    .eq("status", "pending")
    .select("*")
    .single();
  if (error || !updated) return { ok: false, error: "The application could not be withdrawn. Try again.", status: 500 };
  return { ok: true, request: mapRoleRequestRow(updated as RoleRequestRow) };
}

export function isValidSectorId(id: unknown): id is string {
  return typeof id === "string" && SECTORS.some((s) => s.id === id);
}
