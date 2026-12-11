import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { hash } from "@node-rs/argon2";
import { PrismaClient, Role } from "@prisma/client";

const prisma = new PrismaClient();

function generateStrongPassword(length = 20): string {
  const upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const lower = "abcdefghijkmnopqrstuvwxyz";
  const digits = "23456789";
  const symbols = "!@#$%^&*()-_=+";
  const all = upper + lower + digits + symbols;

  const pick = (pool: string) => pool[crypto.randomInt(pool.length)];
  const chars = [pick(upper), pick(lower), pick(digits), pick(symbols)];
  while (chars.length < length) {
    chars.push(pick(all));
  }
  for (let i = chars.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join("");
}

async function main() {
  const adminEmail = (process.env.SEED_ADMIN_EMAIL || "admin@dermalens.local").toLowerCase();
  const appUrl = process.env.APP_BASE_URL || "http://localhost:3000";
  const rawPassword = generateStrongPassword(20);

  const passwordHash = await hash(rawPassword, {
    algorithm: 2, // Argon2id
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1,
  });

  await prisma.user.upsert({
    where: { email: adminEmail },
    update: {
      passwordHash,
      isActive: true,
      mustChangePassword: true,
      role: Role.ADMIN,
    },
    create: {
      email: adminEmail,
      name: "System Administrator",
      specialty: "Clinic Administration",
      role: Role.ADMIN,
      passwordHash,
      isActive: true,
      mustChangePassword: true,
    },
  });

  await prisma.systemSetting.upsert({
    where: { id: "singleton" },
    update: {},
    create: {
      id: "singleton",
      confidenceThreshold: 0.5,
      modelVersion: process.env.MODEL_VERSION || "dinov2-31c-v1.0.0",
    },
  });

  const outPath = path.resolve(process.cwd(), "..", "ADMIN_CREDENTIALS.md");
  const content = [
    "# DermaLens Web — Initial Admin Credentials",
    "",
    "> **SECURITY NOTICE:** This file is gitignored and must NEVER be committed.",
    "> You will be required to change this password immediately on your first login.",
    "",
    `- **Login URL:** ${appUrl}/login`,
    `- **Username / Email:** \`${adminEmail}\``,
    `- **Temporary Password:** \`${rawPassword}\``,
    `- **Generated At:** ${new Date().toISOString()}`,
    "",
  ].join("\n");

  fs.writeFileSync(outPath, content, { encoding: "utf-8", mode: 0o600 });
  console.log(`Seeded admin account (${adminEmail}) and wrote credentials to ${outPath}`);
}

main()
  .catch((err) => {
    console.error("Failed to seed admin:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
