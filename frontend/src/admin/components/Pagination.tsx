import { ChevronLeft, ChevronRight } from 'lucide-react';
interface Props { total: number; offset: number; limit: number; onChange: (offset: number) => void; }
export default function Pagination({ total, offset, limit, onChange }: Props) {
  const pages = Math.max(1, Math.ceil(total / limit));
  const current = Math.floor(offset / limit) + 1;
  if (total <= limit) return null;
  return (
    <div className="flex items-center justify-between border-t border-line px-1 py-4">
      <p className="text-xs text-muted">Показано {offset + 1}–{Math.min(total, offset + limit)} из {total}</p>
      <div className="flex items-center gap-2">
        <button aria-label="Предыдущая страница" disabled={current <= 1} onClick={() => onChange(Math.max(0, offset - limit))} className="grid h-9 w-9 place-items-center rounded-lg border border-line disabled:opacity-30"><ChevronLeft size={17} /></button>
        <span className="min-w-16 text-center text-sm tabular-nums">{current} / {pages}</span>
        <button aria-label="Следующая страница" disabled={current >= pages} onClick={() => onChange(offset + limit)} className="grid h-9 w-9 place-items-center rounded-lg border border-line disabled:opacity-30"><ChevronRight size={17} /></button>
      </div>
    </div>
  );
}
