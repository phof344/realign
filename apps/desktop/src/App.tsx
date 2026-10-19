import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { useCalibrations } from "@/posture/calibration-store";
import { postureMonitor } from "@/posture/posture-monitor";
import { useRecalibrateHint } from "@/posture/use-recalibrate-hint";
import { cn } from "@/lib/utils";
import CameraDebug from "@/pages/CameraDebug";
import Calibrations from "@/pages/Calibrations";

type Tab = "calibrations" | "debug";

/** Own component so the 5×/s metrics updates behind the hint only re-render this banner. */
function RecalibrateBanner({ tab, onCalibrate }: { tab: Tab; onCalibrate: () => void }) {
  const hint = useRecalibrateHint();
  if (!hint || (tab === "calibrations" && hint.reason === "none")) return null;
  return (
    <div
      className="mx-6 mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-secondary px-4 py-3 text-sm text-secondary-foreground"
      role="status"
    >
      <span>{hint.message}</span>
      <Button size="sm" onClick={onCalibrate}>
        {hint.reason === "none" ? "Calibrate" : "Recalibrate"}
      </Button>
    </div>
  );
}

/** Temporary shell until real navigation arrives in Phase 12. */
export default function App() {
  const { active } = useCalibrations();

  // The classifier runs app-wide, not just on the debug page.
  useEffect(() => postureMonitor.start(), []);
  const [tab, setTab] = useState<Tab>(active ? "debug" : "calibrations");
  // Bumped to remount the calibrations page straight into the wizard from the banner.
  const [wizardKey, setWizardKey] = useState(0);

  return (
    <div className="min-h-screen">
      <nav className="flex items-center gap-1 border-b px-6 py-2 text-sm">
        <span className="mr-4 font-bold">
          Re<span className="text-primary">:</span>Align
        </span>
        {(["calibrations", "debug"] as const).map((t) => (
          <button
            key={t}
            className={cn(
              "rounded-md px-3 py-1.5 font-medium capitalize",
              tab === t ? "bg-secondary text-secondary-foreground" : "text-muted-foreground",
            )}
            onClick={() => setTab(t)}
          >
            {t}
          </button>
        ))}
      </nav>

      <RecalibrateBanner
        tab={tab}
        onCalibrate={() => {
          setTab("calibrations");
          setWizardKey((k) => k + 1);
        }}
      />

      {tab === "calibrations" ? (
        <Calibrations key={wizardKey} startWizard={wizardKey > 0} />
      ) : (
        <CameraDebug />
      )}
    </div>
  );
}
