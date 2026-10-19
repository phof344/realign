import { Component, type ErrorInfo, type ReactNode } from "react";
import { reportError } from "@/diagnostics/crash-reporting";

interface Props {
  /** What to show instead of the broken part; gets a retry callback. */
  fallback: (retry: () => void) => ReactNode;
  children: ReactNode;
}

/**
 * Keeps one broken screen from taking down the app (Phase 25). The error goes to the log
 * file and, if the user opted in, to crash reports.
 */
export default class ErrorBoundary extends Component<Props, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error("Screen crashed:", error, info.componentStack ?? "");
    reportError(error, { componentStack: info.componentStack });
  }

  override render(): ReactNode {
    return this.state.failed
      ? this.props.fallback(() => this.setState({ failed: false }))
      : this.props.children;
  }
}
