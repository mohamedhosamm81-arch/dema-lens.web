"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Archive, ArchiveRestore, Edit3, Plus, RefreshCw, Search, UserPlus } from "lucide-react";
import { RiskBadge } from "./DermaUi";
import { useToast } from "./ToastProvider";

interface PatientRow {
  id: string;
  mrn: string;
  fullName: string;
  age: number | null;
  sex: string | null;
  skinToneIndex: number;
  notes: string | null;
  isArchived: boolean;
  _count: { analyses: number };
  analyses: Array<{
    id: string;
    aiTopLabel: string;
    aiConfidence: number;
    aiRiskLevel: string;
    reviewStatus: string;
  }>;
}

const DRAFT_KEY = "dermalens_new_patient_draft";

export function PatientsClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { showToast } = useToast();

  const initialQ = searchParams.get("q") ?? "";
  const initialStatus =
    (searchParams.get("status") as "active" | "archived" | "needs_review" | "all") || "active";
  const initialPage = Math.max(1, Number(searchParams.get("page") ?? 1) || 1);

  const [patients, setPatients] = useState<PatientRow[]>([]);
  const [qInput, setQInput] = useState(initialQ);
  const [debouncedQ, setDebouncedQ] = useState(initialQ);
  const [status, setStatus] = useState<"active" | "archived" | "needs_review" | "all">(
    initialStatus,
  );
  const [page, setPage] = useState(initialPage);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [fetchErr, setFetchErr] = useState<string | null>(null);

  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<PatientRow | null>(null);
  const [fullName, setFullName] = useState("");
  const [age, setAge] = useState("");
  const [sex, setSex] = useState("Female");
  const [skinToneIndex, setSkinToneIndex] = useState(2);
  const [notes, setNotes] = useState("");
  const [formErr, setFormErr] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // 300ms search debounce
  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      setPage(1);
      setDebouncedQ(qInput);
    }, 300);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [qInput]);

  // Persist filters & page in URL
  useEffect(() => {
    const params = new URLSearchParams();
    if (status !== "active") params.set("status", status);
    if (debouncedQ.trim()) params.set("q", debouncedQ.trim());
    if (page > 1) params.set("page", String(page));
    const qs = params.toString();
    router.replace(qs ? `/patients?${qs}` : "/patients", { scroll: false });
  }, [status, debouncedQ, page, router]);

  // Autosave new-patient draft
  useEffect(() => {
    if (!showModal || editing) return;
    localStorage.setItem(
      DRAFT_KEY,
      JSON.stringify({ fullName, age, sex, skinToneIndex, notes }),
    );
  }, [showModal, editing, fullName, age, sex, skinToneIndex, notes]);

  const loadPatients = useCallback(async () => {
    setLoading(true);
    setFetchErr(null);
    try {
      const params = new URLSearchParams({ status, page: String(page), limit: "24" });
      if (debouncedQ.trim()) params.set("q", debouncedQ.trim());
      const res = await fetch(`/api/patients?${params.toString()}`);
      if (res.status === 401) {
        router.push("/login");
        return;
      }
      if (!res.ok) {
        setFetchErr("Could not load patients list.");
        return;
      }
      const data = (await res.json()) as {
        patients: PatientRow[];
        total: number;
        totalPages: number;
      };
      setPatients(data.patients);
      setTotal(data.total);
      setTotalPages(data.totalPages);
    } catch {
      setFetchErr("Network error loading patients.");
    } finally {
      setLoading(false);
    }
  }, [debouncedQ, status, page, router]);

  useEffect(() => {
    loadPatients();
  }, [loadPatients]);

  function openCreate() {
    setEditing(null);
    try {
      const draftRaw = localStorage.getItem(DRAFT_KEY);
      if (draftRaw) {
        const d = JSON.parse(draftRaw) as {
          fullName?: string;
          age?: string;
          sex?: string;
          skinToneIndex?: number;
          notes?: string;
        };
        setFullName(d.fullName ?? "");
        setAge(d.age ?? "");
        setSex(d.sex ?? "Female");
        setSkinToneIndex(d.skinToneIndex ?? 2);
        setNotes(d.notes ?? "");
      } else {
        setFullName("");
        setAge("");
        setSex("Female");
        setSkinToneIndex(2);
        setNotes("");
      }
    } catch {
      setFullName("");
      setAge("");
      setSex("Female");
      setSkinToneIndex(2);
      setNotes("");
    }
    setFormErr(null);
    setShowModal(true);
  }

  function openEdit(p: PatientRow) {
    setEditing(p);
    setFullName(p.fullName);
    setAge(p.age ? String(p.age) : "");
    setSex(p.sex ?? "Female");
    setSkinToneIndex(p.skinToneIndex);
    setNotes(p.notes ?? "");
    setFormErr(null);
    setShowModal(true);
  }

  async function savePatient(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    if (!fullName.trim()) {
      setFormErr("Patient full name is required.");
      return;
    }
    setFormErr(null);
    setSaving(true);

    const payload = {
      fullName: fullName.trim(),
      age: age ? Number(age) : null,
      sex,
      skinToneIndex,
      notes,
    };

    try {
      if (editing) {
        // Optimistic edit update
        const previous = patients;
        setPatients((prev) =>
          prev.map((item) =>
            item.id === editing.id
              ? {
                  ...item,
                  fullName: payload.fullName,
                  age: payload.age,
                  sex: payload.sex,
                  skinToneIndex: payload.skinToneIndex,
                  notes: payload.notes,
                }
              : item,
          ),
        );
        setShowModal(false);

        const res = await fetch(`/api/patients/${editing.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        if (!res.ok) {
          setPatients(previous);
          showToast("Failed to update patient.", "error");
          return;
        }
        showToast("Patient details updated.", "success");
      } else {
        const res = await fetch("/api/patients", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        if (!res.ok) {
          const data = (await res.json()) as { error?: string };
          setFormErr(data.error || "Could not create patient.");
          return;
        }
        localStorage.removeItem(DRAFT_KEY);
        setShowModal(false);
        showToast("Patient created.", "success");
        await loadPatients();
      }
    } finally {
      setSaving(false);
    }
  }

  async function toggleArchive(p: PatientRow) {
    const nextArchived = !p.isArchived;
    const prevList = patients;

    // Optimistic update
    setPatients((prev) =>
      status === "active" && nextArchived
        ? prev.filter((item) => item.id !== p.id)
        : prev.map((item) => (item.id === p.id ? { ...item, isArchived: nextArchived } : item)),
    );

    const res = await fetch(`/api/patients/${p.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isArchived: nextArchived }),
    });

    if (!res.ok) {
      setPatients(prevList);
      showToast("Failed to update archive status.", "error");
      return;
    }

    showToast(
      nextArchived ? `${p.fullName} archived.` : `${p.fullName} restored.`,
      "success",
      {
        actionLabel: "Undo",
        onAction: async () => {
          await fetch(`/api/patients/${p.id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ isArchived: !nextArchived }),
          });
          await loadPatients();
        },
      },
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 sm:max-w-sm">
          <Search className="pointer-events-none absolute start-3.5 top-3.5 h-4 w-4 text-[var(--muted)]" />
          <input
            type="search"
            value={qInput}
            onChange={(e) => setQInput(e.target.value)}
            placeholder="Search by patient name or MRN..."
            className="min-h-11 w-full rounded-2xl border border-[var(--line)] bg-[var(--surface)] ps-10 pe-4 text-sm text-[var(--text)] outline-none focus:border-[var(--teal)]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(["active", "needs_review", "archived", "all"] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => {
                setPage(1);
                setStatus(tab);
              }}
              className={`min-h-10 rounded-full px-4 text-xs font-bold transition-transform active:scale-95 ${
                status === tab
                  ? "bg-[var(--teal)] text-white"
                  : "border border-[var(--line)] bg-[var(--surface)] text-[var(--text)] hover:bg-[var(--surface-2)]"
              }`}
            >
              {tab === "needs_review" ? "Needs review" : tab.charAt(0).toUpperCase() + tab.slice(1)}
            </button>
          ))}

          <button
            type="button"
            onClick={openCreate}
            className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[var(--teal)] px-5 text-sm font-bold text-white transition-transform hover:bg-[var(--teal-dark)] active:scale-95"
          >
            <UserPlus className="h-4 w-4" />
            New patient
          </button>
        </div>
      </div>

      {fetchErr ? (
        <div className="flex items-center justify-between rounded-3xl border border-[var(--red)]/30 bg-[var(--red-bg)] p-5 text-sm text-[var(--red)]">
          <span>{fetchErr}</span>
          <button
            type="button"
            onClick={loadPatients}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-white/80 px-4 text-xs font-bold text-[var(--red)]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Retry
          </button>
        </div>
      ) : loading ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-44 animate-pulse rounded-3xl bg-[var(--surface-2)]" />
          ))}
        </div>
      ) : patients.length === 0 ? (
        <div className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-8 text-center">
          <p className="text-sm text-[var(--muted)]">No matching patients found.</p>
        </div>
      ) : (
        <>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {patients.map((p) => {
              const latest = p.analyses[0];
              return (
                <div
                  key={p.id}
                  className="flex flex-col justify-between rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-5"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <Link
                          href={`/patients/${p.id}`}
                          className="truncate text-base font-bold text-[var(--text)] hover:text-[var(--teal)]"
                        >
                          {p.fullName}
                        </Link>
                        <div className="mt-0.5 text-xs font-medium text-[var(--muted)]">
                          {p.mrn} · {p.age ? `${p.age}y` : "Age N/A"} · {p.sex ?? "N/A"} ·{" "}
                          {p._count.analyses} scans
                        </div>
                      </div>
                      {latest && <RiskBadge riskLevel={latest.aiRiskLevel} />}
                    </div>

                    {latest && (
                      <div className="mt-3 rounded-2xl bg-[var(--surface-2)] p-3 text-xs">
                        <div className="font-bold text-[var(--text)]">
                          Latest: {latest.aiTopLabel} ({Math.round(latest.aiConfidence * 100)}%)
                        </div>
                        <div className="text-[var(--muted)]">Review: {latest.reviewStatus}</div>
                      </div>
                    )}
                  </div>

                  <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[var(--line)] pt-3">
                    <Link
                      href={`/patients/${p.id}`}
                      className="inline-flex min-h-9 items-center rounded-full bg-[var(--teal-pale)] px-3.5 text-xs font-bold text-[var(--teal-dark)]"
                    >
                      Open file
                    </Link>
                    <Link
                      href={`/patients/${p.id}/analyze`}
                      className="inline-flex min-h-9 items-center gap-1 rounded-full bg-[var(--teal)] px-3.5 text-xs font-bold text-white"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Analyze
                    </Link>
                    <button
                      type="button"
                      onClick={() => openEdit(p)}
                      className="inline-flex min-h-9 items-center gap-1 rounded-full border border-[var(--line)] px-3 text-xs font-semibold text-[var(--text)] active:scale-95"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleArchive(p)}
                      className="inline-flex min-h-9 items-center gap-1 rounded-full border border-[var(--line)] px-3 text-xs font-semibold text-[var(--muted)] active:scale-95"
                    >
                      {p.isArchived ? (
                        <>
                          <ArchiveRestore className="h-3.5 w-3.5" />
                          Restore
                        </>
                      ) : (
                        <>
                          <Archive className="h-3.5 w-3.5" />
                          Archive
                        </>
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-between pt-2 text-xs text-[var(--muted)]">
              <span>
                Showing page {page} of {totalPages} ({total} patients)
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="min-h-9 rounded-full border border-[var(--line)] px-4 font-bold text-[var(--text)] disabled:opacity-40"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="min-h-9 rounded-full border border-[var(--line)] px-4 font-bold text-[var(--text)] disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={savePatient}
            className="w-full max-w-md space-y-4 rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-6 shadow-xl"
          >
            <h2 className="text-lg font-bold text-[var(--text)]">
              {editing ? "Edit Patient" : "Create New Patient"}
            </h2>
            {formErr && (
              <div className="rounded-xl bg-[var(--red-bg)] p-3 text-xs font-semibold text-[var(--red)]">
                {formErr}
              </div>
            )}
            <div>
              <label className="mb-1 block text-xs font-bold uppercase text-[var(--muted)]">
                Full Name
              </label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="min-h-11 w-full rounded-2xl border border-[var(--line)] bg-[var(--surface-2)] px-4 text-sm text-[var(--text)]"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-bold uppercase text-[var(--muted)]">
                  Age
                </label>
                <input
                  type="number"
                  min={0}
                  max={120}
                  value={age}
                  onChange={(e) => setAge(e.target.value)}
                  className="min-h-11 w-full rounded-2xl border border-[var(--line)] bg-[var(--surface-2)] px-4 text-sm text-[var(--text)]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold uppercase text-[var(--muted)]">
                  Sex
                </label>
                <select
                  value={sex}
                  onChange={(e) => setSex(e.target.value)}
                  className="min-h-11 w-full rounded-2xl border border-[var(--line)] bg-[var(--surface-2)] px-3 text-sm text-[var(--text)]"
                >
                  <option value="Female">Female</option>
                  <option value="Male">Male</option>
                  <option value="Other">Other</option>
                </select>
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold uppercase text-[var(--muted)]">
                Fitzpatrick Skin Tone (Type {skinToneIndex})
              </label>
              <input
                type="range"
                min={1}
                max={6}
                value={skinToneIndex}
                onChange={(e) => setSkinToneIndex(Number(e.target.value))}
                className="w-full accent-[var(--teal)]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold uppercase text-[var(--muted)]">
                Clinical Notes
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full rounded-2xl border border-[var(--line)] bg-[var(--surface-2)] p-3 text-sm text-[var(--text)]"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="min-h-10 rounded-full border border-[var(--line)] px-5 text-sm font-semibold text-[var(--text)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="min-h-10 rounded-full bg-[var(--teal)] px-5 text-sm font-bold text-white disabled:opacity-60"
              >
                {saving ? "Saving..." : editing ? "Save changes" : "Create patient"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
