import { useState } from "react";
import { revealItemInDir } from "@tauri-apps/plugin-opener";
import type { WeeklySummary } from "@realign/posture-core";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  copySummaryPng,
  renderSummaryPng,
  saveSummaryPng,
  weekLabel,
} from "@/achievements/summary-image";

function hm(min: number): string {
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  return h ? `${h} h ${m} min` : `${m} min`;
}

function Fig({ value, label }: { value: string; label: string }) {
  return (
    <div className="grid gap-0.5 rounded-lg bg-muted px-3 py-2">
      <span className="text-lg font-bold tabular-nums">{value}</span>
      <span className="text-xs text-muted-foreground">{label}</span>
    </div>
  );
}

/** A week at a glance, with "Copy image" and "Save image" for sharing (Phase 23). */
export default function WeeklySummaryCard({
  summary: s,
  streak,
  title = "Your week",
  onClose,
}: {
  summary: WeeklySummary;
  streak: number;
  title?: string;
  onClose?: () => void;
}) {
  const [status, setStatus] = useState<string | null>(null);
  const [savedPath, setSavedPath] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const run = async (what: "copy" | "save") => {
    setBusy(true);
    setStatus(null);
    setSavedPath(null);
    try {
      const png = await renderSummaryPng(s, streak);
      if (what === "copy") {
        await copySummaryPng(png);
        setStatus("Copied — paste it into a story or chat.");
      } else {
        const path = await saveSummaryPng(png, s.weekStart);
        setSavedPath(path);
        setStatus("Saved to Pictures › Re-Align.");
      }
    } catch (e) {
      console.error("Weekly image export failed", e);
      setStatus("Couldn't make the image. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const pct = s.goodShare === null ? "—" : `${Math.round(s.goodShare * 100)}%`;
  const change =
    s.changePts === null || s.changePts === 0
      ? null
      : `${s.changePts > 0 ? "▲" : "▼"} ${Math.abs(s.changePts)} pts vs the week before`;

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-3">
        <div>
          <CardTitle className="text-base">{title}</CardTitle>
          <p className="text-xs text-muted-foreground">{weekLabel(s)}</p>
        </div>
        {onClose && (
          <button
            className="-mt-1 rounded px-1.5 text-lg leading-none text-muted-foreground hover:text-foreground"
            aria-label="Close the weekly summary"
            onClick={onClose}
          >
            ×
          </button>
        )}
      </CardHeader>
      <CardContent className="grid gap-4">
        {s.daysMonitored === 0 ? (
          <p className="text-sm text-muted-foreground">
            Not enough study time that week for a summary. It fills in after 30 minutes on a day.
          </p>
        ) : (
          <>
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <span className="text-4xl font-extrabold tabular-nums">{pct}</span>
              <span className="text-sm text-muted-foreground">good posture</span>
              {change && (
                <span
                  className={
                    s.changePts! > 0
                      ? "text-sm font-semibold text-good"
                      : "text-sm text-muted-foreground"
                  }
                >
                  {change}
                </span>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              <Fig value={`${s.goalDays} of ${s.daysMonitored}`} label="days on goal" />
              <Fig value={hm(s.judgedMinutes)} label="monitored" />
              <Fig
                value={s.avgScore === null ? "—" : String(Math.round(s.avgScore))}
                label="average score"
              />
              <Fig value={String(s.breaksDone)} label="breaks taken" />
              <Fig value={String(s.eyeRestsDone)} label="eye rests" />
              <Fig value={String(s.waterGoalDays)} label="water-goal days" />
            </div>
            {s.bestDay && (
              <p className="text-sm text-muted-foreground">
                Best day:{" "}
                <span className="font-semibold text-foreground">
                  {new Date(`${s.bestDay.day}T00:00:00`).toLocaleDateString([], {
                    weekday: "long",
                  })}
                </span>{" "}
                ({Math.round(s.bestDay.share * 100)}% good)
              </p>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" disabled={busy} onClick={() => void run("copy")}>
                Copy image
              </Button>
              <Button size="sm" variant="outline" disabled={busy} onClick={() => void run("save")}>
                Save image
              </Button>
              {savedPath && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    void revealItemInDir(savedPath).catch((e: unknown) =>
                      console.error("Opening the folder failed", e),
                    )
                  }
                >
                  Show in folder
                </Button>
              )}
              <span className="text-xs text-muted-foreground" role="status">
                {status}
              </span>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
