import { useState, type FormEvent } from 'react';
import { Eye, EyeOff, LockKeyhole } from 'lucide-react';
import { AdminApiError } from '../api/adminClient';

interface Props {
  onLogin: (key: string) => Promise<void>;
  notice?: string;
}

export default function AdminLogin({ onLogin, notice = '' }: Props) {
  const [value, setValue] = useState('');
  const [visible, setVisible] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    setError('');
    setLoading(true);
    try {
      await onLogin(value.trim());
    } catch (reason) {
      if (reason instanceof AdminApiError && reason.status === 429) {
        setError(`Слишком много попыток, повторите через ${Math.max(1, reason.retryAfter)} с`);
      } else if (reason instanceof AdminApiError && reason.status === 403) {
        setError('Неверный ключ администратора');
      } else {
        setError(reason instanceof Error ? reason.message : 'Не удалось выполнить вход');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="grid min-h-screen place-items-center bg-canvas px-4">
      <section className="w-full max-w-[420px] rounded-2xl border border-line bg-white p-8 shadow-sm">
        <div className="flex items-center gap-2 text-2xl font-bold tracking-tight">
          AUTOFIT<span className="text-accent">.</span>
          <span className="rounded-md bg-surface px-2 py-1 text-xs font-semibold tracking-normal text-muted">Админ</span>
        </div>
        <div className="mt-10 flex h-12 w-12 items-center justify-center rounded-xl bg-surface text-ink">
          <LockKeyhole size={22} />
        </div>
        <h1 className="mt-5 text-2xl font-semibold">Вход в панель</h1>
        <p className="mt-2 text-sm leading-6 text-muted">Введите ключ администратора, заданный в настройках backend.</p>
        <form onSubmit={(event) => void submit(event)} className="mt-7 space-y-4">
          <label className="block text-sm font-medium">
            Ключ доступа
            <span className="relative mt-2 block">
              <input
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
                required
                type={visible ? 'text' : 'password'}
                value={value}
                onChange={(event) => setValue(event.target.value)}
                className="h-12 w-full rounded-lg border border-line bg-white px-3 pr-12 text-sm outline-none transition focus:border-accent"
                placeholder="Введите ADMIN_API_KEY"
              />
              <button
                type="button"
                onClick={() => setVisible((current) => !current)}
                aria-label={visible ? 'Скрыть ключ' : 'Показать ключ'}
                className="absolute inset-y-0 right-0 grid w-12 place-items-center text-muted hover:text-ink"
              >
                {visible ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </span>
          </label>
          {(notice || error) && (
            <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error || notice}</p>
          )}
          <button
            type="submit"
            disabled={loading || !value.trim()}
            className="h-12 w-full rounded-lg bg-ink px-4 text-sm font-semibold text-white transition hover:bg-black disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loading ? 'Проверяем ключ…' : 'Войти'}
          </button>
        </form>
        <a href="/" className="mt-6 inline-flex text-sm text-muted transition hover:text-ink">← Вернуться в магазин</a>
      </section>
    </main>
  );
}
