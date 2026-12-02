import type { StorageUsage } from "./indexed-db";

export type StorageHealth = { level: "unknown" | "healthy" | "warning" | "critical"; message: string; usage: StorageUsage };

export function assessStorageHealth(usage: StorageUsage): StorageHealth {
  if (usage.percent === null) return { level: "unknown", message: "Browser storage usage is not available in this environment.", usage };
  if (usage.percent >= 95) return { level: "critical", message: "Browser storage is nearly full. Derived media cache should be cleared before saving large projects.", usage };
  if (usage.percent >= 80) return { level: "warning", message: "Browser storage is getting low. Consider clearing regenerable previews and waveforms.", usage };
  return { level: "healthy", message: "Browser storage has sufficient reported capacity.", usage };
}

export async function freeDerivedCacheIfLow(store: { getStorageUsage(): Promise<StorageUsage>; clearDerivedCache(bytes?: number): Promise<number> }, targetPercent = 75): Promise<{ health: StorageHealth; freedBytes: number }> {
  const usage = await store.getStorageUsage();
  const health = assessStorageHealth(usage);
  if (usage.usage === null || usage.quota === null || usage.percent === null || usage.percent < 80) return { health, freedBytes: 0 };
  const targetBytes = Math.max(0, usage.usage - usage.quota * targetPercent / 100);
  const freedBytes = await store.clearDerivedCache(targetBytes);
  const updatedUsage = await store.getStorageUsage();
  return { health: assessStorageHealth(updatedUsage), freedBytes };
}
