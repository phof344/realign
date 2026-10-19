import { useState } from "react";
import { lineTiltDeg } from "@realign/posture-core";
import type { PostureState } from "@realign/shared-types";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

// Placeholder shell (Phase 3). Real screens arrive with Phase 4 designs and Phase 12 navigation.
export default function App() {
  const [state, setState] = useState<PostureState>("good");
  const tilt = lineTiltDeg({ x: 0.3, y: 0.52 }, { x: 0.7, y: 0.48 });

  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>Re:Align</CardTitle>
          <CardDescription>Workspace scaffold is wired up.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Shoulder tilt from <code>@realign/posture-core</code>: {tilt.toFixed(1)}°
          </p>
          <p className="text-sm">
            Posture state: <span className="font-medium">{state}</span>
          </p>
          <div className="flex gap-2">
            <Button onClick={() => setState("good")}>Good</Button>
            <Button variant="secondary" onClick={() => setState("drifting")}>
              Drifting
            </Button>
            <Button variant="outline" onClick={() => setState("poor")}>
              Poor
            </Button>
          </div>
        </CardContent>
      </Card>
    </main>
  );
}
