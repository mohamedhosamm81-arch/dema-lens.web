"use client";

import React, { useState } from "react";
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

export function AdminAuditClient({ initialLogs }: { initialLogs: AuditRow[] }) {
  const [actionFilter, setActionFilter] = useState("");
  const filtered = actionFilter
    ? initialLogs.filter((l) => l.action.toLowerCase().includes(actionFilter.toLowerCase()))
    : initialLogs;

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <input
          type="search"
          value={actionFilter}
          onChange={(e) => setActionFilter(e.target.value)}
          placeholder="Filter by action (e.g. PATIENT_VIEW, PDF_EXPORT)..."
          className="min-h-11 w-full rounded-2xl border border-[var(--line)] bg-[var(--surface)] px-4 text-sm text-[var(--text)] sm:max-w-sm"
        />
        <a
          href="/api/admin/audit?format=csv"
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
          <tbody className="divide-y divide-[var(--line)]">
            {filtered.map((l) => (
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
    </div>
  );
}
