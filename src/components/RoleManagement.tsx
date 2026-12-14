import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Shield, LayoutDashboard, Calendar, Handshake, 
  Home, Video, Palette, PlayCircle, Share2, 
  Sparkles, Rocket, Camera, DollarSign, Users, TrendingUp, 
  Fingerprint, X, Plus, Trash2, Terminal, Zap, Megaphone, 
  Compass, ListTree, BookOpen, BarChart3, Bell, Globe
} from 'lucide-react';
import { CustomRole, AppModule } from '../types';

interface RoleManagementProps {
  roles: CustomRole[];
  onAddRole: (role: CustomRole) => void;
  onUpdateRole: (role: CustomRole) => void;
  onDeleteRole: (id: string) => void;
}

export const RoleManagement: React.FC<RoleManagementProps> = ({ roles, onAddRole, onUpdateRole, onDeleteRole }) => {
  const [isAdding, setIsAdding] = useState(false);
  const [newRoleName, setNewRoleName] = useState('');
  const [selectedPermissions, setSelectedPermissions] = useState<AppModule[]>([]);

  const allModules: { id: AppModule, label: string, icon: any }[] = [
    { id: 'prioridades', label: 'Prioridades', icon: <Zap size={14} /> },
    { id: 'notifications', label: 'Notificaciones', icon: <Bell size={14} /> },
    { id: 'calendar', label: 'Calendario de Contenidos', icon: <Calendar size={14} /> },
    { id: 'filmmaker', label: 'Producciones (Filmmaker)', icon: <Camera size={14} /> },
    { id: 'editor', label: 'Edición de Video', icon: <Video size={14} /> },
    { id: 'diseno', label: 'Diseño Gráfico', icon: <Palette size={14} /> },
    { id: 'publicador', label: 'Publicación', icon: <Share2 size={14} /> },
    { id: 'stats', label: 'Reportes y Stats', icon: <BarChart3 size={14} /> },
    { id: 'community_manager', label: 'Sobre la audiencia (CM)', icon: <Users size={14} /> },
    { id: 'estadisticas_organico', label: 'Estadísticas Orgánico', icon: <TrendingUp size={14} /> },
    { id: 'cercania', label: 'Estrategia Cercanía', icon: <Handshake size={14} /> },
    { id: 'seguimiento_organico', label: 'Seguimiento Orgánico', icon: <Compass size={14} /> },
    { id: 'landing', label: 'Landing Pages', icon: <Sparkles size={14} /> },
    { id: 'pixel_guide', label: 'Guía Meta Pixel & Reseñas', icon: <Terminal size={14} /> },
    { id: 'anuncios', label: 'Meta Ads (Anuncios)', icon: <Megaphone size={14} /> },
    { id: 'cliente', label: 'Plan de MKT (Portal)', icon: <Rocket size={14} /> },
    { id: 'brand', label: 'ADN de Marca', icon: <Fingerprint size={14} /> },
    { id: 'properties', label: 'Cartera Activa (Propiedades)', icon: <Home size={14} /> },
    { id: 'admin', label: 'Administración', icon: <Shield size={14} /> },
    { id: 'cobranzas', label: 'Cobranzas (Clientes & Tarifas)', icon: <DollarSign size={14} /> },
    { id: 'liquidaciones_equipo', label: 'Liquidaciones & Equipo', icon: <Users size={14} /> },
    { id: 'dashboard_contable', label: 'Dashboard Contable', icon: <TrendingUp size={14} /> },
    { id: 'finance', label: 'Contable (Acceso Total)', icon: <DollarSign size={14} /> },
    { id: 'users', label: 'Equipo y Roles', icon: <Users size={14} /> },
    { id: 'help', label: 'Centro de Ayuda', icon: <BookOpen size={14} /> }
  ];

  const handleToggleModule = (mod: AppModule) => {
    setSelectedPermissions(prev => 
      prev.includes(mod) ? prev.filter(m => m !== mod) : [...prev, mod]
    );
  };

  const handleSave = () => {
    if (!newRoleName) return;
    onAddRole({
      id: newRoleName.toLowerCase().replace(/\s+/g, '-'),
      name: newRoleName,
      permissions: selectedPermissions,
      createdAt: new Date().toISOString()
    });
    setNewRoleName('');
    setSelectedPermissions([]);
    setIsAdding(false);
  };

  return (
    <div className="bg-white rounded-3xl sm:rounded-[32px] border border-slate-200 shadow-sm p-4 sm:p-6 md:p-8 space-y-6 sm:space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-11 h-11 sm:w-12 sm:h-12 bg-indigo-600 rounded-2xl flex items-center justify-center text-white shadow-lg shrink-0">
            <Shield size={22} />
          </div>
          <div className="min-w-0">
            <h3 className="text-lg sm:text-xl font-black text-[#0F172A] italic uppercase tracking-tighter">Gestión de Roles Dinámicos</h3>
            <p className="text-xs text-slate-400 font-bold uppercase tracking-widest">Crea y personaliza permisos por función</p>
          </div>
        </div>
        <button 
          onClick={() => setIsAdding(!isAdding)}
          className="w-full sm:w-auto justify-center bg-[#0F172A] text-white px-5 sm:px-6 py-3 rounded-2xl text-[10px] font-black uppercase tracking-widest hover:scale-105 transition-all flex items-center gap-2 shrink-0"
        >
          {isAdding ? <X size={14} /> : <Plus size={14} />}
          {isAdding ? 'Cerrar' : 'Nuevo Rol'}
        </button>
      </div>

      <AnimatePresence>
        {isAdding && (
          <motion.div 
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden bg-slate-50 rounded-3xl p-6 border border-slate-100"
          >
            <div className="space-y-6">
              <div className="space-y-2">
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] ml-4">Nombre del Rol</label>
                <input 
                  type="text"
                  value={newRoleName}
                  onChange={(e) => setNewRoleName(e.target.value)}
                  placeholder="Ej: Community Manager Senior"
                  className="w-full bg-white border border-slate-200 rounded-2xl p-4 font-bold outline-none focus:border-indigo-500 shadow-sm transition-all"
                />
              </div>

              <div className="space-y-4">
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] ml-1 sm:ml-4">Permisos del Módulo</label>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
                  {allModules.map(mod => (
                    <button
                      key={mod.id}
                      onClick={() => handleToggleModule(mod.id)}
                      className={`flex items-center gap-3 p-3 rounded-xl border-2 transition-all text-left ${
                        selectedPermissions.includes(mod.id) 
                        ? 'bg-indigo-50 border-indigo-500 text-indigo-700' 
                        : 'bg-white border-slate-100 text-slate-500 hover:border-slate-200'
                      }`}
                    >
                      <div className={`${selectedPermissions.includes(mod.id) ? 'text-indigo-600' : 'text-slate-400'}`}>
                        {mod.icon}
                      </div>
                      <span className="text-[10px] font-black uppercase tracking-tight">{mod.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex justify-end pt-4">
                <button 
                  onClick={handleSave}
                  className="bg-indigo-600 text-white px-8 py-4 rounded-2xl text-xs font-black uppercase tracking-[0.2em] hover:bg-black transition-all shadow-xl shadow-indigo-100"
                >
                  Guardar Nuevo Rol
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-6">
        {roles.map(role => (
          <div key={role.id} className="bg-slate-50 rounded-3xl p-4 sm:p-6 border border-slate-100 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-4">
                <h4 className="text-lg font-black text-[#0F172A] italic uppercase tracking-tighter leading-none">{role.name}</h4>
                <button onClick={() => onDeleteRole(role.id)} className="text-slate-300 hover:text-red-500 transition-colors">
                  <Trash2 size={16} />
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                {role.permissions.map(p => {
                    const mod = allModules.find(m => m.id === p);
                    return (
                        <span key={p} className="bg-white px-2 py-1 rounded-lg text-[8px] font-black uppercase tracking-wider text-slate-500 border border-slate-100 flex items-center gap-1">
                            {mod?.icon} {mod?.label || p}
                        </span>
                    );
                })}
              </div>
            </div>
            <div className="mt-6 pt-4 border-t border-slate-200/50">
               <p className="text-[9px] text-slate-400 font-bold uppercase tracking-widest">ID: {role.id}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
