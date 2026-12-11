"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Check, Download, Eye, Info, Loader2, Upload, UserPlus } from "lucide-react";
import { compressImageForUpload } from "@/lib/client-image";
import type { SkinConditionLabel } from "@/lib/labels";
import { AiFocusOverlay, MedicalDisclaimerBanner, RiskBadge } from "./DermaUi";
import { useToast } from "./ToastProvider";

interface CreatedAnalysis {
  id: string;
  reportId: string;
  bodyLocation: string;
  aiTopLabel: string;
  aiConfidence: number;
  aiRiskLevel: string;
  isUncertain: boolean;
  modelVersion: string;
  inferenceMs: number;
  attentionMapJson: number[] | null;
  aiPredictionsJson: Array<{
    displayName: string;
    probability: number;
    riskLevel: string;
    riskBadge: string;
    summary?: string;
  }>;
}

interface PatientOption {
  id: string;
  fullName: string;
  mrn: string;
}

const BODY_LOCATIONS = [
  "Left forearm",
  "Right forearm",
  "Face / Cheek",
  "Upper back",
  "Chest",
  "Left shoulder",
  "Right shoulder",
  "Lower leg",
  "Scalp",
];

export function AnalyzeClient({
  patientId: initialPatientId,
  patientName: initialPatientName,
  patients: initialPatients = [],
  labels,
  confidenceThreshold = 0.5,
}: {
  patientId?: string;
  patientName?: string;
  patients?: PatientOption[];
  labels: SkinConditionLabel[];
  confidenceThreshold?: number;
}) {
  const router = useRouter();
  const { showToast } = useToast();

  const [patients, setPatients] = useState<PatientOption[]>(initialPatients);
  const [selectedPatientId, setSelectedPatientId] = useState<string>(
    initialPatientId ?? initialPatients[0]?.id ?? "",
  );
  const [showQuickPatient, setShowQuickPatient] = useState(
    !initialPatientId && initialPatients.length === 0,
  );
  const [quickName, setQuickName] = useState("");
  const [creatingPatient, setCreatingPatient] = useState(false);

  const [bodyLocation, setBodyLocation] = useState("Left forearm");
  const [files, setFiles] = useState<File[]>([]);
  const [running, setRunning] = useState(false);
  const [progressStep, setProgressStep] = useState<string | null>(null);
  const [progressPct, setProgressPct] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<CreatedAnalysis[]>([]);
  const [showHeatmap, setShowHeatmap] = useState(true);

  const [overrideLabel, setOverrideLabel] = useState(labels[0]?.displayName ?? "");
  const [notes, setNotes] = useState("");
  const [reviewSaved, setReviewSaved] = useState<Record<string, string>>({});
  const [savingReviewFor, setSavingReviewFor] = useState<string | null>(null);

  const summaryByDisplayName = useMemo(() => {
    const map = new Map<string, SkinConditionLabel>();
    for (const l of labels) {
      map.set(l.displayName, l);
    }
    return map;
  }, [labels]);

  const previewUrl = useMemo(() => {
    if (files.length === 0) return null;
    return URL.createObjectURL(files[0]);
  }, [files]);

  async function handleQuickCreatePatient() {
    if (creatingPatient) return;
    if (!quickName.trim()) {
      setError("Please enter a patient name.");
      return;
    }
    setError(null);
    setCreatingPatient(true);
    try {
      const res = await fetch("/api/patients", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fullName: quickName.trim(), skinToneIndex: 2 }),
      });
      if (res.status === 401) {
        router.push("/login");
        return;
      }
      const data = (await res.json()) as { error?: string; patient?: PatientOption };
      if (!res.ok || !data.patient) {
        setError(data.error || "Could not create patient.");
        return;
      }
      setPatients((prev) => [data.patient!, ...prev]);
      setSelectedPatientId(data.patient.id);
      setQuickName("");
      setShowQuickPatient(false);
      showToast(`Created patient ${data.patient.fullName}`, "success");
    } finally {
      setCreatingPatient(false);
    }
  }

  async function runAnalysis(e: React.FormEvent) {
    e.preventDefault();
    if (running) return;
    const activePatientId = initialPatientId ?? selectedPatientId;
    if (!activePatientId) {
      setError("Please select or create a patient first.");
      return;
    }
    if (files.length === 0) {
      setError("Please select at least one lesion image.");
      return;
    }
    setError(null);
    setRunning(true);
    setProgressStep("Optimizing lesion photo in browser...");
    setProgressPct(25);

    try {
      const compressed = await Promise.all(files.map((f) => compressImageForUpload(f)));

      setProgressStep("Uploading & running 31-class DINOv2 screening...");
      setProgressPct(65);

      const fd = new FormData();
      fd.append("bodyLocation", bodyLocation);
      for (const f of compressed) {
        fd.append("files", f);
      }

      const res = await fetch(`/api/patients/${activePatientId}/analyze`, {
        method: "POST",
        body: fd,
      });
      if (res.status === 401) {
        router.push("/login");
        return;
      }
      const data = (await res.json()) as { error?: string; analyses?: CreatedAnalysis[] };
      if (!res.ok) {
        setError(data.error || "Analysis failed.");
        return;
      }
      setProgressPct(100);
      setResults(data.analyses ?? []);
      if (data.analyses?.[0]) {
        setOverrideLabel(data.analyses[0].aiTopLabel);
      }
      showToast("31-class AI screening complete.", "success");
    } catch {
      setError("Network error while contacting inference service.");
    } finally {
      setRunning(false);
      setProgressStep(null);
      setProgressPct(0);
    }
  }

  async function saveDecision(analysisId: string, decision: "CONFIRMED" | "OVERRIDDEN") {
    if (savingReviewFor) return;
    setSavingReviewFor(analysisId);
    const labelText =
      decision === "CONFIRMED" ? "Confirmed AI Result" : `Overridden: ${overrideLabel}`;
    // Optimistic feedback
    setReviewSaved((prev) => ({ ...prev, [analysisId]: labelText }));

    try {
      const res = await fetch(`/api/analyses/${analysisId}/review`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          decision,
          doctorDecisionLabel: decision === "OVERRIDDEN" ? overrideLabel : undefined,
          doctorNotes: notes,
        }),
      });
      if (res.status === 401) {
        router.push("/login");
        return;
      }
      if (!res.ok) {
        setReviewSaved((prev) => {
          const copy = { ...prev };
          delete copy[analysisId];
          return copy;
        });
        showToast("Could not save review decision.", "error");
        return;
      }
      showToast("Clinician review saved.", "success");
    } finally {
      setSavingReviewFor(null);
    }
  }

  const activePatientName =
    initialPatientName ??
    patients.find((p) => p.id === selectedPatientId)?.fullName ??
    "Selected Patient";
  const activePatientId = initialPatientId ?? selectedPatientId;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <Link
          href={activePatientId ? `/patients/${activePatientId}` : "/dashboard"}
          className="inline-flex items-center gap-1.5 text-sm font-bold text-[var(--teal)] hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          {activePatientId ? `Back to ${activePatientName}` : "Back to Dashboard"}
        </Link>
      </div>

      <MedicalDisclaimerBanner />

      <form
        onSubmit={runAnalysis}
        className="space-y-5 rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold text-[var(--text)]">
            Upload Lesion Photo & Run 31-Class AI Screening
          </h2>
          {!initialPatientId && (
            <button
              type="button"
              onClick={() => setShowQuickPatient((v) => !v)}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-[var(--line)] px-3.5 text-xs font-bold text-[var(--teal)] hover:border-[var(--teal)] active:scale-95"
            >
              <UserPlus className="h-3.5 w-3.5" />
              {showQuickPatient ? "Choose existing patient" : "Quick add patient"}
            </button>
          )}
        </div>

        {error && (
          <div className="rounded-2xl bg-[var(--red-bg)] p-3.5 text-sm font-semibold text-[var(--red)]">
            {error}
          </div>
        )}

        {!initialPatientId && (
          <div className="rounded-2xl border border-[var(--line)] bg-[var(--surface-2)] p-4">
            {showQuickPatient ? (
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="text"
                  value={quickName}
                  onChange={(e) => setQuickName(e.target.value)}
                  placeholder="New patient full name (e.g. Nour Hassan)"
                  className="min-h-11 flex-1 rounded-2xl border border-[var(--line)] bg-[var(--surface)] px-4 text-sm text-[var(--text)]"
                />
                <button
                  type="button"
                  disabled={creatingPatient}
                  onClick={handleQuickCreatePatient}
                  className="min-h-11 rounded-full bg-[var(--teal)] px-5 text-sm font-bold text-white hover:bg-[var(--teal-dark)] disabled:opacity-60"
                >
                  {creatingPatient ? "Creating..." : "Create & Select"}
                </button>
              </div>
            ) : (
              <div>
                <label className="mb-1.5 block text-xs font-bold uppercase text-[var(--muted)]">
                  Select Patient
                </label>
                <select
                  value={selectedPatientId}
                  onChange={(e) => setSelectedPatientId(e.target.value)}
                  className="min-h-11 w-full rounded-2xl border border-[var(--line)] bg-[var(--surface)] px-4 text-sm text-[var(--text)]"
                >
                  {patients.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.fullName} ({p.mrn})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        )}

        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-bold uppercase text-[var(--muted)]">
              Body Location
            </label>
            <select
              value={bodyLocation}
              onChange={(e) => setBodyLocation(e.target.value)}
              className="min-h-11 w-full rounded-2xl border border-[var(--line)] bg-[var(--surface-2)] px-4 text-sm text-[var(--text)]"
            >
              {BODY_LOCATIONS.map((loc) => (
                <option key={loc} value={loc}>
                  {loc}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-bold uppercase text-[var(--muted)]">
              Lesion Image(s)
            </label>
            <label className="flex min-h-11 cursor-pointer items-center gap-2 rounded-2xl border border-dashed border-[var(--teal)] bg-[var(--teal-pale)]/40 px-4 text-sm font-semibold text-[var(--teal-dark)]">
              <Upload className="h-4 w-4" />
              <span>
                {files.length > 0
                  ? `${files.length} file(s) selected (${files[0].name})`
                  : "Choose JPG / PNG lesion photo"}
              </span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                onChange={(e) => setFiles(Array.from(e.target.files ?? []))}
                className="sr-only"
              />
            </label>
          </div>
        </div>

        {previewUrl && (
          <div className="flex items-center gap-4 rounded-2xl border border-[var(--line)] bg-[var(--surface-2)] p-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={previewUrl}
              alt="Selected skin lesion preview"
              className="h-20 w-20 rounded-xl object-cover"
            />
            <div className="text-xs text-[var(--muted)]">
              <div className="font-bold text-[var(--text)]">Ready for 224×224 DINOv2 Screening</div>
              <div>Photos are automatically resized & compressed in browser before upload.</div>
            </div>
          </div>
        )}

        {running && progressStep && (
          <div className="space-y-2 rounded-2xl border border-[var(--teal)]/30 bg-[var(--teal-pale)]/40 p-3.5">
            <div className="flex items-center gap-2 text-xs font-bold text-[var(--teal-dark)]">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>{progressStep}</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--surface)]">
              <div
                className="h-full bg-[var(--teal)] transition-all duration-200"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        )}

        <button
          type="submit"
          disabled={running}
          className="inline-flex min-h-12 items-center gap-2 rounded-full bg-[var(--teal)] px-7 text-sm font-bold text-white transition-transform hover:bg-[var(--teal-dark)] active:scale-95 disabled:opacity-60"
        >
          {running && <Loader2 className="h-4 w-4 animate-spin" />}
          {running ? "Running 31-class DINOv2 analysis..." : "Run AI Analysis"}
        </button>
      </form>

      {results.map((r) => {
        const top1 = r.aiPredictionsJson[0]?.probability ?? r.aiConfidence;
        const top2 = r.aiPredictionsJson[1]?.probability ?? 0;
        const marginPct = Math.round((top1 - top2) * 100);

        return (
          <div
            key={r.id}
            className="grid gap-6 rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-6 md:grid-cols-[260px_1fr]"
          >
            <div className="space-y-3">
              <AiFocusOverlay
                imageUrl={`/api/files/${r.id}`}
                attentionGrid={r.attentionMapJson}
                showHeatmap={showHeatmap}
                alt="Analyzed lesion"
              />
              <button
                type="button"
                onClick={() => setShowHeatmap((v) => !v)}
                className="flex min-h-10 w-full items-center justify-center gap-2 rounded-xl border border-[var(--line)] bg-[var(--surface-2)] text-xs font-bold text-[var(--text)] active:scale-95"
              >
                <Eye className="h-4 w-4 text-[var(--teal)]" />
                {showHeatmap ? "Hide AI focus map" : "Show AI focus map"}
              </button>
              <div className="rounded-2xl border border-[var(--line)] bg-[var(--bg)] p-3 text-xs text-[var(--muted)]">
                <div className="font-bold text-[var(--text)]">Model Screening Criteria</div>
                <ul className="mt-1.5 space-y-1">
                  <li>
                    • Confidence: <strong>{Math.round(top1 * 100)}%</strong> (Threshold:{" "}
                    {Math.round(confidenceThreshold * 100)}%)
                  </li>
                  <li>
                    • Top-1 vs Top-2 margin: <strong>{marginPct}%</strong> (Min 10%)
                  </li>
                  <li>
                    • Status:{" "}
                    <strong>{r.isUncertain ? "Uncertain — clinical review needed" : "Clear match"}</strong>
                  </li>
                  <li>• Focus Map: 16×16 DINOv2 attention weights</li>
                </ul>
              </div>
            </div>

            <div className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="text-xs font-bold uppercase text-[var(--muted)]">
                    Report {r.reportId} · Model {r.modelVersion} · {r.inferenceMs} ms
                  </div>
                  <h3 className="mt-1 text-2xl font-bold text-[var(--text)]">
                    {r.aiTopLabel} ({Math.round(r.aiConfidence * 100)}%)
                  </h3>
                  {r.isUncertain && (
                    <div className="mt-2 rounded-xl bg-[var(--amber-bg)] p-2.5 text-xs font-bold text-[var(--amber)]">
                      Uncertain prediction (below configured confidence threshold or close runner-up).
                      Clinical exam recommended.
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <RiskBadge riskLevel={r.aiRiskLevel} />
                  <a
                    href={`/api/reports/analysis/${r.id}/pdf`}
                    className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-[var(--line)] px-4 text-xs font-bold text-[var(--text)] hover:border-[var(--teal)]"
                  >
                    <Download className="h-4 w-4 text-[var(--teal)]" />
                    Export PDF
                  </a>
                </div>
              </div>

              <div className="space-y-2.5">
                <div className="text-xs font-bold uppercase text-[var(--muted)]">
                  Top 3 Recognized Conditions & Clinical Criteria (31-class output)
                </div>
                {r.aiPredictionsJson.slice(0, 3).map((p, idx) => {
                  const meta = summaryByDisplayName.get(p.displayName);
                  const description = p.summary || meta?.summary || "Clinical dermatology review advised.";
                  return (
                    <div
                      key={idx}
                      className="space-y-1.5 rounded-2xl border border-[var(--line)] bg-[var(--surface-2)] p-3.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="text-sm font-bold text-[var(--text)]">
                          #{idx + 1} · {p.displayName}
                        </div>
                        <div className="flex items-center gap-2">
                          <RiskBadge riskLevel={p.riskLevel} label={p.riskBadge} />
                          <span className="text-sm font-bold text-[var(--teal)]">
                            {Math.round(p.probability * 100)}%
                          </span>
                        </div>
                      </div>
                      <p className="text-xs leading-relaxed text-[var(--muted)]">{description}</p>
                    </div>
                  );
                })}
              </div>

              <div className="flex items-start gap-2 rounded-2xl border border-[var(--line)] bg-[var(--surface-2)] p-3 text-xs text-[var(--muted)]">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-[var(--teal)]" />
                <span>
                  <strong>ABCDE Dermatologic Criteria:</strong> Evaluate <strong>A</strong>symmetry,{" "}
                  <strong>B</strong>order irregularity, <strong>C</strong>olor variation,{" "}
                  <strong>D</strong>iameter &gt;6mm, and <strong>E</strong>volution over time before
                  finalizing your decision.
                </span>
              </div>

              <div className="space-y-3 rounded-2xl border border-[var(--line)] bg-[var(--bg)] p-4">
                <div className="text-sm font-bold text-[var(--text)]">Doctor Review</div>
                {reviewSaved[r.id] && (
                  <div className="rounded-xl bg-[var(--green-bg)] p-2.5 text-xs font-bold text-[var(--green)]">
                    Saved: {reviewSaved[r.id]}
                  </div>
                )}
                <select
                  value={overrideLabel}
                  onChange={(e) => setOverrideLabel(e.target.value)}
                  className="min-h-10 w-full rounded-xl border border-[var(--line)] bg-[var(--surface)] px-3 text-sm text-[var(--text)]"
                >
                  {labels.map((l) => (
                    <option key={l.index} value={l.displayName}>
                      {l.displayName}
                    </option>
                  ))}
                </select>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Clinical notes & next steps..."
                  className="w-full rounded-xl border border-[var(--line)] bg-[var(--surface)] p-2.5 text-sm text-[var(--text)]"
                />
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={savingReviewFor === r.id}
                    onClick={() => saveDecision(r.id, "CONFIRMED")}
                    className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-[var(--green)] px-4 text-xs font-bold text-white active:scale-95 disabled:opacity-60"
                  >
                    <Check className="h-4 w-4" />
                    Confirm AI Result
                  </button>
                  <button
                    type="button"
                    disabled={savingReviewFor === r.id}
                    onClick={() => saveDecision(r.id, "OVERRIDDEN")}
                    className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-[var(--teal)] px-4 text-xs font-bold text-white active:scale-95 disabled:opacity-60"
                  >
                    Override & Save Notes
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
