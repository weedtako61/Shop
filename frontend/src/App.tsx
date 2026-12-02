import { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Car, Dumbbell, Heart, Search, ShieldCheck, ShoppingBag, Truck, X } from 'lucide-react';
import { api } from './api/endpoints';
import type { Section, SortMode } from './api/types';
import { ProductCard } from './components/ProductCard';
import { useCart } from './hooks/useCart';
import { useDebounce } from './hooks/useDebounce';
import { useFavorites } from './hooks/useFavorites';
import { useProducts } from './hooks/useProducts';
import { parseSection, parseSort } from './lib/format';

const CartDrawer = lazy(() => import('./components/CartDrawer'));
const ProductQuickView = lazy(() => import('./components/ProductQuickView'));
const OrderTrackingModal = lazy(() => import('./components/OrderTrackingModal'));

function initialFilters() {
  const query = new URLSearchParams(window.location.search);
  return { section: parseSection(query.get('section')), category: query.get('category') ?? undefined, search: query.get('search') ?? '', sort: parseSort(query.get('sort')), product: query.get('product') };
}

export default function App() {
  const initial = useMemo(initialFilters, []);
  const queryClient = useQueryClient();
  const [section, setSection] = useState<Section | undefined>(initial.section);
  const [category, setCategory] = useState<string | undefined>(initial.category);
  const [search, setSearch] = useState(initial.search);
  const [sort, setSort] = useState<SortMode>(initial.sort);
  const [productSlug, setProductSlug] = useState<string | null>(initial.product);
  const [cartOpen, setCartOpen] = useState(false);
  const [trackingOpen, setTrackingOpen] = useState(false);
  const [favoritesMode, setFavoritesMode] = useState(false);
  const [toast, setToast] = useState('');
  const [mobileSearch, setMobileSearch] = useState(false);
  const debouncedSearch = useDebounce(search);
  const favorites = useFavorites();
  const cart = useCart();
  const categories = useQuery({ queryKey: ['categories'], queryFn: api.categories, staleTime: 60_000 });
  const params = useMemo(() => ({
    section, category, search: debouncedSearch, sort,
    ids: favoritesMode ? favorites.ids : undefined
  }), [section, category, debouncedSearch, sort, favoritesMode, favorites.ids]);
  const products = useProducts(params);
  const productItems = favoritesMode && favorites.ids.length === 0 ? [] : products.data?.pages.flatMap((page) => page.items) ?? [];
  const total = favoritesMode && favorites.ids.length === 0 ? 0 : products.data?.pages[0]?.total ?? 0;
  const visibleCategories = categories.data?.filter((item) => !section || item.section === section) ?? [];

  useEffect(() => {
    const query = new URLSearchParams();
    if (section) query.set('section', section);
    if (category) query.set('category', category);
    if (search.trim()) query.set('search', search.trim());
    if (sort !== 'popular') query.set('sort', sort);
    if (productSlug) query.set('product', productSlug);
    const suffix = query.toString();
    window.history.replaceState({}, '', suffix ? `?${suffix}` : window.location.pathname);
  }, [section, category, search, sort, productSlug]);

  useEffect(() => {
    const onPopState = (): void => {
      const query = new URLSearchParams(window.location.search);
      setSection(parseSection(query.get('section')));
      setCategory(query.get('category') ?? undefined);
      setSearch(query.get('search') ?? '');
      setSort(parseSort(query.get('sort')));
      setProductSlug(query.get('product'));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(''), 2600);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const chooseSection = useCallback((value: Section | undefined) => {
    setSection((current) => current === value ? undefined : value);
    setCategory(undefined);
    document.getElementById('catalog')?.scrollIntoView({ behavior: 'smooth' });
  }, []);
  const addToCart = useCallback(async (id: number, quantity = 1) => {
    try {
      await cart.add(id, quantity);
      setToast('Товар добавлен в корзину');
    } catch (error) {
      setToast(error instanceof Error ? error.message : 'Не удалось добавить товар');
    }
  }, [cart]);
  const changeCart = useCallback(async (id: number, quantity: number) => {
    try { await cart.change(id, quantity); }
    catch (error) { setToast(error instanceof Error ? error.message : 'Не удалось изменить количество'); }
  }, [cart]);
  const removeCart = useCallback(async (id: number) => {
    try { await cart.remove(id); }
    catch (error) { setToast(error instanceof Error ? error.message : 'Не удалось удалить товар'); }
  }, [cart]);
  const resetFilters = (): void => { setSection(undefined); setCategory(undefined); setSearch(''); setSort('popular'); setFavoritesMode(false); };
  const openProduct = (slug: string): void => setProductSlug(slug);
  const countLabel = total === 1 ? 'товар' : total > 1 && total < 5 ? 'товара' : 'товаров';

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <header className="sticky top-0 z-40 border-b border-line bg-canvas/90 backdrop-blur-md">
        <div className="mx-auto flex h-[72px] max-w-[1280px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <div className="flex shrink-0 items-center gap-5">
            <a href="/" className="text-[25px] font-bold tracking-tight">AUTOFIT<span className="text-accent">.</span></a>
            <nav className="hidden items-center gap-1 lg:flex" aria-label="Разделы магазина">
              <button onClick={() => chooseSection('auto')} className={`rounded-lg px-3 py-2 text-sm font-medium transition ${section === 'auto' ? 'bg-ink text-white' : 'hover:bg-surface'}`}>Автотовары</button>
              <button onClick={() => chooseSection('sport')} className={`rounded-lg px-3 py-2 text-sm font-medium transition ${section === 'sport' ? 'bg-ink text-white' : 'hover:bg-surface'}`}>Спорт</button>
            </nav>
          </div>
          <div className="hidden w-full max-w-[420px] md:block">
            <div className="flex h-10 items-center gap-2 rounded-lg bg-surface px-3">
              <Search size={18} className="text-muted" />
              <input value={search} onChange={(event) => { setSearch(event.target.value); setFavoritesMode(false); }} onKeyDown={(event) => { if (event.key === 'Escape') setSearch(''); }} placeholder="Поиск по каталогу" aria-label="Поиск по каталогу" className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted" />
              {search && <button aria-label="Очистить поиск" onClick={() => setSearch('')}><X size={16} /></button>}
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1 sm:gap-3">
            <button aria-label="Поиск" onClick={() => setMobileSearch((open) => !open)} className="rounded-lg p-2 hover:bg-surface md:hidden"><Search size={20} /></button>
            <button aria-label="Избранное" onClick={() => { setFavoritesMode((value) => !value); setCategory(undefined); }} className={`relative rounded-lg p-2 hover:bg-surface ${favoritesMode ? 'text-accent' : ''}`}>
              <Heart size={21} fill={favoritesMode ? 'currentColor' : 'none'} />
              {favorites.ids.length > 0 && <span className="absolute -right-1 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-accent px-1 text-[10px] font-semibold text-ink">{favorites.ids.length}</span>}
            </button>
            <button aria-label="Открыть корзину" onClick={() => setCartOpen(true)} className="relative rounded-lg p-2 hover:bg-surface">
              <ShoppingBag size={21} />
              <span aria-live="polite" className="absolute -right-1 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-accent px-1 text-[10px] font-semibold text-ink">{cart.cart?.total_items ?? 0}</span>
            </button>
          </div>
        </div>
        {mobileSearch && <div className="border-t border-line px-4 py-3 md:hidden"><div className="flex h-10 items-center gap-2 rounded-lg bg-surface px-3"><Search size={18} className="text-muted" /><input autoFocus value={search} onChange={(event) => { setSearch(event.target.value); setFavoritesMode(false); }} onKeyDown={(event) => { if (event.key === 'Escape') { setSearch(''); setMobileSearch(false); } }} placeholder="Поиск по каталогу" aria-label="Поиск по каталогу" className="min-w-0 flex-1 bg-transparent text-sm outline-none" />{search && <button aria-label="Очистить поиск" onClick={() => setSearch('')}><X size={16} /></button>}</div></div>}
      </header>

      <main>
        <div className="mx-auto max-w-[1280px] px-4 pt-6 sm:px-6 lg:px-8 lg:pt-8">
          <section className="grid min-h-[400px] overflow-hidden rounded-2xl bg-surface lg:grid-cols-[1fr_0.9fr]">
            <div className="flex flex-col items-start justify-center px-6 py-10 sm:px-10 lg:px-14">
              <span className="rounded-full bg-white px-3 py-1.5 text-xs font-semibold uppercase tracking-[0.14em] text-muted">AUTOFIT. / lifestyle essentials</span>
              <h1 className="mt-6 max-w-[560px] text-4xl font-semibold leading-[1.08] tracking-tight sm:text-5xl">Экипировка для дороги и тренировок</h1>
              <p className="mt-5 max-w-[470px] text-base leading-7 text-muted">Подборка проверенных аксессуаров для комфортных поездок и эффективных занятий дома.</p>
              <button onClick={() => document.getElementById('catalog')?.scrollIntoView({ behavior: 'smooth' })} className="mt-8 h-12 rounded-lg bg-accent px-7 font-semibold text-white transition hover:bg-accent-hover">Смотреть каталог</button>
            </div>
            <div className="relative flex min-h-[230px] items-center justify-center px-4 pb-6 lg:min-h-0 lg:pb-0">
              <svg viewBox="0 0 560 360" role="img" aria-label="Иллюстрация держателя смартфона и коврика для йоги" className="h-56 w-full max-w-[560px] lg:h-[340px]">
                <ellipse cx="300" cy="315" rx="220" ry="20" fill="#E4E6EB" />
                <g transform="translate(65 36) rotate(-8 130 140)">
                  <rect x="34" y="22" width="180" height="280" rx="30" fill="#141517" />
                  <rect x="47" y="37" width="154" height="250" rx="22" fill="#FAFAFA" />
                  <circle cx="124" cy="160" r="48" fill="#FF5A1F" />
                  <path d="M124 112v96M76 160h96" stroke="#FAFAFA" strokeWidth="8" strokeLinecap="round" />
                  <rect x="82" y="0" width="84" height="30" rx="10" fill="#6E737D" />
                </g>
                <g transform="translate(270 72)">
                  <rect x="0" y="0" width="230" height="218" rx="42" fill="#141517" transform="rotate(7 115 109)" />
                  <rect x="17" y="17" width="196" height="184" rx="32" fill="#F2F3F5" transform="rotate(7 115 109)" />
                  <path d="M58 46c15 12 27 27 37 44 16-26 29-39 48-49M51 144c25-9 43-9 63 0 23-13 46-13 70 1" fill="none" stroke="#FF5A1F" strokeWidth="10" strokeLinecap="round" />
                  <circle cx="118" cy="100" r="14" fill="#141517" />
                </g>
                <circle cx="430" cy="48" r="12" fill="#FF5A1F" />
                <circle cx="45" cy="278" r="7" fill="#FF5A1F" />
              </svg>
              <span className="absolute bottom-5 right-7 rounded-full bg-white px-4 py-2 text-xs font-medium text-muted">Для движения и баланса</span>
            </div>
          </section>
        </div>

        <nav className="sticky top-[72px] z-30 mt-7 border-b border-line bg-canvas/95 backdrop-blur-md" aria-label="Категории товаров">
          <div className="mx-auto flex h-14 max-w-[1280px] items-center gap-2 overflow-x-auto px-4 [scrollbar-width:none] sm:px-6 lg:px-8">
            <button onClick={() => { setSection(undefined); setCategory(undefined); setFavoritesMode(false); }} className={`shrink-0 snap-start rounded-full px-4 py-2 text-sm font-medium ${!category && !section && !favoritesMode ? 'bg-ink text-white' : 'bg-surface text-ink'}`}>Все товары</button>
            <button onClick={() => chooseSection('auto')} className={`shrink-0 rounded-full px-4 py-2 text-sm font-medium lg:hidden ${section === 'auto' ? 'bg-ink text-white' : 'bg-surface'}`}>Авто</button>
            <button onClick={() => chooseSection('sport')} className={`shrink-0 rounded-full px-4 py-2 text-sm font-medium lg:hidden ${section === 'sport' ? 'bg-ink text-white' : 'bg-surface'}`}>Спорт</button>
            {visibleCategories.map((item) => <button key={item.id} onClick={() => { setCategory((current) => current === item.slug ? undefined : item.slug); setFavoritesMode(false); }} className={`shrink-0 snap-start rounded-full px-4 py-2 text-sm font-medium ${category === item.slug ? 'bg-ink text-white' : 'bg-surface text-ink'}`}>{item.name}</button>)}
            {favoritesMode && <button onClick={() => setFavoritesMode(false)} className="shrink-0 rounded-full bg-accent/10 px-4 py-2 text-sm font-medium text-accent">Избранное</button>}
          </div>
        </nav>

        <section id="catalog" className="mx-auto max-w-[1280px] scroll-mt-[128px] px-4 pb-16 pt-10 sm:px-6 lg:px-8">
          <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <p className="text-sm text-muted">Каталог AUTOFIT.</p>
              <h2 className="mt-1 text-2xl font-semibold tracking-tight">Подберите своё</h2>
              <p className="mt-2 text-sm text-muted">{products.isLoading ? 'Загружаем каталог…' : `Найдено ${total} ${countLabel}`}</p>
            </div>
            <label className="flex items-center gap-2 text-sm text-muted">Сортировка
              <select value={sort} onChange={(event) => setSort(event.target.value as SortMode)} className="h-10 rounded-lg border border-line bg-white px-3 text-sm font-medium text-ink outline-none focus:ring-2 focus:ring-accent">
                <option value="popular">Популярные</option><option value="price_asc">Сначала дешёвые</option><option value="price_desc">Сначала дорогие</option><option value="new">Новинки</option>
              </select>
            </label>
          </div>
          {products.isError ? (
            <div className="rounded-xl border border-line p-12 text-center"><h3 className="text-lg font-semibold">Не удалось загрузить каталог</h3><p className="mt-2 text-sm text-muted">Проверьте подключение и попробуйте ещё раз.</p><button onClick={() => void products.refetch()} className="mt-5 rounded-lg bg-ink px-5 py-3 text-sm font-semibold text-white">Повторить</button></div>
          ) : products.isLoading ? (
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">{Array.from({ length: 8 }, (_, index) => <div key={index} className="animate-pulse"><div className="h-[240px] rounded-xl bg-surface" /><div className="mt-4 h-3 w-1/3 rounded bg-surface" /><div className="mt-3 h-5 rounded bg-surface" /><div className="mt-2 h-5 w-2/3 rounded bg-surface" /></div>)}</div>
          ) : productItems.length ? (
            <>
              <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
                {productItems.map((item) => <ProductCard key={item.id} product={item} favorite={favorites.isFavorite(item.id)} onFavorite={favorites.toggle} onAdd={(id) => void addToCart(id)} onOpen={openProduct} />)}
              </div>
              {products.hasNextPage && <div className="mt-10 text-center"><button disabled={products.isFetchingNextPage} onClick={() => void products.fetchNextPage()} className="rounded-lg border border-line bg-white px-7 py-3 text-sm font-semibold hover:bg-surface disabled:opacity-50">{products.isFetchingNextPage ? 'Загружаем…' : 'Показать ещё'}</button></div>}
            </>
          ) : (
            <div className="rounded-xl bg-surface px-6 py-16 text-center"><h3 className="text-xl font-semibold">Ничего не найдено</h3><p className="mt-2 text-sm text-muted">Попробуйте изменить запрос или сбросить фильтры.</p><button onClick={resetFilters} className="mt-5 rounded-lg bg-ink px-5 py-3 text-sm font-semibold text-white">Сбросить фильтры</button></div>
          )}
        </section>

        <section className="border-y border-line">
          <div className="mx-auto grid max-w-[1280px] grid-cols-1 gap-8 px-4 py-10 sm:px-6 md:grid-cols-3 lg:px-8">
            <div className="flex items-start gap-4"><Car size={28} strokeWidth={1.5} /><div><h3 className="font-semibold">Точный подбор по модели авто</h3><p className="mt-1 text-sm text-muted">Аксессуары для удобства и порядка в салоне.</p></div></div>
            <div className="flex items-start gap-4"><ShieldCheck size={28} strokeWidth={1.5} /><div><h3 className="font-semibold">Износостойкие материалы</h3><p className="mt-1 text-sm text-muted">Практичные решения для регулярного использования.</p></div></div>
            <div className="flex items-start gap-4"><Truck size={28} strokeWidth={1.5} /><div><h3 className="font-semibold">Отправка в день заказа</h3><p className="mt-1 text-sm text-muted">Собираем и передаём заказы в доставку оперативно.</p></div></div>
          </div>
        </section>
      </main>

      <footer className="mx-auto flex max-w-[1280px] flex-col justify-between gap-6 px-4 py-8 sm:flex-row sm:items-center sm:px-6 lg:px-8">
        <div><a href="/" className="text-2xl font-bold tracking-tight">AUTOFIT<span className="text-accent">.</span></a><p className="mt-2 text-sm text-muted">Экипировка для дороги и тренировок.</p></div>
        <nav className="flex flex-wrap items-center gap-5 text-sm text-muted"><button onClick={() => chooseSection('auto')} className="hover:text-ink">Автотовары</button><button onClick={() => chooseSection('sport')} className="hover:text-ink">Спорт</button><button onClick={() => setTrackingOpen(true)} className="hover:text-ink">Статус заказа</button></nav>
        <p className="text-sm text-muted">© {new Date().getFullYear()} AUTOFIT.</p>
      </footer>

      {toast && <div role="status" aria-live="polite" className="fixed bottom-5 left-1/2 z-[100] -translate-x-1/2 rounded-lg bg-ink px-5 py-3 text-sm font-medium text-white shadow-soft">{toast}</div>}
      {cartOpen && cart.cart && <Suspense fallback={null}><CartDrawer cart={cart.cart} onClose={() => setCartOpen(false)} onChange={changeCart} onRemove={removeCart} onOrdered={() => { void queryClient.invalidateQueries({ queryKey: ['cart'] }); }} /></Suspense>}
      {productSlug && <Suspense fallback={null}><ProductQuickView slug={productSlug} onClose={() => setProductSlug(null)} onAdd={(id, quantity) => { void addToCart(id, quantity); setProductSlug(null); }} /></Suspense>}
      {trackingOpen && <Suspense fallback={null}><OrderTrackingModal onClose={() => setTrackingOpen(false)} /></Suspense>}
    </div>
  );
}
