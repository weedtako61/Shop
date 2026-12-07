import React, { lazy, Suspense } from 'react';
import ReactDOM from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import '@fontsource-variable/inter';
import './index.css';
import App from './App';

// This entry point intentionally lazy-loads the admin component.
// eslint-disable-next-line react-refresh/only-export-components
const AdminApp = lazy(() => import('./admin/AdminApp'));
const isAdminPath = window.location.pathname === '/admin' || window.location.pathname.startsWith('/admin/');
import ErrorBoundary from './components/ErrorBoundary';

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } }
});

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <ErrorBoundary>{isAdminPath ? <Suspense fallback={<div className="grid min-h-screen place-items-center text-sm text-muted">Загружаем панель…</div>}><AdminApp /></Suspense> : <App />}</ErrorBoundary>
    </QueryClientProvider>
  </React.StrictMode>
);
