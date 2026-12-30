import { useEffect, useState, useSyncExternalStore } from 'react';

// AUD-026: what the page says follows the service worker. On a first visit the page loads before the worker is
// installed; the worker then takes control of the open page (clients.claim) and the text changes to "ready".
type OfflineShell = 'ready' | 'preparing' | 'unsupported' | 'development';
const offlineShell = (): OfflineShell =>
  !import.meta.env.PROD
    ? 'development'
    : !('serviceWorker' in navigator)
      ? 'unsupported'
      : navigator.serviceWorker.controller
        ? 'ready'
        : 'preparing';
export function useOfflineShell(): OfflineShell {
  const [state, setState] = useState(offlineShell);
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    const on = () => setState(offlineShell());
    navigator.serviceWorker.addEventListener('controllerchange', on);
    on(); // the worker may have taken control between the first render and this subscription
    return () => navigator.serviceWorker.removeEventListener('controllerchange', on);
  }, []);
  return state;
}
const watchConnection = (f: () => void) => {
  addEventListener('online', f);
  addEventListener('offline', f);
  return () => {
    removeEventListener('online', f);
    removeEventListener('offline', f);
  };
};
export const useOnline = () => useSyncExternalStore(watchConnection, () => navigator.onLine);
export const SHELL_TEXT: Record<OfflineShell, string> = {
  ready: 'dash.swActive',
  preparing: 'dash.swPreparing',
  unsupported: 'dash.swUnsupported',
  development: 'dash.swDevelopment',
};
