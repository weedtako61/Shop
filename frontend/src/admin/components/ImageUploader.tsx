import { useRef, useState } from 'react';
import { ImagePlus, LoaderCircle, UploadCloud } from 'lucide-react';
import { resolveAssetUrl } from '../../api/client';
import { uploadAdminImage } from '../api/adminClient';

interface Props { value: string; onChange: (value: string) => void; onError: (message: string) => void; }
const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/bmp', 'image/tiff']);
const ALLOWED_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp', 'tif', 'tiff']);
const MAX_SIZE = 3 * 1024 * 1024;

export default function ImageUploader({ value, onChange, onError }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [dragging, setDragging] = useState(false);

  const upload = async (file: File): Promise<void> => {
    if (uploading) return;
    const extension = file.name.split('.').pop()?.toLowerCase() ?? '';
    if (!ALLOWED_TYPES.has(file.type) && !ALLOWED_EXTENSIONS.has(extension)) {
      onError('Поддерживаются изображения JPEG, PNG, WebP, GIF, BMP и TIFF.');
      return;
    }
    if (file.size > MAX_SIZE) {
      onError('Размер файла не должен превышать 3 МБ.');
      return;
    }
    setUploading(true);
    setProgress(0);
    try {
      const result = await uploadAdminImage(file, setProgress);
      onChange(result.image_url);
      setProgress(100);
    } catch (error) {
      onError(error instanceof Error ? error.message : 'Не удалось загрузить изображение');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div>
      {value ? <div className="flex items-center gap-4 rounded-xl border border-line p-3">
        <img src={resolveAssetUrl(value)} alt="Предпросмотр изображения товара" width="104" height="104" className="h-[104px] w-[104px] rounded-lg bg-surface object-contain" />
        <div className="min-w-0 flex-1"><p className="break-all text-xs text-muted">{value}</p><button type="button" onClick={() => inputRef.current?.click()} disabled={uploading} className="mt-3 text-sm font-semibold text-accent disabled:opacity-50">Заменить изображение</button></div>
      </div> : <button type="button" onClick={() => inputRef.current?.click()} disabled={uploading} onDragOver={(event) => { event.preventDefault(); setDragging(true); }} onDragLeave={() => setDragging(false)} onDrop={(event) => { event.preventDefault(); setDragging(false); const file = event.dataTransfer.files[0]; if (file) void upload(file); }} className={`flex min-h-36 w-full flex-col items-center justify-center rounded-xl border border-dashed px-4 py-6 transition ${dragging ? 'border-accent bg-accent/5' : 'border-line bg-surface/50 hover:bg-surface'}`}><UploadCloud size={25} className="text-muted" /><span className="mt-3 text-sm font-semibold">Перетащите файл или выберите</span><span className="mt-1 text-xs text-muted">JPG, PNG, WebP, GIF, BMP или TIFF · до 3 МБ</span></button>}
      <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/bmp,image/tiff,.jpg,.jpeg,.png,.webp,.gif,.bmp,.tif,.tiff" disabled={uploading} className="hidden" onChange={(event) => { const file = event.target.files?.[0]; if (file) void upload(file); event.target.value = ''; }} />
      {uploading && <div className="mt-3"><div className="flex items-center justify-between text-xs text-muted"><span className="inline-flex items-center gap-2"><LoaderCircle size={14} className="animate-spin" />Загружаем изображение…</span><span>{progress}%</span></div><div className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface"><div className="h-full rounded-full bg-accent transition-all" style={{ width: `${progress}%` }} /></div></div>}
      {!value && !uploading && <p className="mt-2 inline-flex items-center gap-1 text-[11px] text-muted"><ImagePlus size={12} /> Файл будет проверен и сохранён на сервере в WebP.</p>}
    </div>
  );
}
