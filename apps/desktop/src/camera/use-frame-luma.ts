import { useEffect, useState } from "react";
import { getCameraService } from "./use-camera";

/** Average brightness (0–255) of the live camera image, sampled twice a second. Null when off. */
export function useFrameLuma(): number | null {
  const [luma, setLuma] = useState<number | null>(null);

  useEffect(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 16;
    canvas.height = 12;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    const timer = setInterval(() => {
      const video = getCameraService().video as HTMLVideoElement;
      if (!ctx || video.readyState < 2) return setLuma(null);
      ctx.drawImage(video, 0, 0, 16, 12);
      const d = ctx.getImageData(0, 0, 16, 12).data;
      let sum = 0;
      for (let i = 0; i < d.length; i += 4)
        sum += 0.299 * d[i]! + 0.587 * d[i + 1]! + 0.114 * d[i + 2]!;
      setLuma(sum / (d.length / 4));
    }, 500);
    return () => clearInterval(timer);
  }, []);

  return luma;
}
