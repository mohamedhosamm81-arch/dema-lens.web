"use client";

import React, { createContext, useCallback, useContext, useState } from "react";
import { CheckCircle2, Info, ShieldAlert, X } from "lucide-react";

type ToastKind = "success" | "error" | "info";

interface ToastItem {
  id: string;
  message: string;
  kind: ToastKind;
  actionLabel?: string;
  onAction?: () => void;
}

interface ToastContextValue {
  showToast: (
    message: string,
    kind?: ToastKind,
    opts?: { actionLabel?: string; onAction?: () => void },
  ) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (
      message: string,
      kind: ToastKind = "info",
      opts?: { actionLabel?: string; onAction?: () => void },
    ) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { id, message, kind, ...opts }]);
      setTimeout(() => dismiss(id), opts?.onAction ? 6000 : 3500);
    },
    [dismiss],
  );

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed bottom-4 end-4 z-50 flex max-w-sm flex-col gap-2"
      >
        {toasts.map((t) => {
          const colors =
            t.kind === "success"
              ? "border-[var(--green)]/40 bg-[var(--green-bg)] text-[var(--green)]"
              : t.kind === "error"
                ? "border-[var(--red)]/40 bg-[var(--red-bg)] text-[var(--red)]"
                : "border-[var(--line)] bg-[var(--surface)] text-[var(--text)]";
          const Icon =
            t.kind === "success" ? CheckCircle2 : t.kind === "error" ? ShieldAlert : Info;
          return (
            <div
              key={t.id}
              className={`pointer-events-auto flex items-center gap-3 rounded-2xl border px-4 py-3 text-sm font-semibold shadow-lg transition-all duration-150 ${colors}`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="flex-1">{t.message}</span>
              {t.actionLabel && t.onAction && (
                <button
                  type="button"
                  onClick={() => {
                    t.onAction?.();
                    dismiss(t.id);
                  }}
                  className="rounded-lg bg-black/10 px-2.5 py-1 text-xs font-bold underline"
                >
                  {t.actionLabel}
                </button>
              )}
              <button
                type="button"
                onClick={() => dismiss(t.id)}
                aria-label="Dismiss notification"
                className="rounded-lg p-1 opacity-70 hover:opacity-100"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error("useToast must be used within ToastProvider");
  }
  return ctx;
}
