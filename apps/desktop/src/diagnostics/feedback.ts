import * as Sentry from "@sentry/browser";
import { getVersion } from "@tauri-apps/api/app";
import { invoke } from "@tauri-apps/api/core";
import { identity, SENTRY_DSN, sentryOptions } from "./crash-reporting";
import { scrubText } from "./scrub";

export type FeedbackKind = "bug" | "idea" | "other" | "survey";

export interface FeedbackInput {
  kind: FeedbackKind;
  message: string;
  email: string;
  /** Only with the user's explicit OK (checkbox). */
  includeLogs: boolean;
}

export const feedbackOnline = Boolean(SENTRY_DSN);

/** Recent log lines with personal details removed. */
export async function scrubbedLogs(): Promise<string> {
  await identity();
  return scrubText(await invoke<string>("recent_logs").catch(() => ""));
}

/** Plain-text report (for saving or copying when sending isn't available). */
export async function buildReport(f: FeedbackInput): Promise<string> {
  const version = await getVersion().catch(() => "?");
  const lines = [
    `Re:Align ${version} — ${f.kind}`,
    `Windows · ${navigator.userAgent}`,
    "",
    f.message.trim(),
  ];
  if (f.email.trim()) lines.push("", `Reply to: ${f.email.trim()}`);
  if (f.includeLogs) lines.push("", "---- recent logs (scrubbed) ----", await scrubbedLogs());
  return lines.join("\n");
}

/**
 * Send through Sentry's feedback endpoint. Uses its own short-lived client, so it works
 * whether or not crash reports are on (sending feedback is its own explicit choice).
 */
export async function sendFeedback(f: FeedbackInput): Promise<void> {
  if (!SENTRY_DSN) throw new Error("Online feedback isn't set up in this build.");
  await identity();
  const client = new Sentry.BrowserClient({
    ...sentryOptions(),
    // The user typed the message and email to be read: don't scrub them. Logs are scrubbed below.
    beforeSend: undefined,
    transport: Sentry.makeFetchTransport,
    stackParser: Sentry.defaultStackParser,
    integrations: [],
  });
  const scope = new Sentry.Scope();
  scope.setClient(client);
  client.init();
  const attachments = f.includeLogs
    ? [{ filename: "realign-log.txt", data: await scrubbedLogs(), contentType: "text/plain" }]
    : [];
  Sentry.captureFeedback(
    {
      // The message is the user's own words; the email only if they typed one to get a reply.
      message: f.message.trim(),
      email: f.email.trim() || undefined,
      source: "app",
      tags: { kind: f.kind },
    },
    { attachments },
    scope,
  );
  const ok = await client.flush(8000);
  await client.close();
  if (!ok) throw new Error("Couldn't reach the server. Check your connection and try again.");
}

/** Save to Documents\Re-Align; returns the path. */
export function saveReport(text: string): Promise<string> {
  return invoke<string>("save_report", { text });
}
