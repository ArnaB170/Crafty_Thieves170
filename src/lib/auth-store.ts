import type { User as SupabaseAuthUser } from "@supabase/supabase-js";
import { SECTORS } from "@/data";
import type { PublicUser, UserRef, UserRole } from "@/types/citytrace";
import { getDepartment } from "./departments";
import { createSupabaseAdminClient, createSupabaseServerClient } from "./supabase/server";

export { noStoreHeaders } from "./supabase/config";

/**
 * Who is signed in, and what they are allowed to be.
 *
 * Sign-in is Supabase Auth. Roles live in the `public.profiles` table (see
 * supabase/migrations/20261212_01_auth_profiles_rbac.sql), are re-read on every
 * request (so a suspension or role change takes effect at once), and can only
 * be changed by an administrator through logged database functions. Every new
 * account is a citizen.
 *
 * Server-only — never import this from a client component.
 */

export interface ProfileRow {
  id: string;
  public_id: string | null;
  full_name: string;
  email: string;
  role: string;
  department: string | null;
  designation: string | null;
  organization: string | null;
  registration_no: string | null;
  assigned_sector_ids: string[] | null;
  sector_id: string | null;
  initials: string | null;
  avatar_color: string | null;
  account_status: string;
  created_at: string;
}

export interface VerifiedSession {
  user: PublicUser;
  authUserId: string;
  email: string;
  emailConfirmed: boolean;
  suspended: boolean;
}

const AVATAR_PALETTE = ["#15140F", "#1E4F8F", "#2D6A39", "#8A4B00", "#4F4B42", "#A3141C"] as const;

export function computeInitials(name: string): string {
  const cleaned = name.replace(/\b(engr|dr|mr|mrs|ms)\.?\s+/gi, "").trim();
  const words = cleaned.split(/\s+/).filter(Boolean);
  if (words.length === 0) return "CT";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[words.length - 1][0]}`.toUpperCase();
}

export function pickAvatarColor(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) hash = (hash * 31 + seed.charCodeAt(i)) % 100_000;
  return AVATAR_PALETTE[hash % AVATAR_PALETTE.length];
}

export function toUserRef(user: PublicUser): UserRef {
  return {
    id: user.id,
    name: user.name,
    role: user.role,
    initials: user.initials,
    avatarColor: user.avatarColor,
    sectorId: user.sectorId,
    ...(user.departmentId ? { departmentId: user.departmentId } : {}),
  };
}

/** The app's three working roles. An administrator works in the admin console, and is a citizen elsewhere. */
function appRole(raw: string): UserRole {
  return raw === "verifier" || raw === "official" ? raw : "citizen";
}

export function profileRowToPublicUser(row: ProfileRow): PublicUser {
  const role = appRole(row.role);
  const sectorId = row.sector_id && SECTORS.some((s) => s.id === row.sector_id) ? row.sector_id : SECTORS[0].id;
  const department = role === "official" ? getDepartment(row.department ?? undefined) : undefined;
  const assigned = (row.assigned_sector_ids ?? []).filter((id) => SECTORS.some((s) => s.id === id));
  return {
    id: row.public_id || row.id,
    name: row.full_name,
    email: row.email,
    role,
    sectorId,
    ...(department ? { departmentId: department.id } : {}),
    ...(role === "verifier" && row.organization ? { organization: row.organization } : {}),
    ...(role === "verifier" && row.registration_no ? { registrationNo: row.registration_no } : {}),
    ...(row.designation ? { designation: row.designation } : {}),
    ...(role === "verifier" && assigned.length > 0 ? { assignedSectorIds: assigned } : {}),
    ...(row.role === "admin" ? { isAdmin: true } : {}),
    initials: row.initials || computeInitials(row.full_name),
    avatarColor: row.avatar_color || pickAvatarColor(row.email),
    joinedAt: row.created_at.slice(0, 10),
  };
}

/* ------------------------------------------------------------------ */
/* Demo people                                                         */
/* ------------------------------------------------------------------ */

/**
 * The people in the seeded demonstration records (reports, votes, repairs).
 * Used to show names on those records. These entries cannot sign in by
 * themselves: the matching demo accounts are real Supabase accounts created by
 * scripts/setup-demo-accounts.mjs, which keep these ids.
 */
export const SEEDED_PUBLIC_USERS: readonly PublicUser[] = [
  { id: "USR-001", name: "Farhana Rahman", email: "farhana@citytrace.demo", role: "citizen", sectorId: "S04", initials: "FR", avatarColor: "#1E4F8F", joinedAt: "2023-02-10" },
  { id: "USR-002", name: "Tanvir Ahmed", email: "tanvir@citytrace.demo", role: "citizen", sectorId: "S02", initials: "TA", avatarColor: "#2D6A39", joinedAt: "2023-04-18" },
  {
    id: "USR-003", name: "Nusrat Jahan", email: "nusrat@citytrace.demo", role: "verifier", sectorId: "S06",
    organization: "Dhaka Civic Watch (Simulated NGO)", registrationNo: "NGOAB-DEMO-0142", assignedSectorIds: ["S06", "S04", "S02"],
    initials: "NJ", avatarColor: "#4F4B42", joinedAt: "2023-01-22",
  },
  {
    id: "USR-004", name: "Engr. Mahmudul Hasan", email: "mahmudul@citytrace.demo", role: "official", sectorId: "S07",
    departmentId: "DEPT-ROADS", designation: "Executive Engineer, Roads", initials: "MH", avatarColor: "#8A4B00", joinedAt: "2022-11-05",
  },
  {
    id: "USR-005", name: "Engr. Rafiqul Islam", email: "rafiqul@citytrace.demo", role: "official", sectorId: "S02",
    departmentId: "DEPT-DRAINAGE", designation: "Executive Engineer, Drainage", initials: "RI", avatarColor: "#15140F", joinedAt: "2023-01-12",
  },
];

/** The accounts offered by the demo role switcher (one per role). */
export const DEMO_SWITCH_ACCOUNTS: readonly PublicUser[] = [
  SEEDED_PUBLIC_USERS[0], // Citizen: Farhana Rahman
  SEEDED_PUBLIC_USERS[2], // Verifier: Nusrat Jahan
  SEEDED_PUBLIC_USERS[3], // Official, Roads: Engr. Mahmudul Hasan
  SEEDED_PUBLIC_USERS[4], // Official, Drainage: Engr. Rafiqul Islam
];

/**
 * One-click demo accounts are offered only when the operator has created them
 * (scripts/setup-demo-accounts.mjs) and set CITYTRACE_DEMO_PASSWORD on the
 * server. Set CITYTRACE_DISABLE_DEMO_SWITCH=1 to hide them anyway.
 */
export function isDemoModeEnabled(): boolean {
  if (process.env.CITYTRACE_DISABLE_DEMO_SWITCH === "1") return false;
  return Boolean(process.env.CITYTRACE_DEMO_PASSWORD?.trim());
}

/* ------------------------------------------------------------------ */
/* Sessions                                                            */
/* ------------------------------------------------------------------ */

async function readOwnProfile(authUser: SupabaseAuthUser): Promise<ProfileRow | null> {
  const supabase = await createSupabaseServerClient();
  if (supabase) {
    const { data } = await supabase.from("profiles").select("*").eq("id", authUser.id).maybeSingle();
    if (data) return data as ProfileRow;
  }
  // No row yet (e.g. the account predates the sign-up trigger): create a
  // citizen profile. Insert only, so an existing row is never overwritten.
  const admin = createSupabaseAdminClient();
  if (!admin) return null;
  const meta = (authUser.user_metadata ?? {}) as Record<string, unknown>;
  const name =
    typeof meta.full_name === "string" && meta.full_name.trim().length >= 2
      ? meta.full_name.trim().slice(0, 80)
      : (authUser.email?.split("@")[0] ?? "CityTrace User");
  const sector =
    typeof meta.sector_id === "string" && SECTORS.some((s) => s.id === meta.sector_id) ? meta.sector_id : SECTORS[0].id;
  await admin.from("profiles").upsert(
    {
      id: authUser.id,
      public_id: authUser.id,
      full_name: name,
      email: (authUser.email ?? "").toLowerCase(),
      role: "citizen",
      sector_id: sector,
      initials: computeInitials(name),
      account_status: "active",
    },
    { onConflict: "id", ignoreDuplicates: true }
  );
  const { data } = await admin.from("profiles").select("*").eq("id", authUser.id).maybeSingle();
  return (data as ProfileRow | null) ?? null;
}

/**
 * The verified signed-in person, including suspended accounts (so a page can
 * say why). Identity is checked with Supabase (`getUser`), never trusted from
 * the cookie alone. Returns null when nobody is signed in.
 */
export async function getCurrentSession(): Promise<VerifiedSession | null> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;
  let authUser: SupabaseAuthUser | null = null;
  try {
    const { data, error } = await supabase.auth.getUser();
    authUser = error ? null : data.user;
  } catch {
    authUser = null;
  }
  if (!authUser) return null;

  const profile = await readOwnProfile(authUser);
  if (!profile) return null;
  return {
    user: profileRowToPublicUser(profile),
    authUserId: authUser.id,
    email: authUser.email ?? profile.email,
    emailConfirmed: Boolean(authUser.email_confirmed_at),
    suspended: profile.account_status === "suspended",
  };
}

/** The signed-in, active person; null when signed out or suspended. */
export async function getCurrentUser(): Promise<PublicUser | null> {
  const session = await getCurrentSession();
  if (!session || session.suspended) return null;
  return session.user;
}

/* ------------------------------------------------------------------ */
/* Directory (server key; for notifications and names on records)      */
/* ------------------------------------------------------------------ */

export async function listPublicUsers(): Promise<PublicUser[]> {
  const admin = createSupabaseAdminClient();
  if (!admin) return [...SEEDED_PUBLIC_USERS];
  const { data, error } = await admin
    .from("profiles")
    .select("*")
    .eq("account_status", "active")
    .order("created_at", { ascending: false })
    .limit(1000);
  if (error || !Array.isArray(data)) return [...SEEDED_PUBLIC_USERS];
  const users = (data as ProfileRow[]).map(profileRowToPublicUser);
  const known = new Set(users.map((u) => u.id));
  return [...users, ...SEEDED_PUBLIC_USERS.filter((u) => !known.has(u.id))];
}

export async function findUserById(id: string): Promise<PublicUser | null> {
  const admin = createSupabaseAdminClient();
  if (admin) {
    const { data } = await admin.from("profiles").select("*").eq("public_id", id).maybeSingle();
    if (data) return profileRowToPublicUser(data as ProfileRow);
  }
  return SEEDED_PUBLIC_USERS.find((u) => u.id === id) ?? null;
}
