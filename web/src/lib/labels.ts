import fs from "node:fs";
import path from "node:path";

export interface SkinConditionLabel {
  index: number;
  id: string;
  displayName: string;
  riskLevel: "low" | "medium" | "high";
  riskBadge: string;
  summary: string;
}

let cachedLabels: SkinConditionLabel[] | null = null;

export function getSkinLabels(): SkinConditionLabel[] {
  if (cachedLabels) return cachedLabels;

  const candidates = [
    path.resolve(process.cwd(), "..", "inference", "model", "labels.json"),
    path.resolve(process.cwd(), "public", "labels.json"),
  ];

  for (const p of candidates) {
    if (fs.existsSync(p)) {
      const parsed = JSON.parse(fs.readFileSync(p, "utf-8")) as { labels: SkinConditionLabel[] };
      cachedLabels = parsed.labels;
      return cachedLabels;
    }
  }
  return [];
}
