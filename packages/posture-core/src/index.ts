export { distance, lineTiltDeg, midpoint } from "./geometry";
export {
  LandmarkSmoother,
  LM,
  SKELETON,
  DEFAULT_SMOOTHER,
  type SmootherOptions,
} from "./landmarks";
export { OneEuroFilter, DEFAULT_ONE_EURO, type OneEuroOptions } from "./one-euro";
export { computeFrameMetrics, leanInRatio, NO_METRICS, type FrameMetrics } from "./metrics";
export { MetricsWindow, type WindowedMetrics } from "./metrics-window";
export {
  baselineLooksOff,
  checkFraming,
  DEFAULT_HOLD,
  framingReady,
  HoldRecorder,
  relativeToBaseline,
  type FramingCheck,
  type FramingCheckId,
  type HoldStatus,
  type RelativeMetrics,
} from "./calibration";
export {
  DEFAULT_LIMITS,
  deviations,
  ISSUE_INFO,
  ISSUE_WEIGHT,
  ISSUES,
  limitsFor,
  SENSITIVITY_SCALE,
  type Issue,
  type Limit,
  type Limits,
  type Sensitivity,
} from "./thresholds";
export {
  DEFAULT_CLASSIFIER,
  PostureClassifier,
  type ClassifierEvent,
  type ClassifierOptions,
  type ClassifierSnapshot,
  type Level,
} from "./classifier";
export {
  DEFAULT_PRESENCE,
  PresenceTracker,
  type PresenceEvent,
  type PresenceOptions,
  type PresenceSnapshot,
} from "./presence";
export { MinuteAggregator, type MinuteRecord } from "./minutes";
export {
  DEFAULT_SESSION,
  SessionTracker,
  type SessionEvent,
  type SessionInput,
  type SessionOptions,
  type SessionStats,
} from "./sessions";
export {
  DEFAULT_NUDGE_SETTINGS,
  DEFAULT_NUDGE_TIMING,
  GLOW_ALPHA,
  inQuietHours,
  NudgeLadder,
  type FocusState,
  type GlowIntensity,
  type NudgeAction,
  type NudgeContext,
  type NudgeSettings,
  type NudgeTiming,
} from "./nudges";
export {
  BREAK_PRESETS,
  DEFAULT_REMINDER_SETTINGS,
  ReminderScheduler,
  type ReminderAction,
  type ReminderContext,
  type ReminderKind,
  type ReminderResponse,
  type ReminderSettings,
} from "./reminders";
export {
  EMPTY_FEEDBACK,
  HIDE_FOR,
  recommend,
  type Feedback,
  type FeedbackState,
  type InsightFacts,
  type Recommendation,
} from "./recommendations";
export {
  ACHIEVEMENTS,
  addDays,
  computeStreak,
  dayCounts,
  dayMet,
  DEFAULT_STREAK_GOAL,
  earnedAchievements,
  MIN_STREAK_MINUTES,
  mondayOf,
  weeklySummary,
  weekShare,
  type Achievement,
  type AchievementFacts,
  type DayFacts,
  type StreakGoal,
  type StreakInfo,
  type WeeklySummary,
} from "./achievements";
export {
  DEFAULT_STABILITY,
  StabilityTracker,
  type StabilityInput,
  type StabilityOptions,
} from "./stability";
