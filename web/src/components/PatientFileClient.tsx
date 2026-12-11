"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, Download, Eye, GitCompare, Plus } from "lucide-react";
import type { SkinConditionLabel } from "@/lib/labels";
import { AiFocusOverlay, MedicalDisclaimerBanner, RiskBadge } from "./DermaUi";
import { useToast } from "./ToastProvider";

export interface AnalysisItem {
  id: string;
  reportId: string;
  bodyLocation: string;
  aiTopLabel: string;
  aiConfidence: number;
  aiRiskLevel: string;
  aiPredictionsJson: Array<{
    displayName: string;
    probability: number;
    riskLevel: string;
    riskBadge: string;
  }>;
  attentionMapJson: number[] | null;
  isUncertain: boolean;
  modelVersion: string;
  reviewStatus: "PENDING" | "CONFIRMED" | "OVERRIDDEN";
  doctorDecisionLabel: string | null;
  doctorNotes: string | null;
  createdAt: string;
}

export interface PatientDetail {
  id: string;
  mrn: string;
  fullName: string;
  age: number | null;
  sex: string | null;
  skinToneIndex: number;
  notes: string | null;
}

export function PatientFileClient({
  patient,
  initialAnalyses,
  labels,
}: {
  patient: PatientDetail;
  initialAnalyses: AnalysisItem[];
  labels: SkinConditionLabel[];
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const [analyses, setAnalyses] = useState<AnalysisItem[]>(initialAnalyses);
  const [locationFilter, setLocationFilter] = useState<string>("ALL");
  const [showHeatmapFor, setShowHeatmapFor] = useState<Record<string, boolean>>({});
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [overrideLabel, setOverrideLabel] = useState<string>(labels[0]?.displayName ?? "");
  const [doctorNotes, setDoctorNotes] = useState("");
  const [savingId, setSavingId] = useState<string | null>(null);
  const [compareMode, setCompareMode] = useState(false);

  const locations = useMemo(() => {
    const set = new Set(analyses.map((a) => a.bodyLocation));
    return ["ALL", ...Array.from(set)];
  }, [analyses]);

  const filtered = useMemo(() => {
    if (locationFilter === "ALL") return analyses;
    return analyses.filter((a) => a.bodyLocation === locationFilter);
  }, [analyses, locationFilter]);

  async function submitReview(analysisId: string, decision: "CONFIRMED" | "OVERRIDDEN") {
    if (savingId) return;
    setSavingId(analysisId);
    const prevList = analyses;
    const target = analyses.find((item) => item.id === analysisId);
    const optimisticLabel = decision === "CONFIRMED" ? target?.aiTopLabel ?? null : overrideLabel;

    // Optimistic update (< 100ms feedback)
    setAnalyses((prev) =>
      prev.map((item) =>
        item.id === analysisId
          ? {
              ...item,
              reviewStatus: decision,
              doctorDecisionLabel: optimisticLabel,
              doctorNotes: doctorNotes.trim() || null,
            }
          : item,
      ),
    );
    setReviewingId(null);

    try {
      const res = await fetch(`/api/analyses/${analysisId}/review`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          decision,
          doctorDecisionLabel: decision === "OVERRIDDEN" ? overrideLabel : undefined,
          doctorNotes,
        }),
      });
      if (res.status === 401) {
        router.push("/login");
        return;
      }
      if (!res.ok) {
        setAnalyses(prevList);
        showToast("Could not save clinician decision.", "error");
        return;
      }
      const data = (await res.json()) as { analysis: AnalysisItem };
      setAnalyses((prev) =>
        prev.map((item) =>
          item.id === analysisId
            ? {
                ...item,
                reviewStatus: data.analysis.reviewStatus,
                doctorDecisionLabel: data.analysis.doctorDecisionLabel,
                doctorNotes: data.analysis.doctorNotes,
              }
            : item,
        ),
      );
      setDoctorNotes("");
      showToast("Clinician review saved.", "success");
    } finally {
      setSavingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <MedicalDisclaimerBanner compact />

      <div className="flex flex-col gap-4 rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold text-[var(--text)]">{patient.fullName}</h2>
          <div className="mt-1 text-sm text-[var(--muted)]">
            {patient.mrn} · {patient.age ? `${patient.age} yrs` : "Age N/A"} ·{" "}
            {patient.sex ?? "N/A"} · Fitzpatrick Type {patient.skinToneIndex}
          </div>
          {patient.notes && <p className="mt-2 text-xs text-[var(--muted)]">{patient.notes}</p>}
        </div>

        <div className="flex flex-wrap gap-2">
          <a
            href={`/api/reports/patient/${patient.id}/pdf`}
            className="inline-flex min-h-11 items-center gap-2 rounded-full border border-[var(--line)] bg-[var(--surface-2)] px-4 text-sm font-bold text-[var(--text)] hover:border-[var(--teal)]"
          >
            <Download className="h-4 w-4 text-[var(--teal)]" />
            Full File PDF
          </a>
          <Link
            href={`/patients/${patient.id}/analyze`}
            className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[var(--teal)] px-5 text-sm font-bold text-white hover:bg-[var(--teal-dark)]"
          >
            <Plus className="h-4 w-4" />
            New Analysis
          </Link>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {locations.map((loc) => (
            <button
              key={loc}
              type="button"
              onClick={() => setLocationFilter(loc)}
              className={`min-h-9 rounded-full px-4 text-xs font-bold active:scale-95 ${
                locationFilter === loc
                  ? "bg-[var(--teal)] text-white"
                  : "border border-[var(--line)] bg-[var(--surface)] text-[var(--text)]"
              }`}
            >
              {loc === "ALL" ? `All sites (${analyses.length})` : loc}
            </button>
          ))}
        </div>

        {filtered.length >= 2 && (
          <button
            type="button"
            onClick={() => setCompareMode((v) => !v)}
            className={`inline-flex min-h-9 items-center gap-1.5 rounded-full border px-4 text-xs font-bold active:scale-95 ${
              compareMode
                ? "border-[var(--teal)] bg-[var(--teal-pale)] text-[var(--teal-dark)]"
                : "border-[var(--line)] bg-[var(--surface)] text-[var(--text)]"
            }`}
          >
            <GitCompare className="h-3.5 w-3.5" />
            {compareMode ? "Timeline View" : "Compare Lesion Over Time"}
          </button>
        )}
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-8 text-center text-sm text-[var(--muted)]">
          No analyses recorded for this patient yet.
        </div>
      ) : compareMode ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((a) => (
            <div
              key={a.id}
              className="space-y-3 rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-4"
            >
              <div className="flex items-center justify-between text-xs text-[var(--muted)]">
                <span className="font-bold text-[var(--text)]">{a.bodyLocation}</span>
                <span>{a.createdAt.slice(0, 10)}</span>
              </div>
              <AiFocusOverlay
                imageUrl={`/api/files/${a.id}`}
                attentionGrid={a.attentionMapJson}
                showHeatmap={Boolean(showHeatmapFor[a.id])}
                alt={`${a.bodyLocation} scan`}
              />
              <div className="flex items-center justify-between">
                <div className="text-sm font-bold text-[var(--text)]">
                  {a.aiTopLabel} ({Math.round(a.aiConfidence * 100)}%)
                </div>
                <RiskBadge riskLevel={a.aiRiskLevel} />
              </div>
              <div className="text-xs text-[var(--muted)]">
                Decision: {a.doctorDecisionLabel ?? "Pending review"} ({a.reviewStatus})
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((a) => (
            <div
              key={a.id}
              className="grid gap-5 rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-5 md:grid-cols-[220px_1fr]"
            >
              <div className="space-y-2">
                <AiFocusOverlay
                  imageUrl={`/api/files/${a.id}`}
                  attentionGrid={a.attentionMapJson}
                  showHeatmap={Boolean(showHeatmapFor[a.id])}
                  alt={`${a.bodyLocation} lesion`}
                />
                {a.attentionMapJson && (
                  <button
                    type="button"
                    onClick={() =>
                      setShowHeatmapFor((prev) => ({ ...prev, [a.id]: !prev[a.id] }))
                    }
                    className="flex min-h-9 w-full items-center justify-center gap-1.5 rounded-xl border border-[var(--line)] bg-[var(--surface-2)] text-xs font-bold text-[var(--text)] active:scale-95"
                  >
                    <Eye className="h-3.5 w-3.5 text-[var(--teal)]" />
                    {showHeatmapFor[a.id] ? "Hide AI focus map" : "Show AI focus map"}
                  </button>
                )}
              </div>

              <div className="space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold uppercase text-[var(--muted)]">
                      {a.bodyLocation} · {a.createdAt.slice(0, 10)} · {a.reportId} ·{" "}
                      {a.modelVersion}
                    </div>
                    <h3 className="mt-1 text-lg font-bold text-[var(--text)]">
                      {a.aiTopLabel} ({Math.round(a.aiConfidence * 100)}%)
                      {a.isUncertain && (
                        <span className="ms-2 rounded-full bg-[var(--amber-bg)] px-2.5 py-0.5 text-xs font-bold text-[var(--amber)]">
                          Uncertain
                        </span>
                      )}
                    </h3>
                  </div>
                  <div className="flex items-center gap-2">
                    <RiskBadge riskLevel={a.aiRiskLevel} />
                    <a
                      href={`/api/reports/analysis/${a.id}/pdf`}
                      className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-[var(--line)] px-3 text-xs font-bold text-[var(--text)] hover:border-[var(--teal)]"
                    >
                      <Download className="h-3.5 w-3.5 text-[var(--teal)]" />
                      PDF
                    </a>
                  </div>
                </div>

                <div className="grid gap-2 sm:grid-cols-3">
                  {(a.aiPredictionsJson ?? []).slice(0, 3).map((p, idx) => (
                    <div
                      key={idx}
                      className="rounded-2xl border border-[var(--line)] bg-[var(--surface-2)] p-3 text-xs"
                    >
                      <div className="font-bold text-[var(--text)]">
                        #{idx + 1} {p.displayName}
                      </div>
                      <div className="mt-0.5 text-[var(--muted)]">
                        {Math.round(p.probability * 100)}% · {p.riskBadge}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="rounded-2xl border border-[var(--line)] bg-[var(--bg)] p-3.5 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="text-xs font-bold uppercase text-[var(--muted)]">
                        Clinician Review ({a.reviewStatus}):{" "}
                      </span>
                      <span className="font-bold text-[var(--text)]">
                        {a.doctorDecisionLabel ?? "Awaiting decision"}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setReviewingId(reviewingId === a.id ? null : a.id);
                        setDoctorNotes(a.doctorNotes ?? "");
                        setOverrideLabel(a.doctorDecisionLabel ?? a.aiTopLabel);
                      }}
                      className="text-xs font-bold text-[var(--teal)] hover:underline"
                    >
                      {reviewingId === a.id ? "Close" : "Review / Edit decision"}
                    </button>
                  </div>
                  {a.doctorNotes && (
                    <p className="mt-1 text-xs text-[var(--muted)]">Notes: {a.doctorNotes}</p>
                  )}

                  {reviewingId === a.id && (
                    <div className="mt-3 space-y-3 border-t border-[var(--line)] pt-3">
                      <div>
                        <label className="mb-1 block text-xs font-bold text-[var(--muted)]">
                          Override Condition (if overriding AI)
                        </label>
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
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-bold text-[var(--muted)]">
                          Clinical Notes
                        </label>
                        <textarea
                          rows={2}
                          value={doctorNotes}
                          onChange={(e) => setDoctorNotes(e.target.value)}
                          placeholder="Enter clinical observations or follow-up plan..."
                          className="w-full rounded-xl border border-[var(--line)] bg-[var(--surface)] p-2.5 text-sm text-[var(--text)]"
                        />
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={savingId === a.id}
                          onClick={() => submitReview(a.id, "CONFIRMED")}
                          className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-[var(--green)] px-4 text-xs font-bold text-white active:scale-95"
                        >
                          <Check className="h-3.5 w-3.5" />
                          Confirm AI Result
                        </button>
                        <button
                          type="button"
                          disabled={savingId === a.id}
                          onClick={() => submitReview(a.id, "OVERRIDDEN")}
                          className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-[var(--teal)] px-4 text-xs font-bold text-white active:scale-95"
                        >
                          Save Override & Notes
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
