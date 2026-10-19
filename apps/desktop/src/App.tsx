import { useEffect } from "react";
import { HashRouter, Navigate, Route, Routes, useLocation } from "react-router";
import AppLayout from "@/components/AppLayout";
import { useCalibrations } from "@/posture/calibration-store";
import { startAppController } from "@/store/app-controller";
import CameraDebug from "@/pages/CameraDebug";
import Calibrations from "@/pages/Calibrations";
import ComingSoon from "@/pages/ComingSoon";
import Reminders from "@/pages/Reminders";
import Settings from "@/pages/Settings";
import Stretches from "@/pages/Stretches";
import Today from "@/pages/Today";

/** `/calibrations?new=1` opens straight into the wizard (from the recalibrate banner). */
function CalibrationsRoute() {
  const { search, key } = useLocation();
  const startWizard = new URLSearchParams(search).has("new");
  return <Calibrations key={key} startWizard={startWizard} />;
}

/** Remount on each navigation so `?start=quick` from a break reminder always starts a routine. */
function StretchesRoute() {
  const { key } = useLocation();
  return <Stretches key={key} />;
}

function Home() {
  const { active } = useCalibrations();
  return <Navigate to={active ? "/today" : "/calibrations"} replace />;
}

export default function App() {
  // Monitoring, tray, pausing and theme run for the app's whole lifetime.
  useEffect(() => startAppController(), []);

  return (
    <HashRouter>
      <Routes>
        <Route element={<AppLayout />}>
          <Route index element={<Home />} />
          <Route path="today" element={<Today />} />
          <Route
            path="history"
            element={
              <ComingSoon title="History" phase="Phase 21">
                Day, week and month charts of your posture.
              </ComingSoon>
            }
          />
          <Route path="reminders" element={<Reminders />} />
          <Route path="stretches" element={<StretchesRoute />} />
          <Route path="settings" element={<Settings />} />
          <Route
            path="account"
            element={
              <ComingSoon title="Account" phase="Phase 29">
                Sign in to sync your settings and history across PCs.
              </ComingSoon>
            }
          />
          <Route path="calibrations" element={<CalibrationsRoute />} />
          <Route path="debug" element={<CameraDebug />} />
          <Route path="*" element={<Home />} />
        </Route>
      </Routes>
    </HashRouter>
  );
}
