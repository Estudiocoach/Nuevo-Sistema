import React, { useState, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, User, Mail, Shield, Camera, Save, LogOut, Upload, CheckCircle2, Calendar, Loader2 } from 'lucide-react';
import { User as UserType } from '../types';
import { doc, setDoc } from 'firebase/firestore';
import { db } from '../services/firebase';
import { googleCalendarService } from '../services/googleCalendarService';
import { toast } from 'sonner';

interface UserProfileModalProps {
  user: UserType;
  isOpen: boolean;
  onClose: () => void;
  onUpdate: (updatedUser: UserType) => void;
}

export const UserProfileModal: React.FC<UserProfileModalProps> = ({ user, isOpen, onClose, onUpdate }) => {
  const [formData, setFormData] = useState<UserType>({ ...user });
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const hasCalendar = !!googleCalendarService.getTokens(user.id);

  const handleConnectCalendar = async () => {
    if (hasCalendar) {
      googleCalendarService.clearTokens(user.id);
      onUpdate({ ...user }); // trigger refresh
      toast.success('Calendario desconectado.');
      return;
    }

    try {
      setIsConnecting(true);
      await googleCalendarService.connectCalendar(user.id);
      toast.success('Google Calendar conectado correctamente.');
      onUpdate({ ...user }); // Force re-render to show connected state
    } catch (error) {
      toast.error('Error al iniciar conexión.');
    } finally {
      setIsConnecting(false);
    }
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      await setDoc(doc(db, 'users', user.id), formData, { merge: true });
      toast.success("Datos guardados correctamente");
      onUpdate(formData);
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 3000);
    } catch (error) {
      console.error("Error updating profile:", error);
    } finally {
      setIsSaving(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 2 * 1024 * 1024) {
        toast.error("La imagen es muy grande. Se recomienda menos de 2MB.");
        return;
      }
      try {
        setIsSaving(true);
        // Show local preview immediately
        const localUrl = URL.createObjectURL(file);
        setFormData(prev => ({ ...prev, avatar: localUrl }));
        
        const { uploadFile } = await import('../lib/storage');
        const url = await uploadFile(file, `users/${user.id}/${Date.now()}_${file.name}`, { maxWidth: 512, maxHeight: 512 });
        setFormData(prev => ({ ...prev, avatar: url }));
      } catch (error) {
        console.error("Error al subir imagen:", error);
        toast.error("Hubo un error al subir la imagen.");
      } finally {
        setIsSaving(false);
      }
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[1000] flex items-center justify-center p-4 bg-[#0F172A]/80 backdrop-blur-md" onClick={onClose}>
      <motion.div 
        initial={{ scale: 0.9, opacity: 0, y: 20 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.9, opacity: 0, y: 20 }}
        className="bg-white rounded-[40px] shadow-2xl w-full max-w-lg overflow-hidden flex flex-col"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-8 bg-gradient-to-br from-blue-600 to-indigo-700 text-white relative overflow-hidden">
          <div className="absolute top-0 right-0 p-8 opacity-10">
             <User size={120} />
          </div>
          <div className="relative z-10 flex items-center justify-between">
            <div>
              <h2 className="text-2xl font-black italic uppercase tracking-tighter">Mi Perfil</h2>
              <p className="text-[10px] font-black uppercase tracking-widest opacity-70">Gestiona tu información personal</p>
            </div>
            <button 
              onClick={onClose}
              className="p-3 bg-white/10 hover:bg-white/20 rounded-2xl transition-all"
            >
              <X size={20} />
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="p-8 space-y-8 overflow-y-auto overscroll-contain max-h-[70vh] custom-scrollbar">
          {/* Avatar Section */}
          <div className="flex flex-col items-center gap-4">
            <div className="relative group">
              <div className="w-32 h-32 rounded-[40px] bg-slate-100 border-4 border-white shadow-xl overflow-hidden flex items-center justify-center">
                {formData.avatar ? (
                  <img src={formData.avatar} className="w-full h-full object-cover" alt={formData.name} />
                ) : (
                  <span className="text-4xl font-black text-slate-300 uppercase">{formData.name[0]}</span>
                )}
              </div>
              <button 
                onClick={() => fileInputRef.current?.click()}
                className="absolute -bottom-2 -right-2 p-3 bg-[#0F172A] text-white rounded-2xl shadow-xl hover:scale-110 active:scale-95 transition-all"
              >
                <Camera size={20} />
              </button>
              <input 
                type="file" 
                ref={fileInputRef} 
                onChange={handleFileChange} 
                className="hidden" 
                accept="image/*"
              />
            </div>
            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Haz clic en la cámara para subir foto</p>
          </div>

          {/* Form Fields */}
          <div className="space-y-6">
            <div className="space-y-2">
              <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-4 flex items-center gap-2">
                <User size={12} className="text-blue-500" /> Nombre Completo
              </label>
              <input 
                type="text"
                value={formData.name}
                onChange={(e) => setFormData(prev => ({ ...prev, name: e.target.value }))}
                placeholder="Tu nombre completo"
                className="w-full bg-slate-50 border-2 border-slate-100 rounded-[24px] px-6 py-4 font-bold text-sm outline-none focus:border-blue-200 transition-all shadow-inner uppercase italic"
              />
            </div>

            <div className="space-y-2">
              <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-4 flex items-center gap-2">
                <Mail size={12} className="text-blue-500" /> Correo Electrónico
              </label>
              <input 
                type="email"
                value={formData.email}
                disabled // Emails usually controlled by Auth
                className="w-full bg-slate-100 border-2 border-slate-100 rounded-[24px] px-6 py-4 font-bold text-sm outline-none opacity-60 cursor-not-allowed uppercase italic"
              />
            </div>

            <div className="space-y-2">
              <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-4 flex items-center gap-2">
                <Shield size={12} className="text-blue-500" /> Rol en el Equipo
              </label>
              <div className="w-full bg-slate-100 border-2 border-slate-100 rounded-[24px] px-6 py-4 font-black text-xs text-blue-600 uppercase tracking-widest shadow-inner cursor-default opacity-80 italic">
                {formData.role}
              </div>
            </div>

            {/* Google Calendar Section */}
            <div className="pt-4 space-y-4">
              <div className="flex items-center justify-between px-4">
                <div className="flex items-center gap-2">
                  <Calendar size={14} className={hasCalendar ? "text-emerald-500" : "text-slate-400"} />
                  <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Google Calendar</span>
                </div>
                {hasCalendar && (
                  <span className="px-2 py-0.5 bg-emerald-100 text-emerald-700 rounded-full text-[8px] font-black uppercase tracking-widest">
                    Conectado
                  </span>
                )}
              </div>
              
              <button 
                onClick={handleConnectCalendar}
                disabled={isConnecting}
                className={`w-full py-4 rounded-[20px] font-black uppercase text-[9px] tracking-widest italic flex items-center justify-center gap-3 transition-all border-2 ${
                  hasCalendar 
                    ? "border-emerald-100 bg-white text-emerald-600 hover:bg-emerald-50" 
                    : "border-slate-100 bg-slate-50 text-slate-600 hover:border-blue-100 hover:bg-blue-50/50"
                }`}
              >
                {isConnecting ? (
                  <Loader2 size={14} className="animate-spin text-slate-400" />
                ) : (
                  <Calendar size={14} />
                )}
                {hasCalendar ? 'Desconectar Calendario' : 'Sincronizar Google Calendar'}
              </button>
              {!hasCalendar && (
                <p className="text-[8px] font-medium text-slate-400 uppercase tracking-widest text-center px-8 leading-relaxed">
                  Sincroniza tus jornadas de grabación, reuniones y tareas automáticamente.
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="p-8 bg-slate-50 border-t border-slate-100 flex flex-col gap-4">
          <button 
            onClick={handleSave}
            disabled={isSaving}
            className={`w-full py-5 rounded-[24px] font-black uppercase tracking-[0.2em] text-[10px] italic shadow-2xl transition-all flex items-center justify-center gap-3 ${
              saveSuccess 
                ? "bg-emerald-500 text-white" 
                : "bg-[#0F172A] text-white hover:scale-[1.02] active:scale-95 disabled:opacity-50"
            }`}
          >
            {isSaving ? (
              <span className="animate-pulse">Guardando cambios...</span>
            ) : saveSuccess ? (
              <>
                <CheckCircle2 size={18} />
                ¡Perfil Actualizado!
              </>
            ) : (
              <>
                <Save size={18} />
                Guardar Información
              </>
            )}
          </button>
        </div>
      </motion.div>
    </div>
  );
};
