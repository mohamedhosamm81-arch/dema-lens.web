export function buildInferenceUrl(endpointPath: string): URL {
  const raw = process.env.INFERENCE_URL || "http://localhost:8000";
  const base = raw.endsWith("/") ? raw : `${raw}/`;
  return new URL(endpointPath.replace(/^\/+/, ""), base);
}
