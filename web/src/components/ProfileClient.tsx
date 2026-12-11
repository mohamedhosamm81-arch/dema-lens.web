"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import type { ShellUser } from "./PortalShell";

export function ProfileClient({ user }: { user: ShellUser }) {
  const router = useRouter();
  const [name, setName] = useState(user.name);
  const [specialty, setSpecialty] = useState(user.specialty);
  const [profileMsg, setProfileMsg] = useState<string | null>(null);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [pwMsg, setPwMsg] = useState<string | null>(null);
  const [pwErr, setPwErr] = useState<string | null>(null);

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    setProfileMsg(null);
    const res = await fetch("/api/auth/me", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, specialty }),
    });
    if (res.ok) {
      setProfileMsg("Profile updated.");
      router.refresh();
    }
  }

  async function changePassword(e: React.FormEvent) {
    e.preventDefault();
    setPwMsg(null);
    setPwErr(null);
    const res = await fetch("/api/auth/change-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ currentPassword, newPassword }),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) {
      setPwErr(data.error || "Failed to update password.");
      return;
    }
    setCurrentPassword("");
    setNewPassword("");
    setPwMsg("Password updated successfully.");
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <form
        onSubmit={saveProfile}
        className="space-y-4 rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-6"
      >
        <h2 className="text-lg font-bold text-[var(--text)]">Account Profile</h2>
        <div className="text-xs text-[var(--muted)]">
          Signed in as <strong>{user.email}</strong> ({user.role})
        </div>
        {profileMsg && (
          <div className="rounded-xl bg-[var(--green-bg)] p-3 text-sm font-medium text-[var(--green)]">
            {profileMsg}
          </div>
        )}
        <div>
          <label className="mb-1 block text-xs font-bold uppercase text-[var(--muted)]">
            Full Name
          </label>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="min-h-11 w-full rounded-2xl border border-[var(--line)] bg-[var(--surface-2)] px-4 text-sm text-[var(--text)]"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-bold uppercase text-[var(--muted)]">
            Specialty / Department
          </label>
          <input
            type="text"
            value={specialty}
            onChange={(e) => setSpecialty(e.target.value)}
            className="min-h-11 w-full rounded-2xl border border-[var(--line)] bg-[var(--surface-2)] px-4 text-sm text-[var(--text)]"
          />
        </div>
        <button
          type="submit"
          className="min-h-11 rounded-full bg-[var(--teal)] px-6 text-sm font-bold text-white hover:bg-[var(--teal-dark)]"
        >
          Save profile
        </button>
      </form>

      <form
        onSubmit={changePassword}
        className="space-y-4 rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-6"
      >
        <h2 className="text-lg font-bold text-[var(--text)]">Change Password</h2>
        {pwMsg && (
          <div className="rounded-xl bg-[var(--green-bg)] p-3 text-sm font-medium text-[var(--green)]">
            {pwMsg}
          </div>
        )}
        {pwErr && (
          <div className="rounded-xl bg-[var(--red-bg)] p-3 text-sm font-medium text-[var(--red)]">
            {pwErr}
          </div>
        )}
        <div>
          <label className="mb-1 block text-xs font-bold uppercase text-[var(--muted)]">
            Current Password
          </label>
          <input
            type="password"
            required
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            className="min-h-11 w-full rounded-2xl border border-[var(--line)] bg-[var(--surface-2)] px-4 text-sm text-[var(--text)]"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-bold uppercase text-[var(--muted)]">
            New Password
          </label>
          <input
            type="password"
            required
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            className="min-h-11 w-full rounded-2xl border border-[var(--line)] bg-[var(--surface-2)] px-4 text-sm text-[var(--text)]"
          />
        </div>
        <button
          type="submit"
          className="min-h-11 rounded-full bg-[var(--teal)] px-6 text-sm font-bold text-white hover:bg-[var(--teal-dark)]"
        >
          Update password
        </button>
      </form>
    </div>
  );
}
