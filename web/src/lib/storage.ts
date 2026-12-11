import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { put } from "@vercel/blob";

function inferMimeType(filePathOrUrl: string): string {
  const clean = filePathOrUrl.split("?")[0].toLowerCase();
  if (clean.endsWith(".png")) return "image/png";
  if (clean.endsWith(".webp")) return "image/webp";
  return "image/jpeg";
}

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
  const mimeType = ext === "png" ? "image/png" : ext === "webp" ? "image/webp" : "image/jpeg";
  const filename = `${crypto.randomUUID()}.${ext}`;
  const relativePath = path.join("scans", filename);
  const fullPath = path.join(root, relativePath);

  const arrayBuffer = await file.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);
  fs.writeFileSync(fullPath, buffer);

  const blobToken = process.env.BLOB_READ_WRITE_TOKEN;
  if (blobToken) {
    const blob = await put(`scans/${filename}`, buffer, {
      access: "public",
      token: blobToken,
      contentType: mimeType,
      addRandomSuffix: false,
    });
    return { relativePath: blob.url, buffer };
  }

  return { relativePath, buffer };
}

export async function readScanImage(
  imagePathOrUrl: string,
): Promise<{ buffer: Buffer; mimeType: string } | null> {
  if (imagePathOrUrl.startsWith("https://") || imagePathOrUrl.startsWith("http://")) {
    try {
      const urlObj = new URL(imagePathOrUrl);
      const basename = path.basename(urlObj.pathname);
      const root = getStorageRoot();
      const cachedPath = path.join(root, "scans", basename);
      if (basename && fs.existsSync(cachedPath)) {
        return { buffer: fs.readFileSync(cachedPath), mimeType: inferMimeType(basename) };
      }

      const resp = await fetch(imagePathOrUrl, { signal: AbortSignal.timeout(15_000) });
      if (!resp.ok) return null;
      const arr = await resp.arrayBuffer();
      const buffer = Buffer.from(arr);
      if (basename) {
        const scansDir = path.join(root, "scans");
        if (!fs.existsSync(scansDir)) fs.mkdirSync(scansDir, { recursive: true });
        fs.writeFileSync(cachedPath, buffer);
      }
      return {
        buffer,
        mimeType: resp.headers.get("content-type") || inferMimeType(imagePathOrUrl),
      };
    } catch {
      return null;
    }
  }

  const root = getStorageRoot();
  const safePath = path.resolve(root, imagePathOrUrl);
  if (!safePath.startsWith(root) || !fs.existsSync(safePath)) {
    return null;
  }
  return { buffer: fs.readFileSync(safePath), mimeType: inferMimeType(safePath) };
}
