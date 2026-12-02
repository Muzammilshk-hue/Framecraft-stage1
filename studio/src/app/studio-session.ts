import { useSyncExternalStore } from "react";
import { ProjectSession, type SessionSnapshot } from "../core/project-session";

export const studioSession = new ProjectSession();

export function useStudioSession(): SessionSnapshot {
  return useSyncExternalStore(studioSession.subscribe, studioSession.getSnapshot, studioSession.getSnapshot);
}
