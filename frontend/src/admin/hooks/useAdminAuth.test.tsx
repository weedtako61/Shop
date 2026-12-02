import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { adminRequest } from '../api/adminClient';
import { clearAdminKey, saveAdminKey } from '../api/adminAuth';
import { useAdminAuth } from './useAdminAuth';

describe('useAdminAuth', () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    window.sessionStorage.clear();
    clearAdminKey();
    queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  });

  afterEach(() => {
    queryClient.clear();
    clearAdminKey();
    vi.unstubAllGlobals();
  });

  it('logs out and clears admin query cache after a 403 response', async () => {
    saveAdminKey('revoked-key');
    queryClient.setQueryData(['admin', 'stats', 7], { orders_total: 4 });
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
    const { result } = renderHook(() => useAdminAuth(), { wrapper });

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(
      JSON.stringify({ detail: 'Доступ запрещён', code: 'ADMIN_FORBIDDEN', errors: null }),
      { status: 403, headers: { 'Content-Type': 'application/json' } },
    )));

    await act(async () => {
      await expect(adminRequest('/admin/stats')).rejects.toMatchObject({ status: 403 });
    });

    await waitFor(() => expect(result.current.key).toBeNull());
    expect(result.current.message).toBe('Сессия завершена');
    expect(window.sessionStorage.getItem('autofit_admin_key')).toBeNull();
    expect(queryClient.getQueryData(['admin', 'stats', 7])).toBeUndefined();
  });
});
