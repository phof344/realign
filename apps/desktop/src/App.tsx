import { useEffect } from "react";
import { HashRouter, Navigate, Route, Routes, useLocation } from "react-router";
import AppLayout from "@/components/AppLayout";
import { useCalibrations } from "@/posture/calibration-store";
import { startAppController } from "@/store/app-controller";
import CameraDebug from "@/pages/CameraDebug";
import Calibrations from "@/pages/Calibrations";
import ComingSoon from "@/pages/ComingSoon";
import Settings from "@/pages/Settings";
import Today from "@/pages/Today";

/** `/calibrations?new=1` opens straight into the wizard (from the recalibrate banner). */
function CalibrationsRoute() {
  const { search, key } = useLocation();
  const startWizard = new URLSearchParams(search).has("new");
  return <Calibrations key={key} startWizard={startWizard} />;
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
          <Route
            path="reminders"
            element={
              <ComingSoon title="Reminders" phase="Phase 16">
                Break, 20-20-20 eye-rest, stretch and water reminders.
              </ComingSoon>
            }
          />
          <Route
            path="stretches"
            element={
              <ComingSoon title="Stretches" phase="Phase 16">
                Short guided stretches for your neck, shoulders, wrists and back.
              </ComingSoon>
            }
          />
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
