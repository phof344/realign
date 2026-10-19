import { useEffect, useState } from "react";
import { useSearchParams } from "react-router";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { reminderManager } from "@/reminders/reminder-manager";
import { ROUTINES, routineSeconds, STRETCHES, type Routine } from "@/stretches/library";
import StretchFigure from "@/stretches/StretchFigure";

function Player({ routine, onExit }: { routine: Routine; onExit: () => void }) {
  const moves = routine.stretchIds.map((id) => STRETCHES[id]!);
  const [index, setIndex] = useState(0);
  const [left, setLeft] = useState(moves[0]!.seconds);
  const [startedAt] = useState(() => Date.now());
  const [finished, setFinished] = useState(false);
  const move = moves[index]!;

  const goTo = (i: number) => {
    if (i >= moves.length) {
      setFinished(true);
      reminderManager.logStretch(startedAt, true);
      return;
    }
    setIndex(i);
    setLeft(moves[i]!.seconds);
  };

  // Count down, then move on by itself.
  useEffect(() => {
    if (finished) return;
    const t = setTimeout(() => {
      if (left > 1) setLeft(left - 1);
      else goTo(index + 1);
    }, 1000);
    return () => clearTimeout(t);
  });

  if (finished) {
    return (
      <Card>
        <CardContent className="grid justify-items-center gap-3 py-8 text-center">
          <p className="text-2xl font-bold">Nice work ✨</p>
          <p className="text-sm text-muted-foreground">
            {routine.name} done. Your back says thanks.
          </p>
          <Button onClick={onExit}>Back to stretches</Button>
        </CardContent>
      </Card>
    );
  }

  const r = 34;
  const c = 2 * Math.PI * r;
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold">{move.name}</h2>
          <p className="text-sm text-muted-foreground">
            Move {index + 1} of {moves.length} · {routine.name} · {move.area}
          </p>
        </div>
        <Button
          variant="outline"
          onClick={() => {
            reminderManager.logStretch(startedAt, false);
            onExit();
          }}
        >
          End
        </Button>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardContent className="grid place-content-center py-6">
            <StretchFigure motion={move.motion} />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="grid content-center justify-items-center gap-4 py-6">
            <div className="relative size-24">
              <svg viewBox="0 0 80 80" className="size-full -rotate-90" aria-hidden="true">
                <circle cx="40" cy="40" r={r} fill="none" stroke="var(--muted)" strokeWidth="7" />
                <circle
                  cx="40"
                  cy="40"
                  r={r}
                  fill="none"
                  stroke="var(--primary)"
                  strokeWidth="7"
                  strokeLinecap="round"
                  strokeDasharray={c}
                  strokeDashoffset={c * (1 - left / move.seconds)}
                  className="transition-[stroke-dashoffset] duration-1000 ease-linear"
                />
              </svg>
              <span className="absolute inset-0 grid place-content-center text-2xl font-bold tabular-nums">
                {left}
              </span>
            </div>
            <ol className="grid list-decimal gap-1 pl-5 text-sm">
              {move.steps.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ol>
            <div className="flex gap-2">
              <Button variant="ghost" disabled={index === 0} onClick={() => goTo(index - 1)}>
                Previous
              </Button>
              <Button onClick={() => goTo(index + 1)}>
                {index + 1 === moves.length ? "Finish" : "Next move"}
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
      <p className="text-xs text-muted-foreground">
        Move gently and stop if anything hurts. Re:Align offers wellness tips, not medical advice.
      </p>
    </div>
  );
}

/** Guided stretch routines (Phase 16). `?start=quick` starts a routine straight away. */
export default function Stretches() {
  const [params, setParams] = useSearchParams();
  const startId = params.get("start");
  const [routine, setRoutine] = useState<Routine | null>(
    () => ROUTINES.find((r) => r.id === startId) ?? null,
  );

  return (
    <main className="mx-auto grid max-w-4xl gap-4 p-6">
      {routine ? (
        <Player
          key={routine.id}
          routine={routine}
          onExit={() => {
            setRoutine(null);
            setParams({});
          }}
        />
      ) : (
        <>
          <div>
            <h1 className="text-2xl font-bold">Stretches</h1>
            <p className="text-sm text-muted-foreground">
              Short routines you can do at your desk. Pick one to start.
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            {ROUTINES.map((r) => (
              <Card key={r.id}>
                <CardContent className="grid gap-2">
                  <p className="font-semibold">{r.name}</p>
                  <p className="text-sm text-muted-foreground">{r.description}</p>
                  <p className="text-xs text-muted-foreground tabular-nums">
                    {r.stretchIds.length} moves · {Math.round((routineSeconds(r) / 60) * 10) / 10}{" "}
                    min
                  </p>
                  <Button size="sm" className="justify-self-start" onClick={() => setRoutine(r)}>
                    Start
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        </>
      )}
    </main>
  );
}
