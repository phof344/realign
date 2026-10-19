import { useEffect } from "react";
import { emit } from "@tauri-apps/api/event";
import { Button } from "@/components/ui/button";
import type { SurveyAnswerPayload, SurveyChoice, SurveyPayload } from "./protocol";

function answer(choice: SurveyChoice): void {
  void emit("survey-answer", { answer: choice } satisfies SurveyAnswerPayload);
}

const CHOICES: [SurveyChoice, string][] = [
  ["fine", "😌 Fine"],
  ["a-bit", "😐 A bit"],
  ["very", "😣 Very"],
];

/** One-tap question after a nudge; closes on its own if ignored. */
export default function SurveyCard({ payload }: { payload: SurveyPayload }) {
  useEffect(() => {
    const t = setTimeout(() => answer("skipped"), payload.timeoutS * 1000);
    return () => clearTimeout(t);
  }, [payload]);

  return (
    <div className="m-2 grid gap-3 rounded-xl border bg-card p-4 text-card-foreground shadow-lg">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-muted-foreground">Alpha question</p>
          <p className="font-bold">{payload.title}</p>
        </div>
        <button
          className="-mt-1 rounded px-1.5 text-lg leading-none text-muted-foreground hover:text-foreground"
          aria-label="Skip"
          onClick={() => answer("skipped")}
        >
          ×
        </button>
      </div>
      <div className="flex gap-2">
        {CHOICES.map(([c, label]) => (
          <Button key={c} size="sm" variant="outline" className="flex-1" onClick={() => answer(c)}>
            {label}
          </Button>
        ))}
      </div>
    </div>
  );
}
