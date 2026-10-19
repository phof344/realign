// Phase 2 spike harness — throwaway code, see docs/spikes.md.
import { useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { DrawingUtils, FilesetResolver, PoseLandmarker } from "@mediapipe/tasks-vision";
import "./App.css";

type Delegate = "GPU" | "CPU";
type Model = "lite" | "full";

function gpuRenderer(): string {
  const gl = document.createElement("canvas").getContext("webgl");
  const ext = gl?.getExtension("WEBGL_debug_renderer_info");
  return ext ? String(gl!.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : "unknown";
}

const log = (line: string) => invoke("log_metric", { line }).catch(() => {});

// Parsed from SPIKE_AUTO, e.g. "model=lite;delegate=GPU;fps=5;warmup=30;hide=hide:420"
function parseAuto(s: string): Record<string, string> {
  return Object.fromEntries(s.split(";").filter(Boolean).map((kv) => kv.split("=") as [string, string]));
}
let autoStarted = false; // guards against React StrictMode running the effect twice

// Is the camera delivering real, changing frames? Average brightness of a 16x12 thumbnail,
// and mean per-pixel change since the previous probe. Black frames → luma 0; frozen → diff 0.
const probe = document.createElement("canvas");
probe.width = 16;
probe.height = 12;
let prevThumb: Uint8ClampedArray | null = null;
function frameProbe(v: HTMLVideoElement) {
  const ctx = probe.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(v, 0, 0, 16, 12);
  const d = ctx.getImageData(0, 0, 16, 12).data;
  let luma = 0;
  let diff = 0;
  for (let i = 0; i < d.length; i += 4) {
    const y = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    luma += y;
    if (prevThumb) {
      diff += Math.abs(y - (0.299 * prevThumb[i] + 0.587 * prevThumb[i + 1] + 0.114 * prevThumb[i + 2]));
    }
  }
  prevThumb = d;
  const n = d.length / 4;
  return { luma: luma / n, diff: diff / n };
}

export default function App() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const landmarkerRef = useRef<PoseLandmarker | null>(null);
  const loopRef = useRef<number | null>(null);
  const statsRef = useRef({ frames: 0, inferMs: 0, detected: 0, lastVideoTime: 0 });

  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [deviceId, setDeviceId] = useState("");
  const [camStatus, setCamStatus] = useState("idle");
  const [delegate, setDelegate] = useState<Delegate>("GPU");
  const [model, setModel] = useState<Model>("lite");
  const [fps, setFps] = useState(5);
  const [poseStatus, setPoseStatus] = useState("not loaded");
  const [live, setLive] = useState("");
  const [focus, setFocus] = useState("");
  const [args, setArgs] = useState("");
  const [overlayOn, setOverlayOn] = useState(false);
  const renderer = useRef(gpuRenderer());

  useEffect(() => {
    invoke<string>("browser_args_in_use").then(setArgs);
    log(`env renderer="${renderer.current}" ua="${navigator.userAgent}"`);
    const onVis = () => log(`event visibility=${document.visibilityState}`);
    document.addEventListener("visibilitychange", onVis);
    let lastFocus = "";
    const focusTimer = window.setInterval(
      () =>
        invoke<string>("focus_state").then((f) => {
          if (f !== lastFocus) log(`event focus_state="${f}"`);
          lastFocus = f;
          setFocus(f);
        }),
      1000,
    );
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      clearInterval(focusTimer);
    };
  }, []);

  // Per-second metrics line. If the page is throttled, these lines get sparse — that's the signal.
  useEffect(() => {
    let last = performance.now();
    const t = window.setInterval(() => {
      const now = performance.now();
      const s = statsRef.current;
      const v = videoRef.current;
      const videoAdvance = v ? v.currentTime - s.lastVideoTime : 0;
      if (v) s.lastVideoTime = v.currentTime;
      const px = v && v.readyState >= 2 ? frameProbe(v) : { luma: -1, diff: -1 };
      const elapsed = (now - last) / 1000;
      const line =
        `tick dt=${elapsed.toFixed(2)}s fps=${(s.frames / elapsed).toFixed(1)} ` +
        `infer_ms=${s.frames ? (s.inferMs / s.frames).toFixed(1) : "-"} detected=${s.detected}/${s.frames} ` +
        `video_adv=${videoAdvance.toFixed(2)}s vis=${document.visibilityState} ` +
        `luma=${px.luma.toFixed(1)} diff=${px.diff.toFixed(2)} ` +
        `delegate=${delegate} model=${model} target=${fps}`;
      if (landmarkerRef.current) log(line);
      setLive(line);
      s.frames = 0;
      s.inferMs = 0;
      s.detected = 0;
      last = now;
    }, 1000);
    return () => clearInterval(t);
  }, [delegate, model, fps]);

  async function listDevices() {
    const all = await navigator.mediaDevices.enumerateDevices();
    setDevices(all.filter((d) => d.kind === "videoinput"));
  }

  async function startCamera() {
    try {
      setCamStatus("requesting…");
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { deviceId: deviceId ? { exact: deviceId } : undefined, width: 640, height: 480 },
      });
      videoRef.current!.srcObject = stream;
      await videoRef.current!.play();
      const track = stream.getVideoTracks()[0];
      const st = track.getSettings();
      setCamStatus(`on: ${track.label} ${st.width}x${st.height}@${st.frameRate}`);
      log(`event camera_on label="${track.label}" ${st.width}x${st.height}@${st.frameRate}`);
      track.onended = () => {
        setCamStatus("ended (unplugged?)");
        log("event camera_ended");
      };
      await listDevices();
    } catch (e) {
      setCamStatus(`error: ${(e as Error).name} — ${(e as Error).message}`);
      log(`event camera_error ${(e as Error).name}`);
    }
  }

  function stopCamera() {
    const s = videoRef.current?.srcObject as MediaStream | null;
    s?.getTracks().forEach((t) => t.stop());
    if (videoRef.current) videoRef.current.srcObject = null;
    setCamStatus("stopped");
    log("event camera_off");
  }

  // Hands-free scenario for the spikes.
  useEffect(() => {
    invoke<string | null>("auto_config").then(async (cfg) => {
      if (!cfg || autoStarted) return;
      autoStarted = true;
      const a = parseAuto(cfg);
      const m = (a.model ?? "lite") as Model;
      const d = (a.delegate ?? "GPU") as Delegate;
      log(`event auto_start cfg="${cfg}"`);
      setModel(m);
      setDelegate(d);
      setFps(Number(a.fps ?? 5));
      await startCamera();
      await loadPose(m, d);
      if (a.overlay === "1") await toggleOverlay();
      if (a.fullscreen) {
        // e.g. fullscreen=20:15 → go fullscreen after 20 s, leave it after 15 s more
        const [after, dur] = a.fullscreen.split(":").map(Number);
        window.setTimeout(() => invoke("set_main_fullscreen", { on: true }), after * 1000);
        window.setTimeout(() => invoke("set_main_fullscreen", { on: false }), (after + dur) * 1000);
      }
      if (a.hide) {
        const [mode, secs] = a.hide.split(":");
        window.setTimeout(() => {
          invoke("hide_main", { mode, restoreAfterSecs: Number(secs) });
        }, Number(a.warmup ?? 30) * 1000);
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function loadPose(m: Model = model, d: Delegate = delegate) {
    setPoseStatus("loading…");
    const t0 = performance.now();
    landmarkerRef.current?.close();
    const vision = await FilesetResolver.forVisionTasks("/wasm");
    try {
      landmarkerRef.current = await PoseLandmarker.createFromOptions(vision, {
        baseOptions: { modelAssetPath: `/models/pose_landmarker_${m}.task`, delegate: d },
        runningMode: "VIDEO",
        numPoses: 1,
      });
      const ms = performance.now() - t0;
      setPoseStatus(`loaded ${m}/${d} in ${ms.toFixed(0)} ms`);
      log(`event pose_loaded model=${m} delegate=${d} load_ms=${ms.toFixed(0)}`);
    } catch (e) {
      setPoseStatus(`error: ${(e as Error).message}`);
      log(`event pose_error ${(e as Error).message}`);
    }
  }

  // Detection loop driven by setInterval (requestAnimationFrame stops entirely when hidden).
  useEffect(() => {
    if (loopRef.current) clearInterval(loopRef.current);
    loopRef.current = window.setInterval(() => {
      const lm = landmarkerRef.current;
      const v = videoRef.current;
      if (!lm || !v || v.readyState < 2) return;
      const t0 = performance.now();
      const res = lm.detectForVideo(v, t0);
      const s = statsRef.current;
      s.inferMs += performance.now() - t0;
      s.frames++;
      if (res.landmarks.length) s.detected++;
      if (document.visibilityState === "visible" && canvasRef.current) {
        const c = canvasRef.current;
        const ctx = c.getContext("2d")!;
        c.width = v.videoWidth;
        c.height = v.videoHeight;
        ctx.clearRect(0, 0, c.width, c.height);
        const du = new DrawingUtils(ctx);
        for (const l of res.landmarks) {
          du.drawConnectors(l, PoseLandmarker.POSE_CONNECTIONS, { color: "#38bdf8", lineWidth: 3 });
          du.drawLandmarks(l, { color: "#f472b6", radius: 3 });
        }
      }
    }, 1000 / fps);
    return () => {
      if (loopRef.current) clearInterval(loopRef.current);
    };
  }, [fps]);

  async function toggleOverlay() {
    const next = !overlayOn;
    await invoke("overlay", { on: next });
    setOverlayOn(next);
  }

  return (
    <main className="spike">
      <h1>Re:Align — Phase 2 spikes</h1>
      <p className="muted">WebGL renderer: {renderer.current}</p>
      <p className="muted">Browser args: {args}</p>

      <section>
        <h2>A · Camera</h2>
        <div className="row">
          <button onClick={listDevices}>List cameras</button>
          <select value={deviceId} onChange={(e) => setDeviceId(e.target.value)}>
            <option value="">Default camera</option>
            {devices.map((d) => (
              <option key={d.deviceId} value={d.deviceId}>
                {d.label || d.deviceId.slice(0, 8)}
              </option>
            ))}
          </select>
          <button onClick={startCamera}>Start camera</button>
          <button onClick={stopCamera}>Stop camera</button>
        </div>
        <p>Status: {camStatus}</p>
      </section>

      <section>
        <h2>B · Pose</h2>
        <div className="row">
          <select value={model} onChange={(e) => setModel(e.target.value as Model)}>
            <option value="lite">lite model</option>
            <option value="full">full model</option>
          </select>
          <select value={delegate} onChange={(e) => setDelegate(e.target.value as Delegate)}>
            <option value="GPU">GPU delegate</option>
            <option value="CPU">CPU delegate</option>
          </select>
          <button onClick={() => loadPose()}>Load / reload pose</button>
          <label>
            Target fps{" "}
            <select value={fps} onChange={(e) => setFps(Number(e.target.value))}>
              {[3, 5, 10, 15, 30].map((f) => (
                <option key={f}>{f}</option>
              ))}
            </select>
          </label>
        </div>
        <p>Status: {poseStatus}</p>
        <p className="mono">{live}</p>
        <div className="stage">
          <video ref={videoRef} muted playsInline />
          <canvas ref={canvasRef} />
        </div>
      </section>

      <section>
        <h2>C · Hide while running</h2>
        <div className="row">
          <button onClick={() => invoke("hide_main", { mode: "hide", restoreAfterSecs: null })}>Hide to tray</button>
          <button onClick={() => invoke("hide_main", { mode: "minimize", restoreAfterSecs: null })}>Minimize</button>
          <button onClick={() => invoke("hide_main", { mode: "offscreen", restoreAfterSecs: null })}>Move off-screen</button>
        </div>
        <p className="muted">Bring it back by left-clicking the tray icon.</p>
      </section>

      <section>
        <h2>E · Overlay</h2>
        <button onClick={toggleOverlay}>{overlayOn ? "Hide glow" : "Show glow"}</button>
      </section>

      <section>
        <h2>F · Focus state</h2>
        <p className="mono">{focus}</p>
      </section>
    </main>
  );
}
