import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useInactivityLogout } from './useInactivityLogout';

describe('useInactivityLogout', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('logs out after 30 minutes without activity', () => {
    const logout = vi.fn();
    renderHook(() => useInactivityLogout(true, logout));

    act(() => {
      vi.advanceTimersByTime(30 * 60 * 1000);
    });

    expect(logout).toHaveBeenCalledTimes(1);
  });

  it('resets the inactivity timer after user interaction', () => {
    const logout = vi.fn();
    renderHook(() => useInactivityLogout(true, logout));

    act(() => {
      vi.advanceTimersByTime(20 * 60 * 1000);
      window.dispatchEvent(new Event('pointerdown'));
      vi.advanceTimersByTime(20 * 60 * 1000);
    });
    expect(logout).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(10 * 60 * 1000);
    });
    expect(logout).toHaveBeenCalledTimes(1);
  });
});
