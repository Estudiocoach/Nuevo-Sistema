import React, { useState, useEffect } from 'react';
import { User as UserIcon, Lock, Key, ShieldCheck, CheckCircle, Loader2, LogOut, Calendar, Bell, BellOff, BellRing } from 'lucide-react';
import { User } from '../types';
import { auth } from '../services/firebase';
import { toast } from 'sonner';
import { googleCalendarService } from '../services/googleCalendarService';
import {
  isPushSupported,
  isIOSDevice,
  isStandalonePWA,
  getNotificationPermissionSafe,
  isCurrentDevicePushSubscribed,
  subscribeDeviceToPush,
  unsubscribeDeviceFromPush,
  dispatchPushNotification,
} from '../lib/pushNotifications';

interface ProfileViewProps {
  user: User;
  onSignOut: () => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({ user, onSignOut }) => {
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isChanging, setIsChanging] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);

  const [pushSubscribed, setPushSubscribed] = useState(false);
  const [pushLoading, setPushLoading] = useState(false);
  const [pushTesting, setPushTesting] = useState(false);
  const [pushPermission, setPushPermission] = useState<NotificationPermission | 'unsupported'>(() =>
    getNotificationPermissionSafe()
  );

  const pushSupported = isPushSupported();
  const isIOS = isIOSDevice();
  const isStandalone = isStandalonePWA();
  const hasCalendar = !!googleCalendarService.getTokens(user.id);

  useEffect(() => {
    let mounted = true;
    const refresh = async () => {
      setPushPermission(getNotificationPermissionSafe());
      const active = await isCurrentDevicePushSubscribed(user.id);
      if (mounted) setPushSubscribed(active);
    };
    void refresh();
    return () => {
      mounted = false;
    };
  }, [user.id]);

  const handleTogglePush = async () => {
    if (!user.id) return;
    setPushLoading(true);
    try {
      if (pushSubscribed) {
        await unsubscribeDeviceFromPush(user.id);
        setPushSubscribed(false);
        toast.info('Notificaciones push desactivadas en este dispositivo');
      } else {
        const res = await subscribeDeviceToPush(user);
        setPushPermission(getNotificationPermissionSafe());
        if (res.ok) {
          setPushSubscribed(true);
          toast.success('Notificaciones push activadas en este dispositivo');
        } else if (res.reason === 'ios_install_required') {
          toast.info('En iPhone/iPad agrega la app a la pantalla de inicio desde Safari primero.');
        } else if (res.reason === 'denied') {
          toast.error('Las notificaciones están bloqueadas en el navegador. Habilítalas en configuración.');
        } else if (res.reason === 'unsupported') {
          toast.error('Este navegador no soporta notificaciones push.');
        } else if (res.reason === 'error') {
          toast.error(res.error || 'No se pudieron activar las notificaciones push.');
        }
      }
    } finally {
      setPushLoading(false);
    }
  };

  const handleTestPush = async () => {
    setPushTesting(true);
    try {
      const res = await dispatchPushNotification({
        title: 'Estudio Coach • Prueba de Push',
        body: 'Las notificaciones push están funcionando en este dispositivo.',
        type: 'sistema',
        includeSelf: true,
        isTest: true,
        tag: `ec-test-push-${Date.now()}`,
      });
      if (res.ok && (res.sent || 0) > 0) {
        toast.success('Notificación de prueba enviada');
      } else {
        toast.info('Activa primero las notificaciones en este dispositivo.');
      }
    } finally {
      setPushTesting(false);
    }
  };

  const handleConnectCalendar = async () => {
    if (hasCalendar) {
      googleCalendarService.clearTokens(user.id);
      toast.success('Calendario desconectado.');
      return;
    }

    try {
      setIsConnecting(true);
      await googleCalendarService.connectCalendar(user.id);
      toast.success('Google Calendar conectado correctamente.');
    } catch (error) {
      toast.error('Error al iniciar conexión.');
    } finally {
      setIsConnecting(false);
    }
  };

  const handleChangePassword = async () => {
    if (!newPassword || newPassword.length < 6) {
      toast.error('La contraseña debe tener al menos 6 caracteres');
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error('Las contraseñas no coinciden');
      return;
    }

    try {
      setIsChanging(true);
      const { updatePassword } = await import('firebase/auth');
      if (auth.currentUser) {
        await updatePassword(auth.currentUser, newPassword);
        toast.success('Contraseña actualizada correctamente');
        setNewPassword('');
        setConfirmPassword('');
      }
    } catch (err: any) {
      console.error(err);
      if (err.code === 'auth/requires-recent-login') {
        toast.error('Por seguridad, debes re-autenticarte para cambiar la contraseña. Cierra sesión e inicia nuevamente.');
      } else {
        toast.error('Error: ' + err.message);
      }
    } finally {
      setIsChanging(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-8 pb-20 mt-10">
      <div className="bg-white rounded-[32px] border border-slate-200 overflow-hidden shadow-sm">
        <div className="bg-[#0F172A] p-8 text-white relative overflow-hidden">
          <div className="relative z-10 flex items-center gap-6">
            <div className="w-20 h-20 bg-white/10 rounded-2xl flex items-center justify-center backdrop-blur-md border border-white/20">
              {user.avatar ? (
                <img src={user.avatar} className="w-full h-full object-cover rounded-2xl" alt="" />
              ) : (
                <UserIcon size={40} className="text-white/50" />
              )}
            </div>
            <div>
              <h2 className="text-2xl font-black italic uppercase tracking-tighter">{user.name}</h2>
              <p className="text-white/50 text-xs font-bold uppercase tracking-widest mt-1">{user.email}</p>
              <div className="mt-2 inline-flex px-2 py-1 bg-white/10 rounded-lg text-[9px] font-black uppercase tracking-widest border border-white/10">
                Rol: {user.role}
              </div>
            </div>
          </div>
          <div className="absolute -top-10 -right-10 opacity-10">
            <ShieldCheck size={200} />
          </div>
        </div>

        <div className="p-8 space-y-8">
          <div>
            <h3 className="text-sm font-black text-[#0F172A] uppercase tracking-widest mb-6 flex items-center gap-2">
              <BellRing size={18} className="text-blue-600" />
              Notificaciones Push
            </h3>
            <div className="bg-slate-50 p-6 rounded-2xl border border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <p className="text-xs font-black text-[#0F172A] uppercase tracking-wide mb-1">
                  Alertas en este dispositivo
                </p>
                <p className="text-[10px] text-slate-500 font-medium leading-relaxed">
                  {!pushSupported
                    ? 'Este navegador no soporta notificaciones push.'
                    : isIOS && !isStandalone
                    ? 'En iPhone/iPad agrega primero la app a tu pantalla de inicio desde Safari.'
                    : pushPermission === 'denied'
                    ? 'Permiso bloqueado en el navegador. Habilítalo en la configuración del sitio.'
                    : pushSubscribed
                    ? 'Activadas. Recibirás alertas en tiempo real incluso con la app cerrada.'
                    : 'Actívalas para recibir alertas de comentarios, propiedades y entregas.'}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleTogglePush}
                  disabled={pushLoading || !pushSupported}
                  className={`flex items-center gap-2 px-5 py-3 rounded-xl font-black uppercase tracking-widest text-[9px] italic transition-all shadow-sm disabled:opacity-50 ${
                    pushSubscribed
                      ? 'bg-emerald-100 text-emerald-700 hover:bg-emerald-200'
                      : 'bg-blue-600 text-white hover:bg-[#0F172A]'
                  }`}
                >
                  {pushLoading ? (
                    <Loader2 className="animate-spin" size={14} />
                  ) : pushSubscribed ? (
                    <BellOff size={14} />
                  ) : (
                    <Bell size={14} />
                  )}
                  {pushSubscribed ? 'Desactivar' : 'Activar Push'}
                </button>
                {pushSubscribed && (
                  <button
                    type="button"
                    onClick={handleTestPush}
                    disabled={pushTesting}
                    className="px-4 py-3 rounded-xl bg-white border border-slate-200 text-[#0F172A] font-black uppercase tracking-widest text-[9px] hover:bg-slate-100 transition-all disabled:opacity-50"
                  >
                    {pushTesting ? 'Enviando...' : 'Probar'}
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="pt-8 border-t border-slate-100">
            <h3 className="text-sm font-black text-[#0F172A] uppercase tracking-widest mb-6 flex items-center gap-2">
              <Key size={18} className="text-blue-600" />
              Seguridad y Contraseña
            </h3>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2 block ml-2">Nueva Contraseña</label>
                <div className="relative">
                  <Lock className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-300" size={16} />
                  <input 
                    type="password"
                    value={newPassword}
                    onChange={e => setNewPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full pl-12 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-blue-600 transition-all text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2 block ml-2">Confirmar Contraseña</label>
                <div className="relative">
                  <Lock className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-300" size={16} />
                  <input 
                    type="password"
                    value={confirmPassword}
                    onChange={e => setConfirmPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full pl-12 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-blue-600 transition-all text-sm"
                  />
                </div>
              </div>
            </div>

            <button 
              onClick={handleChangePassword}
              disabled={isChanging}
              className="mt-6 flex items-center gap-2 bg-[#0F172A] text-white px-6 py-3 rounded-xl font-black uppercase tracking-widest text-[10px] hover:bg-blue-600 transition-all shadow-lg disabled:opacity-50"
            >
              {isChanging ? <Loader2 className="animate-spin" size={14} /> : <CheckCircle size={14} />}
              Actualizar Contraseña
            </button>
          </div>

          <div className="pt-8 border-t border-slate-100 italic text-slate-400 text-[9px] font-medium leading-relaxed">
            * Por seguridad, cambios críticos de cuenta requieren una sesión reciente. Si recibes un error, intenta cerrar sesión e iniciarla nuevamente.
          </div>

          <div className="pt-8 border-t border-slate-100">
            <h3 className="text-sm font-black text-[#0F172A] uppercase tracking-widest mb-6 flex items-center gap-2">
              <Calendar size={18} className="text-blue-600" />
              Sincronización Externa
            </h3>
            <div className="bg-slate-50 p-6 rounded-2xl border border-slate-100 flex items-center justify-between gap-6">
              <div>
                <p className="text-xs font-black text-[#0F172A] uppercase tracking-wide mb-1">Google Calendar</p>
                <p className="text-[10px] text-slate-400 font-medium leading-relaxed">
                  Conecta tu calendario personal para sincronizar grabaciones, citas y plazos estratégicos.
                </p>
              </div>
              <button 
                onClick={handleConnectCalendar}
                disabled={isConnecting}
                className={`flex items-center gap-2 px-6 py-3 rounded-xl font-black uppercase tracking-widest text-[9px] italic transition-all shadow-sm ${
                  hasCalendar 
                    ? "bg-emerald-100 text-emerald-700 hover:bg-emerald-200" 
                    : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"
                }`}
              >
                {isConnecting ? <Loader2 className="animate-spin" size={14} /> : hasCalendar ? <CheckCircle size={14} /> : <Calendar size={14} />}
                {hasCalendar ? 'Conectado' : 'Conectar'}
              </button>
            </div>
            {hasCalendar && (
              <button 
                onClick={handleConnectCalendar}
                className="mt-4 text-[9px] font-black text-rose-500 uppercase tracking-widest px-4 hover:underline"
              >
                Desconectar cuenta
              </button>
            )}
          </div>
          
          <button 
            onClick={onSignOut}
            className="w-full py-4 bg-rose-50 text-rose-600 border border-rose-100 rounded-2xl flex items-center justify-center gap-2 font-black uppercase tracking-widest text-xs hover:bg-rose-100 transition-all"
          >
            <LogOut size={16} />
            Cerrar Sesión Segura
          </button>
        </div>
      </div>
    </div>
  );
};
