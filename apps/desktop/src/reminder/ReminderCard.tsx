import { useEffect, useState } from "react";
import { emit, listen } from "@tauri-apps/api/event";
import { Button } from "@/components/ui/button";
import type {
  CardPayload,
  ReminderActionPayload,
  ReminderPayload,
  SurveyPayload,
} from "./protocol";
import SurveyCard from "./SurveyCard";

function send(action: ReminderActionPayload): void {
  void emit("reminder-action", action);
}

/** Countdown ring for the 20-second eye rest. */
function Countdown({ total, left }: { total: number; left: number }) {
  const r = 22;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative size-14 shrink-0">
      <svg viewBox="0 0 56 56" className="size-full -rotate-90" aria-hidden="true">
        <circle cx="28" cy="28" r={r} fill="none" stroke="var(--muted)" strokeWidth="5" />
        <circle
          cx="28"
          cy="28"
          r={r}
          fill="none"
          stroke="var(--primary)"
          strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - left / total)}
          className="transition-[stroke-dashoffset] duration-1000 ease-linear"
        />
      </svg>
      <span className="absolute inset-0 grid place-content-center text-sm font-bold tabular-nums">
        {left}
      </span>
    </div>
  );
}

/** The small top-right reminder card (break / 20-20-20). Never takes keyboard focus. */
export default function ReminderCard() {
  const [payload, setPayload] = useState<ReminderPayload | null>(null);
  const [survey, setSurvey] = useState<SurveyPayload | null>(null);
  const [left, setLeft] = useState(0);

  useEffect(() => {
    const off = listen<CardPayload>("reminder-show", ({ payload: p }) => {
      if (p.kind === "survey") {
        setPayload(null);
        setSurvey(p);
        return;
      }
      setSurvey(null);
      setPayload(p);
      setLeft(p.countdownS ?? 0);
    });
    return () => void off.then((f) => f());
  }, []);

  // Eye rest counts down on its own and completes at zero.
  useEffect(() => {
    if (!payload?.countdownS) return;
    if (left <= 0) {
      send({ kind: payload.kind, action: "done" });
      return;
    }
    const t = setTimeout(() => setLeft((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [payload, left]);

  if (survey) return <SurveyCard payload={survey} />;
  if (!payload) return null;
  const { kind } = payload;

  return (
    <div className="m-2 grid gap-3 rounded-xl border bg-card p-4 text-card-foreground shadow-lg">
      <div className="flex items-start gap-3">
        {payload.countdownS ? <Countdown total={payload.countdownS} left={left} /> : null}
        <div className="min-w-0">
          <p className="font-bold">{payload.title}</p>
          <p className="text-sm text-muted-foreground">{payload.body}</p>
        </div>
      </div>
      <div className="flex flex-wrap justify-end gap-2">
        <Button size="sm" variant="ghost" onClick={() => send({ kind, action: "dismissed" })}>
          Skip
        </Button>
        <Button size="sm" variant="outline" onClick={() => send({ kind, action: "snoozed" })}>
          {kind === "break" ? "Snooze 10 min" : kind === "water" ? "Snooze 15 min" : "Snooze 5 min"}
        </Button>
        {kind === "water" && payload.waterMl && (
          <Button size="sm" onClick={() => send({ kind, action: "water" })}>
            Log {payload.waterMl} ml
          </Button>
        )}
        {kind === "break" && payload.offerStretch && (
          <Button size="sm" onClick={() => send({ kind, action: "stretch" })}>
            Start stretch
          </Button>
        )}
      </div>
    </div>
  );
}
