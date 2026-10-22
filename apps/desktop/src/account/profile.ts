import { getAuth, subscribeAuth } from "./auth";
import { profileRepo } from "@/db/repos";

/**
 * Make sure the signed-in account has a local profile row (Phase 31). The row is created once,
 * then syncs like every other table; editing the display name only updates it.
 */
export function startProfile(): void {
  let lastUser: string | null = null;
  const ensure = () => {
    const auth = getAuth();
    const userId = auth.status === "signed-in" ? (auth.user?.id ?? null) : null;
    if (userId === lastUser) return;
    lastUser = userId;
    if (!userId) return;
    profileRepo.ensure(userId).catch((e: unknown) => {
      console.error("Creating the local profile failed", e);
    });
  };
  subscribeAuth(ensure);
  ensure();
}
