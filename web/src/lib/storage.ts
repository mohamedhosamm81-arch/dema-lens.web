import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

export function getStorageRoot(): string {
  const defaultDir =
    process.env.VERCEL === "1"
      ? path.join("/tmp", "dermalens-storage")
      : path.resolve(process.cwd(), "..", "storage");
  const envDir = process.env.STORAGE_DIR || defaultDir;
  const resolved = path.resolve(envDir);
  if (!fs.existsSync(resolved)) {
    fs.mkdirSync(resolved, { recursive: true });
  }
  return resolved;
}

export async function saveScanImage(file: File): Promise<{ relativePath: string; buffer: Buffer }> {
  const root = getStorageRoot();
  const scansDir = path.join(root, "scans");
  if (!fs.existsSync(scansDir)) {
    fs.mkdirSync(scansDir, { recursive: true });
  }

  const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
  const filename = `${crypto.randomUUID()}.${ext}`;
  const relativePath = path.join("scans", filename);
  const fullPath = path.join(root, relativePath);

  const arrayBuffer = await file.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);
  fs.writeFileSync(fullPath, buffer);

  return { relativePath, buffer };
}

export function readScanImage(relativePath: string): { buffer: Buffer; mimeType: string } | null {
  const root = getStorageRoot();
  const safePath = path.resolve(root, relativePath);
  if (!safePath.startsWith(root) || !fs.existsSync(safePath)) {
    return null;
  }
  const ext = path.extname(safePath).toLowerCase();
  const mimeType =
    ext === ".png" ? "image/png" : ext === ".webp" ? "image/webp" : "image/jpeg";
  return { buffer: fs.readFileSync(safePath), mimeType };
}
