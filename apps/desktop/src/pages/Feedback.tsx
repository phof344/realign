import { useState } from "react";
import { useSearchParams } from "react-router";
import { revealItemInDir } from "@tauri-apps/plugin-opener";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  buildReport,
  feedbackOnline,
  saveReport,
  scrubbedLogs,
  sendFeedback,
  type FeedbackKind,
} from "@/diagnostics/feedback";
import { cn } from "@/lib/utils";

const KINDS: [FeedbackKind, string][] = [
  ["bug", "Something's broken"],
  ["idea", "An idea"],
  ["other", "Something else"],
];

type Status =
  | { kind: "idle" }
  | { kind: "busy" }
  | { kind: "sent" }
  | { kind: "saved"; path: string }
  | { kind: "error"; message: string };

/** "Send feedback / report a bug" (Phase 25). Logs are attached only if the box is ticked. */
export default function Feedback() {
  const [params] = useSearchParams();
  const [kind, setKind] = useState<FeedbackKind>(() =>
    params.get("kind") === "bug" ? "bug" : "idea",
  );
  const [message, setMessage] = useState("");
  const [email, setEmail] = useState("");
  const [includeLogs, setIncludeLogs] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const [status, setStatus] = useState<Status>({ kind: "idle" });

  const input = { kind, message, email, includeLogs };
  const ready = message.trim().length >= 5 && status.kind !== "busy";

  const send = async () => {
    setStatus({ kind: "busy" });
    try {
      await sendFeedback(input);
      setStatus({ kind: "sent" });
      setMessage("");
    } catch (e) {
      setStatus({ kind: "error", message: e instanceof Error ? e.message : String(e) });
    }
  };

  const save = async () => {
    setStatus({ kind: "busy" });
    try {
      setStatus({ kind: "saved", path: await saveReport(await buildReport(input)) });
    } catch (e) {
      console.error("Saving the report failed", e);
      setStatus({ kind: "error", message: "Couldn't save the report." });
    }
  };

  const togglePreview = async () => {
    setPreview(preview === null ? (await scrubbedLogs()) || "(The log is empty.)" : null);
  };

  return (
    <main className="mx-auto grid max-w-2xl gap-4 p-6">
      <div>
        <h1 className="text-2xl font-bold">Send feedback</h1>
        <p className="text-sm text-muted-foreground">
          Tell us what's broken or what would make Re:Align better. A real person reads every one.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">What's it about?</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4">
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Feedback type">
            {KINDS.map(([k, label]) => (
              <button
                key={k}
                role="radio"
                aria-checked={kind === k}
                className={cn(
                  "rounded-full border px-3 py-1 text-sm font-medium",
                  kind === k ? "border-primary bg-accent text-accent-foreground" : "bg-card",
                )}
                onClick={() => setKind(k)}
              >
                {label}
              </button>
            ))}
          </div>

          <label className="grid gap-1.5 text-sm font-medium" htmlFor="feedback-message">
            {kind === "bug" ? "What happened, and what did you expect?" : "Your message"}
            <textarea
              id="feedback-message"
              className="min-h-32 rounded-md border bg-card p-3 text-sm font-normal"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder={
                kind === "bug"
                  ? "e.g. The glow stayed on after I sat up straight."
                  : "e.g. I'd love a weekly email summary."
              }
            />
          </label>

          <label className="grid gap-1.5 text-sm font-medium" htmlFor="feedback-email">
            Email for a reply (optional)
            <input
              id="feedback-email"
              type="email"
              className="h-9 rounded-md border bg-card px-3 text-sm font-normal"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>

          <div className="grid gap-2 rounded-lg bg-muted p-3">
            <label className="flex items-start gap-2 text-sm" htmlFor="feedback-logs">
              <input
                id="feedback-logs"
                type="checkbox"
                className="mt-0.5 size-4 accent-primary"
                checked={includeLogs}
                onChange={(e) => setIncludeLogs(e.target.checked)}
              />
              <span>
                Attach recent app logs. They help us find bugs. Your name, file paths, emails and
                long numbers are removed first. There's never any camera data in them.
              </span>
            </label>
            <button
              className="w-fit text-xs font-semibold text-primary hover:underline"
              onClick={() => void togglePreview()}
            >
              {preview === null ? "See what would be attached" : "Hide logs"}
            </button>
            {preview !== null && (
              <pre className="max-h-64 overflow-auto rounded bg-card p-2 font-mono text-[11px] whitespace-pre-wrap">
                {preview}
              </pre>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {feedbackOnline && (
              <Button disabled={!ready} onClick={() => void send()}>
                Send
              </Button>
            )}
            <Button
              variant={feedbackOnline ? "outline" : "default"}
              disabled={!ready}
              onClick={() => void save()}
            >
              Save as a file
            </Button>
            <span className="text-xs text-muted-foreground" role="status">
              {status.kind === "busy" && "Working…"}
              {status.kind === "sent" && "Sent. Thank you!"}
              {status.kind === "saved" && "Saved to Documents › Re-Align."}
              {status.kind === "error" && status.message}
            </span>
            {status.kind === "saved" && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => void revealItemInDir(status.path).catch(() => {})}
              >
                Show in folder
              </Button>
            )}
          </div>
          {!feedbackOnline && (
            <p className="text-xs text-muted-foreground">
              Sending from the app isn't set up in this build. Save the report and send it to the
              team by email or chat.
            </p>
          )}
        </CardContent>
      </Card>
    </main>
  );
}
