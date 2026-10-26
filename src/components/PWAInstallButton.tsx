import React, { useState } from 'react';
import { Download, Smartphone, CheckCircle, Info, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface Props {
  variant?: 'button' | 'banner' | 'sidebar';
  className?: string;
}

export const PWAInstallButton: React.FC<Props> = ({ variant = 'button', className = '' }) => {
  const { isInstallable, isInstalled, promptInstall } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);

  const isAndroid = /android/i.test(navigator.userAgent);
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);

  const handleInstallClick = async () => {
    if (isInstallable) {
      const installed = await promptInstall();
      if (!installed) {
        setShowGuideModal(true);
      }
    } else {
      setShowGuideModal(true);
    }
  };

  if (isInstalled) {
    if (variant === 'sidebar') {
      return (
        <div className={`flex items-center gap-2 px-3 py-2 text-xs font-medium text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 rounded-lg ${className}`}>
          <CheckCircle className="w-4 h-4 shrink-0 text-emerald-400" />
          <span>App Instalada</span>
        </div>
      );
    }
    return null;
  }

  return (
    <>
      {variant === 'sidebar' ? (
        <button
          onClick={handleInstallClick}
          className={`w-full flex items-center justify-between gap-2 px-3 py-2 text-xs font-semibold text-violet-300 bg-violet-600/15 hover:bg-violet-600/25 border border-violet-500/30 rounded-lg transition-all shadow-sm group ${className}`}
          title="Instalar aplicación en Android / Móvil"
        >
          <div className="flex items-center gap-2">
            <Smartphone className="w-4 h-4 text-violet-400 group-hover:scale-110 transition-transform" />
            <span>Instalar App</span>
          </div>
          <span className="text-[10px] px-1.5 py-0.5 bg-violet-500/20 text-violet-300 rounded font-bold">Android</span>
        </button>
      ) : variant === 'banner' ? (
        <div className={`bg-gradient-to-r from-violet-900/80 to-slate-900 border border-violet-500/30 rounded-xl p-3 sm:p-4 flex flex-col sm:flex-row items-center justify-between gap-3 shadow-lg ${className}`}>
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-violet-600/20 text-violet-400 rounded-lg shrink-0 border border-violet-500/30">
              <Smartphone className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-sm font-semibold text-white">Instala Estudio Coach en tu dispositivo</h4>
              <p className="text-xs text-slate-300">
                Acceso directo instantáneo en Android y PC con rendimiento optimizado.
              </p>
            </div>
          </div>
          <button
            onClick={handleInstallClick}
            className="w-full sm:w-auto shrink-0 px-4 py-2 bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold rounded-lg shadow-md hover:shadow-violet-500/25 transition-all flex items-center justify-center gap-2"
          >
            <Download className="w-4 h-4" />
            <span>Instalar Aplicación</span>
          </button>
        </div>
      ) : (
        <button
          onClick={handleInstallClick}
          className={`inline-flex items-center gap-2 px-3 py-1.5 bg-violet-600/20 hover:bg-violet-600/30 border border-violet-500/40 text-violet-200 text-xs font-medium rounded-lg transition-all shadow-sm ${className}`}
        >
          <Download className="w-3.5 h-3.5 text-violet-400" />
          <span>Instalar App</span>
        </button>
      )}

      {/* Instruction Modal for Manual "Crear acceso directo" / PWA guide */}
      {showGuideModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-fade-in">
          <div className="relative w-full max-w-md bg-slate-900 border border-slate-700 rounded-2xl p-6 shadow-2xl text-slate-100">
            <button
              onClick={() => setShowGuideModal(false)}
              className="absolute top-4 right-4 text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3 mb-4">
              <div className="p-3 bg-violet-500/20 text-violet-400 rounded-xl border border-violet-500/30">
                <Smartphone className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-bold text-white">Cómo instalar en tu pantalla de inicio</h3>
                <p className="text-xs text-slate-400">PWA / Acceso directo en el móvil</p>
              </div>
            </div>

            <div className="space-y-4 text-xs text-slate-300">
              {isAndroid || (!isIOS && !isAndroid) ? (
                <div className="bg-slate-800/80 border border-slate-700/80 rounded-xl p-3.5 space-y-2">
                  <div className="font-semibold text-violet-300 flex items-center gap-1.5">
                    <Info className="w-4 h-4 text-violet-400" />
                    <span>En Android (Chrome / Brave / Edge):</span>
                  </div>
                  <ol className="list-decimal list-inside space-y-1 text-slate-300 pl-1">
                    <li>Abre el menú de opciones del navegador (tres puntos <b className="text-white">⋮</b> en la esquina superior derecha).</li>
                    <li>Selecciona <b className="text-white">"Instalar aplicación"</b> o <b className="text-white">"Añadir a la pantalla de inicio"</b>.</li>
                    <li>Confirma haciendo clic en <b className="text-violet-400">"Añadir"</b>.</li>
                  </ol>
                </div>
              ) : null}

              {isIOS ? (
                <div className="bg-slate-800/80 border border-slate-700/80 rounded-xl p-3.5 space-y-2">
                  <div className="font-semibold text-violet-300 flex items-center gap-1.5">
                    <Info className="w-4 h-4 text-violet-400" />
                    <span>En iPhone / iPad (Safari):</span>
                  </div>
                  <ol className="list-decimal list-inside space-y-1 text-slate-300 pl-1">
                    <li>Toca el botón <b className="text-white">Compartir</b> (ícono con flecha hacia arriba).</li>
                    <li>Desplázate hacia abajo y selecciona <b className="text-white">"Añadir a la pantalla de inicio"</b>.</li>
                    <li>Toca <b className="text-violet-400">"Añadir"</b> en la esquina superior.</li>
                  </ol>
                </div>
              ) : null}

              <div className="text-[11px] text-slate-400 bg-slate-950/50 p-2.5 rounded-lg border border-slate-800">
                💡 <b>Nota:</b> La aplicación quedará guardada como un acceso directo nativo e independiente en la pantalla principal de tu teléfono.
              </div>
            </div>

            <div className="mt-5 flex justify-end">
              <button
                onClick={() => setShowGuideModal(false)}
                className="px-4 py-2 bg-violet-600 hover:bg-violet-500 text-white font-medium text-xs rounded-xl shadow-md transition-all"
              >
                Entendido
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
