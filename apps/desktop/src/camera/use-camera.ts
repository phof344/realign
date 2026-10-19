import { useSyncExternalStore } from "react";
import { CameraService, type CameraState } from "./camera-service";
import { localCameraPreferences } from "./preferences";

let service: CameraService | null = null;

/** The app-wide camera. One instance, so every screen and the pose engine share one stream. */
export function getCameraService(): CameraService {
  service ??= new CameraService({
    media: navigator.mediaDevices,
    preferences: localCameraPreferences,
  });
  return service;
}

export function useCamera(): { camera: CameraService; state: CameraState } {
  const camera = getCameraService();
  const state = useSyncExternalStore(camera.subscribe, camera.getState);
  return { camera, state };
}
