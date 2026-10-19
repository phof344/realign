import { useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { crashReportingAvailable } from "@/diagnostics/crash-reporting";

function Boom(): never {
  throw new Error("Forced test error from the Debug page");
}

/** Debug page: trigger each kind of failure to check logs and crash reports end to end. */
export default function CrashTestPanel() {
  const [renderBoom, setRenderBoom] = useState(false);
  return (
    <Card>
      <CardHeader>
        <CardTitle>Crash reporting test</CardTitle>
        <CardDescription>
          {crashReportingAvailable
            ? "Turn on Settings › Privacy › Send crash reports first, then check Sentry."
            : "No Sentry DSN in this build: these only reach the log file."}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-wrap gap-2">
        <Button
          variant="outline"
          onClick={() =>
            setTimeout(() => {
              throw new Error("Forced uncaught error from the Debug page");
            })
          }
        >
          Uncaught JS error
        </Button>
        <Button variant="outline" onClick={() => setRenderBoom(true)}>
          Crash this page
        </Button>
        <Button variant="destructive" onClick={() => void invoke("force_panic").catch(() => {})}>
          Rust panic (closes the app)
        </Button>
        {renderBoom && <Boom />}
      </CardContent>
    </Card>
  );
}
