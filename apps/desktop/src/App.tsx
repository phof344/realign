import { lazy, Suspense, useEffect } from "react";
import { HashRouter, Navigate, Route, Routes, useLocation } from "react-router";
import AppLayout from "@/components/AppLayout";
import { useCalibrations } from "@/posture/calibration-store";
import { startAppController } from "@/store/app-controller";
import { useAppStore } from "@/store/app-store";
import Calibrations from "@/pages/Calibrations";
import ComingSoon from "@/pages/ComingSoon";
import Reminders from "@/pages/Reminders";
import Settings from "@/pages/Settings";
import Today from "@/pages/Today";

// Pages opened now and then load on first visit, so they cost no memory until used (Phase 24).
const AlphaSurvey = lazy(() => import("@/pages/AlphaSurvey"));
const Achievements = lazy(() => import("@/pages/Achievements"));
const CameraDebug = lazy(() => import("@/pages/CameraDebug"));
const Feedback = lazy(() => import("@/pages/Feedback"));
const History = lazy(() => import("@/pages/History"));
const Onboarding = lazy(() => import("@/pages/Onboarding"));
const Stretches = lazy(() => import("@/pages/Stretches"));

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

/** Start page: setup on first run, then Today (or Calibrations if setup was skipped). */
function Home() {
  const { active } = useCalibrations();
  const onboarded = useAppStore((s) => s.onboarding.done);
  if (!onboarded) return <Navigate to="/welcome" replace />;
  return <Navigate to={active ? "/today" : "/calibrations"} replace />;
}

export default function App() {
  // Monitoring, tray, pausing and theme run for the app's whole lifetime.
  useEffect(() => startAppController(), []);

  return (
    <HashRouter>
      <Suspense fallback={null}>
        <Routes>
          <Route path="welcome" element={<Onboarding />} />
          <Route element={<AppLayout />}>
            <Route index element={<Home />} />
            <Route path="today" element={<Today />} />
            <Route path="history" element={<History />} />
            <Route path="achievements" element={<Achievements />} />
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
            <Route path="feedback" element={<Feedback />} />
            <Route path="survey" element={<AlphaSurvey />} />
            <Route path="*" element={<Home />} />
          </Route>
        </Routes>
      </Suspense>
    </HashRouter>
  );
}
