import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  clearNotice,
  sendPasswordReset,
  sendSignInLink,
  setNewPassword,
  signIn,
  signInWithGoogle,
  signOut,
  signUp,
  useAuth,
  type AccountUser,
} from "@/account/auth";
import { cn } from "@/lib/utils";

const MIN_PASSWORD = 8;

type Mode = "sign-in" | "sign-up" | "forgot";

function Field({
  id,
  label,
  type,
  value,
  onChange,
  autoComplete,
}: {
  id: string;
  label: string;
  type: string;
  value: string;
  onChange: (v: string) => void;
  autoComplete: string;
}) {
  return (
    <label className="grid gap-1.5 text-sm font-medium" htmlFor={id}>
      {label}
      <input
        id={id}
        type={type}
        autoComplete={autoComplete}
        className="h-9 rounded-md border bg-card px-3 text-sm font-normal"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-4" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M22.6 12.2c0-.8-.1-1.5-.2-2.2H12v4.3h6a5.1 5.1 0 0 1-2.2 3.3v2.7h3.6c2-1.9 3.2-4.7 3.2-8.1z"
      />
      <path
        fill="#34A853"
        d="M12 23c3 0 5.5-1 7.3-2.7l-3.6-2.7c-1 .7-2.2 1.1-3.7 1.1-2.9 0-5.3-1.9-6.2-4.5H2.1v2.8A11 11 0 0 0 12 23z"
      />
      <path fill="#FBBC05" d="M5.8 14.2a6.6 6.6 0 0 1 0-4.3V7.1H2.1a11 11 0 0 0 0 9.9l3.7-2.8z" />
      <path
        fill="#EA4335"
        d="M12 5.4c1.6 0 3.1.6 4.2 1.7l3.2-3.2A11 11 0 0 0 2.1 7.1l3.7 2.8C6.7 7.3 9.1 5.4 12 5.4z"
      />
    </svg>
  );
}

/** Wraps a form action: busy state, error text, optional success text. */
function useAction() {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ kind: "info" | "error"; text: string } | null>(null);
  const run = async (f: () => Promise<string | void>) => {
    setBusy(true);
    setMessage(null);
    clearNotice();
    try {
      const ok = await f();
      if (ok) setMessage({ kind: "info", text: ok });
    } catch (e) {
      setMessage({ kind: "error", text: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
    }
  };
  return { busy, message, run };
}

function Message({ m }: { m: { kind: "info" | "error"; text: string } | null }) {
  if (!m) return null;
  return (
    <p
      className={cn("text-sm", m.kind === "error" ? "text-destructive" : "text-muted-foreground")}
      role={m.kind === "error" ? "alert" : "status"}
    >
      {m.text}
    </p>
  );
}

function SignedOut() {
  const [mode, setMode] = useState<Mode>("sign-in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const { busy, message, run } = useAction();
  const emailOk = /\S+@\S+\.\S+/.test(email.trim());

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">
          {mode === "sign-in"
            ? "Sign in"
            : mode === "sign-up"
              ? "Create an account"
              : "Reset your password"}
        </CardTitle>
      </CardHeader>
      <CardContent className="grid gap-4">
        <Button
          variant="outline"
          className="gap-2"
          disabled={busy}
          onClick={() =>
            void run(async () => {
              await signInWithGoogle();
              return "Finish in your browser. Re:Align opens again when you're done.";
            })
          }
        >
          <GoogleIcon /> Continue with Google
        </Button>

        <div className="flex items-center gap-3 text-xs text-muted-foreground">
          <span className="h-px flex-1 bg-border" /> or with email{" "}
          <span className="h-px flex-1 bg-border" />
        </div>

        <form
          className="grid gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (mode === "forgot") {
              void run(async () => {
                await sendPasswordReset(email.trim());
                return "If there's an account for that email, a reset link is on its way.";
              });
            } else if (mode === "sign-up") {
              void run(async () =>
                (await signUp(email.trim(), password))
                  ? "Check your email and open the link to finish creating your account."
                  : undefined,
              );
            } else {
              void run(() => signIn(email.trim(), password));
            }
          }}
        >
          <Field
            id="account-email"
            label="Email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={setEmail}
          />
          {mode !== "forgot" && (
            <Field
              id="account-password"
              label={
                mode === "sign-up" ? `Password (at least ${MIN_PASSWORD} characters)` : "Password"
              }
              type="password"
              autoComplete={mode === "sign-up" ? "new-password" : "current-password"}
              value={password}
              onChange={setPassword}
            />
          )}
          <Button
            type="submit"
            disabled={
              busy ||
              !emailOk ||
              (mode === "sign-up" && password.length < MIN_PASSWORD) ||
              (mode === "sign-in" && !password)
            }
          >
            {mode === "sign-in"
              ? "Sign in"
              : mode === "sign-up"
                ? "Create account"
                : "Send reset link"}
          </Button>
          {mode === "sign-in" && (
            <Button
              type="button"
              variant="ghost"
              disabled={busy || !emailOk}
              onClick={() =>
                void run(async () => {
                  await sendSignInLink(email.trim());
                  return "Check your email for a sign-in link. Open it on this PC.";
                })
              }
            >
              Email me a sign-in link instead
            </Button>
          )}
        </form>

        <Message m={message} />

        <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
          {mode !== "sign-in" && (
            <button
              className="font-semibold text-primary hover:underline"
              onClick={() => setMode("sign-in")}
            >
              Back to sign in
            </button>
          )}
          {mode === "sign-in" && (
            <>
              <button
                className="font-semibold text-primary hover:underline"
                onClick={() => setMode("sign-up")}
              >
                Create an account
              </button>
              <button
                className="text-muted-foreground hover:underline"
                onClick={() => setMode("forgot")}
              >
                Forgot password?
              </button>
            </>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

function SetNewPassword() {
  const [password, setPassword] = useState("");
  const { busy, message, run } = useAction();
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Set a new password</CardTitle>
      </CardHeader>
      <CardContent>
        <form
          className="grid gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            void run(() => setNewPassword(password));
          }}
        >
          <Field
            id="account-new-password"
            label={`New password (at least ${MIN_PASSWORD} characters)`}
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={setPassword}
          />
          <Button type="submit" disabled={busy || password.length < MIN_PASSWORD}>
            Save password
          </Button>
          <Message m={message} />
        </form>
      </CardContent>
    </Card>
  );
}

function SignedIn({ user }: { user: AccountUser }) {
  const { busy, message, run } = useAction();
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Signed in</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-3">
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
          <dt className="text-muted-foreground">Email</dt>
          <dd className="font-medium">{user.email ?? "—"}</dd>
          <dt className="text-muted-foreground">Signed in with</dt>
          <dd className="capitalize">{user.provider}</dd>
          <dt className="text-muted-foreground">Member since</dt>
          <dd>{new Date(user.createdAt).toLocaleDateString([], { dateStyle: "medium" })}</dd>
        </dl>
        <p className="text-sm text-muted-foreground">
          Syncing your history and settings across PCs arrives in the next update. Your data stays
          on this PC until then.
        </p>
        <div>
          <Button variant="outline" disabled={busy} onClick={() => void run(signOut)}>
            Sign out on this PC
          </Button>
        </div>
        <Message m={message} />
      </CardContent>
    </Card>
  );
}

/** Account (Phase 29). Optional: everything else works without signing in. */
export default function Account() {
  const auth = useAuth();
  return (
    <main className="mx-auto grid max-w-md gap-4 p-6">
      <div>
        <h1 className="text-2xl font-bold">Account</h1>
        <p className="text-sm text-muted-foreground">
          Optional. Re:Align works fully without one; an account will keep your history and settings
          in sync across PCs.
        </p>
      </div>

      {auth.notice && (
        <p
          className={cn(
            "rounded-lg px-4 py-3 text-sm",
            auth.notice.kind === "error"
              ? "bg-destructive/10 text-destructive"
              : "bg-secondary text-secondary-foreground",
          )}
          role="status"
        >
          {auth.notice.text}
        </p>
      )}

      {auth.status === "unavailable" && (
        <Card>
          <CardContent className="text-sm text-muted-foreground">
            Accounts aren't set up in this build. Add the Supabase project URL and anon key to
            <code className="mx-1">apps/desktop/.env.local</code>and restart (docs/supabase.md).
          </CardContent>
        </Card>
      )}
      {auth.status === "loading" && <p className="text-sm text-muted-foreground">Loading…</p>}
      {auth.status === "signed-in" && auth.recovery && <SetNewPassword />}
      {auth.status === "signed-in" && auth.user && <SignedIn user={auth.user} />}
      {auth.status === "signed-out" && <SignedOut />}
    </main>
  );
}
