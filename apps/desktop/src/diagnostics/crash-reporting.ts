import * as Sentry from "@sentry/browser";
import { getVersion } from "@tauri-apps/api/app";
import { invoke } from "@tauri-apps/api/core";
import { homeDir } from "@tauri-apps/api/path";
import { useAppStore } from "@/store/app-store";
import { scrubDeep, scrubText, setScrubIdentity } from "./scrub";

/**
 * Sentry project DSN, set at build time (`VITE_SENTRY_DSN` in `apps/desktop/.env.local` or CI).
 * Without it, crash reporting and online feedback are simply unavailable.
 */
export const SENTRY_DSN: string | undefined = import.meta.env.VITE_SENTRY_DSN || undefined;
export const crashReportingAvailable = Boolean(SENTRY_DSN);

let release: string | undefined;
let active = false;

/** Release name and the user name to scrub; needed before anything is sent. */
export async function identity(): Promise<void> {
  release ??= `realign@${await getVersion().catch(() => "0.0.0")}`;
  await homeDir().then(setScrubIdentity, () => {});
}

export function sentryOptions(): Sentry.BrowserOptions {
  return {
    dsn: SENTRY_DSN,
    release,
    environment: import.meta.env.MODE,
    // Collect no user info, cookies, headers, query strings or bodies.
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
    },
    // Personal details are removed from everything sent; no user is attached.
    beforeSend: (event) => scrubDeep({ ...event, user: undefined }),
    beforeBreadcrumb: (b) => (b.message ? { ...b, message: scrubText(b.message) } : b),
  };
}

async function setEnabled(on: boolean): Promise<void> {
  if (!SENTRY_DSN || on === active) return;
  active = on;
  if (on) {
    await identity();
    Sentry.init(sentryOptions());
    await reportPreviousCrash();
  } else {
    await Sentry.close(2000);
  }
}

/** A Rust panic from the last run (written by the panic hook), reported once if opted in. */
async function reportPreviousCrash(): Promise<void> {
  const crash = await invoke<{
    message: string;
    location: string | null;
    version: string;
  } | null>("take_crash_report").catch(() => null);
  if (!crash) return;
  console.error("Re:Align crashed last time:", crash.message, crash.location ?? "");
  if (active) {
    Sentry.captureMessage(`Rust panic: ${crash.message}`, {
      level: "fatal",
      tags: { origin: "rust" },
      extra: { location: crash.location, version: crash.version },
    });
  }
}

/** Report a caught error (error boundary) when the user opted in. */
export function reportError(error: unknown, context?: Record<string, unknown>): void {
  if (active) Sentry.captureException(error, context ? { extra: context } : undefined);
}

let started = false;

/** Follow the "Send crash reports" setting for the app's lifetime (main window only). */
export function startCrashReporting(): void {
  if (started) return;
  started = true;
  const sync = () => void setEnabled(useAppStore.getState().privacy.crashReports);
  useAppStore.subscribe((s, prev) => {
    if (s.privacy.crashReports !== prev.privacy.crashReports) sync();
  });
  sync();
  // Not opted in: still clear (and log) a pending crash so it isn't sent later by surprise.
  if (!useAppStore.getState().privacy.crashReports) void reportPreviousCrash();
}
