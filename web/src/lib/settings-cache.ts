import { getCached, invalidateCache, setCached } from "./cache";
import { prisma } from "./prisma";

export interface CachedSystemSettings {
  confidenceThreshold: number;
  modelVersion: string;
}

const CACHE_KEY = "system:settings";
const TTL_MS = 60 * 1000; // 60s

export async function getSystemSettings(): Promise<CachedSystemSettings> {
  const hit = getCached<CachedSystemSettings>(CACHE_KEY);
  if (hit) return hit;

  const row = await prisma.systemSetting.findUnique({ where: { id: "singleton" } });
  const val: CachedSystemSettings = {
    confidenceThreshold: row?.confidenceThreshold ?? 0.5,
    modelVersion: row?.modelVersion ?? process.env.MODEL_VERSION ?? "dinov2-31c-v1.0.0",
  };
  return setCached(CACHE_KEY, val, TTL_MS);
}

export function invalidateSystemSettings(): void {
  invalidateCache(CACHE_KEY);
}
