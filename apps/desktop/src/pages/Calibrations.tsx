import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useCalibrations } from "@/posture/calibration-store";
import Calibration from "./Calibration";

/** Saved calibrations ("Desk", "Laptop on bed"…): pick the active one, redo, delete, or add. */
export default function Calibrations({ startWizard = false }: { startWizard?: boolean }) {
  const { calibrations, activeId, store } = useCalibrations();
  // undefined = list view; null = new calibration; string = recalibrate that one.
  const [wizard, setWizard] = useState<string | null | undefined>(
    startWizard || calibrations.length === 0 ? null : undefined,
  );

  if (wizard !== undefined) {
    return (
      <Calibration
        key={wizard ?? "new"}
        replaceId={wizard}
        onFinished={() => setWizard(undefined)}
      />
    );
  }

  return (
    <main className="mx-auto grid max-w-3xl gap-4 p-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Calibrations</h1>
          <p className="text-sm text-muted-foreground">
            One per place you study. The active one is what Re:Align compares you with.
          </p>
        </div>
        <Button onClick={() => setWizard(null)}>New calibration</Button>
      </header>

      <div className="grid gap-3">
        {calibrations.map((c) => {
          const active = c.id === activeId;
          return (
            <Card key={c.id} className={active ? "border-primary" : undefined}>
              <CardContent className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold">
                    {c.name}
                    {active && (
                      <span className="ml-2 rounded-full bg-secondary px-2 py-0.5 text-xs font-bold text-secondary-foreground">
                        Active
                      </span>
                    )}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {new Date(c.createdAt).toLocaleString()}
                    {c.slouch ? " · with slouch sample" : ""}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {!active && (
                    <Button size="sm" variant="secondary" onClick={() => store.setActive(c.id)}>
                      Use this one
                    </Button>
                  )}
                  <Button size="sm" variant="outline" onClick={() => setWizard(c.id)}>
                    Recalibrate
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => store.remove(c.id)}>
                    Delete
                  </Button>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </main>
  );
}
