import React from "react";

export function PageSkeleton({ cards = 3 }: { cards?: number }) {
  return (
    <div className="animate-pulse space-y-6 p-4 sm:p-6" aria-busy="true" aria-label="Loading">
      <div className="h-20 rounded-3xl bg-[var(--surface-2)]" />
      <div className={`grid gap-4 sm:grid-cols-${Math.min(cards, 4)}`}>
        {Array.from({ length: cards }).map((_, i) => (
          <div key={i} className="h-32 rounded-3xl bg-[var(--surface-2)]" />
        ))}
      </div>
      <div className="h-64 rounded-3xl bg-[var(--surface-2)]" />
    </div>
  );
}
