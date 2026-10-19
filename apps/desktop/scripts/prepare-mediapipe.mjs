// Puts the MediaPipe runtime and pose model into public/mediapipe/ so the app works offline.
// Runs before `dev` and `build`. The files are git-ignored: the WASM comes from node_modules,
// the model is downloaded once from a versioned URL and checked against a pinned SHA-256.
import { createHash } from "node:crypto";
import { copyFile, mkdir, readFile, rename, stat, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(root, "public", "mediapipe");
const wasmSrc = join(root, "node_modules", "@mediapipe", "tasks-vision", "wasm");

// Only the ES-module SIMD build: the pose worker is a module worker, and WebView2 supports SIMD.
const WASM_FILES = ["vision_wasm_module_internal.js", "vision_wasm_module_internal.wasm"];

const MODELS = [
  {
    file: "pose_landmarker_lite.task",
    url: "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task",
    sha256: "59929e1d1ee95287735ddd833b19cf4ac46d29bc7afddbbf6753c459690d574a",
  },
];

const sha256 = (buf) => createHash("sha256").update(buf).digest("hex");
const exists = (p) =>
  stat(p).then(
    () => true,
    () => false,
  );

await mkdir(join(out, "wasm"), { recursive: true });
await mkdir(join(out, "models"), { recursive: true });

for (const f of WASM_FILES) {
  await copyFile(join(wasmSrc, f), join(out, "wasm", f));
}

for (const m of MODELS) {
  const dest = join(out, "models", m.file);
  if ((await exists(dest)) && sha256(await readFile(dest)) === m.sha256) continue;

  console.log(`[mediapipe] downloading ${m.file}…`);
  const res = await fetch(m.url);
  if (!res.ok) throw new Error(`[mediapipe] ${m.file}: HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  const got = sha256(buf);
  if (got !== m.sha256) throw new Error(`[mediapipe] ${m.file}: checksum mismatch (${got})`);
  await writeFile(`${dest}.tmp`, buf);
  await rename(`${dest}.tmp`, dest);
}

console.log("[mediapipe] assets ready in public/mediapipe/");
