// ClinicSync users sign in with a username, but Supabase Auth identifies accounts by email.
// Each username is mapped to a placeholder address on AUTH_EMAIL_DOMAIN. No mail is ever sent
// to it, so the domain MUST be one nobody else controls (a public mail domain would let its
// owner use "forgot password" to take over accounts). Set VITE_AUTH_EMAIL_DOMAIN to change it;
// it has to match the value used by scripts/migrate-users-to-auth.mjs.
export const AUTH_EMAIL_DOMAIN = import.meta.env.VITE_AUTH_EMAIL_DOMAIN || "clinicsync.invalid";

// Allowed characters for NEW accounts (the username becomes the local part of the email).
export const USERNAME_PATTERN = /^[A-Za-z0-9._-]{3,30}$/;

export function usernameToEmail(username) {
  return `${String(username).trim().toLowerCase()}@${AUTH_EMAIL_DOMAIN}`;
}
