import { useSyncExternalStore } from "react";
import type { Session } from "@supabase/supabase-js";
import { invoke } from "@tauri-apps/api/core";
import { getCurrent, onOpenUrl } from "@tauri-apps/plugin-deep-link";
import { openUrl } from "@tauri-apps/plugin-opener";
import { accountsAvailable, AUTH_CALLBACK, supabase } from "./supabase";

// Optional accounts (Phase 29): email + password, email sign-in links, Google (PKCE through the
// system browser), password reset. The app works the same signed out.

export interface AccountUser {
  id: string;
  email: string | null;
  /** "email" or "google". */
  provider: string;
  createdAt: string;
}

export interface AuthState {
  status: "unavailable" | "loading" | "signed-out" | "signed-in";
  user: AccountUser | null;
  /** Opened from a password-reset email: show "Set a new password". */
  recovery: boolean;
  /** Last message from a link or flow, e.g. an expired link. */
  notice: { kind: "info" | "error"; text: string } | null;
}

let state: AuthState = {
  status: accountsAvailable ? "loading" : "unavailable",
  user: null,
  recovery: false,
  notice: null,
};
const listeners = new Set<() => void>();

function set(patch: Partial<AuthState>): void {
  state = { ...state, ...patch };
  for (const l of listeners) l();
}

export function useAuth(): AuthState {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
  );
}

export function getAuth(): AuthState {
  return state;
}

/** Outside React (e.g. the sync engine). */
export function subscribeAuth(l: () => void): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}

function toUser(session: Session | null): AccountUser | null {
  const u = session?.user;
  if (!u) return null;
  return {
    id: u.id,
    email: u.email ?? null,
    provider: String(u.app_metadata?.provider ?? "email"),
    createdAt: u.created_at,
  };
}

function client() {
  const c = supabase();
  if (!c) throw new Error("Accounts aren't set up in this build.");
  return c;
}

/** Friendlier wording for the errors people actually hit. */
function explain(message: string): string {
  const m = message.toLowerCase();
  if (m.includes("invalid login credentials")) return "That email and password don't match.";
  if (m.includes("email not confirmed"))
    return "Confirm your email first: open the link we sent you.";
  if (m.includes("already registered")) return "There's already an account with that email.";
  if (m.includes("rate limit") || m.includes("security purposes"))
    return "Too many tries. Wait a minute and try again.";
  if (m.includes("fetch") || m.includes("network"))
    return "Couldn't reach the server. Check your connection.";
  return message;
}

async function run<R extends { data: unknown; error: { message: string } | null }>(
  f: () => Promise<R>,
): Promise<R["data"]> {
  const { data, error } = await f();
  if (error) throw new Error(explain(error.message));
  return data;
}

export async function signIn(email: string, password: string): Promise<void> {
  await run(() => client().auth.signInWithPassword({ email, password }));
}

/** Returns true when the account needs email confirmation before it can be used. */
export async function signUp(email: string, password: string): Promise<boolean> {
  const data = await run(() =>
    client().auth.signUp({ email, password, options: { emailRedirectTo: AUTH_CALLBACK } }),
  );
  return !data.session;
}

export async function sendSignInLink(email: string): Promise<void> {
  await run(() =>
    client().auth.signInWithOtp({ email, options: { emailRedirectTo: AUTH_CALLBACK } }),
  );
}

export async function sendPasswordReset(email: string): Promise<void> {
  await run(() =>
    client().auth.resetPasswordForEmail(email, { redirectTo: `${AUTH_CALLBACK}?type=recovery` }),
  );
}

export async function setNewPassword(password: string): Promise<void> {
  await run(() => client().auth.updateUser({ password }));
  set({ recovery: false, notice: { kind: "info", text: "Password changed." } });
}

/** Google in the system browser; it comes back through realign://auth-callback. */
export async function signInWithGoogle(): Promise<void> {
  const data = await run(() =>
    client().auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: AUTH_CALLBACK, skipBrowserRedirect: true },
    }),
  );
  if (!data.url) throw new Error("Couldn't start Google sign-in.");
  await openUrl(data.url);
}

/** Signs out on this PC only; other PCs stay signed in. Local data is kept. */
export async function signOut(): Promise<void> {
  await run(async () => ({ data: null, ...(await client().auth.signOut({ scope: "local" })) }));
  set({
    recovery: false,
    notice: { kind: "info", text: "Signed out on this PC." },
  });
}

/**
 * Delete the account and every row in the cloud (Phase 31). The Edge Function verifies this
 * PC's JWT and uses the service role; the app never sees that key. Local data stays until the
 * caller chooses to wipe it.
 */
export async function deleteAccount(): Promise<void> {
  const c = client();
  const { error } = await c.functions.invoke("delete-account", { method: "POST" });
  if (error) {
    throw new Error(
      explain("Couldn't delete the account. Check your connection and try again. " + error.message),
    );
  }
  // The user no longer exists, so clear this PC's local session without another server call.
  await c.auth.signOut({ scope: "local" }).catch(() => {});
  set({
    status: "signed-out",
    user: null,
    recovery: false,
    notice: { kind: "info", text: "Your account and its cloud data are deleted." },
  });
}

export function clearNotice(): void {
  set({ notice: null });
}

const handledCodes = new Set<string>();

/** realign://auth-callback?code=… (or ?error=…) from an email link or Google. */
async function handleCallback(raw: string): Promise<void> {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return;
  }
  if (url.protocol !== "realign:" || !`${url.host}${url.pathname}`.startsWith("auth-callback")) {
    return;
  }
  // Errors can arrive in the query or the fragment.
  const params = new URLSearchParams(url.search);
  new URLSearchParams(url.hash.replace(/^#/, "")).forEach((v, k) => params.set(k, v));
  void invoke("open_main", { route: "/account" }).catch(() => {});

  const error = params.get("error_description") ?? params.get("error");
  if (error) {
    set({
      notice: {
        kind: "error",
        text: /expired|invalid/i.test(error)
          ? "That link has expired or was already used. Ask for a new one."
          : error.replace(/\+/g, " "),
      },
    });
    return;
  }
  const code = params.get("code");
  // The same link can arrive twice (launch + forwarded); a code works only once.
  if (!code || handledCodes.has(code)) return;
  handledCodes.add(code);
  try {
    await run(() => client().auth.exchangeCodeForSession(code));
    const recovery = params.get("type") === "recovery";
    set({
      recovery,
      notice: recovery
        ? { kind: "info", text: "Choose a new password." }
        : { kind: "info", text: "You're signed in." },
    });
  } catch (e) {
    console.warn("Sign-in link failed", e);
    set({
      notice: {
        kind: "error",
        text: "This link didn't work on this PC. Open it on the PC where you asked for it, or ask for a new one.",
      },
    });
  }
}

let started = false;

/** Restore the saved session, follow sign-in changes and listen for sign-in links. */
export function startAuth(): void {
  if (started || !accountsAvailable) return;
  started = true;
  const c = client();
  c.auth.onAuthStateChange((event, session) => {
    set({
      status: session ? "signed-in" : "signed-out",
      user: toUser(session),
      ...(event === "SIGNED_OUT" ? { recovery: false } : {}),
    });
  });
  c.auth.getSession().then(
    ({ data }) =>
      set({ status: data.session ? "signed-in" : "signed-out", user: toUser(data.session) }),
    (e: unknown) => {
      console.error("Restoring the session failed", e);
      set({ status: "signed-out", user: null });
    },
  );

  void onOpenUrl((urls) => {
    for (const u of urls) void handleCallback(u);
  });
  // The app was started by the link itself.
  void getCurrent().then((urls) => {
    for (const u of urls ?? []) void handleCallback(u);
  });
}
