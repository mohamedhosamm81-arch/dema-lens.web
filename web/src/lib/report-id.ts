import crypto from "node:crypto";

export function generateReportId(date = new Date()): string {
  const yyyy = date.getUTCFullYear();
  const mm = String(date.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(date.getUTCDate()).padStart(2, "0");
  const suffix = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `DL-${yyyy}${mm}${dd}-${suffix}`;
}

export function generateMrn(): string {
  const num = crypto.randomInt(100000, 999999);
  return `MRN-${num}`;
}
