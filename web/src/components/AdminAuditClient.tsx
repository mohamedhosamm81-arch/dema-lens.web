"use client";

import React, { useEffect, useRef, useState } from "react";
import { Download } from "lucide-react";

interface AuditRow {
  id: string;
  actorEmail: string;
  actorRole: string;
  action: string;
  targetType: string;
  targetId: string | null;
  ipAddress: string | null;
  createdAt: string;
}

export function AdminAuditClient({
  initialLogs,
  initialTotal = initialLogs.length,
}: {
  initialLogs: AuditRow[];
  initialTotal?: number;
}) {
  const [logs, setLogs] = useState<AuditRow[]>(initialLogs);
  const [actionInput, setActionInput] = useState("");
  const [debouncedAction, setDebouncedAction] = useState("");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(initialTotal);
  const [totalPages, setTotalPages] = useState(Math.max(1, Math.ceil(initialTotal / 50)));
  const [loading, setLoading] = useState(false);
  const firstRender = useRef(true);

  useEffect(() => {
    const t = setTimeout(() => {
      setPage(1);
      setDebouncedAction(actionInput);
    }, 300);
    return () => clearTimeout(t);
  }, [actionInput]);

  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    let cancelled = false;
    async function load() {
      setLoading(true);
      const params = new URLSearchParams({ page: String(page), limit: "50" });
      if (debouncedAction.trim()) params.set("action", debouncedAction.trim());
      const res = await fetch(`/api/admin/audit?${params.toString()}`);
      if (!cancelled && res.ok) {
        const data = (await res.json()) as {
          logs: AuditRow[];
          total: number;
          totalPages: number;
        };
        setLogs(data.logs);
        setTotal(data.total);
        setTotalPages(data.totalPages);
      }
      if (!cancelled) setLoading(false);
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [page, debouncedAction]);

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <input
          type="search"
          value={actionInput}
          onChange={(e) => setActionInput(e.target.value)}
          placeholder="Filter by action (e.g. PATIENT_VIEW, PDF_EXPORT)..."
          className="min-h-11 w-full rounded-2xl border border-[var(--line)] bg-[var(--surface)] px-4 text-sm text-[var(--text)] sm:max-w-sm"
        />
        <a
          href={`/api/admin/audit?format=csv${debouncedAction ? `&action=${encodeURIComponent(debouncedAction)}` : ""}`}
          className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[var(--teal)] px-5 text-sm font-bold text-white hover:bg-[var(--teal-dark)]"
        >
          <Download className="h-4 w-4" />
          Export CSV
        </a>
      </div>

      <div className="overflow-x-auto rounded-3xl border border-[var(--line)] bg-[var(--surface)]">
        <table className="w-full text-start text-xs sm:text-sm">
          <thead className="border-b border-[var(--line)] bg-[var(--surface-2)] text-xs uppercase text-[var(--muted)]">
            <tr>
              <th className="p-3.5 text-start">Timestamp</th>
              <th className="p-3.5 text-start">Actor</th>
              <th className="p-3.5 text-start">Action</th>
              <th className="p-3.5 text-start">Target</th>
              <th className="p-3.5 text-start">IP</th>
            </tr>
          </thead>
          <tbody className={`divide-y divide-[var(--line)] ${loading ? "opacity-60" : ""}`}>
            {logs.map((l) => (
              <tr key={l.id}>
                <td className="p-3.5 text-[var(--muted)]">
                  {l.createdAt.replace("T", " ").slice(0, 19)}
                </td>
                <td className="p-3.5">
                  <div className="font-bold text-[var(--text)]">{l.actorEmail}</div>
                  <div className="text-xs text-[var(--muted)]">{l.actorRole}</div>
                </td>
                <td className="p-3.5 font-mono text-xs font-bold text-[var(--teal-dark)]">
                  {l.action}
                </td>
                <td className="p-3.5 text-[var(--text)]">
                  {l.targetType} {l.targetId ? `(${l.targetId.slice(0, 8)}...)` : ""}
                </td>
                <td className="p-3.5 text-[var(--muted)]">{l.ipAddress ?? "-"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-between text-xs text-[var(--muted)]">
          <span>
            Page {page} of {totalPages} ({total} events)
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
    </div>
  );
}
