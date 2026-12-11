"use client";

import React, { useState } from "react";
import { KeyRound } from "lucide-react";
import { DermaBrand } from "@/components/DermaUi";

export default function ChangePasswordPage() {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (newPassword !== confirmPassword) {
      setError("New passwords do not match.");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = (await res.json()) as { error?: string; role?: string };
      if (!res.ok) {
        setError(data.error || "Could not update password.");
        return;
      }
      window.location.href = data.role === "ADMIN" ? "/admin" : "/dashboard";
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--bg)] p-4">
      <div className="w-full max-w-md space-y-6 rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-6 shadow-sm sm:p-8">
        <div className="flex justify-center">
          <DermaBrand />
        </div>

        <div className="text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--teal-pale)] text-[var(--teal)]">
            <KeyRound className="h-6 w-6" />
          </div>
          <h1 className="text-xl font-bold text-[var(--text)]">Update Your Password</h1>
          <p className="mt-1 text-sm text-[var(--muted)]">
            For security, you must set a new password before continuing (min 10 chars, upper, lower,
            and number).
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-2xl bg-[var(--red-bg)] p-3.5 text-sm font-medium text-[var(--red)]"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-bold uppercase text-[var(--muted)]">
              Current / Temporary Password
            </label>
            <input
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="min-h-12 w-full rounded-2xl border border-[var(--line)] bg-[var(--surface-2)] px-4 text-sm text-[var(--text)] outline-none focus:border-[var(--teal)]"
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
              className="min-h-12 w-full rounded-2xl border border-[var(--line)] bg-[var(--surface-2)] px-4 text-sm text-[var(--text)] outline-none focus:border-[var(--teal)]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold uppercase text-[var(--muted)]">
              Confirm New Password
            </label>
            <input
              type="password"
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="min-h-12 w-full rounded-2xl border border-[var(--line)] bg-[var(--surface-2)] px-4 text-sm text-[var(--text)] outline-none focus:border-[var(--teal)]"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="min-h-12 w-full rounded-full bg-[var(--teal)] px-6 text-sm font-bold text-white hover:bg-[var(--teal-dark)] disabled:opacity-60"
          >
            {loading ? "Saving..." : "Save new password"}
          </button>
        </form>
      </div>
    </div>
  );
}
