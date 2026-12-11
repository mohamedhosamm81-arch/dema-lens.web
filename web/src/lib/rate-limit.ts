import { prisma } from "./prisma";

const MAX_ATTEMPTS = 5;
const WINDOW_MS = 15 * 60 * 1000;

export interface RateLimitStatus {
  allowed: boolean;
  retryAfterSeconds: number;
}

export async function checkLoginRateLimit(key: string): Promise<RateLimitStatus> {
  const now = new Date();
  const record = await prisma.loginAttempt.findUnique({ where: { key } });
  if (!record) {
    return { allowed: true, retryAfterSeconds: 0 };
  }

  if (record.blockedUntil && record.blockedUntil > now) {
    const retryAfterSeconds = Math.ceil((record.blockedUntil.getTime() - now.getTime()) / 1000);
    return { allowed: false, retryAfterSeconds };
  }

  if (now.getTime() - record.windowStart.getTime() > WINDOW_MS) {
    await prisma.loginAttempt.deleteMany({ where: { key } }).catch(() => undefined);
    return { allowed: true, retryAfterSeconds: 0 };
  }

  return { allowed: true, retryAfterSeconds: 0 };
}

export async function recordFailedLogin(key: string): Promise<RateLimitStatus> {
  const now = new Date();
  const existing = await prisma.loginAttempt.findUnique({ where: { key } });

  if (!existing || now.getTime() - existing.windowStart.getTime() > WINDOW_MS) {
    await prisma.loginAttempt.upsert({
      where: { key },
      update: { count: 1, windowStart: now, blockedUntil: null },
      create: { key, count: 1, windowStart: now },
    });
    return { allowed: true, retryAfterSeconds: 0 };
  }

  const nextCount = existing.count + 1;
  const blockedUntil = nextCount >= MAX_ATTEMPTS ? new Date(now.getTime() + WINDOW_MS) : null;
  await prisma.loginAttempt.update({
    where: { key },
    data: { count: nextCount, blockedUntil },
  });

  if (blockedUntil) {
    return { allowed: false, retryAfterSeconds: Math.ceil(WINDOW_MS / 1000) };
  }
  return { allowed: true, retryAfterSeconds: 0 };
}

export async function clearLoginRateLimit(key: string): Promise<void> {
  await prisma.loginAttempt.deleteMany({ where: { key } }).catch(() => undefined);
}
