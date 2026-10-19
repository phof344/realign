import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { invoke } from "@tauri-apps/api/core";

// Supabase project (docs/supabase.md), set at build time in apps/desktop/.env.local.
const URL: string | undefined = import.meta.env.VITE_SUPABASE_URL || undefined;
const ANON_KEY: string | undefined = import.meta.env.VITE_SUPABASE_ANON_KEY || undefined;

/** Accounts are optional: without the project settings the app simply has no sign-in. */
export const accountsAvailable = Boolean(URL && ANON_KEY);

/** Where every sign-in link and OAuth flow comes back to (tauri-plugin-deep-link). */
export const AUTH_CALLBACK = "realign://auth-callback";

/**
 * Session storage in the Windows Credential Manager (src-tauri/src/secure_store.rs), not
 * localStorage, so other software reading the WebView profile can't lift the tokens.
 */
const credentialStorage = {
  getItem: (key: string) => invoke<string | null>("secure_get", { key }),
  setItem: (key: string, value: string) => invoke<void>("secure_set", { key, value }),
  removeItem: (key: string) => invoke<void>("secure_remove", { key }),
};

let client: SupabaseClient | null = null;

/** The shared client (main window only). Null when accounts aren't set up in this build. */
export function supabase(): SupabaseClient | null {
  if (!accountsAvailable) return null;
  client ??= createClient(URL!, ANON_KEY!, {
    auth: {
      storage: credentialStorage,
      persistSession: true,
      autoRefreshToken: true,
      // Links come back through the deep link, not the page URL.
      detectSessionInUrl: false,
      // PKCE: a stolen callback link is useless without this PC's code verifier.
      flowType: "pkce",
    },
  });
  return client;
}
