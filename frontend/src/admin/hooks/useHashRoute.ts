import { useCallback, useEffect, useState } from 'react';

function normalizeRoute(value: string): string {
  const route = value.replace(/^#\/?/, '').split('?')[0] ?? '';
  if (route === 'dashboard' || route === 'orders' || route === 'products' || route === 'products/new') return route;
  if (/^orders\/\d+$/.test(route) || /^products\/\d+$/.test(route)) return route;
  return 'dashboard';
}

export function useHashRoute() {
  const [route, setRoute] = useState(() => normalizeRoute(window.location.hash));

  useEffect(() => {
    if (!window.location.hash) window.location.hash = '/dashboard';
    const handleChange = (): void => setRoute(normalizeRoute(window.location.hash));
    window.addEventListener('hashchange', handleChange);
    return () => window.removeEventListener('hashchange', handleChange);
  }, []);

  const navigate = useCallback((nextRoute: string): void => {
    const normalized = normalizeRoute(`#/${nextRoute}`);
    window.location.hash = `/${normalized}`;
  }, []);

  return { route, navigate };
}
