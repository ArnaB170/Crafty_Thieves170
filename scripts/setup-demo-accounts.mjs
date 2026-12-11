#!/usr/bin/env node
/**
 * Creates the one-click demo accounts in Supabase Auth and gives each its role,
 * through the logged database function `operator_assign_role` (so every role
 * appears in the audit log). Can also make the first administrator.
 *
 *   node scripts/setup-demo-accounts.mjs                     # demo accounts, from .env.local
 *   node scripts/setup-demo-accounts.mjs --env=.env.prod     # another environment
 *   node scripts/setup-demo-accounts.mjs --admin=you@example.com
 *       makes an existing account (sign up on the site first) an administrator
 *
 * Needs SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY and, for the demo accounts,
 * CITYTRACE_DEMO_PASSWORD (at least 8 characters, a letter and a number). Set
 * the same CITYTRACE_DEMO_PASSWORD on Vercel to show the demo buttons.
 * Run supabase/migrations/20261212_01_auth_profiles_rbac.sql first.
 * Safe to run again: existing accounts are reused and their roles re-applied.
 */
import fs from "node:fs";

const args = process.argv.slice(2);
const envFile = (args.find((a) => a.startsWith("--env=")) ?? "--env=.env.local").slice("--env=".length);
const adminEmail = args.find((a) => a.startsWith("--admin="))?.slice("--admin=".length).trim().toLowerCase();
const skipDemo = args.includes("--no-demo");

if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, "utf8").split(/\r?\n/)) {
    const match = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/.exec(line);
    if (!match || line.trimStart().startsWith("#")) continue;
    let value = match[2];
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
    if (process.env[match[1]] === undefined) process.env[match[1]] = value;
  }
} else if (args.some((a) => a.startsWith("--env="))) {
  console.error(`Env file not found: ${envFile}`);
  process.exit(1);
}

const url = (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || "").trim();
const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY || "").trim();
const demoPassword = (process.env.CITYTRACE_DEMO_PASSWORD || "").trim();

if (!url || !serviceKey) {
  console.error(`Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (in ${envFile} or the environment).`);
  process.exit(1);
}
if (!skipDemo && !(demoPassword.length >= 8 && /[A-Za-z]/.test(demoPassword) && /[0-9]/.test(demoPassword))) {
  console.error("Set CITYTRACE_DEMO_PASSWORD to at least 8 characters with a letter and a number (or pass --no-demo).");
  process.exit(1);
}

/** Must match SEEDED_PUBLIC_USERS / DEMO_SWITCH_ACCOUNTS in src/lib/auth-store.ts. */
const DEMO_ACCOUNTS = [
  { publicId: "USR-001", email: "farhana@citytrace.demo", name: "Farhana Rahman", sector: "S04", role: "citizen" },
  {
    publicId: "USR-003", email: "nusrat@citytrace.demo", name: "Nusrat Jahan", sector: "S06", role: "verifier",
    organization: "Dhaka Civic Watch (Simulated NGO)", sectors: ["S06", "S04", "S02"],
  },
  {
    publicId: "USR-004", email: "mahmudul@citytrace.demo", name: "Engr. Mahmudul Hasan", sector: "S07", role: "official",
    department: "DEPT-ROADS", designation: "Executive Engineer, Roads",
  },
  {
    publicId: "USR-005", email: "rafiqul@citytrace.demo", name: "Engr. Rafiqul Islam", sector: "S02", role: "official",
    department: "DEPT-DRAINAGE", designation: "Executive Engineer, Drainage",
  },
  // Not on the demo buttons; signs in with the password. Used by test:governance.
  {
    publicId: "USR-006", email: "tariqul@citytrace.demo", name: "Engr. Tariqul Haque", sector: "S03", role: "official",
    department: "DEPT-LIGHTING", designation: "Assistant Engineer, Lighting & Waste",
  },
];

const { createClient } = await import("@supabase/supabase-js");
const supabase = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

async function findUserByEmail(email) {
  for (let page = 1; page <= 50; page += 1) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    const found = data.users.find((u) => (u.email ?? "").toLowerCase() === email);
    if (found) return found;
    if (data.users.length < 200) return null;
  }
  return null;
}

async function assignRole(userId, account, reason) {
  const { error } = await supabase.rpc("operator_assign_role", {
    p_user_id: userId,
    p_role: account.role,
    p_department: account.department ?? null,
    p_designation: account.designation ?? null,
    p_organization: account.organization ?? null,
    p_assigned_sector_ids: account.sectors ?? null,
    p_public_id: account.publicId ?? null,
    p_reason: reason,
  });
  if (error) {
    if (/operator_assign_role|schema cache|function/i.test(error.message)) {
      throw new Error(`${error.message}\nRun supabase/migrations/20261212_01_auth_profiles_rbac.sql in the Supabase SQL Editor first.`);
    }
    throw error;
  }
}

console.log(`Supabase project: ${new URL(url).host}\n`);

if (!skipDemo) {
  for (const account of DEMO_ACCOUNTS) {
    let user = await findUserByEmail(account.email);
    if (user) {
      const { error } = await supabase.auth.admin.updateUserById(user.id, { password: demoPassword, email_confirm: true });
      if (error) throw error;
    } else {
      const { data, error } = await supabase.auth.admin.createUser({
        email: account.email,
        password: demoPassword,
        email_confirm: true,
        user_metadata: { full_name: account.name, sector_id: account.sector },
      });
      if (error) throw error;
      user = data.user;
    }
    await assignRole(user.id, account, "Demo account setup");
    console.log(`  ✓ ${account.role.padEnd(8)} ${account.name} <${account.email}>`);
  }
  console.log("\nDemo accounts ready. Set the same CITYTRACE_DEMO_PASSWORD on Vercel to show the demo buttons.");
}

if (adminEmail) {
  const user = await findUserByEmail(adminEmail);
  if (!user) {
    console.error(`\nNo account for ${adminEmail}. Create it on the site first (and confirm the email), then run this again.`);
    process.exit(1);
  }
  await assignRole(user.id, { role: "admin" }, "First administrator (operator script)");
  console.log(`\n  ✓ admin    ${adminEmail} is now an administrator.`);
}
