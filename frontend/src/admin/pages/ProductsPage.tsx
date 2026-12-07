import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Search } from 'lucide-react';
import { formatPrice } from '../../lib/format';
import { resolveAssetUrl } from '../../api/client';
import { useDebounce } from '../../hooks/useDebounce';
import { adminRequest } from '../api/adminClient';
import { adminApi } from '../api/adminEndpoints';
import type { AdminProduct, AdminProductPage } from '../api/adminTypes';
import EmptyState from '../components/EmptyState';
import Pagination from '../components/Pagination';
import ConfirmDialog from '../components/ConfirmDialog';
import { showAdminToast } from '../lib/adminToast';

interface CategoryOption { id: number; name: string; slug: string; section: 'auto' | 'sport'; products_count: number; }
interface Props { onNavigate: (route: string) => void; }

function initialQuery() {
  const value = window.location.hash.split('?')[1] ?? '';
  const params = new URLSearchParams(value);
  return {
    search: params.get('search') ?? '',
    category: params.get('category') ?? '',
    state: params.get('state') ?? 'all',
    sort: (params.get('sort') as 'new' | 'title' | 'price_asc' | 'price_desc' | 'stock_asc' | 'sales_desc') || 'new',
  };
}

function StockInlineEdit({ stock, onSave }: { stock: number; onSave: (value: number) => void }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(String(stock));
  const completedRef = useRef(false);
  useEffect(() => setValue(String(stock)), [stock]);
  const commit = (): void => {
    if (completedRef.current) return;
    completedRef.current = true;
    const parsed = Number(value);
    if (value.trim() !== '' && Number.isInteger(parsed) && parsed >= 0 && parsed !== stock) onSave(parsed);
    else setValue(String(stock));
    setEditing(false);
  };
  const cancel = (): void => {
    completedRef.current = true;
    setValue(String(stock));
    setEditing(false);
  };
  if (!editing) {
    return <button onClick={() => { completedRef.current = false; setEditing(true); }} aria-label={`Изменить остаток: ${stock}`} className={`rounded-md px-2 py-1 text-sm font-semibold tabular-nums hover:bg-surface ${stock === 0 ? 'text-red-700' : stock <= 5 ? 'text-amber-700' : 'text-ink'}`}>{stock === 0 ? 'Нет в наличии' : `${stock} шт.`}</button>;
  }
  return <input autoFocus type="number" min="0" value={value} onChange={(event) => setValue(event.target.value)} onBlur={commit} onKeyDown={(event) => { if (event.key === 'Enter') commit(); if (event.key === 'Escape') cancel(); }} aria-label="Остаток на складе" className="h-9 w-20 rounded-md border border-accent px-2 text-sm outline-none" />;
}

export default function ProductsPage({ onNavigate }: Props) {
  const initial = useMemo(initialQuery, []);
  const [search, setSearch] = useState(initial.search);
  const debouncedSearch = useDebounce(search, 300);
  const [category, setCategory] = useState(initial.category);
  const [state, setState] = useState(initial.state);
  const [sort, setSort] = useState(initial.sort);
  const [offset, setOffset] = useState(0);
  const [pendingHide, setPendingHide] = useState<AdminProduct | null>(null);
  const [notice, setNotice] = useState('');
  const queryClient = useQueryClient();

  const activeFilter = state === 'all' ? undefined : state === 'active';
  const filters = useMemo(() => ({
    search: debouncedSearch || undefined,
    category: category || undefined,
    is_active: activeFilter,
    sort,
    limit: 25,
    offset,
  }), [debouncedSearch, category, activeFilter, sort, offset]);

  useEffect(() => {
    const params = new URLSearchParams();
    if (debouncedSearch) params.set('search', debouncedSearch);
    if (category) params.set('category', category);
    if (state !== 'all') params.set('state', state);
    if (sort !== 'new') params.set('sort', sort);
    const queryString = params.toString();
    window.history.replaceState({}, '', `/admin#/products${queryString ? `?${queryString}` : ''}`);
  }, [debouncedSearch, category, state, sort]);

  const categories = useQuery({
    queryKey: ['admin', 'categories'],
    queryFn: ({ signal }) => adminRequest<CategoryOption[]>('/categories', { signal }),
    staleTime: 60_000,
  });
  const query = useQuery({
    queryKey: ['admin', 'products', filters],
    queryFn: ({ signal }) => adminApi.products(filters, signal),
    placeholderData: (previous) => previous,
  });

  useEffect(() => { setOffset(0); }, [debouncedSearch, category, state, sort]);

  const stockMutation = useMutation({
    mutationFn: ({ id, stock }: { id: number; stock: number }) => adminApi.patchProduct(id, { stock }),
    onMutate: async ({ id, stock }) => {
      await queryClient.cancelQueries({ queryKey: ['admin', 'products'] });
      const previous = queryClient.getQueriesData<AdminProductPage>({ queryKey: ['admin', 'products'] });
      queryClient.setQueriesData<AdminProductPage>({ queryKey: ['admin', 'products'] }, (current) => current ? {
        ...current,
        items: current.items.map((item) => item.id === id ? { ...item, stock } : item),
      } : current);
      return { previous };
    },
    onError: (error, _variables, context) => {
      context?.previous.forEach(([key, value]) => queryClient.setQueryData<AdminProductPage>(key, value));
      const message = error instanceof Error ? error.message : 'Не удалось обновить остаток';
      setNotice(message);
      showAdminToast(message, 'error');
    },
    onSuccess: () => {
      setNotice('Остаток обновлён');
      showAdminToast('Остаток обновлён', 'success');
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin', 'products'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'stats'] });
    },
  });

  const activeMutation = useMutation({
    mutationFn: ({ id, is_active }: { id: number; is_active: boolean }) => adminApi.patchProduct(id, { is_active }),
    onSuccess: async (_product, variables) => {
      await queryClient.invalidateQueries({ queryKey: ['admin', 'products'] });
      await queryClient.invalidateQueries({ queryKey: ['admin', 'stats'] });
      const message = variables.is_active ? 'Товар возвращён в продажу' : 'Товар скрыт из магазина';
      setNotice(message);
      showAdminToast(message, 'success');
      setPendingHide(null);
    },
    onError: (error) => {
      const message = error instanceof Error ? error.message : 'Не удалось изменить статус товара';
      setNotice(message);
      showAdminToast(message, 'error');
    },
  });

  const updateStock = (id: number, stock: number): void => stockMutation.mutate({ id, stock });
  const startHide = (product: AdminProduct): void => setPendingHide(product);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><p className="text-sm text-muted">Каталог и склад</p><h2 className="mt-1 text-2xl font-semibold tracking-tight">Товары</h2><p className="mt-1 text-sm text-muted">{query.data?.total ?? 0} позиций</p></div>
        <button onClick={() => onNavigate('products/new')} className="inline-flex h-10 items-center gap-2 rounded-lg bg-accent px-4 text-sm font-semibold text-white transition hover:bg-accent-hover"><Plus size={17} /> Добавить товар</button>
      </div>
      <section className="grid gap-3 rounded-xl border border-line bg-white p-4 md:grid-cols-[minmax(200px,1fr)_190px_150px_180px]">
        <label className="relative block"><span className="sr-only">Поиск товаров</span><Search size={17} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Название или описание" className="h-10 w-full rounded-lg border border-line pl-9 pr-3 text-sm outline-none focus:border-accent" /></label>
        <label className="text-xs text-muted">Категория<select value={category} onChange={(event) => setCategory(event.target.value)} className="mt-1 h-10 w-full rounded-lg border border-line bg-white px-3 text-sm text-ink outline-none focus:border-accent"><option value="">Все категории</option>{categories.data?.map((item) => <option key={item.id} value={item.slug}>{item.name}</option>)}</select></label>
        <label className="text-xs text-muted">Статус<select value={state} onChange={(event) => setState(event.target.value)} className="mt-1 h-10 w-full rounded-lg border border-line bg-white px-3 text-sm text-ink outline-none focus:border-accent"><option value="all">Все</option><option value="active">В продаже</option><option value="hidden">Скрытые</option></select></label>
        <label className="text-xs text-muted">Сортировка<select value={sort} onChange={(event) => setSort(event.target.value as typeof sort)} className="mt-1 h-10 w-full rounded-lg border border-line bg-white px-3 text-sm text-ink outline-none focus:border-accent"><option value="new">Сначала новые</option><option value="title">По названию</option><option value="price_asc">Сначала дешевле</option><option value="price_desc">Сначала дороже</option><option value="stock_asc">По остатку</option><option value="sales_desc">По продажам</option></select></label>
      </section>
      {notice && <p role="status" aria-live="polite" className="rounded-lg bg-ink px-4 py-3 text-sm text-white">{notice}</p>}
      {query.isLoading ? <div className="space-y-3">{Array.from({ length: 6 }, (_, i) => <div key={i} className="h-20 animate-pulse rounded-lg bg-surface" />)}</div>
      : query.isError ? <div className="rounded-xl border border-line bg-white p-8 text-center"><p className="text-sm text-muted">Не удалось загрузить товары.</p><button onClick={() => void query.refetch()} className="mt-4 rounded-lg bg-ink px-4 py-2 text-sm font-semibold text-white">Повторить</button></div>
      : query.data && query.data.items.length === 0 ? <EmptyState title="Товары не найдены" description="Измените фильтры или добавьте новый товар." action={{ label: 'Сбросить фильтры', onClick: () => { setSearch(''); setCategory(''); setState('all'); setSort('new'); } }} />
      : query.data && <>
        <div className="hidden overflow-hidden rounded-xl border border-line bg-white lg:block">
          <table className="w-full text-left text-sm">
            <thead className="bg-surface text-xs font-medium text-muted"><tr><th scope="col" className="px-4 py-3">Товар</th><th scope="col" className="px-4 py-3">Категория</th><th scope="col" className="px-4 py-3">Цена</th><th scope="col" className="px-4 py-3">Остаток</th><th scope="col" className="px-4 py-3">Статус</th><th scope="col" className="px-4 py-3">Продано</th><th scope="col" className="px-4 py-3">Действие</th></tr></thead>
            <tbody className="divide-y divide-line">{query.data.items.map((product) => <tr key={product.id} className="hover:bg-surface/50">
              <td className="px-4 py-3"><div className="flex items-center gap-3"><img src={resolveAssetUrl(product.image_url)} alt="" loading="lazy" width="52" height="52" className="h-[52px] w-[52px] rounded-lg bg-surface object-contain" /><div className="min-w-0"><button onClick={() => onNavigate(`products/${product.id}`)} className="line-clamp-2 text-left font-semibold hover:text-accent">{product.title}</button><p className="mt-1 text-xs text-muted">/{product.slug}</p></div></div></td>
              <td className="px-4 py-3 text-muted">{product.category.name}</td>
              <td className="whitespace-nowrap px-4 py-3"><p className="font-semibold tabular-nums">{formatPrice(product.price)}</p>{product.old_price && <p className="text-xs text-muted line-through">{formatPrice(product.old_price)}</p>}</td>
              <td className="px-4 py-3"><StockInlineEdit stock={product.stock} onSave={(stock) => updateStock(product.id, stock)} /></td>
              <td className="px-4 py-3"><span className={`text-xs font-semibold ${product.is_active ? 'text-[#1A7F4B]' : 'text-muted'}`}>{product.is_active ? 'В продаже' : 'Скрыт'}</span></td>
              <td className="px-4 py-3 tabular-nums text-muted">{product.sales_count}</td>
              <td className="px-4 py-3"><div className="flex items-center gap-2"><button onClick={() => onNavigate(`products/${product.id}`)} className="text-xs font-semibold hover:text-accent">Редактировать</button>{product.is_active ? <button onClick={() => startHide(product)} className="text-xs font-semibold text-red-700">Скрыть</button> : <button onClick={() => activeMutation.mutate({ id: product.id, is_active: true })} className="text-xs font-semibold text-[#1A7F4B]">Вернуть в продажу</button>}</div></td>
            </tr>)}</tbody>
          </table>
        </div>
        <div className="grid gap-3 lg:hidden">{query.data.items.map((product) => <article key={product.id} className="rounded-xl border border-line bg-white p-4"><div className="flex gap-3"><img src={resolveAssetUrl(product.image_url)} alt="" loading="lazy" width="76" height="76" className="h-[76px] w-[76px] rounded-lg bg-surface object-contain" /><div className="min-w-0 flex-1"><button onClick={() => onNavigate(`products/${product.id}`)} className="text-left text-sm font-semibold">{product.title}</button><p className="mt-1 text-xs text-muted">{product.category.name} · {product.slug}</p><p className="mt-2 text-sm font-semibold">{formatPrice(product.price)}</p></div></div><div className="mt-4 flex flex-wrap items-center justify-between gap-3"><StockInlineEdit stock={product.stock} onSave={(stock) => updateStock(product.id, stock)} /><span className="text-xs text-muted">Продано: {product.sales_count}</span><span className="text-xs font-medium">{product.is_active ? 'В продаже' : 'Скрыт'}</span><div className="flex gap-3"><button onClick={() => onNavigate(`products/${product.id}`)} className="text-xs font-semibold">Редактировать</button>{product.is_active ? <button onClick={() => startHide(product)} className="text-xs font-semibold text-red-700">Скрыть</button> : <button onClick={() => activeMutation.mutate({ id: product.id, is_active: true })} className="text-xs font-semibold text-[#1A7F4B]">Вернуть</button>}</div></div></article>)}</div>
        <Pagination total={query.data.total} limit={query.data.limit} offset={query.data.offset} onChange={setOffset} />
      </>}
      {pendingHide && <ConfirmDialog title="Скрыть товар из магазина?" description="Товар перестанет отображаться в каталоге, но останется в старых заказах. Его можно будет вернуть в продажу." confirmLabel="Скрыть товар" busy={activeMutation.isPending} onClose={() => setPendingHide(null)} onConfirm={() => activeMutation.mutate({ id: pendingHide.id, is_active: false })} />}
    </div>
  );
}
