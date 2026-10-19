import { useEffect } from "react";
import { Link } from "react-router";
import { ACHIEVEMENTS } from "@realign/posture-core";
import { dismissToast, useProgress } from "@/achievements/progress";

const SHOW_MS = 6000;

/**
 * A small corner note when a badge unlocks while the window is open. Never takes focus,
 * never blocks anything, and fades on its own (Phase 23: "subtle, never interrupt").
 */
export default function AchievementToast() {
  const { toasts } = useProgress();
  const code = toasts[0];
  const a = ACHIEVEMENTS.find((x) => x.code === code);

  useEffect(() => {
    if (!code) return;
    const t = setTimeout(() => dismissToast(code), SHOW_MS);
    return () => clearTimeout(t);
  }, [code]);

  if (!code || !a) return null;
  return (
    <div
      className="fixed right-4 bottom-4 z-40 flex max-w-xs animate-in items-center gap-3 rounded-xl border bg-card px-4 py-3 text-card-foreground shadow-lg fade-in slide-in-from-bottom-2"
      role="status"
      aria-live="polite"
    >
      <span className="text-2xl" aria-hidden="true">
        {a.emoji}
      </span>
      <div className="min-w-0">
        <p className="text-xs font-semibold text-muted-foreground">Badge unlocked</p>
        <Link to="/achievements" className="font-semibold hover:underline">
          {a.title}
        </Link>
      </div>
      <button
        className="ml-1 rounded px-1 text-lg leading-none text-muted-foreground hover:text-foreground"
        aria-label="Close"
        onClick={() => dismissToast(code)}
      >
        ×
      </button>
    </div>
  );
}
