import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { useAppStore } from "@/store/app-store";

interface Tip {
  title: string;
  body: string;
  /** Element to outline while this tip shows, if any. */
  target?: string;
}

const TIPS: Tip[] = [
  {
    title: "Your status lives here",
    body: "This line, and the colour of the tray icon, show how your posture is doing.",
    target: '[data-testid="status-line"]',
  },
  {
    title: "Close me any time",
    body: "Closing the window keeps Re:Align running in the tray. Use the tray's Quit to stop it.",
  },
  {
    title: "Water in one keypress",
    body: "Press Ctrl+Alt+W anywhere to log a glass of water.",
  },
  {
    title: "Make it yours",
    body: "Sensitivity, nudges, reminders and quiet hours are all in Settings.",
    target: 'a[href="#/settings"]',
  },
];

/** First-day tips (Phase 19): a small card bottom-right, shown once after setup. */
export default function TipsTour() {
  const tipsDone = useAppStore((s) => s.tipsDone);
  const setTipsDone = useAppStore((s) => s.setTipsDone);
  const [index, setIndex] = useState(0);
  const tip = TIPS[index];

  // Outline the element the tip is about.
  useEffect(() => {
    if (tipsDone || !tip?.target) return;
    const el = document.querySelector<HTMLElement>(tip.target);
    if (!el) return;
    el.classList.add("ring-2", "ring-primary", "ring-offset-2", "rounded-md");
    return () => el.classList.remove("ring-2", "ring-primary", "ring-offset-2", "rounded-md");
  }, [tip, tipsDone]);

  if (tipsDone || !tip) return null;
  const last = index === TIPS.length - 1;

  return (
    <div
      className="fixed right-4 bottom-4 z-50 grid w-80 gap-2 rounded-xl border bg-card p-4 text-card-foreground shadow-lg"
      role="dialog"
      aria-label="Getting started tips"
    >
      <p className="text-xs font-semibold text-muted-foreground tabular-nums">
        Tip {index + 1} of {TIPS.length}
      </p>
      <p className="font-bold">{tip.title}</p>
      <p className="text-sm text-muted-foreground">{tip.body}</p>
      <div className="flex justify-end gap-2 pt-1">
        <Button size="sm" variant="ghost" onClick={() => setTipsDone(true)}>
          Skip tips
        </Button>
        <Button size="sm" onClick={() => (last ? setTipsDone(true) : setIndex(index + 1))}>
          {last ? "Got it" : "Next"}
        </Button>
      </div>
    </div>
  );
}
