import { createClient } from "@supabase/supabase-js";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

// D-02 / D-03: users sign in through Supabase Auth, so the browser holds a signed session
// token and the database can tell who is asking (Row Level Security uses it).
// The session is kept in sessionStorage: it survives a page refresh (D-12) but ends when
// the tab or browser is closed, as before.
function getSessionStorage() {
  try { return window.sessionStorage; } catch { return undefined; }
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,
    storage: getSessionStorage(),
    autoRefreshToken: true,
    detectSessionInUrl: false,
  },
});
