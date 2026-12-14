import React, { useState } from 'react';
import { motion } from 'motion/react';
import { AlertCircle, Bell, Check, Unlock, X } from 'lucide-react';
import { toast } from 'sonner';
import { auth } from '../services/firebase';
import Logo from './ui/Logo';

interface AuthPortalProps {
  mode: 'page' | 'modal';
  isOpen?: boolean;
  onClose?: () => void;
  onExitToWeb?: () => void;
  loginError: string;
  setLoginError: (msg: string) => void;
  resetPasswordCode: string | null;
  setResetPasswordCode: (code: string | null) => void;
  onSubmitLogin: (email: string, password: string) => Promise<void>;
  onGoogleLogin: () => Promise<void>;
  hasPendingDeepLink?: boolean;
  pendingDeepLinkMessage?: string;
}

const GoogleLogoIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" className="shrink-0">
    <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
    <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
    <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05" />
    <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
  </svg>
);

export const AuthPortal: React.FC<AuthPortalProps> = ({
  mode,
  isOpen = false,
  onClose,
  onExitToWeb,
  loginError,
  setLoginError,
  resetPasswordCode,
  setResetPasswordCode,
  onSubmitLogin,
  onGoogleLogin,
  hasPendingDeepLink = false,
  pendingDeepLinkMessage = 'Inicia sesión con tu cuenta para abrir directamente la tarjeta compartida.',
}) => {
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [isRecoverMode, setIsRecoverMode] = useState(Boolean(resetPasswordCode));
  const [recoverEmailSent, setRecoverEmailSent] = useState(false);
  const [isResettingPassword, setIsResettingPassword] = useState(false);

  if (mode === 'modal') {
    if (!isOpen) return null;

    return (
      <div className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-6">
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="absolute inset-0 bg-[#0F172A]/80 backdrop-blur-md"
        />

        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 20 }}
          className="bg-white p-6 sm:p-10 rounded-3xl sm:rounded-[40px] shadow-2xl w-full max-w-md max-h-[92dvh] overflow-y-auto relative z-10"
        >
          <button
            onClick={onClose}
            className="absolute top-6 right-6 p-2 text-slate-400 hover:text-slate-600 transition-colors"
          >
            <X size={20} />
          </button>

          <div className="text-center mb-10">
            <Logo className="w-20 h-20 mx-auto mb-6" />
            <h1 className="text-3xl font-black text-[#0F172A] italic tracking-tighter uppercase">Estudio Coach</h1>
            <p className="text-slate-400 mt-2 text-xs font-black uppercase tracking-widest">
              {isRecoverMode ? 'Recuperar Acceso' : 'Sistema de Gestión / login'}
            </p>
          </div>

          {!isRecoverMode ? (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await onSubmitLogin(loginEmail, loginPassword);
                if (auth.currentUser && onClose) onClose();
              }}
              className="space-y-4 mb-6"
            >
              <div>
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5 block ml-4">
                  Email
                </label>
                <input
                  type="email"
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  className="w-full bg-[#F8FAFC] border border-slate-200 rounded-2xl px-5 py-4 text-[#0F172A] placeholder-slate-300 outline-none focus:border-blue-600 transition-colors"
                  placeholder="usuario@estudiocoach.com"
                  required
                />
              </div>
              <div>
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5 block ml-4">
                  Contraseña
                </label>
                <input
                  type="password"
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  className="w-full bg-[#F8FAFC] border border-slate-200 rounded-2xl px-5 py-4 text-[#0F172A] placeholder-slate-300 outline-none focus:border-blue-600 transition-colors"
                  placeholder="••••••••"
                  required
                />
              </div>

              {loginError && (
                <div className="text-[11px] text-rose-500 bg-rose-100/50 p-4 rounded-2xl border border-rose-200 font-bold mb-6 animate-shake">
                  <div className="flex items-center gap-2 mb-2">
                    <AlertCircle size={14} />
                    <span>{loginError}</span>
                  </div>
                  {(loginError.includes('contraseña') || loginError.includes('cuenta')) && (
                    <div className="flex flex-col gap-2 mt-4 pt-4 border-t border-rose-200">
                      <button
                        type="button"
                        onClick={() => {
                          setLoginError('');
                          setIsRecoverMode(true);
                        }}
                        className="w-full bg-rose-600 text-white py-3 rounded-2xl font-black uppercase tracking-widest text-xs hover:bg-[#0F172A] transition-all shadow-lg shadow-rose-200"
                      >
                        Resetear Contraseña ahora
                      </button>
                      <p className="text-[10px] text-rose-800 font-bold italic text-center px-4">
                        Tu cuenta existe, pero la contraseña es incorrecta. Pulsa el botón para recibir un email de recuperación.
                      </p>
                    </div>
                  )}
                </div>
              )}

              <button
                type="submit"
                className="w-full bg-blue-600 text-white py-4 rounded-2xl font-black uppercase tracking-widest text-sm hover:bg-[#0F172A] transition-all shadow-xl shadow-blue-100 mt-4"
              >
                Ingresar al Sistema
              </button>

              <button
                type="button"
                onClick={() => setIsRecoverMode(true)}
                className="w-full text-slate-400 text-[10px] font-black uppercase tracking-widest mt-2 hover:text-blue-600 transition-colors"
              >
                ¿Problemas para acceder? Recuperar cuenta
              </button>
            </form>
          ) : (
            <div className="space-y-6">
              {resetPasswordCode ? (
                <div className="space-y-6">
                  <div className="text-center">
                    <div className="w-16 h-16 bg-blue-500 text-white rounded-2xl flex items-center justify-center mx-auto mb-4 shadow-lg shadow-blue-100">
                      <Unlock size={32} />
                    </div>
                    <h3 className="text-[#0F172A] font-black uppercase italic tracking-tighter text-lg">
                      Nueva Contraseña
                    </h3>
                    <p className="text-slate-400 text-[10px] font-bold uppercase tracking-widest mt-1">
                      Ingresa tu nueva clave de acceso
                    </p>
                  </div>

                  <div className="space-y-4">
                    <div>
                      <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5 block ml-4">
                        Nueva Contraseña
                      </label>
                      <input
                        type="password"
                        value={loginPassword}
                        onChange={(e) => setLoginPassword(e.target.value)}
                        className="w-full bg-[#F8FAFC] border border-slate-200 rounded-2xl px-5 py-4 text-[#0F172A] placeholder-slate-300 outline-none focus:border-blue-600 transition-colors"
                        placeholder="••••••••"
                        required
                      />
                    </div>

                    {loginError && (
                      <div className="text-[11px] text-rose-500 bg-rose-50 p-3 rounded-xl border border-rose-100 font-bold">
                        {loginError}
                      </div>
                    )}

                    <button
                      disabled={isResettingPassword}
                      onClick={async () => {
                        if (!loginPassword || loginPassword.length < 6) {
                          setLoginError('La contraseña debe tener al menos 6 caracteres.');
                          return;
                        }
                        setIsResettingPassword(true);
                        setLoginError('');
                        try {
                          const { confirmPasswordReset } = await import('firebase/auth');
                          await confirmPasswordReset(auth, resetPasswordCode, loginPassword);
                          toast.success('Contraseña actualizada. Ahora puedes iniciar sesión.');
                          setResetPasswordCode(null);
                          setIsRecoverMode(false);
                          setLoginPassword('');
                          window.history.replaceState({}, document.title, window.location.pathname);
                        } catch (err: unknown) {
                          setLoginError('Error al resetear: ' + (err instanceof Error ? err.message : String(err)));
                        } finally {
                          setIsResettingPassword(false);
                        }
                      }}
                      className="w-full bg-blue-600 text-white py-4 rounded-2xl font-black uppercase tracking-widest text-sm hover:bg-[#0F172A] transition-all shadow-xl shadow-blue-100 disabled:opacity-50"
                    >
                      {isResettingPassword ? 'Cambiando...' : 'Guardar Nueva Contraseña'}
                    </button>
                  </div>
                </div>
              ) : recoverEmailSent ? (
                <div className="text-center p-6 bg-emerald-50 rounded-[32px] border border-emerald-100">
                  <div className="w-16 h-16 bg-emerald-500 text-white rounded-2xl flex items-center justify-center mx-auto mb-4 shadow-lg shadow-emerald-100">
                    <Check size={32} />
                  </div>
                  <h3 className="text-emerald-900 font-black uppercase italic tracking-tighter text-lg">
                    ¡Email Enviado!
                  </h3>
                  <p className="text-emerald-600 text-xs font-medium mt-2 leading-relaxed">
                    Revisa tu bandeja de entrada (y spam) para seguir el enlace de recuperación.
                  </p>
                  <button
                    onClick={() => {
                      setRecoverEmailSent(false);
                      setIsRecoverMode(false);
                    }}
                    className="mt-6 w-full py-3 bg-emerald-500 text-white rounded-xl font-black uppercase tracking-widest text-[10px] hover:bg-emerald-600 transition-colors"
                  >
                    Volver al Login
                  </button>
                </div>
              ) : (
                <>
                  <div className="space-y-4">
                    <div>
                      <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5 block ml-4">
                        Email de Recuperación
                      </label>
                      <input
                        type="email"
                        value={loginEmail}
                        onChange={(e) => setLoginEmail(e.target.value)}
                        className="w-full bg-[#F8FAFC] border border-slate-200 rounded-2xl px-5 py-4 text-[#0F172A] placeholder-slate-300 outline-none focus:border-blue-600 transition-colors"
                        placeholder="tuemail@ejemplo.com"
                        required
                      />
                    </div>

                    {loginError && (
                      <div className="text-[11px] text-rose-500 bg-rose-50 p-3 rounded-xl border border-rose-100 font-bold">
                        {loginError}
                      </div>
                    )}

                    <button
                      onClick={async () => {
                        if (!loginEmail) {
                          setLoginError('Por favor ingresa tu email.');
                          return;
                        }
                        setLoginError('');
                        try {
                          const { sendPasswordResetEmail } = await import('firebase/auth');
                          await sendPasswordResetEmail(auth, loginEmail, {
                            url: window.location.origin,
                            handleCodeInApp: true,
                          });
                          setRecoverEmailSent(true);
                        } catch (err: unknown) {
                          setLoginError('Error: ' + (err instanceof Error ? err.message : String(err)));
                        }
                      }}
                      className="w-full bg-[#0F172A] text-white py-4 rounded-2xl font-black uppercase tracking-widest text-sm hover:bg-blue-600 transition-all shadow-xl mt-4"
                    >
                      Enviar Instrucciones
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setIsRecoverMode(false);
                      setLoginError('');
                    }}
                    className="w-full text-slate-400 text-[10px] font-black uppercase tracking-widest hover:text-blue-600 transition-colors"
                  >
                    ← Volver al Login
                  </button>
                </>
              )}
            </div>
          )}

          <div className="relative mb-6">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-slate-100" />
            </div>
            <div className="relative flex justify-center">
              <span className="bg-white px-4 text-[10px] uppercase font-black text-slate-300">
                O utiliza tu cuenta Google
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={async () => {
              await onGoogleLogin();
              if (auth.currentUser && onClose) onClose();
            }}
            className="w-full bg-[#F8FAFC] border border-slate-200 text-[#0F172A] py-4 rounded-2xl font-black text-xs uppercase tracking-widest flex items-center justify-center gap-3 hover:bg-slate-50 transition-all"
          >
            <GoogleLogoIcon />
            Ingresar con Google
          </button>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-screen w-full bg-[#0F172A] flex items-center justify-center p-6 relative overflow-hidden font-sans">
      <div className="absolute top-0 left-0 w-full h-full overflow-hidden pointer-events-none">
        <motion.div
          animate={{ scale: [1, 1.2, 1], rotate: [0, 90, 0], opacity: [0.1, 0.2, 0.1] }}
          transition={{ duration: 20, repeat: Infinity, ease: 'linear' }}
          className="absolute top-[-20%] right-[-10%] w-[80%] h-[80%] bg-blue-500/20 blur-[150px] rounded-full"
        />
        <motion.div
          animate={{ scale: [1, 1.3, 1], opacity: [0.1, 0.3, 0.1] }}
          transition={{ duration: 25, repeat: Infinity, ease: 'linear' }}
          className="absolute bottom-[-15%] left-[-10%] w-[70%] h-[70%] bg-blue-800/20 blur-[120px] rounded-full"
        />
      </div>

      <motion.div
        initial={{ opacity: 0, scale: 0.9, y: 30 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.6, ease: 'easeOut' }}
        className="bg-white/95 backdrop-blur-3xl p-10 md:p-16 rounded-[64px] shadow-[0_48px_120px_-20px_rgba(0,0,0,0.6)] w-full max-w-xl relative z-10 border border-white/50"
      >
        <div className="text-center mb-14">
          <motion.div
            initial={{ scale: 0.8, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ delay: 0.2, type: 'spring' }}
          >
            <Logo className="w-28 h-28 mx-auto mb-10 drop-shadow-2xl" />
          </motion.div>
          <h1 className="text-4xl md:text-5xl font-black text-[#0F172A] italic tracking-tighter uppercase leading-none">
            Estudio Coach
          </h1>
          <div className="h-1 w-12 bg-blue-600 mx-auto mt-8 mb-8 rounded-full" />
          <p className="text-slate-500 text-[12px] font-black uppercase tracking-[0.4em] italic opacity-70">
            {isRecoverMode ? 'Recuperar Cuenta' : 'Portal de Gestión Integrada'}
          </p>
          {hasPendingDeepLink && !isRecoverMode && (
            <div className="mt-6 px-4 py-3 rounded-2xl bg-blue-50 border border-blue-200 text-blue-800 text-xs font-bold">
              {pendingDeepLinkMessage}
            </div>
          )}
        </div>

        {!isRecoverMode ? (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await onSubmitLogin(loginEmail, loginPassword);
              if (auth.currentUser && onExitToWeb && !hasPendingDeepLink) {
                window.history.pushState({}, '', '/');
              }
            }}
            className="space-y-8"
          >
            <div className="space-y-3">
              <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-6 italic">
                Email Institucional
              </label>
              <input
                type="email"
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                className="w-full bg-slate-100/50 border border-transparent rounded-[32px] px-8 py-6 text-xl font-bold text-[#0F172A] placeholder-slate-400 outline-none focus:ring-4 focus:ring-blue-600/10 focus:border-blue-600 transition-all shadow-inner"
                placeholder="ejemplo@estudiocoach.com"
                required
              />
            </div>
            <div className="space-y-3">
              <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-6 italic">
                Contraseña
              </label>
              <input
                type="password"
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                className="w-full bg-slate-100/50 border border-transparent rounded-[32px] px-8 py-6 text-xl font-bold text-[#0F172A] placeholder-slate-400 outline-none focus:ring-4 focus:ring-blue-600/10 focus:border-blue-600 transition-all shadow-inner"
                placeholder="••••••••"
                required
              />
            </div>

            {loginError && (
              <motion.div
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                className="text-[11px] text-rose-500 bg-rose-50 p-6 rounded-[32px] border border-rose-100 font-bold flex flex-col gap-4"
              >
                <div className="flex items-start gap-4">
                  <AlertCircle size={20} className="shrink-0 text-rose-500" />
                  <span>{loginError}</span>
                </div>
                {(loginError.includes('Contraseña') ||
                  loginError.includes('incorrecta') ||
                  loginError.includes('credential')) &&
                  loginEmail.toLowerCase().trim() === 'administracion@estudiocoach.com' && (
                    <div className="mt-2 pt-4 border-t border-rose-200/50 flex flex-col gap-2">
                      <p className="text-slate-600 font-medium leading-relaxed">
                        ¿Has reconectado la base de datos y tu contraseña no coincide? Haz clic abajo para enviarte instantáneamente un correo de recuperación a{' '}
                        <strong>administracion@estudiocoach.com</strong>:
                      </p>
                      <button
                        type="button"
                        onClick={async (e) => {
                          e.preventDefault();
                          try {
                            const { sendPasswordResetEmail } = await import('firebase/auth');
                            await sendPasswordResetEmail(auth, 'administracion@estudiocoach.com');
                            toast.success('¡Correo de recuperación enviado con éxito!');
                            setLoginError(
                              'Te hemos enviado un enlace de recuperación a administracion@estudiocoach.com. Revisa tu buzón.'
                            );
                          } catch (err: unknown) {
                            toast.error('Error al enviar: ' + (err instanceof Error ? err.message : String(err)));
                          }
                        }}
                        className="bg-blue-600 hover:bg-blue-700 text-white font-black uppercase tracking-widest text-[9px] py-3 px-5 rounded-xl transition-all self-start italic shadow-md shadow-blue-200 mt-1"
                      >
                        Enviar Enlace de Recuperación
                      </button>
                    </div>
                  )}
              </motion.div>
            )}

            <div className="pt-4 space-y-4">
              <button
                type="submit"
                className="w-full bg-[#0F172A] text-white py-8 rounded-[32px] font-black uppercase tracking-[0.25em] text-sm hover:bg-blue-600 transition-all shadow-2xl shadow-blue-900/30 active:scale-[0.98] italic"
              >
                Acceder al Sistema
              </button>

              <div className="relative my-6 py-2">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-slate-100" />
                </div>
                <div className="relative flex justify-center">
                  <span className="bg-white px-4 text-[9px] uppercase font-black text-slate-300 tracking-widest">
                    O accede sin contraseña
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={async () => {
                  await onGoogleLogin();
                  if (auth.currentUser && onExitToWeb && !hasPendingDeepLink) {
                    window.history.pushState({}, '', '/');
                  }
                }}
                className="w-full bg-[#F8FAFC] border border-slate-200 text-[#0F172A] py-5 rounded-2xl font-black text-xs uppercase tracking-widest flex items-center justify-center gap-3 hover:bg-slate-50 transition-all"
              >
                <GoogleLogoIcon />
                Ingresar con Google
              </button>
            </div>

            <div className="pt-8 flex flex-col gap-6 items-center">
              <button
                type="button"
                onClick={() => setIsRecoverMode(true)}
                className="text-slate-400 text-[10px] font-black uppercase tracking-widest hover:text-blue-600 transition-colors italic group"
              >
                <span className="border-b border-transparent group-hover:border-blue-600/30 pb-1">
                  ¿No recuerdas tu acceso? Haz clic aquí
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (onExitToWeb) onExitToWeb();
                  window.location.href = '/';
                }}
                className="text-slate-400 text-[10px] font-black uppercase tracking-widest hover:text-[#0F172A] transition-colors italic underline underline-offset-8 decoration-slate-200"
              >
                Salir / Volver a la Web Principal
              </button>
            </div>
          </form>
        ) : (
          <div className="space-y-8">
            {resetPasswordCode ? (
              <div className="space-y-10">
                <div className="text-center">
                  <div className="w-24 h-24 bg-blue-600 text-white rounded-[40px] flex items-center justify-center mx-auto mb-8 shadow-2xl shadow-blue-200">
                    <Unlock size={48} />
                  </div>
                  <h3 className="text-[#0F172A] font-black uppercase italic tracking-tighter text-3xl leading-tight">
                    Configurar Nueva
                    <br />
                    Contraseña
                  </h3>
                </div>

                <div className="space-y-8">
                  <div className="space-y-3">
                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2 block ml-6 italic">
                      Ingresa tu nueva clave
                    </label>
                    <input
                      type="password"
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      className="w-full bg-slate-100/50 border border-transparent rounded-[32px] px-8 py-6 text-xl font-bold text-[#0F172A] outline-none focus:border-blue-600 transition-all shadow-inner"
                      placeholder="Mínimo 6 caracteres"
                      required
                    />
                  </div>

                  {loginError && (
                    <div className="text-[11px] text-rose-500 bg-rose-50 p-6 rounded-[32px] border border-rose-100 font-bold">
                      {loginError}
                    </div>
                  )}

                  <button
                    disabled={isResettingPassword}
                    onClick={async () => {
                      if (!loginPassword || loginPassword.length < 6) {
                        setLoginError('La contraseña debe tener al menos 6 caracteres.');
                        return;
                      }
                      setIsResettingPassword(true);
                      setLoginError('');
                      try {
                        const { confirmPasswordReset } = await import('firebase/auth');
                        await confirmPasswordReset(auth, resetPasswordCode, loginPassword);
                        toast.success('Contraseña actualizada con éxito');
                        setResetPasswordCode(null);
                        setIsRecoverMode(false);
                        setLoginPassword('');
                      } catch (e: unknown) {
                        setLoginError(e instanceof Error ? e.message : String(e));
                      } finally {
                        setIsResettingPassword(false);
                      }
                    }}
                    className="w-full bg-blue-600 text-white py-8 rounded-[32px] font-black uppercase tracking-widest text-sm hover:bg-[#0F172A] transition-all shadow-2xl shadow-blue-100 italic"
                  >
                    {isResettingPassword ? 'Guardando...' : 'Guardar y Entrar'}
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-10">
                <div className="text-center">
                  <h3 className="text-3xl font-black text-[#0F172A] uppercase italic tracking-tighter">
                    Recuperar Acceso
                  </h3>
                  <p className="text-slate-400 text-[11px] font-bold uppercase tracking-widest mt-4">
                    {recoverEmailSent
                      ? 'Hemos enviado un correo seguro'
                      : 'Ingresa tu email institucional para resetear tu clave'}
                  </p>
                </div>
                {recoverEmailSent ? (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="bg-emerald-50/50 p-12 rounded-[56px] border border-emerald-100 text-center"
                  >
                    <div className="w-20 h-20 bg-emerald-500 text-white rounded-[32px] flex items-center justify-center mx-auto mb-8 shadow-xl shadow-emerald-200">
                      <Bell size={40} />
                    </div>
                    <p className="text-sm text-emerald-950 font-bold leading-relaxed mb-10">
                      Te hemos enviado un enlace de recuperación. Revisa tu buzón y sigue los pasos.
                    </p>
                    <button
                      onClick={() => setIsRecoverMode(false)}
                      className="text-emerald-700 text-[10px] font-black uppercase tracking-[0.2em] hover:opacity-70 transition-all border-b-2 border-emerald-200 pb-2 italic"
                    >
                      Volver al Portal
                    </button>
                  </motion.div>
                ) : (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      setLoginError('');
                      try {
                        const { sendPasswordResetEmail } = await import('firebase/auth');
                        await sendPasswordResetEmail(auth, loginEmail);
                        setRecoverEmailSent(true);
                      } catch (err: unknown) {
                        setLoginError(err instanceof Error ? err.message : String(err));
                      }
                    }}
                    className="space-y-8"
                  >
                    <div className="space-y-3">
                      <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5 block ml-6 italic px-2">
                        Correo de Recuperación
                      </label>
                      <input
                        type="email"
                        value={loginEmail}
                        onChange={(e) => setLoginEmail(e.target.value)}
                        className="w-full bg-slate-100/50 border border-transparent rounded-[32px] px-8 py-6 text-lg font-bold text-[#0F172A] outline-none focus:border-blue-600 transition-all shadow-inner"
                        placeholder="tu@estudiocoach.com"
                        required
                      />
                    </div>
                    {loginError && <div className="text-[11px] text-rose-500 font-bold px-6">{loginError}</div>}
                    <div className="pt-6">
                      <button
                        type="submit"
                        className="w-full bg-blue-600 text-white py-8 rounded-[32px] font-black uppercase tracking-widest text-sm shadow-2xl shadow-blue-100 italic hover:bg-[#0F172A] transition-all"
                      >
                        Enviar Enlace de Reseteo
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsRecoverMode(false)}
                      className="w-full text-slate-400 text-[10px] font-black uppercase tracking-widest hover:text-blue-600 transition-all italic underline underline-offset-8 decoration-slate-200"
                    >
                      Cancelar y Regresar
                    </button>
                  </form>
                )}
              </div>
            )}
          </div>
        )}
      </motion.div>

      <div className="absolute bottom-12 left-0 w-full text-center z-10">
        <p className="text-[11px] font-black text-white/20 uppercase tracking-[1em] italic">
          Estudio Coach © {new Date().getFullYear()} / Secure Access Portal
        </p>
      </div>
    </div>
  );
};
