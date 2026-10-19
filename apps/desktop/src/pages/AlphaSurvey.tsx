import { useState } from "react";
import { revealItemInDir } from "@tauri-apps/plugin-opener";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  AGREE_LABELS,
  complete,
  DISRUPTION_LABELS,
  EMPTY_SURVEY,
  finalSurveyReport,
  PAIN_LABELS,
  saveFinalSurvey,
  SUS_ITEMS,
  susScore,
  type FinalSurvey,
} from "@/alpha/final-survey";
import { feedbackOnline, saveReport, sendFeedback } from "@/diagnostics/feedback";
import { cn } from "@/lib/utils";

function Scale({
  name,
  labels,
  value,
  onChange,
}: {
  name: string;
  labels: readonly string[];
  value: number | null;
  onChange: (v: number) => void;
}) {
  return (
    <div className="grid grid-cols-5 gap-1" role="radiogroup" aria-label={name}>
      {labels.map((label, i) => (
        <button
          key={label}
          role="radio"
          aria-checked={value === i + 1}
          className={cn(
            "rounded-md border px-1 py-1.5 text-[11px] leading-tight font-medium",
            value === i + 1 ? "border-primary bg-accent text-accent-foreground" : "bg-card",
          )}
          onClick={() => onChange(i + 1)}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

type Status =
  | { kind: "idle" }
  | { kind: "busy" }
  | { kind: "sent" }
  | { kind: "saved"; path: string }
  | { kind: "error"; message: string };

/** End-of-alpha questionnaire (Phase 27): SUS, focus disruption, discomfort change. */
export default function AlphaSurvey() {
  const [s, setS] = useState<FinalSurvey>(EMPTY_SURVEY);
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const ready = complete(s) && status.kind !== "busy";

  const setSus = (i: number, v: number) =>
    setS({ ...s, sus: s.sus.map((x, j) => (j === i ? v : x)) });

  const submit = async (how: "send" | "save") => {
    setStatus({ kind: "busy" });
    try {
      await saveFinalSurvey(s);
      const report = await finalSurveyReport(s);
      if (how === "send") {
        await sendFeedback({ kind: "survey", message: report, email, includeLogs: false });
        setStatus({ kind: "sent" });
      } else {
        setStatus({ kind: "saved", path: await saveReport(report) });
      }
    } catch (e) {
      setStatus({ kind: "error", message: e instanceof Error ? e.message : String(e) });
    }
  };

  const score = susScore(s.sus);

  return (
    <main className="mx-auto grid max-w-2xl gap-4 p-6">
      <div>
        <h1 className="text-2xl font-bold">Alpha survey</h1>
        <p className="text-sm text-muted-foreground">
          About 3 minutes. Answer for the whole time you've used Re:Align, not just today. Thank you
          for testing!
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Using Re:Align</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4">
          {SUS_ITEMS.map((q, i) => (
            <div key={q} className="grid gap-1.5">
              <p className="text-sm">
                {i + 1}. {q}
              </p>
              <Scale
                name={q}
                labels={AGREE_LABELS}
                value={s.sus[i] ?? null}
                onChange={(v) => setSus(i, v)}
              />
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Focus and comfort</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4">
          <div className="grid gap-1.5">
            <p className="text-sm">How much did the nudges disrupt your focus?</p>
            <Scale
              name="Disruption"
              labels={DISRUPTION_LABELS}
              value={s.disruption}
              onChange={(disruption) => setS({ ...s, disruption })}
            />
          </div>
          <div className="grid gap-1.5">
            <p className="text-sm">Since you started, your neck, back or shoulder discomfort is…</p>
            <Scale
              name="Discomfort change"
              labels={PAIN_LABELS}
              value={s.pain}
              onChange={(pain) => setS({ ...s, pain })}
            />
          </div>
          <label className="grid gap-1.5 text-sm" htmlFor="survey-fix">
            What should we fix first?
            <textarea
              id="survey-fix"
              className="min-h-20 rounded-md border bg-card p-3 text-sm"
              value={s.fixFirst}
              onChange={(e) => setS({ ...s, fixFirst: e.target.value })}
            />
          </label>
          <label className="grid gap-1.5 text-sm" htmlFor="survey-keep">
            What should we definitely keep?
            <textarea
              id="survey-keep"
              className="min-h-20 rounded-md border bg-card p-3 text-sm"
              value={s.keep}
              onChange={(e) => setS({ ...s, keep: e.target.value })}
            />
          </label>
          {feedbackOnline && (
            <label className="grid gap-1.5 text-sm" htmlFor="survey-email">
              Email (optional, so we can follow up)
              <input
                id="survey-email"
                type="email"
                className="h-9 rounded-md border bg-card px-3 text-sm"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>
          )}
        </CardContent>
      </Card>

      <div className="flex flex-wrap items-center gap-2">
        {feedbackOnline && (
          <Button disabled={!ready} onClick={() => void submit("send")}>
            Send answers
          </Button>
        )}
        <Button
          variant={feedbackOnline ? "outline" : "default"}
          disabled={!ready}
          onClick={() => void submit("save")}
        >
          Save as a file
        </Button>
        <span className="text-xs text-muted-foreground" role="status">
          {!complete(s) && "Answer every scale question to finish."}
          {status.kind === "busy" && "Working…"}
          {status.kind === "sent" && `Sent. Thank you! (Usability score ${score})`}
          {status.kind === "saved" && "Saved to Documents › Re-Align. Send it to the team."}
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
    </main>
  );
}
