import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { clearAdminKey, getAdminKey, saveAdminKey } from './adminAuth';

describe('adminAuth', () => {
  beforeEach(() => {
    window.sessionStorage.clear();
    window.localStorage.clear();
    clearAdminKey();
  });

  afterEach(() => {
    clearAdminKey();
  });

  it('keeps the admin key in sessionStorage and never in localStorage', () => {
    saveAdminKey('secret-admin-key');

    expect(window.sessionStorage.getItem('autofit_admin_key')).toBe('secret-admin-key');
    expect(window.localStorage.getItem('autofit_admin_key')).toBeNull();
    expect(getAdminKey()).toBe('secret-admin-key');
  });

  it('clears both memory and sessionStorage on logout', () => {
    saveAdminKey('secret-admin-key');
    clearAdminKey();

    expect(getAdminKey()).toBeNull();
    expect(window.sessionStorage.getItem('autofit_admin_key')).toBeNull();
  });
});
