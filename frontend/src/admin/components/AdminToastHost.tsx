import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, CircleAlert, Info, X } from 'lucide-react';
import type { AdminToastDetail } from '../lib/adminToast';

const ICONS = {
  success: CheckCircle2,
  error: CircleAlert,
  info: Info,
};

export default function AdminToastHost() {
  const [toast, setToast] = useState<AdminToastDetail | null>(null);
  const timer = useRef<number | null>(null);

  useEffect(() => {
    const handleToast = (event: Event): void => {
      const detail = (event as CustomEvent<AdminToastDetail>).detail;
      if (!detail?.message) return;
      if (timer.current !== null) window.clearTimeout(timer.current);
      setToast(detail);
      timer.current = window.setTimeout(() => {
        setToast(null);
        timer.current = null;
      }, 3600);
    };
    window.addEventListener('autofit:admin-toast', handleToast);
    return () => {
      window.removeEventListener('autofit:admin-toast', handleToast);
      if (timer.current !== null) window.clearTimeout(timer.current);
    };
  }, []);

  if (!toast) return null;
  const Icon = ICONS[toast.tone];
  const tone = toast.tone === 'error'
    ? 'border-red-200 text-red-800'
    : toast.tone === 'success'
      ? 'border-emerald-200 text-emerald-800'
      : 'border-line text-ink';
  return (
    <div className="pointer-events-none fixed bottom-5 left-1/2 z-[120] w-[calc(100%-2rem)] max-w-md -translate-x-1/2">
      <div role="status" aria-live="polite" className={`pointer-events-auto flex items-start gap-3 rounded-xl border bg-white px-4 py-3 shadow-xl ${tone}`}>
        <Icon size={18} className="mt-0.5 shrink-0" />
        <p className="min-w-0 flex-1 text-sm font-medium">{toast.message}</p>
        <button type="button" aria-label="Закрыть уведомление" onClick={() => setToast(null)} className="shrink-0 text-muted hover:text-ink"><X size={16} /></button>
      </div>
    </div>
  );
}
