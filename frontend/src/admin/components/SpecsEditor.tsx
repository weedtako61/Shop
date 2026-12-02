import { Plus, Trash2 } from 'lucide-react';

export interface SpecRow { key: string; value: string; }
interface Props { value: SpecRow[]; onChange: (next: SpecRow[]) => void; error?: string; }

export default function SpecsEditor({ value, onChange, error }: Props) {
  const update = (index: number, field: keyof SpecRow, text: string): void => {
    onChange(value.map((row, rowIndex) => rowIndex === index ? { ...row, [field]: text } : row));
  };
  return (
    <section>
      <div className="flex items-center justify-between"><div><h3 className="text-sm font-semibold">Характеристики</h3><p className="mt-1 text-xs text-muted">До 30 пар «название — значение»</p></div><span className="text-xs text-muted">{value.length}/30</span></div>
      <div className="mt-3 space-y-2">
        {value.map((row, index) => <div key={index} className="grid grid-cols-[1fr_1fr_36px] gap-2">
          <input value={row.key} onChange={(event) => update(index, 'key', event.target.value)} aria-label={`Название характеристики ${index + 1}`} placeholder="Например, Материал" className="h-10 min-w-0 rounded-lg border border-line px-3 text-sm outline-none focus:border-accent" />
          <input value={row.value} onChange={(event) => update(index, 'value', event.target.value)} aria-label={`Значение характеристики ${index + 1}`} placeholder="Например, Алюминий" maxLength={200} className="h-10 min-w-0 rounded-lg border border-line px-3 text-sm outline-none focus:border-accent" />
          <button type="button" onClick={() => onChange(value.filter((_, rowIndex) => rowIndex !== index))} aria-label={`Удалить характеристику ${index + 1}`} className="grid h-10 w-9 place-items-center rounded-lg text-muted hover:bg-red-50 hover:text-red-700"><Trash2 size={16} /></button>
        </div>)}
      </div>
      {error && <p role="alert" className="mt-2 text-xs text-red-700">{error}</p>}
      <button type="button" disabled={value.length >= 30} onClick={() => onChange([...value, { key: '', value: '' }])} className="mt-3 inline-flex items-center gap-2 text-sm font-semibold text-accent disabled:opacity-40"><Plus size={16} /> Добавить характеристику</button>
    </section>
  );
}
