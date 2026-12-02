import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Save } from 'lucide-react';
import type { ProductCard as StoreProductCard } from '../../api/types';
import { ProductCard } from '../../components/ProductCard';
import { formatPrice } from '../../lib/format';
import { AdminApiError, adminRequest } from '../api/adminClient';
import { adminApi } from '../api/adminEndpoints';
import type { AdminProduct, ProductPayload } from '../api/adminTypes';
import type { SpecRow } from '../components/SpecsEditor';
import SpecsEditor from '../components/SpecsEditor';
import PricePreview from '../components/PricePreview';
import ImageUploader from '../components/ImageUploader';
import { showAdminToast } from '../lib/adminToast';

interface CategoryOption { id: number; name: string; slug: string; section: 'auto' | 'sport'; products_count: number; }
interface Props { productId?: number; onNavigate: (route: string) => void; }

interface FormState {
  title: string;
  category_id: string;
  price: string;
  old_price: string;
  badge: string;
  stock: string;
  description: string;
  specs: SpecRow[];
  image_url: string;
  is_active: boolean;
}

const EMPTY: FormState = {
  title: '', category_id: '', price: '', old_price: '', badge: '',
  stock: '10', description: '', specs: [], image_url: '', is_active: true,
};

function fromProduct(product: AdminProduct): FormState {
  return {
    title: product.title, category_id: String(product.category.id),
    price: String(product.price), old_price: product.old_price === null ? '' : String(product.old_price),
    badge: product.badge ?? '', stock: String(product.stock), description: product.description,
    specs: Object.entries(product.specs).map(([key, value]) => ({ key, value })),
    image_url: product.image_url, is_active: product.is_active,
  };
}

function validate(form: FormState, requireImage: boolean): Record<string, string> {
  const errors: Record<string, string> = {};
  const price = Number(form.price);
  const oldPrice = form.old_price ? Number(form.old_price) : null;
  const stock = Number(form.stock);
  if (form.title.trim().length < 2 || form.title.trim().length > 200) errors.title = 'Название должно содержать от 2 до 200 символов.';
  if (!Number.isInteger(Number(form.category_id)) || Number(form.category_id) <= 0) errors.category_id = 'Выберите категорию.';
  if (!Number.isInteger(price) || price <= 0) errors.price = 'Цена должна быть положительным целым числом.';
  if (oldPrice !== null && (!Number.isInteger(oldPrice) || oldPrice <= price)) errors.old_price = 'Старая цена должна быть выше текущей.';
  if (!Number.isInteger(stock) || stock < 0) errors.stock = 'Остаток должен быть целым числом не меньше нуля.';
  if (form.description.trim().length < 2) errors.description = 'Добавьте описание товара.';
  if (form.specs.length > 30) errors.specs = 'Можно добавить не более 30 характеристик.';
  const keys = form.specs.map((row) => row.key.trim().toLocaleLowerCase('ru-RU'));
  if (form.specs.some((row) => !row.key.trim() || !row.value.trim() || row.value.length > 200)) errors.specs = 'Заполните название и значение каждой характеристики. Значение — до 200 символов.';
  if (new Set(keys).size !== keys.length) errors.specs = 'Названия характеристик не должны повторяться.';
  if (form.image_url.trim()) {
    const validPath = form.image_url.startsWith('/static/') && !form.image_url.includes('..');
    let validHttps = false;
    try { validHttps = new URL(form.image_url).protocol === 'https:'; } catch { validHttps = false; }
    if (!validPath && !validHttps) errors.image_url = 'Укажите путь /static/... или HTTPS-ссылку.';
  } else if (requireImage) {
    errors.image_url = 'Добавьте изображение товара или укажите HTTPS-ссылку.';
  }
  return errors;
}

export default function ProductFormPage({ productId, onNavigate }: Props) {
  const editing = productId !== undefined;
  const queryClient = useQueryClient();
  const [form, setForm] = useState<FormState>(EMPTY);
  const [baseline, setBaseline] = useState(JSON.stringify(EMPTY));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState('');
  const [uploadError, setUploadError] = useState('');
  const lastHash = useRef(window.location.hash);
  const suppressHashPrompt = useRef(false);
  const dirty = JSON.stringify(form) !== baseline;

  const categories = useQuery({
    queryKey: ['admin', 'categories'],
    queryFn: ({ signal }) => adminRequest<CategoryOption[]>('/categories', { signal }),
    staleTime: 60_000,
  });
  const productQuery = useQuery({
    queryKey: ['admin', 'product', productId],
    queryFn: ({ signal }) => adminApi.product(productId as number, signal),
    enabled: editing,
  });

  useEffect(() => {
    if (productQuery.data) {
      const next = fromProduct(productQuery.data);
      setForm(next);
      setBaseline(JSON.stringify(next));
    }
  }, [productQuery.data]);

  useEffect(() => {
    const beforeUnload = (event: BeforeUnloadEvent): void => {
      if (!dirty) return;
      event.preventDefault();
      event.returnValue = '';
    };
    const hashChange = (): void => {
      if (suppressHashPrompt.current) {
        suppressHashPrompt.current = false;
        lastHash.current = window.location.hash;
        return;
      }
      if (dirty && !window.confirm('Есть несохранённые изменения. Покинуть страницу без сохранения?')) {
        suppressHashPrompt.current = true;
        window.location.hash = lastHash.current;
        return;
      }
      lastHash.current = window.location.hash;
    };
    window.addEventListener('beforeunload', beforeUnload);
    window.addEventListener('hashchange', hashChange);
    return () => {
      window.removeEventListener('beforeunload', beforeUnload);
      window.removeEventListener('hashchange', hashChange);
    };
  }, [dirty]);

  const mutation = useMutation({
    mutationFn: (payload: ProductPayload) => editing
      ? adminApi.patchProduct(productId as number, payload)
      : adminApi.createProduct(payload),
    onSuccess: async (product) => {
      await queryClient.invalidateQueries({ queryKey: ['admin', 'products'] });
      await queryClient.invalidateQueries({ queryKey: ['admin', 'stats'] });
      const next = fromProduct(product);
      setForm(next);
      setBaseline(JSON.stringify(next));
      setErrors({});
      setNotice('Товар сохранён');
      showAdminToast('Товар сохранён', 'success');
      if (!editing) onNavigate(`products/${product.id}`);
    },
    onError: (error) => {
      if (error instanceof AdminApiError && error.errors) {
        const mapped: Record<string, string> = {};
        error.errors.forEach((item) => { mapped[item.field] = item.message; });
        setErrors(mapped);
      }
      const message = error instanceof Error ? error.message : 'Не удалось сохранить товар';
      setNotice(message);
      showAdminToast(message, 'error');
    },
  });

  const update = <K extends keyof FormState>(key: K, value: FormState[K]): void => {
    setForm((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: '' }));
  };

  const submit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const nextErrors = validate(form, editing);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      setNotice('Проверьте поля формы');
      showAdminToast('Проверьте поля формы', 'error');
      return;
    }
    const specs: Record<string, string> = {};
    form.specs.forEach((row) => { specs[row.key.trim()] = row.value.trim(); });
    const payload: ProductPayload = {
      title: form.title.trim(),
      category_id: Number(form.category_id),
      price: Number(form.price),
      old_price: form.old_price ? Number(form.old_price) : null,
      badge: form.badge.trim() || null,
      stock: Number(form.stock),
      description: form.description.trim(),
      specs,
      image_url: form.image_url.trim() || null,
      is_active: form.is_active,
    };
    setNotice('');
    mutation.mutate(payload);
  };

  const selectedCategory = categories.data?.find((category) => category.id === Number(form.category_id));
  const pricingIsSaved = Boolean(
    productQuery.data &&
    Number(form.price) === productQuery.data.price &&
    (form.old_price ? Number(form.old_price) : null) === productQuery.data.old_price
  );
  const previewProduct = useMemo<StoreProductCard>(() => {
    const price = Number(form.price) > 0 ? Number(form.price) : 1;
    const oldPrice = Number(form.old_price) > price ? Number(form.old_price) : null;
    return {
      id: productId ?? 0,
      title: form.title || 'Название товара',
      slug: productQuery.data?.slug ?? 'preview',
      category: {
        name: selectedCategory?.name ?? 'Категория',
        slug: selectedCategory?.slug ?? 'category',
        section: selectedCategory?.section ?? 'auto',
      },
      price,
      old_price: oldPrice,
      discount_percent: pricingIsSaved ? productQuery.data?.discount_percent ?? null : null,
      badge: form.badge || null,
      image_url: form.image_url || '/static/products/preview.svg',
      stock: Number(form.stock) || 0,
      in_stock: Number(form.stock) > 0,
    };
  }, [form, productId, productQuery.data?.slug, productQuery.data?.discount_percent, pricingIsSaved, selectedCategory]);

  if (editing && productQuery.isLoading) return <div className="h-96 animate-pulse rounded-xl bg-surface" />;
  if (editing && (productQuery.isError || !productQuery.data)) return <div className="rounded-xl border border-line bg-white p-8 text-center"><p className="text-sm text-muted">Не удалось загрузить товар.</p><button onClick={() => void productQuery.refetch()} className="mt-4 rounded-lg bg-ink px-4 py-2 text-sm font-semibold text-white">Повторить</button></div>;

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div><button onClick={() => onNavigate('products')} className="mb-2 inline-flex items-center gap-2 text-sm text-muted hover:text-ink"><ArrowLeft size={16} /> К товарам</button><h2 className="text-2xl font-semibold tracking-tight">{editing ? 'Редактирование товара' : 'Новый товар'}</h2>{editing && productQuery.data && <p className="mt-1 text-xs text-muted">/{productQuery.data.slug}</p>}</div>
        <button form="product-form" type="submit" disabled={mutation.isPending || !dirty} className="inline-flex h-10 items-center gap-2 rounded-lg bg-accent px-4 text-sm font-semibold text-white transition hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-40"><Save size={16} />{mutation.isPending ? 'Сохраняем…' : 'Сохранить'}</button>
      </div>

      {notice && <p role="status" aria-live="polite" className="rounded-lg bg-ink px-4 py-3 text-sm text-white">{notice}</p>}
      {uploadError && <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{uploadError}</p>}
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
        <form id="product-form" onSubmit={submit} className="space-y-6 rounded-xl border border-line bg-white p-5 sm:p-6">
          <section className="grid gap-4 sm:grid-cols-2">
            <label className="sm:col-span-2 text-sm font-medium">Название товара<input value={form.title} onChange={(event) => update('title', event.target.value)} maxLength={200} className="mt-2 h-11 w-full rounded-lg border border-line px-3 text-sm outline-none focus:border-accent" placeholder="Например, Держатель для смартфона" />{errors.title && <span className="mt-1 block text-xs text-red-700">{errors.title}</span>}</label>
            <label className="text-sm font-medium">Категория<select value={form.category_id} onChange={(event) => update('category_id', event.target.value)} className="mt-2 h-11 w-full rounded-lg border border-line bg-white px-3 text-sm outline-none focus:border-accent"><option value="">Выберите категорию</option>{categories.data?.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select>{errors.category_id && <span className="mt-1 block text-xs text-red-700">{errors.category_id}</span>}</label>
            <label className="text-sm font-medium">Бейдж<input value={form.badge} onChange={(event) => update('badge', event.target.value)} maxLength={50} className="mt-2 h-11 w-full rounded-lg border border-line px-3 text-sm outline-none focus:border-accent" placeholder="Хит, Новинка" /><span className="mt-1 flex gap-2 text-xs text-muted"><button type="button" onClick={() => update('badge', 'Хит')} className="hover:text-accent">Хит</button><button type="button" onClick={() => update('badge', 'Новинка')} className="hover:text-accent">Новинка</button><button type="button" onClick={() => update('badge', '')} className="hover:text-accent">Очистить</button></span></label>
          </section>

          <section className="grid gap-4 sm:grid-cols-2">
            <label className="text-sm font-medium">Цена, ₽<input type="number" min="1" step="1" value={form.price} onChange={(event) => update('price', event.target.value)} className="mt-2 h-11 w-full rounded-lg border border-line px-3 text-sm outline-none focus:border-accent" placeholder="2490" />{errors.price && <span className="mt-1 block text-xs text-red-700">{errors.price}</span>}</label>
            <label className="text-sm font-medium">Старая цена, ₽<input type="number" min="1" step="1" value={form.old_price} onChange={(event) => update('old_price', event.target.value)} className="mt-2 h-11 w-full rounded-lg border border-line px-3 text-sm outline-none focus:border-accent" placeholder="2990" />{errors.old_price && <span className="mt-1 block text-xs text-red-700">{errors.old_price}</span>}</label>
            <div className="sm:col-span-2"><PricePreview price={form.price} oldPrice={form.old_price} discountPercent={productQuery.data?.discount_percent ?? null} pricingIsSaved={pricingIsSaved} /></div>
            <label className="text-sm font-medium">Остаток на складе<input type="number" min="0" step="1" value={form.stock} onChange={(event) => update('stock', event.target.value)} className="mt-2 h-11 w-full rounded-lg border border-line px-3 text-sm outline-none focus:border-accent" />{errors.stock && <span className="mt-1 block text-xs text-red-700">{errors.stock}</span>}</label>
            <label className="flex items-center gap-3 self-end rounded-lg bg-surface px-3 py-3 text-sm font-medium"><input type="checkbox" checked={form.is_active} onChange={(event) => update('is_active', event.target.checked)} className="h-4 w-4 accent-[#FF5A1F]" />В продаже</label>
          </section>

          <section>
            <div className="flex items-center justify-between"><label htmlFor="product-description" className="text-sm font-semibold">Описание</label><span className="text-xs text-muted">{form.description.length} символов</span></div>
            <textarea id="product-description" value={form.description} onChange={(event) => update('description', event.target.value)} rows={5} className="mt-2 w-full resize-y rounded-lg border border-line px-3 py-3 text-sm leading-6 outline-none focus:border-accent" placeholder="Опишите преимущества и особенности товара." />
            {errors.description && <p className="mt-1 text-xs text-red-700">{errors.description}</p>}
          </section>

          <SpecsEditor value={form.specs} onChange={(specs) => update('specs', specs)} error={errors.specs} />

          <section>
            <h3 className="text-sm font-semibold">Изображение</h3>
            <div className="mt-3"><ImageUploader value={form.image_url} onChange={(imageUrl) => { update('image_url', imageUrl); setUploadError(''); }} onError={(message) => { setUploadError(message); showAdminToast(message, 'error'); }} /></div>
            <label className="mt-4 block text-sm font-medium">Или укажите URL изображения<input value={form.image_url} onChange={(event) => update('image_url', event.target.value)} className="mt-2 h-11 w-full rounded-lg border border-line px-3 text-sm outline-none focus:border-accent" placeholder="/static/uploads/image.webp или https://…" />{errors.image_url && <span className="mt-1 block text-xs text-red-700">{errors.image_url}</span>}</label>
          </section>
          {editing && productQuery.data && <p className="rounded-lg bg-surface px-3 py-3 text-xs text-muted">Адрес товара: <span className="font-semibold text-ink">/{productQuery.data.slug}</span>. Slug не меняется после создания.</p>}
          <div className="flex flex-wrap justify-between gap-3 border-t border-line pt-5"><button type="button" onClick={() => onNavigate('products')} className="rounded-lg border border-line px-4 py-2.5 text-sm font-semibold">Отмена</button><button type="submit" disabled={mutation.isPending || !dirty} className="rounded-lg bg-accent px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-40">{mutation.isPending ? 'Сохраняем…' : 'Сохранить товар'}</button></div>
        </form>

        <aside className="space-y-3 xl:sticky xl:top-24">
          <div><h3 className="font-semibold">Предпросмотр карточки</h3><p className="mt-1 text-xs text-muted">Так товар будет выглядеть в каталоге.</p></div>
          <div className="rounded-xl border border-line bg-white p-4">
            <ProductCard product={previewProduct} favorite={false} onFavorite={() => undefined} onAdd={() => undefined} onOpen={() => undefined} />
          </div>
          <p className="text-xs leading-5 text-muted">Цены и скидки в магазине рассчитываются и отображаются по данным backend.</p>
          {Number(form.price) > 0 && <p className="text-xs text-muted">Текущая цена: {formatPrice(Number(form.price))}</p>}
        </aside>
      </div>
    </div>
  );
}
