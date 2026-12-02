import { useEffect } from 'react';

const IDLE_LIMIT = 30 * 60 * 1000;

export function useInactivityLogout(active: boolean, onLogout: () => void): void {
  useEffect(() => {
    if (!active) return;
    let timer = 0;
    const reset = (): void => {
      window.clearTimeout(timer);
      timer = window.setTimeout(onLogout, IDLE_LIMIT);
    };
    const events: Array<keyof WindowEventMap> = [
      'pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart', 'click',
    ];
    events.forEach((eventName) => window.addEventListener(eventName, reset, { passive: true }));
    reset();
    return () => {
      window.clearTimeout(timer);
      events.forEach((eventName) => window.removeEventListener(eventName, reset));
    };
  }, [active, onLogout]);
}
