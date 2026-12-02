import type { ReactNode } from 'react';

interface Props {
  label: string;
  value: string;
  hint?: string;
  icon: ReactNode;
}
export default function KpiCard({ label, value, hint, icon }: Props) {
  return (
    <article className="rounded-xl border border-line bg-white p-5">
      <div className="flex items-center justify-between text-sm text-muted">
        <span>{label}</span>
        <span className="grid h-9 w-9 place-items-center rounded-lg bg-surface text-ink">{icon}</span>
      </div>
      <p className="mt-5 text-3xl font-semibold tracking-tight tabular-nums">{value}</p>
      {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
    </article>
  );
}
