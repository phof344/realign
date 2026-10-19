// Overlay window script: fades the edge glow in and out when Rust says so (src-tauri/src/overlay.rs).
import { listen } from "@tauri-apps/api/event";
import { installLogging } from "@/diagnostics/logging";

installLogging("overlay");

const glow = document.getElementById("glow") as HTMLDivElement;

void listen<{ on: boolean; alpha: number }>("overlay-glow", ({ payload }) => {
  if (payload.on) {
    glow.style.setProperty("--alpha", String(payload.alpha));
    glow.classList.remove("off");
    // Start from transparent so the fade-in runs, then hand over to the breathing animation.
    glow.style.opacity = "0";
    requestAnimationFrame(() => {
      glow.style.opacity = "1";
      setTimeout(() => {
        glow.style.opacity = "";
        glow.classList.add("on");
      }, 600);
    });
  } else {
    glow.classList.remove("on");
    glow.classList.add("off");
    glow.style.opacity = "0";
  }
});
