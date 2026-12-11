"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, Lock, Mail } from "lucide-react";
import { DermaBrand, MedicalDisclaimerBanner } from "@/components/DermaUi";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = (await res.json()) as {
        error?: string;
        user?: { role: string; mustChangePassword: boolean };
      };
      if (!res.ok) {
        setError(data.error || "Sign in failed.");
        return;
      }
      if (data.user?.mustChangePassword) {
        router.push("/change-password");
      } else if (data.user?.role === "ADMIN") {
        router.push("/admin");
      } else {
        router.push("/dashboard");
      }
      router.refresh();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[var(--bg)] p-4 sm:p-6">
      <div className="w-full max-w-md space-y-6 rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-6 shadow-sm sm:p-8">
        <div className="flex justify-center">
          <DermaBrand />
        </div>

        <div className="text-center">
          <h1 className="text-2xl font-bold text-[var(--text)]">Clinician & Admin Sign In</h1>
          <p className="mt-1 text-sm text-[var(--muted)]">
            Access your assigned patients and 31-class skin screening tools.
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-2xl border border-[var(--red)]/30 bg-[var(--red-bg)] p-3.5 text-sm font-medium text-[var(--red)]"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="email" className="mb-1.5 block text-xs font-bold uppercase text-[var(--muted)]">
              Username or Email
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute start-3.5 top-3.5 h-4 w-4 text-[var(--muted)]" />
              <input
                id="email"
                type="text"
                required
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Username or email"
                className="min-h-12 w-full rounded-2xl border border-[var(--line)] bg-[var(--surface-2)] ps-10 pe-4 text-sm text-[var(--text)] outline-none focus:border-[var(--teal)]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="password" className="mb-1.5 block text-xs font-bold uppercase text-[var(--muted)]">
              Password
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute start-3.5 top-3.5 h-4 w-4 text-[var(--muted)]" />
              <input
                id="password"
                type={showPw ? "text" : "password"}
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="min-h-12 w-full rounded-2xl border border-[var(--line)] bg-[var(--surface-2)] ps-10 pe-12 text-sm text-[var(--text)] outline-none focus:border-[var(--teal)]"
              />
              <button
                type="button"
                onClick={() => setShowPw((v) => !v)}
                className="absolute end-2 top-2 rounded-xl p-2 text-[var(--muted)] hover:text-[var(--text)]"
                aria-label={showPw ? "Hide password" : "Show password"}
              >
                {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="min-h-12 w-full rounded-full bg-[var(--teal)] px-6 text-sm font-bold text-white transition-colors hover:bg-[var(--teal-dark)] disabled:opacity-60"
          >
            {loading ? "Signing in..." : "Sign in"}
          </button>
        </form>

        <MedicalDisclaimerBanner compact />
      </div>
    </div>
  );
}
