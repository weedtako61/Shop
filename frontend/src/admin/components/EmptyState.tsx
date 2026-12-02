import { PackageOpen } from 'lucide-react';
interface Props { title: string; description?: string; action?: { label: string; onClick: () => void }; }
export default function EmptyState({ title, description, action }: Props) {
  return (
    <div className="rounded-xl border border-dashed border-line bg-white px-6 py-14 text-center">
      <PackageOpen className="mx-auto text-muted" size={30} strokeWidth={1.5} />
      <h3 className="mt-4 font-semibold">{title}</h3>
      {description && <p className="mt-2 text-sm text-muted">{description}</p>}
      {action && <button onClick={action.onClick} className="mt-5 rounded-lg bg-ink px-4 py-2.5 text-sm font-semibold text-white">{action.label}</button>}
    </div>
  );
}
