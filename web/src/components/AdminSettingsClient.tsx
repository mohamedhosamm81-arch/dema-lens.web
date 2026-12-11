"use client";

import React, { useState } from "react";

export function AdminSettingsClient({
  initialThreshold,
  initialModelVersion,
  inferenceHealth,
}: {
  initialThreshold: number;
  initialModelVersion: string;
  inferenceHealth: { status: string; numClasses?: number; modelVersion?: string } | null;
}) {
  const [threshold, setThreshold] = useState(initialThreshold);
  const [modelVersion, setModelVersion] = useState(initialModelVersion);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    setErr(null);
    const res = await fetch("/api/admin/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ confidenceThreshold: threshold, modelVersion }),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) {
      setErr(data.error || "Failed to update settings.");
      return;
    }
    setMsg("System settings saved.");
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <form
        onSubmit={save}
        className="space-y-4 rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-6"
      >
        <h2 className="text-lg font-bold text-[var(--text)]">AI Confidence & Model Settings</h2>
        {msg && (
          <div className="rounded-xl bg-[var(--green-bg)] p-3 text-xs font-bold text-[var(--green)]">
            {msg}
          </div>
        )}
        {err && (
          <div className="rounded-xl bg-[var(--red-bg)] p-3 text-xs font-bold text-[var(--red)]">
            {err}
          </div>
        )}
        <div>
          <label className="mb-1 block text-xs font-bold uppercase text-[var(--muted)]">
            Uncertainty Confidence Threshold ({Math.round(threshold * 100)}%)
          </label>
          <input
            type="range"
            min={0.1}
            max={0.95}
            step={0.05}
            value={threshold}
            onChange={(e) => setThreshold(Number(e.target.value))}
            className="w-full accent-[var(--teal)]"
          />
          <p className="mt-1 text-xs text-[var(--muted)]">
            Analyses with top-1 confidence below this threshold are flagged as{" "}
            <strong>Uncertain</strong>.
          </p>
        </div>

        <div>
          <label className="mb-1 block text-xs font-bold uppercase text-[var(--muted)]">
            Active Model Version Tag
          </label>
          <input
            type="text"
            required
            value={modelVersion}
            onChange={(e) => setModelVersion(e.target.value)}
            className="min-h-11 w-full rounded-2xl border border-[var(--line)] bg-[var(--surface-2)] px-4 text-sm text-[var(--text)]"
          />
        </div>

        <button
          type="submit"
          className="min-h-11 rounded-full bg-[var(--teal)] px-6 text-sm font-bold text-white hover:bg-[var(--teal-dark)]"
        >
          Save settings
        </button>
      </form>

      <div className="space-y-4 rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-6">
        <h2 className="text-lg font-bold text-[var(--text)]">FastAPI Inference Service Status</h2>
        {inferenceHealth ? (
          <div className="space-y-2 rounded-2xl bg-[var(--green-bg)] p-4 text-sm text-[var(--green)]">
            <div className="font-bold">Status: {inferenceHealth.status.toUpperCase()}</div>
            <div>Classes loaded: {inferenceHealth.numClasses ?? 31}</div>
            <div>Service model tag: {inferenceHealth.modelVersion ?? "unknown"}</div>
          </div>
        ) : (
          <div className="rounded-2xl bg-[var(--amber-bg)] p-4 text-sm font-semibold text-[var(--amber)]">
            Inference service unreachable at {process.env.NEXT_PUBLIC_INFERENCE_HINT || "INFERENCE_URL"}.
          </div>
        )}
        <p className="text-xs leading-relaxed text-[var(--muted)]">
          To hot-swap a retrained model, replace <code>inference/model/skin_classifier.tflite</code>{" "}
          and <code>inference/model/labels.json</code> and restart the inference service — no code
          changes required.
        </p>
      </div>
    </div>
  );
}
