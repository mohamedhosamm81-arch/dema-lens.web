"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

interface AdminPatientRow {
  id: string;
  mrn: string;
  fullName: string;
  doctorId: string;
  doctorName: string;
  analysesCount: number;
}

interface DoctorOption {
  id: string;
  name: string;
  email: string;
}

export function AdminPatientsClient({
  patients,
  doctors,
}: {
  patients: AdminPatientRow[];
  doctors: DoctorOption[];
}) {
  const router = useRouter();
  const [rows, setRows] = useState(patients);
  const [msg, setMsg] = useState<string | null>(null);

  async function reassign(patientId: string, newDoctorId: string) {
    setMsg(null);
    const res = await fetch(`/api/admin/patients/${patientId}/reassign`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ doctorId: newDoctorId }),
    });
    if (res.ok) {
      const targetDoc = doctors.find((d) => d.id === newDoctorId);
      setRows((prev) =>
        prev.map((p) =>
          p.id === patientId
            ? { ...p, doctorId: newDoctorId, doctorName: targetDoc?.name ?? p.doctorName }
            : p,
        ),
      );
      setMsg("Patient reassigned.");
      router.refresh();
    }
  }

  return (
    <div className="space-y-4">
      {msg && (
        <div className="rounded-xl bg-[var(--green-bg)] p-3 text-xs font-bold text-[var(--green)]">
          {msg}
        </div>
      )}
      <div className="overflow-x-auto rounded-3xl border border-[var(--line)] bg-[var(--surface)]">
        <table className="w-full text-start text-sm">
          <thead className="border-b border-[var(--line)] bg-[var(--surface-2)] text-xs uppercase text-[var(--muted)]">
            <tr>
              <th className="p-4 text-start">Patient</th>
              <th className="p-4 text-start">MRN</th>
              <th className="p-4 text-start">Analyses</th>
              <th className="p-4 text-start">Assigned Doctor</th>
              <th className="p-4 text-end">Reassign</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--line)]">
            {rows.map((p) => (
              <tr key={p.id}>
                <td className="p-4 font-bold text-[var(--text)]">
                  <Link href={`/patients/${p.id}`} className="hover:text-[var(--teal)]">
                    {p.fullName}
                  </Link>
                </td>
                <td className="p-4 text-[var(--muted)]">{p.mrn}</td>
                <td className="p-4 text-[var(--text)]">{p.analysesCount}</td>
                <td className="p-4 text-[var(--text)]">{p.doctorName}</td>
                <td className="p-4 text-end">
                  <select
                    aria-label={`Reassign ${p.fullName}`}
                    value={p.doctorId}
                    onChange={(e) => reassign(p.id, e.target.value)}
                    className="min-h-9 rounded-xl border border-[var(--line)] bg-[var(--surface-2)] px-3 text-xs font-semibold text-[var(--text)]"
                  >
                    {doctors.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
