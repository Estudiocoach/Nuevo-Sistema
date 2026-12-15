import React, { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { initGoogleAnalytics } from './lib/analytics';
import { isDynamicImportError } from './lib/modulePreloaders';

initGoogleAnalytics();

if (typeof window !== 'undefined') {
  try {
    if ('caches' in window) {
      caches
        .keys()
        .then((keys) =>
          Promise.all(
            keys
              .filter((k) => k.startsWith('workbox-') || k.includes('precache'))
              .map((k) => caches.delete(k).catch(() => false))
          )
        )
        .catch(() => {});
    }
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker
        .getRegistrations()
        .then((regs) =>
          Promise.all(
            regs
              .filter((r) => {
                const scriptUrl = r.active?.scriptURL || r.installing?.scriptURL || r.waiting?.scriptURL || '';
                return scriptUrl && !scriptUrl.endsWith('/sw.js');
              })
              .map((r) => r.unregister().catch(() => false))
          )
        )
        .then(() => navigator.serviceWorker.register('/sw.js', { scope: '/' }))
        .catch(() => {});
    }
  } catch {}
}


interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

class AppErrorBoundary extends React.Component<{ children: React.ReactNode }, ErrorBoundaryState> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    const msg = error instanceof Error ? error.message : String(error || 'Error inesperado');
    return { hasError: true, errorMessage: msg };
  }

  componentDidCatch(error: unknown, info: React.ErrorInfo) {
    console.error('Uncaught application error:', error, info);
    if (isDynamicImportError(error)) {
      try {
        const lastReload = Number(sessionStorage.getItem('coach_os_chunk_reload_at') || '0');
        const now = Date.now();
        if (!lastReload || now - lastReload > 15000) {
          sessionStorage.setItem('coach_os_chunk_reload_at', String(now));
          void this.handleHardReload();
        }
      } catch {}
    }
  }

  private handleHardReload = async () => {
    try {
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.unregister()));
      }
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
    } catch {}
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen w-full bg-[#0F172A] text-white flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white text-[#0F172A] rounded-[32px] p-8 shadow-2xl text-center space-y-5">
            <h1 className="text-xl font-black uppercase italic tracking-tight">
              Se actualizó la aplicación
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              Ocurrió un error al cargar un módulo en pantalla. Recarga la página para obtener la versión más reciente.
            </p>
            <button
              type="button"
              onClick={this.handleHardReload}
              className="w-full py-3.5 px-6 bg-[#0F172A] hover:bg-blue-600 text-white rounded-2xl text-xs font-black uppercase tracking-widest transition-all cursor-pointer"
            >
              Recargar aplicación
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppErrorBoundary>
      <App />
    </AppErrorBoundary>
  </StrictMode>,
);

