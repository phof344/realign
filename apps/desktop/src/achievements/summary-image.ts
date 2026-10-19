import { invoke } from "@tauri-apps/api/core";
import type { WeeklySummary } from "@realign/posture-core";

// Always the light brand palette: the image is shared outside the app.
const C = {
  bg: "oklch(0.985 0.004 185)",
  card: "oklch(1 0 0)",
  fg: "oklch(0.22 0.02 210)",
  muted: "oklch(0.52 0.02 210)",
  track: "oklch(0.93 0.01 190)",
  primary: "oklch(0.54 0.1 185)",
  good: "oklch(0.7 0.13 155)",
  amber: "oklch(0.79 0.15 72)",
};
const FONT = '"Plus Jakarta Sans", system-ui, sans-serif';
const W = 1080;
const H = 1350; // 4:5, fits Instagram / TikTok photo posts

export function weekLabel(s: Pick<WeeklySummary, "weekStart" | "weekEnd">): string {
  const f = (d: string) =>
    new Date(`${d}T00:00:00`).toLocaleDateString([], { month: "short", day: "numeric" });
  return `${f(s.weekStart)} – ${f(s.weekEnd)}`;
}

function hours(min: number): string {
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  return h ? `${h}h ${m}m` : `${m}m`;
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
}

/** Draw the shareable weekly card. Nothing about the camera or raw data is in it. */
export async function renderSummaryPng(s: WeeklySummary, streak: number): Promise<Blob> {
  await Promise.all([
    document.fonts.load(`800 64px ${FONT}`),
    document.fonts.load(`600 32px ${FONT}`),
  ]).catch(() => undefined);

  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is not available");

  ctx.fillStyle = C.bg;
  ctx.fillRect(0, 0, W, H);

  // Header: wordmark + week
  ctx.textBaseline = "alphabetic";
  ctx.font = `800 56px ${FONT}`;
  ctx.fillStyle = C.fg;
  ctx.fillText("Re", 80, 140);
  const reW = ctx.measureText("Re").width;
  ctx.fillStyle = C.primary;
  ctx.fillText(":", 80 + reW, 140);
  ctx.fillStyle = C.fg;
  ctx.fillText("Align", 80 + reW + ctx.measureText(":").width, 140);
  ctx.font = `600 34px ${FONT}`;
  ctx.fillStyle = C.muted;
  ctx.fillText(`My week · ${weekLabel(s)}`, 80, 196);

  // Big ring: good posture share
  const share = s.goodShare ?? 0;
  const cx = W / 2;
  const cy = 520;
  const r = 230;
  ctx.lineWidth = 48;
  ctx.lineCap = "round";
  ctx.strokeStyle = C.track;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
  if (share > 0) {
    ctx.strokeStyle = C.good;
    ctx.beginPath();
    ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * share);
    ctx.stroke();
  }
  ctx.textAlign = "center";
  ctx.fillStyle = C.fg;
  ctx.font = `800 150px ${FONT}`;
  ctx.fillText(s.goodShare === null ? "—" : `${Math.round(share * 100)}%`, cx, cy + 40);
  ctx.font = `600 34px ${FONT}`;
  ctx.fillStyle = C.muted;
  ctx.fillText("good posture", cx, cy + 100);
  if (s.changePts !== null && s.changePts !== 0) {
    ctx.fillStyle = s.changePts > 0 ? C.good : C.muted;
    ctx.font = `700 32px ${FONT}`;
    ctx.fillText(
      `${s.changePts > 0 ? "▲" : "▼"} ${Math.abs(s.changePts)} pts vs last week`,
      cx,
      cy + 300,
    );
  }
  ctx.textAlign = "left";

  // Stat tiles
  const tiles: [string, string][] = [
    [streak ? `${streak} 🔥` : "0", "day streak"],
    [`${s.goalDays}/${s.daysMonitored || 0}`, "days on goal"],
    [hours(s.judgedMinutes), "monitored"],
    [String(s.breaksDone), "breaks taken"],
    [String(s.eyeRestsDone), "eye rests"],
    [String(s.waterGoalDays), "water-goal days"],
  ];
  const tileW = (W - 160 - 2 * 24) / 3;
  const tileH = 150;
  tiles.forEach(([value, label], i) => {
    const x = 80 + (i % 3) * (tileW + 24);
    const y = 880 + Math.floor(i / 3) * (tileH + 24);
    ctx.fillStyle = C.card;
    roundRect(ctx, x, y, tileW, tileH, 28);
    ctx.fillStyle = C.fg;
    ctx.font = `800 56px ${FONT}`;
    ctx.fillText(value, x + 32, y + 78);
    ctx.fillStyle = C.muted;
    ctx.font = `600 26px ${FONT}`;
    ctx.fillText(label, x + 32, y + 120);
  });

  // Footer
  ctx.fillStyle = C.amber;
  roundRect(ctx, 80, H - 112, 12, 40, 6);
  ctx.fillStyle = C.muted;
  ctx.font = `600 28px ${FONT}`;
  ctx.fillText("Sitting taller, one study session at a time.", 108, H - 82);

  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Image export failed"))), "image/png"),
  );
}

/** Save to Pictures\Re-Align and return the path. */
export async function saveSummaryPng(blob: Blob, weekStart: string): Promise<string> {
  const bytes = Array.from(new Uint8Array(await blob.arrayBuffer()));
  return invoke<string>("save_image", { fileName: `realign-week-${weekStart}.png`, bytes });
}

export async function copySummaryPng(blob: Blob): Promise<void> {
  await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
}
