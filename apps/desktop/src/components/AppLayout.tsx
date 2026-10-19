import { useEffect } from "react";
import { listen } from "@tauri-apps/api/event";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router";
import AchievementToast from "@/components/AchievementToast";
import ErrorBoundary from "@/components/ErrorBoundary";
import PageError from "@/components/PageError";
import TipsTour from "@/components/TipsTour";
import UpdateBanner from "@/components/UpdateBanner";
import { useProgress } from "@/achievements/progress";
import { useAlphaSurveys } from "@/alpha/surveys";
import { Button } from "@/components/ui/button";
import { usePostureMonitor } from "@/posture/posture-monitor";
import { useRecalibrateHint } from "@/posture/use-recalibrate-hint";
import { statusFor, type TrayState } from "@/store/app-controller";
import { useAppStore } from "@/store/app-store";
import { cn } from "@/lib/utils";

const MAIN_NAV = [
  { to: "/today", label: "Today" },
  { to: "/history", label: "History" },
  { to: "/achievements", label: "Achievements" },
  { to: "/reminders", label: "Reminders" },
  { to: "/stretches", label: "Stretches" },
  { to: "/settings", label: "Settings" },
  { to: "/account", label: "Account" },
];
const TOOLS_NAV = [
  { to: "/calibrations", label: "Calibrations" },
  { to: "/debug", label: "Debug" },
  { to: "/feedback", label: "Send feedback" },
];

const DOT: Record<TrayState, string> = {
  good: "bg-good",
  drifting: "bg-drifting",
  poor: "bg-poor",
  paused: "bg-muted-foreground",
};

function NavItem({ to, label, count }: { to: string; label: string; count?: number }) {
  return (
    <NavLink
      to={to}
      className={({ isActive }) =>
        cn(
          "flex items-center justify-between rounded-lg px-3 py-2 text-sm font-medium",
          isActive
            ? "bg-card font-bold text-foreground shadow-sm"
            : "text-muted-foreground hover:text-foreground",
        )
      }
    >
      {label}
      {!!count && (
        <span
          className="rounded-full bg-primary px-1.5 text-[11px] font-bold text-primary-foreground"
          aria-label={`${count} new`}
        >
          {count}
        </span>
      )}
    </NavLink>
  );
}

/** Live status under the nav: the same line the tray shows. */
function StatusLine() {
  const monitor = usePostureMonitor();
  const app = useAppStore();
  const { state, label } = statusFor(monitor, app);
  return (
    <p
      className="flex items-center gap-2 px-3 text-xs text-muted-foreground"
      data-testid="status-line"
    >
      <span className={cn("size-2 shrink-0 rounded-full", DOT[state])} />
      <span className="truncate">{label}</span>
    </p>
  );
}

/** Own component so the 5×/s metrics behind the hint only re-render this banner. */
function RecalibrateBanner() {
  const hint = useRecalibrateHint();
  const navigate = useNavigate();
  if (!hint) return null;
  return (
    <div
      className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-secondary px-4 py-3 text-sm text-secondary-foreground"
      role="status"
    >
      <span>{hint.message}</span>
      <Button size="sm" onClick={() => navigate("/calibrations?new=1")}>
        {hint.reason === "none" ? "Calibrate" : "Recalibrate"}
      </Button>
    </div>
  );
}

/** Sidebar + content shell (wireframes: docs/design/wireframes.html). */
export default function AppLayout() {
  const navigate = useNavigate();
  const breakRequestedAt = useAppStore((s) => s.breakRequestedAt);
  const trayIdle = useAppStore((s) => s.trayIdle);
  const { pathname } = useLocation();
  // Keep a half-done calibration on screen; anything else can unmount while in the tray.
  const unmountPage = trayIdle && !pathname.startsWith("/calibrations");
  const { unlocked, seen } = useProgress();
  const newBadges = [...unlocked.keys()].filter((c) => !seen.has(c)).length;
  const alpha = useAlphaSurveys().enabled;

  // Rust asks for a page (e.g. the reminder card's "Start stretch").
  useEffect(() => {
    const off = listen<string>("navigate", ({ payload }) => navigate(payload));
    return () => void off.then((f) => f());
  }, [navigate]);

  // "Start break" in the tray opens the stretches page.
  useEffect(() => {
    if (breakRequestedAt) navigate("/stretches");
  }, [breakRequestedAt, navigate]);

  return (
    <div className="grid min-h-screen grid-cols-[13rem_minmax(0,1fr)]">
      <aside className="flex flex-col gap-1 bg-muted p-3">
        <p className="px-3 pt-1 pb-3 text-lg font-extrabold tracking-tight">
          Re<span className="text-primary">:</span>Align
        </p>
        {MAIN_NAV.map((n) => (
          <NavItem key={n.to} {...n} count={n.to === "/achievements" ? newBadges : 0} />
        ))}
        <p className="mt-4 px-3 pb-1 text-[11px] font-bold tracking-widest text-muted-foreground uppercase">
          Tools
        </p>
        {TOOLS_NAV.map((n) => (
          <NavItem key={n.to} {...n} />
        ))}
        {alpha && <NavItem to="/survey" label="Alpha survey" />}
        <div className="mt-auto pt-4">
          <StatusLine />
        </div>
      </aside>
      <div className="grid content-start gap-0">
        <div className="px-6 pt-4 empty:hidden">
          <UpdateBanner />
          <RecalibrateBanner />
        </div>
        {unmountPage ? null : (
          // Keyed by page: moving to another page clears a crashed one.
          <ErrorBoundary key={pathname} fallback={(retry) => <PageError retry={retry} />}>
            <Outlet />
          </ErrorBoundary>
        )}
        <TipsTour />
        <AchievementToast />
      </div>
    </div>
  );
}
