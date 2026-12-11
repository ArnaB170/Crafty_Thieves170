# Roles and security

How CityTrace decides who can do what, and how it compares with the reference
implementation (abir3639/CItyTrace) these rules were ported from.

## Roles

| Role | How you get it | What it can do |
| --- | --- | --- |
| Citizen | Every new account | Report problems, confirm reports, follow places, apply for a role |
| Civic verifier | An administrator approves an application | Review new reports and inspect repairs in assigned neighbourhoods |
| Government official | An administrator approves an application | Plan, deadline and submit repairs for one department |
| Administrator | Only the operator script (`setup-demo-accounts.mjs --admin=`) | Admin console: applications, people, moderation, audit log, system health |

An administrator is not also a verifier or official, and acts as a citizen
everywhere outside the admin console.

## The rules, side by side

| Rule | Reference | CityTrace |
| --- | --- | --- |
| Sign-up never sets a role; every account starts as citizen | Yes | Yes (database trigger ignores any role sent) |
| Roles stored in `profiles`, protected from the browser | Intended, **but broken**: the guard trigger runs as the function owner, so it never fires and a citizen can make themselves admin | Yes, and tested: the guard runs as the caller (SECURITY INVOKER) |
| Even the service key can't change roles directly | Intended (same bug) | Yes, only the logged functions can |
| Apply for verifier / official, one pending application at a time | Yes | Yes (unique index) |
| Withdraw your own pending application | Yes | Yes |
| Official needs a department; verifier needs an organisation | Department only | Both |
| Private supporting document, checked by its bytes, 5 MB, 60-second links | Yes | Yes, and every admin view is logged |
| Admin decides through one transaction that also writes the audit log | Yes (`review_role_request`) | Yes |
| Admin can't review their own application | Yes | Yes |
| A decision can't be made twice | Yes | Yes |
| Nobody can be made admin from the console | Yes | Yes (API and database) |
| Admin can't change their own role or status | Yes | Yes (API and database) |
| The last active admin can't be removed | Yes | Yes (database trigger) |
| A reason is required for every role or status change | Yes | Yes |
| Suspended accounts can't act or edit their profile | Yes | Yes |
| Audit log can't be edited or deleted | Yes | Yes, even with the service key |
| Admin console needs password **and** an authenticator code (AAL2) | Yes | Yes, checked on every request |
| Limit on wrong authenticator codes | **No** (a 6-digit code can be brute-forced) | 5 tries per 10 minutes, then logged |
| An existing authenticator can't be replaced by whoever holds the password | Returned the existing factor | Refused |
| Report moderation (spam, duplicate, flagged, archived, change department) | Yes | Yes, shown on the report and logged |
| Password reset by email, same answer whether or not the account exists | Yes | Yes |
| Requests from other websites refused on every change | Yes | Yes (a test checks every route) |
| Rate limits | In memory per server instance (resets on each new instance) | Shared in Postgres (`hit_rate_limit`) for sign-in, codes, resets and applications |
| Limits on the public AI endpoints | **None** on `/api/ask` and `/api/investigate` | Per network and overall on Ask, Investigate, Compare and document reading |
| Server-only code never reaches the browser | Not checked | A test checks every client component |

## Where each rule is enforced

- Database: `supabase/migrations/20261212_01_auth_profiles_rbac.sql` (roles,
  applications, audit log, logged functions) and `20261212_02_admin_security.sql`
  (shared rate limiter).
- Server: `src/lib/admin-auth.ts` (admin + two-factor guard), `src/app/api/admin/*`,
  `src/app/api/role-requests/*`, `src/app/api/profile`, `src/lib/permissions.ts`.
- Tests: `src/__tests__/auth-boundaries.test.ts`, `src/__tests__/admin-rules.test.ts`.
