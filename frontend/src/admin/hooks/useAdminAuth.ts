import { useCallback, useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { clearAdminKey, getAdminKey, saveAdminKey } from '../api/adminAuth';
import { verifyAdminKey } from '../api/adminClient';

export function useAdminAuth() {
  const queryClient = useQueryClient();
  const [key, setKey] = useState<string | null>(() => getAdminKey());
  const [message, setMessage] = useState('');

  const logout = useCallback((notice = ''): void => {
    clearAdminKey();
    setKey(null);
    setMessage(notice);
    queryClient.removeQueries({ queryKey: ['admin'] });
  }, [queryClient]);

  const login = useCallback(async (value: string): Promise<void> => {
    await verifyAdminKey(value);
    saveAdminKey(value);
    setKey(value);
    setMessage('');
  }, []);

  useEffect(() => {
    const unauthorized = (): void => logout('Сессия завершена');
    window.addEventListener('autofit:admin-unauthorized', unauthorized);
    return () => window.removeEventListener('autofit:admin-unauthorized', unauthorized);
  }, [logout]);

  return { key, message, login, logout, setMessage };
}
