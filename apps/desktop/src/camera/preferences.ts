/** Where the chosen camera is remembered. Moves to the SQLite settings table in Phase 13. */
export interface CameraPreferences {
  getDeviceId(): string | null;
  setDeviceId(id: string | null): void;
}

const KEY = "realign.camera.deviceId";

/** localStorage-backed preferences; storage can be unavailable, so every access is guarded. */
export const localCameraPreferences: CameraPreferences = {
  getDeviceId() {
    try {
      return localStorage.getItem(KEY);
    } catch {
      return null;
    }
  },
  setDeviceId(id) {
    try {
      if (id) localStorage.setItem(KEY, id);
      else localStorage.removeItem(KEY);
    } catch {
      // Not remembering the camera is fine; we fall back to the default.
    }
  },
};

export function memoryCameraPreferences(initial: string | null = null): CameraPreferences {
  let id = initial;
  return {
    getDeviceId: () => id,
    setDeviceId: (next) => {
      id = next;
    },
  };
}
