import { StrictMode } from "react";
import { invoke } from "@tauri-apps/api/core";
import { createRoot } from "react-dom/client";
import App from "./App";
import Splash from "./components/Splash";
import { initDatabase } from "./db/init";
import "./index.css";

const root = createRoot(document.getElementById("root") as HTMLElement);

root.render(<Splash>Loading…</Splash>);

// Load saved data before the first real render, so no screen sees half-loaded state.
initDatabase().then(
  () => {
    root.render(
      <StrictMode>
        <App />
      </StrictMode>,
    );
    // Startup timing (Phase 24): Rust records when the UI was ready; shown in Settings › About.
    requestAnimationFrame(() => void invoke("mark_ui_ready").catch(() => {}));
  },
  (e: unknown) => {
    console.error("Opening the database failed", e);
    root.render(
      <Splash>
        Re:Align couldn't open its data file. Restart the app; if it keeps happening, reinstall it
        (your backups are kept next to the data file).
      </Splash>,
    );
  },
);
