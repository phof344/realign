import { error as logError, info as logInfo, warn as logWarn } from "@tauri-apps/plugin-log";

type Sink = (message: string) => Promise<void>;

function describe(arg: unknown): string {
  if (arg instanceof Error) return arg.stack ?? `${arg.name}: ${arg.message}`;
  if (typeof arg === "string") return arg;
  try {
    return JSON.stringify(arg);
  } catch {
    return String(arg);
  }
}

let installed = false;

/**
 * Send console warnings and errors, plus uncaught errors, to the rotating log file
 * (src-tauri/src/diagnostics.rs). `source` names the window: main, reminder, overlay.
 */
export function installLogging(source: string): void {
  if (installed) return;
  installed = true;
  const forward =
    (sink: Sink, original: (...a: unknown[]) => void) =>
    (...args: unknown[]) => {
      original(...args);
      sink(`[${source}] ${args.map(describe).join(" ")}`).catch(() => {});
    };
  console.error = forward(logError, console.error.bind(console));
  console.warn = forward(logWarn, console.warn.bind(console));

  window.addEventListener("error", (e) => {
    void logError(`[${source}] uncaught: ${describe(e.error ?? e.message)}`).catch(() => {});
  });
  window.addEventListener("unhandledrejection", (e) => {
    void logError(`[${source}] unhandled rejection: ${describe(e.reason)}`).catch(() => {});
  });
  void logInfo(`[${source}] window started`).catch(() => {});
}
