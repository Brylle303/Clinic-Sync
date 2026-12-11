#!/usr/bin/env node
// One-time migration (D-02): move every existing ClinicSync account into Supabase Auth so
// its password is stored hashed. Existing passwords keep working; users do not need to
// reset anything (unless a password is shorter than your project's minimum length).
//
//   SUPABASE_URL=https://<ref>.supabase.co \
//   SUPABASE_SERVICE_ROLE_KEY=<service_role key> \
//   AUTH_EMAIL_DOMAIN=clinicsync.invalid \
//   node scripts/migrate-users-to-auth.mjs [--dry-run]
//
// - Run it from your own computer. The service_role key bypasses all security: never put it
//   in .env, Netlify, or Git. Pass it on the command line / shell only.
// - AUTH_EMAIL_DOMAIN must equal VITE_AUTH_EMAIL_DOMAIN in the deployed front-end
//   (default clinicsync.invalid) and must be a domain nobody else controls.
// - Safe to re-run: accounts that already have an auth_id are skipped.
// - Passwords are never printed.

import { createClient } from "@supabase/supabase-js";

const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const domain = process.env.AUTH_EMAIL_DOMAIN || "clinicsync.invalid";
const dryRun = process.argv.includes("--dry-run");

if (!url || !serviceKey) {
  console.error("Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (see the header of this file).");
  process.exit(1);
}

const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
// Must match usernameToEmail() in src/auth.js.
const toEmail = (username) => `${String(username).trim().toLowerCase()}@${domain}`;

const { data: users, error } = await admin
  .from("users")
  .select("id, username, password, role, auth_id")
  .is("auth_id", null)
  .order("id");
if (error) { console.error("Could not read public.users:", error.message); process.exit(1); }

console.log(`${users.length} account(s) to migrate${dryRun ? " (dry run: nothing will be changed)" : ""}. Email domain: ${domain}`);

const failures = [];
let migrated = 0;

for (const [index, u] of users.entries()) {
  const email = toEmail(u.username);
  if (!u.password) { failures.push([u.username, "no password stored; set one in the Supabase dashboard"]); continue; }
  if (dryRun) { console.log(`  would create ${email} (${u.role})`); continue; }

  const { data, error: createError } = await admin.auth.admin.createUser({
    email,
    password: u.password,
    email_confirm: true,
    user_metadata: { username: u.username },
  });

  if (createError) {
    // If the very first account is refused for its email address, every account will be:
    // stop and explain instead of printing one failure per user.
    if (index === 0 && (createError.code === "email_address_invalid" || /invalid/i.test(createError.message))) {
      console.error(`\nSupabase rejected the placeholder email "${email}": ${createError.message}`);
      console.error("Its email validation does not accept this domain. Re-run with AUTH_EMAIL_DOMAIN set to a domain");
      console.error("that you control and that has mail (MX) records, and set VITE_AUTH_EMAIL_DOMAIN to the same");
      console.error("value in Netlify. Never use a public mail domain: anyone who owns it could use password recovery");
      console.error("to take over accounts. See docs/SECURITY-MIGRATION.md.");
      process.exit(2);
    }
    failures.push([u.username, createError.message]);
    continue;
  }

  // The sign-up trigger leaves an existing profile alone, so link it here.
  const { error: linkError } = await admin.from("users").update({ auth_id: data.user.id }).eq("id", u.id);
  if (linkError) { failures.push([u.username, `account created but not linked: ${linkError.message}`]); continue; }
  migrated++;
}

console.log(`\nMigrated ${migrated} of ${users.length}.`);
if (failures.length) {
  console.log(`${failures.length} need attention:`);
  for (const [name, reason] of failures) console.log(`  - ${name}: ${reason}`);
  process.exit(3);
}
console.log("All accounts migrated. Next: deploy the new front-end, test sign-in, then run 004.");
