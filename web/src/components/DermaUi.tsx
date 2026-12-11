"use client";

import React from "react";
import { AlertTriangle, CheckCircle2, Info, ShieldAlert } from "lucide-react";

export function DermaBrand({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-3">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/brand/dermalens-logo.svg"
        alt="DermaLens logo"
        className={compact ? "h-8 w-8 rounded-xl" : "h-10 w-10 rounded-xl"}
      />
      <div className="min-w-0">
        <div className="text-base font-bold tracking-tight text-[var(--text)]">DermaLens</div>
        {!compact && (
          <div className="truncate text-xs font-medium text-[var(--muted)]">
            Clear guidance for your skin
          </div>
        )}
      </div>
    </div>
  );
}

export function RiskBadge({
  riskLevel,
  label,
}: {
  riskLevel: string;
  label?: string;
}) {
  const level = riskLevel.toLowerCase();
  if (level === "high") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--red-bg)] px-3 py-1 text-xs font-bold text-[var(--red)]">
        <ShieldAlert className="h-3.5 w-3.5" />
        {label ?? "High Risk"}
      </span>
    );
  }
  if (level === "medium") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--amber-bg)] px-3 py-1 text-xs font-bold text-[var(--amber)]">
        <AlertTriangle className="h-3.5 w-3.5" />
        {label ?? "Monitor"}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--green-bg)] px-3 py-1 text-xs font-bold text-[var(--green)]">
      <CheckCircle2 className="h-3.5 w-3.5" />
      {label ?? "Low Concern"}
    </span>
  );
}

export function MedicalDisclaimerBanner({ compact = false }: { compact?: boolean }) {
  return (
    <div
      role="note"
      className="flex items-start gap-3 rounded-2xl border border-[var(--line)] bg-[var(--amber-bg)] p-4 text-[var(--amber)]"
    >
      <Info className="mt-0.5 h-5 w-5 shrink-0" />
      <div className={compact ? "text-xs leading-relaxed" : "text-sm leading-relaxed"}>
        <span className="font-bold">Decision support, not a diagnosis.</span> DermaLens AI assists
        clinicians with 31-class pattern screening. Final diagnosis and treatment decisions remain
        solely with a qualified physician.
      </div>
    </div>
  );
}

export function AiFocusOverlay({
  imageUrl,
  attentionGrid,
  showHeatmap,
  alt,
}: {
  imageUrl: string;
  attentionGrid?: number[] | null;
  showHeatmap: boolean;
  alt: string;
}) {
  return (
    <div className="relative aspect-square w-full overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--surface-2)]">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={imageUrl} alt={alt} loading="lazy" className="h-full w-full object-cover" />
      {showHeatmap && attentionGrid && attentionGrid.length === 256 && (
        <div
          aria-label="AI focus heatmap overlay"
          className="pointer-events-none absolute inset-0 grid grid-cols-16 grid-rows-16"
        >
          {attentionGrid.map((val, i) => {
            const alpha = Math.max(0, Math.min(0.7, val * 0.72));
            const color =
              val > 0.65
                ? `rgba(180, 61, 66, ${alpha})`
                : val > 0.35
                  ? `rgba(243, 197, 106, ${alpha})`
                  : `rgba(14, 124, 134, ${alpha * 0.6})`;
            return <div key={i} style={{ backgroundColor: color }} />;
          })}
        </div>
      )}
    </div>
  );
}
