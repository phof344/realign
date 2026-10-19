import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Phone companion PWA (Phase 32). Deployed separately from the desktop app.
export default defineConfig({
  plugins: [react()],
  server: { port: 5174 },
});
