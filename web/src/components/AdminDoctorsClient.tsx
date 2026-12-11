"use client";

import React, { useCallback, useEffect, useState } from "react";
import { KeyRound, UserPlus, UserX, UserCheck } from "lucide-react";

interface DoctorRow {
  id: string;
  email: string;
  name: string;
  specialty: string;
  isActive: boolean;
  mustChangePassword: boolean;
  _count: { patients: number; analyses: number };
}

export function AdminDoctorsClient() {
  const [doctors, setDoctors] = useState<DoctorRow[]>([]);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [specialty, setSpecialty] = useState("Dermatology");
  const [password, setPassword] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await fetch("/api/admin/doctors");
    if (res.ok) {
      const data = (await res.json()) as { doctors: DoctorRow[] };
      setDoctors(data.doctors);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function createDoctor(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    setErr(null);
    const res = await fetch("/api/admin/doctors", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, email, specialty, password }),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) {
      setErr(data.error || "Could not create doctor.");
      return;
    }
    setName("");
    setEmail("");
    setPassword("");
    setMsg("Doctor account created (temporary password requires change on first login).");
    await load();
  }

  async function toggleActive(doc: DoctorRow) {
    await fetch(`/api/admin/doctors/${doc.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: !doc.isActive }),
    });
    await load();
  }

  async function resetPw(doc: DoctorRow) {
    const newPw = window.prompt(`Enter temporary password for ${doc.email} (min 10 chars, upper+lower+number):`);
    if (!newPw) return;
    const res = await fetch(`/api/admin/doctors/${doc.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ resetPassword: newPw }),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) {
      setErr(data.error || "Reset failed.");
      return;
    }
    setMsg(`Password reset for ${doc.email}.`);
    await load();
  }

  return (
    <div className="space-y-6">
      <form
        onSubmit={createDoctor}
        className="space-y-4 rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-6"
      >
        <h2 className="flex items-center gap-2 text-lg font-bold text-[var(--text)]">
          <UserPlus className="h-5 w-5 text-[var(--teal)]" />
          Create Doctor Account
        </h2>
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
        <div className="grid gap-3 md:grid-cols-4">
          <input
            type="text"
            required
            placeholder="Dr. Full Name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="min-h-11 rounded-2xl border border-[var(--line)] bg-[var(--surface-2)] px-4 text-sm text-[var(--text)]"
          />
          <input
            type="text"
            required
            placeholder="Username or email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="min-h-11 rounded-2xl border border-[var(--line)] bg-[var(--surface-2)] px-4 text-sm text-[var(--text)]"
          />
          <input
            type="text"
            placeholder="Specialty"
            value={specialty}
            onChange={(e) => setSpecialty(e.target.value)}
            className="min-h-11 rounded-2xl border border-[var(--line)] bg-[var(--surface-2)] px-4 text-sm text-[var(--text)]"
          />
          <input
            type="password"
            required
            placeholder="Password (min 4 chars)"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="min-h-11 rounded-2xl border border-[var(--line)] bg-[var(--surface-2)] px-4 text-sm text-[var(--text)]"
          />
        </div>
        <button
          type="submit"
          className="min-h-11 rounded-full bg-[var(--teal)] px-6 text-sm font-bold text-white hover:bg-[var(--teal-dark)]"
        >
          Create doctor
        </button>
      </form>

      <div className="overflow-x-auto rounded-3xl border border-[var(--line)] bg-[var(--surface)]">
        <table className="w-full text-start text-sm">
          <thead className="border-b border-[var(--line)] bg-[var(--surface-2)] text-xs uppercase text-[var(--muted)]">
            <tr>
              <th className="p-4 text-start">Doctor</th>
              <th className="p-4 text-start">Specialty</th>
              <th className="p-4 text-start">Patients / Scans</th>
              <th className="p-4 text-start">Status</th>
              <th className="p-4 text-end">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--line)]">
            {doctors.map((d) => (
              <tr key={d.id}>
                <td className="p-4">
                  <div className="font-bold text-[var(--text)]">{d.name}</div>
                  <div className="text-xs text-[var(--muted)]">{d.email}</div>
                </td>
                <td className="p-4 text-[var(--muted)]">{d.specialty}</td>
                <td className="p-4 text-[var(--text)]">
                  {d._count.patients} patients · {d._count.analyses} scans
                </td>
                <td className="p-4">
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-bold ${
                      d.isActive
                        ? "bg-[var(--green-bg)] text-[var(--green)]"
                        : "bg-[var(--red-bg)] text-[var(--red)]"
                    }`}
                  >
                    {d.isActive ? "Active" : "Deactivated"}
                  </span>
                </td>
                <td className="p-4 text-end">
                  <div className="inline-flex gap-2">
                    <button
                      type="button"
                      onClick={() => resetPw(d)}
                      className="inline-flex min-h-9 items-center gap-1 rounded-full border border-[var(--line)] px-3 text-xs font-bold text-[var(--text)]"
                    >
                      <KeyRound className="h-3.5 w-3.5" />
                      Reset PW
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleActive(d)}
                      className="inline-flex min-h-9 items-center gap-1 rounded-full border border-[var(--line)] px-3 text-xs font-bold text-[var(--text)]"
                    >
                      {d.isActive ? (
                        <>
                          <UserX className="h-3.5 w-3.5 text-[var(--red)]" />
                          Deactivate
                        </>
                      ) : (
                        <>
                          <UserCheck className="h-3.5 w-3.5 text-[var(--green)]" />
                          Activate
                        </>
                      )}
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
