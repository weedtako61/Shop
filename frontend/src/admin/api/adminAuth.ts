const STORAGE_KEY = 'autofit_admin_key';
let memoryKey: string | null = null;

export function getAdminKey(): string | null {
  if (memoryKey) return memoryKey;
  try {
    memoryKey = window.sessionStorage.getItem(STORAGE_KEY);
  } catch {
    memoryKey = null;
  }
  return memoryKey;
}

export function saveAdminKey(value: string): void {
  memoryKey = value;
  try {
    window.sessionStorage.setItem(STORAGE_KEY, value);
  } catch {
    memoryKey = value;
  }
}

export function clearAdminKey(): void {
  memoryKey = null;
  try {
    window.sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    memoryKey = null;
  }
}
