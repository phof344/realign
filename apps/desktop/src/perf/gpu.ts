import { invoke } from "@tauri-apps/api/core";

/** Which GPU WebView2 runs on; read by Rust once per launch (src-tauri/src/gpu.rs). */
export type GpuPreference = "auto" | "power-saving" | "default";

export interface GpuInfo {
  preference: GpuPreference;
  /** Whether this launch is on the integrated (low-power) GPU. */
  lowPowerInUse: boolean;
}

export const GPU_LABELS: Record<GpuPreference, string> = {
  auto: "Auto (integrated on battery)",
  "power-saving": "Always integrated",
  default: "Windows' choice",
};

export const getGpuInfo = () => invoke<GpuInfo>("gpu_info");

export const setGpuPreference = (preference: GpuPreference) =>
  invoke("set_gpu_preference", { preference });
