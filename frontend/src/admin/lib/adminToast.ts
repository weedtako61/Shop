export type AdminToastTone = 'success' | 'error' | 'info';

export interface AdminToastDetail {
  message: string;
  tone: AdminToastTone;
}

export function showAdminToast(message: string, tone: AdminToastTone = 'info'): void {
  window.dispatchEvent(new CustomEvent<AdminToastDetail>('autofit:admin-toast', {
    detail: { message, tone },
  }));
}
