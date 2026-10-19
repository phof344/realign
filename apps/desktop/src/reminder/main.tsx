import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import ReminderCard from "./ReminderCard";
import "../index.css";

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
