import { useCallback, useEffect, useState } from 'react';

function readFavorites(): number[] {
  try {
    const value = window.localStorage.getItem('autofit_favorites');
    const parsed: unknown = value ? JSON.parse(value) : [];
    return Array.isArray(parsed) ? parsed.filter((item): item is number => typeof item === 'number') : [];
  } catch {
    return [];
  }
}
export function useFavorites() {
  const [ids, setIds] = useState<number[]>(readFavorites);
  useEffect(() => {
    try { window.localStorage.setItem('autofit_favorites', JSON.stringify(ids)); } catch { return; }
  }, [ids]);
  useEffect(() => {
    const sync = (event: StorageEvent): void => {
      if (event.key === 'autofit_favorites') setIds(readFavorites());
    };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);
  const toggle = useCallback((id: number) => {
    setIds((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);
  }, []);
  return { ids, toggle, isFavorite: (id: number) => ids.includes(id) };
}
