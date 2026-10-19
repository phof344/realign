import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { installLogging } from "@/diagnostics/logging";
import ReminderCard from "./ReminderCard";
import "../index.css";

installLogging("reminder");

// The card window doesn't share the main window's theme state; follow the system theme.
const media = window.matchMedia("(prefers-color-scheme: dark)");
const applyTheme = () => document.documentElement.classList.toggle("dark", media.matches);
applyTheme();
media.addEventListener("change", applyTheme);

createRoot(document.getElementById("root") as HTMLElement).render(
  <StrictMode>
    <ReminderCard />
  </StrictMode>,
);
