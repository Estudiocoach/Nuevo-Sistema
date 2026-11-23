import { toast } from 'sonner';
import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { User as UserIcon, Users, Settings, Plus, X, Camera, Mail, Shield, CheckCircle2, ChevronRight, Edit2, Trash2, Key, Lock, Eye, EyeOff, Loader2, Calendar as CalendarIcon } from 'lucide-react';
import { User, Client, UserRole, AppModule, QuarterSettings, CustomRole, CalendarContent } from '../types';
import { uploadFile } from '../lib/storage';

interface UserManagementProps {
  users: User[];
  clients: Client[];
  calendarContents?: CalendarContent[];
  rolePermissions: Record<UserRole, AppModule[]>;
  quarterSettings: QuarterSettings;
  onUpdateQuarterSettings: (settings: QuarterSettings) => void;
  onUpdateUser: (user: User) => void;
  onUpdateClient: (client: Client) => void;
  onAddUser: (user: User) => void;
  onAddClient: (client: Client) => void;
  onDeleteUser: (id: string) => void;
  onUpdateRolePermissions: (role: UserRole, modules: AppModule[]) => void;
  customRoles: CustomRole[];
  onAddCustomRole: (role: CustomRole) => void;
  onDeleteCustomRole: (roleId: string) => void;
}

export const UserManagement: React.FC<UserManagementProps> = ({ 
  users, 
  clients, 
  calendarContents = [],
  rolePermissions,
  quarterSettings,
  onUpdateQuarterSettings,
  onUpdateUser, 
  onUpdateClient, 
  onAddUser,
  onAddClient,
  onDeleteUser,
  onUpdateRolePermissions,
  customRoles,
  onAddCustomRole,
}) => {
  const [editingClient, setEditingClient] = useState<Client | null>(null);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [isAddingUser, setIsAddingUser] = useState(false);
  const [isAddingClient, setIsAddingClient] = useState(false);
  const [assigningToClientId, setAssigningToClientId] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [selectedRoleForPermissions, setSelectedRoleForPermissions] = useState<UserRole | null>(null);
  const [userModalModules, setUserModalModules] = useState<AppModule[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const [roleFilter, setRoleFilter] = useState<UserRole | 'all'>('all');
  const [isUsingDefaults, setIsUsingDefaults] = useState(true);
  const [modalUserRole, setModalUserRole] = useState<UserRole>('editor');
  const [tempRoleModules, setTempRoleModules] = useState<AppModule[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [pendingAdminConfirm, setPendingAdminConfirm] = useState(false);

  const staticRoles: {id: UserRole, label: string, color: string}[] = [
    { id: 'editor', label: 'Editor', color: 'bg-blue-50 text-blue-600 border-blue-100' },
    { id: 'designer', label: 'Diseñador', color: 'bg-purple-50 text-purple-600 border-purple-100' },
    { id: 'cm', label: 'Community Manager', color: 'bg-amber-50 text-amber-600 border-amber-100' },
    { id: 'filmmaker', label: 'Producción Video', color: 'bg-indigo-50 text-indigo-600 border-indigo-100' },
    { id: 'director', label: 'Director Creativo', color: 'bg-orange-50 text-orange-600 border-orange-100' },
    { id: 'asistente', label: 'Asistente', color: 'bg-teal-50 text-teal-600 border-teal-100' },
    { id: 'administrativo', label: 'Administrativo', color: 'bg-cyan-50 text-cyan-600 border-cyan-100' },
    { id: 'client', label: 'Cliente', color: 'bg-emerald-50 text-emerald-600 border-emerald-100' },
    { id: 'admin', label: 'Administrador', color: 'bg-red-50 text-red-600 border-red-100' },
  ];

  const roles = [
    ...staticRoles,
    ...customRoles.map(cr => ({
        id: cr.id as UserRole,
        label: cr.name,
        color: 'bg-indigo-50 text-indigo-600 border-indigo-100'
    }))
  ];

  const resolveValidRoleId = (rawRole?: string): UserRole => {
    const cleaned = (rawRole || 'editor').trim();
    if (!cleaned) return 'editor';
    const lower = cleaned.toLowerCase();
    if (lower === 'cliente' || lower === 'client') return 'client';
    if (lower === 'administrador' || lower === 'admin') return 'admin';
    if (lower === 'diseñador' || lower === 'disenador' || lower === 'designer') return 'designer';
    if (lower === 'director creativo' || lower === 'director') return 'director';
    if (lower === 'community manager' || lower === 'cm') return 'cm';
    const staticMatch = staticRoles.find(r => r.id.toLowerCase() === lower);
    if (staticMatch) return staticMatch.id;
    const customMatch = customRoles.find(r => r.id.toLowerCase() === lower || r.name.toLowerCase() === lower);
    if (customMatch) return customMatch.id as UserRole;
    return cleaned as UserRole;
  };

  const openEditUserModal = (userToEdit: User) => {
    const resolvedRole = resolveValidRoleId(userToEdit.role);
    const hasCustom = !!(userToEdit.allowedModules && userToEdit.allowedModules.length > 0);
    let modules = rolePermissions[resolvedRole] || [];
    if (modules.length === 0) {
      const custom = customRoles.find(r => r.id === resolvedRole);
      if (custom) modules = custom.permissions;
    }
    setModalUserRole(resolvedRole);
    setIsUsingDefaults(!hasCustom);
    setUserModalModules(hasCustom ? userToEdit.allowedModules! : modules);
    setTempAvatar('');
    setPendingAdminConfirm(false);
    setEditingUser(userToEdit);
  };

  const openAddUserModal = () => {
    setModalUserRole('editor');
    setIsUsingDefaults(true);
    setUserModalModules(rolePermissions['editor'] || []);
    setTempAvatar('');
    setPendingAdminConfirm(false);
    setIsAddingUser(true);
  };

  // Update modules when opening role permissions modal
  React.useEffect(() => {
    if (selectedRoleForPermissions) {
        let modules = rolePermissions[selectedRoleForPermissions] || [];
        if (modules.length === 0) {
            const custom = customRoles.find(r => r.id === selectedRoleForPermissions);
            if (custom) modules = custom.permissions;
        }
        setTempRoleModules(modules);
    }
  }, [selectedRoleForPermissions, rolePermissions, customRoles]);

  React.useEffect(() => {
    if (editingUser) {
        const resolvedRole = resolveValidRoleId(editingUser.role);
        const hasCustom = !!(editingUser.allowedModules && editingUser.allowedModules.length > 0);
        setModalUserRole(resolvedRole);
        setIsUsingDefaults(!hasCustom);
        setPendingAdminConfirm(false);
        
        let modules = rolePermissions[resolvedRole] || [];
        if (modules.length === 0) {
            const custom = customRoles.find(r => r.id === resolvedRole);
            if (custom) modules = custom.permissions;
        }
        
        setUserModalModules(hasCustom ? editingUser.allowedModules! : modules);
    } else if (isAddingUser) {
        setModalUserRole('editor');
        setIsUsingDefaults(true);
        setPendingAdminConfirm(false);
        setUserModalModules(rolePermissions['editor'] || []); 
    }
  }, [editingUser?.id, isAddingUser]);

  const availableModules: {id: AppModule, label: string}[] = [
    { id: 'prioridades', label: 'Prioridades' },
    { id: 'tasks', label: 'To do List (Tareas)' },
    { id: 'notifications', label: 'Notificaciones' },
    { id: 'calendar', label: 'Calendario de Contenidos' },
    { id: 'filmmaker', label: 'Producciones (Filmmaker)' },
    { id: 'editor', label: 'Edición de Video' },
    { id: 'diseno', label: 'Diseño Gráfico' },
    { id: 'publicador', label: 'Publicación' },
    { id: 'stats', label: 'Reportes y Métricas' },
    { id: 'community_manager', label: 'Sobre la audiencia (CM)' },
    { id: 'estadisticas_organico', label: 'Estadísticas Orgánico' },
    { id: 'cercania', label: 'Estrategia Cercanía' },
    { id: 'seguimiento_organico', label: 'Seguimiento Orgánico' },
    { id: 'landing', label: 'Landing Pages' },
    { id: 'property_landings', label: 'Landings Propiedades (SEO)' },
    { id: 'pixel_guide', label: 'Guía Pixel & Reseñas' },
    { id: 'anuncios', label: 'Ads & Campañas (Meta Ads)' },
    { id: 'chat_cliente', label: 'Chat del Cliente' },
    { id: 'cliente', label: 'Plan de MKT (Portal)' },
    { id: 'brand', label: 'ADN de Marca' },
    { id: 'properties', label: 'Cartera Activa (Propiedades)' },
    { id: 'admin', label: 'Administración' },
    { id: 'finance', label: 'Contable' },
    { id: 'users', label: 'Equipo y Roles' },
    { id: 'help', label: 'Centro de Ayuda' },
  ];

  const handleCreateUser = async (form: any) => {
    const normalizedEmail = (form.email || '').toLowerCase().trim();
    const normalizedName = (form.name || '').trim();
    const targetRole = resolveValidRoleId(form.role);

    if (!normalizedEmail || !normalizedName) {
      toast.error('Completa nombre y correo electrónico.');
      return;
    }

    const duplicate = users.find(u => (u.email || '').toLowerCase().trim() === normalizedEmail);
    if (duplicate) {
      toast.error(`Ya existe un miembro con el email ${normalizedEmail} (${duplicate.name}). Edita ese perfil en lugar de crear uno duplicado.`);
      return;
    }

    if (targetRole === 'admin' && !pendingAdminConfirm) {
      toast.error('Confirma la casilla de seguridad para crear un usuario Administrador.');
      return;
    }

    try {
      setIsSaving(true);
      await onAddUser({
        id: Math.random().toString(36).substr(2, 9),
        name: normalizedName,
        email: normalizedEmail,
        password: form.password,
        role: targetRole,
        avatar: form.avatar || '',
        allowedModules: isUsingDefaults ? undefined : userModalModules
      });
      setIsAddingUser(false);
      setPendingAdminConfirm(false);
      setTempAvatar('');
    } catch (err: any) {
      console.error(err);
      toast.error(err?.message || 'Error al crear usuario');
    } finally {
      setIsSaving(false);
    }
  };

  const handleUpdateUser = async (form: any) => {
    if (!editingUser) return;
    const normalizedEmail = (form.email || editingUser.email || '').toLowerCase().trim();
    const normalizedName = (form.name || '').trim();
    const isPrimaryAdmin = (editingUser.email || '').toLowerCase().trim() === 'administracion@estudiocoach.com';
    const targetRole = isPrimaryAdmin ? 'admin' : resolveValidRoleId(form.role);

    if (!normalizedEmail || !normalizedName) {
      toast.error('Nombre y correo electrónico son obligatorios.');
      return;
    }

    const emailCollision = users.find(
      u => u.id !== editingUser.id && (u.email || '').toLowerCase().trim() === normalizedEmail
    );
    if (emailCollision) {
      toast.error(`Otro miembro (${emailCollision.name}) ya usa el email ${normalizedEmail}.`);
      return;
    }

    if (targetRole === 'admin' && editingUser.role !== 'admin' && !pendingAdminConfirm) {
      toast.error('Marca la casilla de confirmación para otorgar rol de Administrador.');
      return;
    }

    try {
      setIsSaving(true);
      await onUpdateUser({
        ...editingUser,
        name: normalizedName,
        email: normalizedEmail,
        password: form.password || editingUser.password,
        role: targetRole,
        avatar: form.avatar,
        allowedModules: isUsingDefaults ? undefined : userModalModules
      });
      setEditingUser(null);
      setPendingAdminConfirm(false);
      setTempAvatar('');
    } catch (err: any) {
      console.error(err);
      toast.error(err?.message || 'Error al actualizar usuario');
    } finally {
      setIsSaving(false);
    }
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>, clientId: string | null) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Check size first (allow up to 5MB, but warn)
    if (file.size > 5 * 1024 * 1024) {
      toast.error("La imagen es muy pesada (más de 5MB). Intentaremos optimizarla, pero puede demorar.");
    }

    try {
      setIsUploading(true);
      console.log(`Starting upload for ${file.name}...`);
      
      // Local preview
      const localUrl = URL.createObjectURL(file);
      if (clientId) {
        const client = clients.find(c => c.id === clientId);
        if (client) onUpdateClient({ ...client, logo: localUrl });
      } else {
        setTempLogo(localUrl);
      }

      const url = await uploadFile(file, `clients/${clientId || 'new'}/${Date.now()}_${file.name}`, { maxWidth: 640, maxHeight: 640 });
      
      if (clientId) {
        const client = clients.find(c => c.id === clientId);
        if (client) onUpdateClient({ ...client, logo: url });
      } else {
        setTempLogo(url);
      }
      console.log("Upload successful!");
    } catch (err) {
      console.error('Logo upload failed:', err);
      toast.error('Error al subir el logo. Intente con una imagen más pequeña o revise su conexión.');
    } finally {
      setIsUploading(false);
    }
  };

  const [tempLogo, setTempLogo] = useState('');
  const [tempAvatar, setTempAvatar] = useState('');

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>, userId: string | null) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 2 * 1024 * 1024) {
      toast.info("Avatar muy pesado. Optimizando...");
    }

    try {
      setIsUploading(true);
      const localUrl = URL.createObjectURL(file);
      if (!userId) {
        setTempAvatar(localUrl);
      }

      const url = await uploadFile(file, `users/${userId || 'new'}/${Date.now()}_${file.name}`, { maxWidth: 512, maxHeight: 512 });
      
      if (userId) {
        const user = users.find(u => u.id === userId);
        if (user) await onUpdateUser({ ...user, avatar: url });
      } else {
        setTempAvatar(url);
      }
    } catch (err) {
      console.error('Avatar upload failed:', err);
      toast.error('Error al subir el avatar. Intente con otro archivo.');
    } finally {
      setIsUploading(false);
    }
  };

  const handleCreateClient = async (form: any) => {
    try {
      setIsSaving(true);
      await onAddClient({
        id: Math.random().toString(36).substr(2, 9),
        name: form.name,
        industry: form.industry,
        logo: form.logo || '',
        assignedUsers: [],
        fantasyName: form.fantasyName || ''
      });
      setTempLogo(''); // Reset temp state
      setIsAddingClient(false);
    } catch (err) {
      console.error(err);
      toast.error('Error al crear cliente');
    } finally {
      setIsSaving(false);
    }
  };

  const handleUpdateClient = async (form: any) => {
    if (!editingClient) return;
    try {
      setIsSaving(true);
      await onUpdateClient({
        ...editingClient,
        name: form.name,
        industry: form.industry,
        logo: form.logo || editingClient.logo,
        fantasyName: form.fantasyName || ''
      });
      setEditingClient(null);
    } catch (err) {
      console.error(err);
      toast.error('Error al actualizar cliente');
    } finally {
      setIsSaving(false);
    }
  };

  const toggleUserAssignment = (clientId: string, userId: string) => {
    const client = clients.find(c => c.id === clientId);
    if (!client) return;
    const assigned = client.assignedUsers || [];
    const newAssigned = assigned.includes(userId)
      ? assigned.filter(id => id !== userId)
      : [...assigned, userId];
    onUpdateClient({ ...client, assignedUsers: Array.from(new Set(newAssigned)) });
  };

  return (
    <motion.div 
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-12 pb-20"
    >
      {/* SECTION: CLIENTS */}
      <section>
        <div className="flex flex-col md:flex-row md:items-center justify-between mb-10 gap-6">
          <div className="flex items-center gap-6">
            <div className="w-16 h-16 bg-[#0F172A] rounded-[24px] flex items-center justify-center shadow-xl shadow-slate-900/10">
              <Shield className="text-white" size={32} />
            </div>
            <div>
              <h2 className="text-3xl font-black text-[#0F172A] italic uppercase tracking-tighter leading-none">Marcas y Clientes</h2>
              <p className="text-[10px] font-black text-slate-400 uppercase tracking-[0.25em] mt-2 italic flex items-center gap-2">
                <span>Gestión de Portafolio</span>
                <span className="w-1 h-1 rounded-full bg-slate-300"></span>
                <span>{clients.length} Activos</span>
              </p>
            </div>
          </div>
          <button 
            onClick={() => setIsAddingClient(true)}
            className="flex items-center gap-3 bg-blue-600 text-white px-8 py-5 rounded-[24px] font-black uppercase tracking-[0.1em] text-xs hover:scale-105 transition-all shadow-xl shadow-blue-500/20 active:scale-95"
          >
            <Plus size={18} /> Nueva Marca
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {clients.map(client => (
            <div key={client.id} className="group bg-white rounded-[40px] border border-[#E2E8F0] shadow-sm hover:shadow-xl transition-all p-8 relative overflow-hidden">
              <div className="absolute top-0 right-0 p-4 opacity-0 group-hover:opacity-100 transition-all flex gap-2">
                <button 
                  onClick={() => setEditingClient(client)}
                  className="p-3 bg-white text-slate-600 rounded-2xl hover:bg-blue-600 hover:text-white transition-all shadow-md border border-slate-100"
                >
                  <Edit2 size={16} />
                </button>
              </div>

              <div className="flex flex-col items-center text-center">
                <div className="w-28 h-28 rounded-[36px] bg-[#F8FAFC] border-2 border-[#F1F5F9] flex items-center justify-center overflow-hidden mb-6 relative group/logo shadow-inner">
                  {client.logo ? <img src={client.logo} alt={client.name} className="w-full h-full object-cover" /> : <Users size={40} className="text-slate-300" />}
                  <label className="absolute inset-0 bg-black/40 opacity-0 group-hover/logo:opacity-100 transition-all flex items-center justify-center cursor-pointer">
                    {isUploading ? <Loader2 size={24} className="text-white animate-spin" /> : <Camera size={24} className="text-white" />}
                    <input type="file" className="hidden" accept="image/*" onChange={(e) => handleLogoUpload(e, client.id)} disabled={isUploading} />
                  </label>
                </div>
                
                <h3 className="text-2xl font-black text-[#0F172A] uppercase italic mb-1">{client.name}</h3>
                <p className="text-xs font-bold text-blue-600 uppercase tracking-[0.2em] mb-8">{client.industry}</p>

                <div className="w-full pt-8 border-t border-slate-100">
                  <div className="flex items-center justify-between mb-4">
                    <p className="text-[10px] font-black text-[#64748B] uppercase tracking-[0.2em]">Equipo Asignado</p>
                    <button 
                      onClick={() => setAssigningToClientId(client.id)}
                      className="p-1.5 text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                    >
                      <Plus size={14} />
                    </button>
                  </div>
                  <div className="flex flex-wrap justify-center gap-2">
                    {(client.assignedUsers || []).length === 0 ? (
                        <p className="text-[10px] text-slate-400 italic">Sin personal asignado</p>
                    ) : (
                        Array.from(new Set(client.assignedUsers || [])).map(userId => {
                          const user = users.find(u => u.id === userId);
                          return user ? (
                            <div key={userId} className="w-10 h-10 rounded-xl border-2 border-white shadow-sm overflow-hidden bg-slate-100 hover:scale-110 transition-transform cursor-help" title={user.name}>
                              {user.avatar ? <img src={user.avatar} className="w-full h-full object-cover" /> : <div className="w-full h-full flex items-center justify-center text-xs font-black text-slate-400 bg-slate-50 uppercase">{user.name[0]}</div>}
                            </div>
                          ) : null;
                        })
                    )}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* SECTION: TEAM USERS */}
      <section>
        <div className="flex flex-col md:flex-row md:items-center justify-between mb-10 gap-6">
          <div className="flex items-center gap-6">
            <div className="w-16 h-16 bg-blue-600 rounded-[24px] flex items-center justify-center shadow-xl shadow-blue-500/20">
              <Users className="text-white" size={32} />
            </div>
            <div>
              <h2 className="text-3xl font-black text-[#0F172A] italic uppercase tracking-tighter leading-none">Miembros del Equipo</h2>
              <p className="text-[10px] font-black text-slate-400 uppercase tracking-[0.25em] mt-2 italic flex items-center gap-2">
                <span>Estructura Operativa</span>
                <span className="w-1 h-1 rounded-full bg-slate-300"></span>
                <span>{users.length} Integrantes</span>
              </p>
            </div>
          </div>
          <button 
            onClick={openAddUserModal}
            className="flex items-center gap-3 bg-[#0F172A] text-white px-8 py-5 rounded-[24px] font-black uppercase tracking-[0.1em] text-xs hover:scale-105 transition-all shadow-xl shadow-slate-900/10 active:scale-95"
          >
            <Plus size={18} /> Crear nuevo miembro
          </button>
        </div>

        {/* Workload Dashboard per Team Member */}
        <div className="mb-10 bg-white p-8 rounded-[40px] border border-[#E2E8F0] shadow-sm">
          <div className="flex flex-col md:flex-row md:items-center justify-between mb-6 gap-4 border-b border-slate-100 pb-4">
            <div>
              <h3 className="text-xl font-black text-[#0F172A] italic uppercase tracking-tighter">Carga de Contenido Asignado por Miembro</h3>
              <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mt-1">Control de volumen y estado de producción por integrante de la empresa</p>
            </div>
            <span className="px-5 py-2.5 bg-blue-50 text-blue-600 rounded-2xl text-[10px] font-black uppercase tracking-widest italic border border-blue-100 self-start md:self-auto">
              {calendarContents.length} Piezas Totales Registradas
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {users
              .filter(user => ['editor', 'designer', 'diseñador', 'director', 'director creativo', 'cm'].includes((user.role || '').toLowerCase()))
              .map(user => {
                const userContents = calendarContents.filter(c => c.memberId === user.id);
                const approvedCount = userContents.filter(c => ['Aprobado', 'Publicado', 'Hecho'].includes(c.status)).length;
                const editingCount = userContents.filter(c => ['En Edición', 'Review', 'Revisar', 'Modificando'].includes(c.status)).length;
                const pendingCount = userContents.filter(c => ['Pendiente', 'Crudo'].includes(c.status)).length;
                const roleLabel = roles.find(r => r.id === user.role)?.label || user.role;

                return (
                  <div key={user.id} className="p-5 bg-[#F8FAFC] border border-[#F1F5F9] rounded-[28px] space-y-3 hover:border-blue-200 transition-all">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-white border border-slate-200 shadow-xs flex items-center justify-center font-black text-slate-700 text-xs overflow-hidden uppercase">
                        {user.avatar ? <img src={user.avatar} className="w-full h-full object-cover" /> : user.name[0]}
                      </div>
                      <div className="flex-1 min-w-0">
                        <h4 className="text-xs font-black text-[#0F172A] uppercase italic truncate">{user.name}</h4>
                        <p className="text-[9px] font-bold text-slate-500 uppercase tracking-wider">{roleLabel}</p>
                      </div>
                      <span className="text-xs font-black text-blue-600 bg-white px-3 py-1.5 rounded-xl border border-blue-100 shadow-2xs">
                        {userContents.length} {userContents.length === 1 ? 'pieza' : 'piezas'}
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-200/50 text-center">
                      <div className="bg-emerald-50 p-2 rounded-xl border border-emerald-100">
                        <p className="text-[8px] font-black text-emerald-600 uppercase italic">Aprobados</p>
                        <p className="text-xs font-black text-emerald-700">{approvedCount}</p>
                      </div>
                      <div className="bg-amber-50 p-2 rounded-xl border border-amber-100">
                        <p className="text-[8px] font-black text-amber-600 uppercase italic">En Proceso</p>
                        <p className="text-xs font-black text-amber-700">{editingCount}</p>
                      </div>
                      <div className="bg-slate-100 p-2 rounded-xl border border-slate-200">
                        <p className="text-[8px] font-black text-slate-600 uppercase italic">Pendientes</p>
                        <p className="text-xs font-black text-slate-800">{pendingCount}</p>
                      </div>
                    </div>
                  </div>
                );
              })}
          </div>
        </div>

        {/* Filters */}
        <div className="flex flex-wrap gap-2 mb-8">
          <button 
            onClick={() => setRoleFilter('all')}
            className={`px-6 py-3 rounded-2xl text-[10px] font-black uppercase tracking-widest italic transition-all ${
              roleFilter === 'all' ? 'bg-[#0F172A] text-white shadow-lg' : 'bg-white text-slate-400 border border-slate-100'
            }`}
          >
            Todos ({users.length})
          </button>
          {roles.map(role => {
            const count = users.filter(u => resolveValidRoleId(u.role) === role.id).length;
            return (
              <button 
                key={role.id}
                onClick={() => setRoleFilter(role.id)}
                className={`px-6 py-3 rounded-2xl text-[10px] font-black uppercase tracking-widest italic transition-all ${
                  roleFilter === role.id ? 'bg-[#0F172A] text-white shadow-lg' : 'bg-white text-slate-400 border border-slate-100'
                }`}
              >
                {role.label} ({count})
              </button>
            );
          })}
        </div>

        {/* Desktop Table */}
        <div className="hidden md:block bg-white rounded-[48px] border border-[#E2E8F0] shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse">
              <thead>
                <tr className="bg-[#F8FAFC]">
                  <th className="px-10 py-8 text-left text-[10px] font-black text-[#64748B] uppercase tracking-[0.2em] border-b border-slate-100">Miembro</th>
                  <th className="px-10 py-8 text-left text-[10px] font-black text-[#64748B] uppercase tracking-[0.2em] border-b border-slate-100">Rol / Permisos</th>
                  <th className="px-10 py-8 text-left text-[10px] font-black text-[#64748B] uppercase tracking-[0.2em] border-b border-slate-100">Módulos</th>
                  <th className="px-10 py-8 text-center text-[10px] font-black text-[#64748B] uppercase tracking-[0.2em] border-b border-slate-100">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {users.filter(u => roleFilter === 'all' || resolveValidRoleId(u.role) === roleFilter).map(user => {
                  const normalizedRole = resolveValidRoleId(user.role);
                  const roleInfo = roles.find(r => r.id === normalizedRole) || roles[1];
                  const rawModules = (user.allowedModules && user.allowedModules.length > 0)
                    ? user.allowedModules
                    : (rolePermissions[normalizedRole]?.length ? rolePermissions[normalizedRole] : customRoles.find(cr => cr.id === normalizedRole)?.permissions || []);
                  const userModules = rawModules.filter(m => availableModules.some(am => am.id === m));
                  return (
                    <tr key={user.id} className="hover:bg-slate-50/50 transition-colors group">
                      <td className="px-10 py-8">
                        <div className="flex items-center gap-4">
                          <div className="w-14 h-14 rounded-2xl border-2 border-white shadow-md overflow-hidden bg-white relative group/avatar">
                            {user.avatar ? <img src={user.avatar} className="w-full h-full object-cover" /> : <div className="w-full h-full flex items-center justify-center font-black text-slate-300 bg-slate-50 uppercase text-lg">{user.name[0]}</div>}
                          </div>
                          <div>
                            <h4 className="font-black text-[#0F172A] uppercase tracking-tight">{user.name}</h4>
                            <p className="text-xs font-bold text-slate-400 lowercase">{user.email}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-10 py-8">
                        <span className={`px-4 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-widest border shadow-sm ${roleInfo.color}`}>
                          {roleInfo.label}
                        </span>
                      </td>
                      <td className="px-10 py-8">
                        <div className="flex flex-wrap gap-1 max-w-[300px]">
                            {userModules.slice(0, 3).map(m => (
                                <span key={m} className="px-2 py-0.5 bg-slate-100 text-[#0F172A] text-[8px] font-black uppercase rounded-md border border-slate-200">
                                    {availableModules.find(am => am.id === m)?.label || m}
                                </span>
                            ))}
                            {userModules.length > 3 && (
                                <span className="px-2 py-0.5 bg-slate-50 text-[#0F172A] text-[8px] font-black uppercase rounded-md border border-slate-200">
                                    +{userModules.length - 3}
                                </span>
                            )}
                        </div>
                      </td>
                      <td className="px-10 py-8">
                        <div className="flex items-center justify-center gap-2">
                           <button 
                            onClick={() => openEditUserModal(user)}
                            className="p-3 text-slate-400 hover:text-blue-600 hover:bg-white transition-all shadow-sm rounded-xl border border-transparent hover:border-slate-100"
                            title="Editar Perfil y Permisos"
                           >
                             <Edit2 size={16} />
                           </button>
                           <button 
                             onClick={() => {
                               if(confirm(`¿Estás seguro de eliminar a ${user.name}?`)) onDeleteUser(user.id);
                             }}
                             className="p-3 text-slate-400 hover:text-red-500 hover:bg-white transition-all shadow-sm rounded-xl border border-transparent hover:border-slate-100"
                             title="Eliminar Miembro"
                           >
                             <Trash2 size={16} />
                           </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Mobile Member Cards */}
        <div className="md:hidden space-y-6">
          {users.filter(u => roleFilter === 'all' || resolveValidRoleId(u.role) === roleFilter).map(user => {
            const roleInfo = roles.find(r => r.id === resolveValidRoleId(user.role)) || roles[1];
            return (
              <div key={user.id} className="bg-white p-8 rounded-[40px] border border-slate-100 shadow-xl shadow-slate-100/50">
                <div className="flex items-center justify-between mb-6">
                  <div className="flex items-center gap-4">
                    <div className="w-16 h-16 rounded-[24px] border-2 border-white shadow-lg overflow-hidden bg-white">
                      {user.avatar ? <img src={user.avatar} className="w-full h-full object-cover" /> : <div className="w-full h-full flex items-center justify-center font-black text-slate-300 bg-slate-50 uppercase text-xl">{user.name[0]}</div>}
                    </div>
                    <div>
                      <h4 className="text-lg font-black text-[#0F172A] uppercase italic tracking-tighter">{user.name}</h4>
                      <p className="text-xs font-bold text-slate-400 lowercase">{user.email}</p>
                    </div>
                  </div>
                </div>
                <div className="flex items-center justify-between pt-6 border-t border-slate-50">
                   <span className={`px-4 py-1.5 rounded-xl text-[9px] font-black uppercase tracking-widest border shadow-sm ${roleInfo.color}`}>
                     {roleInfo.label}
                   </span>
                   <div className="flex gap-2">
                      <button 
                        onClick={() => openEditUserModal(user)}
                        className="p-4 bg-slate-50 text-blue-600 rounded-2xl"
                      >
                        <Edit2 size={18} />
                      </button>
                      <button 
                        onClick={() => {
                          if(confirm(`¿Estás seguro de eliminar a ${user.name}?`)) onDeleteUser(user.id);
                        }}
                        className="p-4 bg-slate-50 text-red-500 rounded-2xl"
                      >
                        <Trash2 size={18} />
                      </button>
                   </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* SECTION: ROLE PERMISSIONS (TEAM CONFIG) */}
      <section>
        <div className="flex flex-col md:flex-row md:items-center justify-between mb-10 gap-6">
          <div className="flex items-center gap-6">
            <div className="w-16 h-16 bg-emerald-500 rounded-[24px] flex items-center justify-center shadow-xl shadow-emerald-500/20">
              <Key className="text-white" size={32} />
            </div>
            <div>
              <h2 className="text-3xl font-black text-[#0F172A] italic uppercase tracking-tighter leading-none">Arquitectura de Roles</h2>
              <p className="text-[10px] font-black text-slate-400 uppercase tracking-[0.25em] mt-2 italic flex items-center gap-2">
                <span>Permisos de Red de Trabajo</span>
                <span className="w-1 h-1 rounded-full bg-slate-300"></span>
                <span>Control de Módulos</span>
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {roles.map(role => {
                const modules = (rolePermissions[role.id] && rolePermissions[role.id].length > 0)
                  ? rolePermissions[role.id]
                  : (customRoles.find(cr => cr.id === role.id)?.permissions || []);
                return (
                    <button 
                        key={role.id}
                        onClick={() => setSelectedRoleForPermissions(role.id)}
                        className="bg-white p-8 rounded-[40px] border border-[#E2E8F0] shadow-sm hover:shadow-xl transition-all text-left group cursor-pointer"
                    >
                        <div className="flex items-center justify-between mb-6">
                            <span className={`px-4 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-widest border shadow-sm ${role.color}`}>
                                {role.label}
                            </span>
                            <Settings className="text-slate-400 group-hover:text-blue-500 transition-colors" size={20} />
                        </div>
                        
                        <div className="space-y-2">
                            <p className="text-[10px] font-black text-[#0F172A] uppercase tracking-widest mb-3">Módulos predeterminados:</p>
                            <div className="flex flex-wrap gap-2">
                                {modules.length === 0 ? (
                                    <p className="text-xs text-[#0F172A] italic font-bold">Ningún módulo asignado</p>
                                ) : (
                                    modules
                                      .filter(module => availableModules.some(am => am.id === module))
                                      .map(module => (
                                        <div key={module} className="px-3 py-1 bg-slate-100 border border-slate-200 rounded-lg text-[9px] font-black text-[#0F172A] uppercase">
                                            {availableModules.find(am => am.id === module)?.label}
                                        </div>
                                      ))
                                )}
                            </div>
                        </div>
                        
                        <div className="mt-8 pt-6 border-t border-slate-100 flex items-center gap-2 text-blue-600 font-black text-xs uppercase tracking-widest italic group-hover:translate-x-2 transition-transform">
                           Personalizar funciones <ChevronRight size={14} />
                        </div>
                    </button>
                );
            })}
        </div>
      </section>

      {/* SECTION: QUARTER SETTINGS */}
      <section>
        <div className="flex flex-col md:flex-row md:items-center justify-between mb-10 gap-6">
          <div className="flex items-center gap-6">
            <div className="w-16 h-16 bg-amber-400 rounded-[24px] flex items-center justify-center shadow-xl shadow-amber-400/20">
              <CalendarIcon className="text-[#0F172A]" size={32} />
            </div>
            <div>
              <h2 className="text-3xl font-black text-[#0F172A] italic uppercase tracking-tighter leading-none">Cronograma Maestro</h2>
              <p className="text-[10px] font-black text-slate-400 uppercase tracking-[0.25em] mt-2 italic flex items-center gap-2">
                <span>Hitos Temporales Q1-Q4</span>
                <span className="w-1 h-1 rounded-full bg-slate-300"></span>
                <span>Configuración de Fechas</span>
              </p>
            </div>
          </div>
        </div>

        <div className="bg-white p-8 md:p-12 rounded-[48px] border border-[#E2E8F0] shadow-sm">
          <form 
            onSubmit={(e: any) => {
              e.preventDefault();
              onUpdateQuarterSettings({
                Q1: { start: e.target.q1_start.value, end: e.target.q1_end.value },
                Q2: { start: e.target.q2_start.value, end: e.target.q2_end.value },
                Q3: { start: e.target.q3_start.value, end: e.target.q3_end.value },
                Q4: { start: e.target.q4_start.value, end: e.target.q4_end.value },
              });
              toast.success('Configuración de trimestres guardada correctamente.');
            }}
            className="space-y-8"
          >
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
              {(['Q1', 'Q2', 'Q3', 'Q4'] as const).map((q) => (
                <div key={q} className="p-6 bg-[#F8FAFC] rounded-3xl border border-[#F1F5F9]">
                  <h4 className="text-sm font-black text-[#0F172A] uppercase italic mb-4">{q}</h4>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <label className="block text-[10px] font-black text-[#0F172A] uppercase tracking-widest">Fecha Inicio</label>
                      <input 
                        name={`${q.toLowerCase()}_start`} 
                        type="date" 
                        required
                        defaultValue={quarterSettings[q]?.start}
                        onClick={(e) => (e.target as any).showPicker?.()}
                        className="w-full bg-white border-2 border-slate-200 rounded-2xl px-4 py-3 outline-none font-bold text-sm text-[#0F172A] [color-scheme:light] focus:border-blue-400 transition-all cursor-pointer"
                      />
                    </div>
                    <div className="space-y-2">
                      <label className="block text-[10px] font-black text-[#0F172A] uppercase tracking-widest">Fecha Fin</label>
                      <input 
                        name={`${q.toLowerCase()}_end`} 
                        type="date" 
                        required
                        defaultValue={quarterSettings[q]?.end}
                        onClick={(e) => (e.target as any).showPicker?.()}
                        className="w-full bg-white border-2 border-slate-200 rounded-2xl px-4 py-3 outline-none font-bold text-sm text-[#0F172A] [color-scheme:light] focus:border-blue-400 transition-all cursor-pointer"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
            <div className="flex justify-end pt-4 border-t border-slate-100">
               <button type="submit" className="px-10 py-5 bg-[#0F172A] text-white rounded-[24px] font-black uppercase tracking-widest text-[10px] hover:bg-blue-600 transition-all shadow-xl shadow-slate-200 active:scale-95 italic">
                  Guardar Fechas
               </button>
            </div>
          </form>
        </div>
      </section>

      {/* MODALS */}
      <AnimatePresence>
        {/* ROLE PERMISSIONS MODAL */}
        {selectedRoleForPermissions && (
            <div className="fixed inset-0 z-[140] flex items-center justify-center p-0 md:p-6 bg-[#0F172A]/90 backdrop-blur-xl" onClick={() => setSelectedRoleForPermissions(null)}>
                <motion.div 
                    initial={{ y: "100%", opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    exit={{ y: "100%", opacity: 0 }}
                    transition={{ type: "spring", damping: 25, stiffness: 200 }}
                    className="bg-white md:rounded-[40px] shadow-2xl w-full h-full md:h-auto md:max-h-[90vh] md:max-w-2xl p-6 md:p-10 flex flex-col"
                    onClick={e => e.stopPropagation()}
                >
                    <div className="flex items-center justify-between mb-5 sticky top-0 bg-white z-10 pb-4 border-b border-slate-100">
                        <div>
                            <h3 className="text-2xl md:text-3xl font-black text-[#0F172A] italic uppercase tracking-tighter">Funciones del Equipo</h3>
                            <p className="text-[11px] font-black text-blue-600 uppercase tracking-widest mt-1">
                              Rol: {roles.find(r => r.id === selectedRoleForPermissions)?.label}
                            </p>
                        </div>
                        <button onClick={() => setSelectedRoleForPermissions(null)} className="p-3 bg-slate-100 text-[#0F172A] hover:bg-slate-200 rounded-full cursor-pointer">
                            <X size={22} />
                        </button>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                        <span className="text-xs font-black text-[#0F172A] uppercase tracking-wider">
                            {availableModules.filter(m => tempRoleModules.includes(m.id)).length} de {availableModules.length} módulos habilitados
                        </span>
                        <div className="flex items-center gap-2">
                            <button
                                type="button"
                                onClick={() => setTempRoleModules(availableModules.map(m => m.id))}
                                className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#0F172A] text-[10px] font-black uppercase tracking-wider cursor-pointer"
                            >
                                Todos Sí
                            </button>
                            <button
                                type="button"
                                onClick={() => setTempRoleModules([])}
                                className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#0F172A] text-[10px] font-black uppercase tracking-wider cursor-pointer"
                            >
                                Todos No
                            </button>
                        </div>
                    </div>

                    <div className="flex-1 overflow-y-auto custom-scrollbar border border-slate-200 rounded-2xl divide-y divide-slate-200 mb-6 bg-white">
                        {availableModules.map(module => {
                            const isSelected = tempRoleModules.includes(module.id);
                            return (
                                <div 
                                    key={module.id}
                                    className={`flex items-center justify-between gap-4 px-4 py-3 transition-colors ${isSelected ? 'bg-blue-50/40' : 'bg-white hover:bg-slate-50'}`}
                                >
                                    <span className="text-xs font-black text-[#0F172A] uppercase tracking-wide">
                                        {module.label}
                                    </span>
                                    <div className="inline-flex items-center rounded-xl border border-slate-300 bg-slate-100 p-0.5 shrink-0">
                                        <button
                                            type="button"
                                            onClick={() => {
                                                if (!isSelected) {
                                                    setTempRoleModules(prev => [...prev, module.id]);
                                                }
                                            }}
                                            className={`px-3.5 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer ${
                                                isSelected
                                                    ? 'bg-emerald-600 text-white shadow-xs'
                                                    : 'bg-transparent text-[#0F172A] hover:bg-white'
                                            }`}
                                        >
                                            Sí
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                if (isSelected) {
                                                    setTempRoleModules(prev => prev.filter(m => m !== module.id));
                                                }
                                            }}
                                            className={`px-3.5 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer ${
                                                !isSelected
                                                    ? 'bg-[#0F172A] text-white shadow-xs'
                                                    : 'bg-transparent text-[#0F172A] hover:bg-white'
                                            }`}
                                        >
                                            No
                                        </button>
                                    </div>
                                </div>
                            );
                        })}
                    </div>

                    <button 
                        disabled={isSaving}
                        onClick={async () => {
                            try {
                                setIsSaving(true);
                                await onUpdateRolePermissions(selectedRoleForPermissions, tempRoleModules);
                                setSelectedRoleForPermissions(null);
                            } catch (err) {
                                // Error handled in App.tsx alert
                            } finally {
                                setIsSaving(false);
                            }
                        }}
                        className="w-full py-4 bg-[#0F172A] text-white rounded-[20px] font-black uppercase tracking-widest text-xs hover:bg-blue-600 transition-all shadow-xl shadow-slate-200 flex items-center justify-center gap-3 disabled:opacity-50 cursor-pointer"
                    >
                        {isSaving && <Loader2 size={16} className="animate-spin text-white" />}
                        Consolidar Configuración
                    </button>
                 </motion.div>
             </div>
        )}
        {/* CLIENT MODAL (New/Edit) */}
        {(editingClient || isAddingClient) && (
          <div className="fixed inset-0 z-[140] flex items-center justify-center p-0 md:p-6 bg-[#0F172A]/90 backdrop-blur-xl" onClick={() => { setEditingClient(null); setIsAddingClient(false); }}>
            <motion.div 
              initial={{ y: "100%", opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: "100%", opacity: 0 }}
              transition={{ type: "spring", damping: 25, stiffness: 200 }}
              className="bg-white md:rounded-[48px] shadow-2xl w-full h-full md:h-auto md:max-h-[90vh] md:max-w-lg p-6 md:p-12 flex flex-col"
              onClick={e => e.stopPropagation()}
            >
               <div className="flex items-center justify-between mb-10 sticky top-0 bg-white z-10 pb-4 border-b md:border-none">
                 <div>
                    <h3 className="text-2xl md:text-3xl font-black text-[#0F172A] italic uppercase tracking-tighter">
                      {editingClient ? 'Editar Marca' : 'Nueva Marca'}
                    </h3>
                    <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mt-1">Identidad Visual Inmobiliaria</p>
                 </div>
                 <button onClick={() => { setEditingClient(null); setIsAddingClient(false); }} className="p-4 bg-slate-100 text-[#0F172A] rounded-full">
                    <X size={24} />
                 </button>
               </div>

               <form 
                onSubmit={(e: any) => {
                  e.preventDefault();
                  const form = {
                    name: e.target.name.value,
                    industry: e.target.industry.value,
                    logo: e.target.logo.value,
                    fantasyName: e.target.fantasyName?.value || ''
                  };
                  if (editingClient) handleUpdateClient(form);
                  else handleCreateClient(form);
                }}
                className="space-y-8 flex-1 overflow-y-auto custom-scrollbar px-1"
               >
                  <div className="space-y-3">
                    <label className="block text-[10px] font-black text-[#64748B] uppercase tracking-widest px-1">Nombre Comercial de la Marca</label>
                    <input name="name" className="w-full bg-[#F8FAFC] border-2 border-[#F1F5F9] rounded-2xl px-6 py-5 outline-none font-bold text-sm focus:border-blue-200 transition-all placeholder:opacity-30" defaultValue={editingClient?.name} placeholder="Ej: Inmobiliaria Horizonte" required />
                  </div>
                  <div className="space-y-3">
                    <label className="block text-[10px] font-black text-[#64748B] uppercase tracking-widest px-1">Nombre de Fantasía (Asociado a la cuenta)</label>
                    <input name="fantasyName" className="w-full bg-[#F8FAFC] border-2 border-[#F1F5F9] rounded-2xl px-6 py-5 outline-none font-bold text-sm focus:border-blue-200 transition-all placeholder:opacity-30" defaultValue={editingClient?.fantasyName} placeholder="Ej: Horizonte Real Estate" />
                  </div>
                  <div className="space-y-3">
                    <label className="block text-[10px] font-black text-[#64748B] uppercase tracking-widest px-1">Especialización / Industry</label>
                    <input name="industry" className="w-full bg-[#F8FAFC] border-2 border-[#F1F5F9] rounded-2xl px-6 py-5 outline-none font-bold text-sm focus:border-blue-200 transition-all placeholder:opacity-30" defaultValue={editingClient?.industry} placeholder="Ej: Residencial de Lujo" required />
                  </div>
                  <div className="space-y-4">
                    <label className="block text-[10px] font-black text-[#64748B] uppercase tracking-widest px-1">Logotipo Principal</label>
                    <div className="flex items-center gap-6">
                        <div className="w-28 h-28 rounded-[32px] bg-slate-50 border-2 border-dashed border-slate-200 flex items-center justify-center overflow-hidden relative group/btn">
                             {isUploading ? (
                              <Loader2 size={32} className="text-blue-600 animate-spin" />
                            ) : (tempLogo || editingClient?.logo) ? (
                                <img src={tempLogo || editingClient?.logo} className="w-full h-full object-cover" />
                            ) : (
                                <Camera size={32} strokeWidth={1} className="text-slate-300" />
                            )}
                            <label className="absolute inset-0 bg-blue-600/10 opacity-0 group-hover/btn:opacity-100 transition-all flex items-center justify-center cursor-pointer">
                                <Plus size={24} className="text-blue-600" />
                                <input type="file" className="hidden" accept="image/*" onChange={async (e) => {
                                    const file = e.target.files?.[0];
                                    if (file) {
                                        try {
                                          setIsUploading(true);
                                          const url = await uploadFile(file, `clients/temp/${Date.now()}`);
                                          setTempLogo(url);
                                        } catch (err) {
                                          console.error("Error al subir imagen:", err);
                                          toast.error("Error al subir imagen. Verifique la conexión o firebase.");
                                        } finally {
                                          setIsUploading(false);
                                        }
                                    }
                                }} />
                            </label>
                        </div>
                        <div className="flex-1">
                          <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest leading-relaxed">Carga un archivo PNG o SVG sin fondo preferiblemente. Máximo 2MB para optimización de carga.</p>
                        </div>
                        <input name="logo" type="hidden" value={tempLogo || editingClient?.logo || ''} />
                    </div>
                  </div>
                  <button 
                    type="submit" 
                    disabled={isSaving}
                    className="w-full py-5 bg-[#0F172A] text-white rounded-[24px] font-black uppercase tracking-widest text-[10px] shadow-xl shadow-slate-200 hover:bg-blue-600 transition-all active:scale-95 flex items-center justify-center gap-3 disabled:opacity-50"
                  >
                    {isSaving && <Loader2 size={16} className="animate-spin text-white" />}
                    {editingClient ? 'Consolidar Cambios' : 'Registrar Marca'}
                  </button>
               </form>
            </motion.div>
          </div>
        )}

        {/* USER MODAL (New/Edit) */}
        {(editingUser || isAddingUser) && (
          <div className="fixed inset-0 z-[140] flex items-center justify-center p-0 md:p-6 bg-[#0F172A]/90 backdrop-blur-xl" onClick={() => { setEditingUser(null); setIsAddingUser(false); setTempAvatar(''); setPendingAdminConfirm(false); }}>
            <motion.div 
              initial={{ y: "100%", opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: "100%", opacity: 0 }}
              transition={{ type: "spring", damping: 25, stiffness: 200 }}
              className="bg-white md:rounded-[40px] shadow-2xl w-full h-full md:h-auto md:max-h-[90vh] md:max-w-4xl p-6 md:p-10 flex flex-col overflow-hidden"
              onClick={e => e.stopPropagation()}
            >
               <div className="flex items-center justify-between mb-6 sticky top-0 bg-white z-10 pb-4 border-b border-slate-100">
                 <div>
                    <h3 className="text-2xl md:text-3xl font-black text-[#0F172A] italic uppercase tracking-tighter">
                      {editingUser ? 'Gestión de Perfil' : 'Nuevo Integrante'}
                    </h3>
                    <p className="text-[10px] font-black text-blue-600 uppercase tracking-widest mt-1">Configuración Interna del Equipo</p>
                 </div>
                 <button onClick={() => { setEditingUser(null); setIsAddingUser(false); setTempAvatar(''); setPendingAdminConfirm(false); }} className="p-3 bg-slate-100 text-[#0F172A] hover:bg-slate-200 rounded-full cursor-pointer">
                    <X size={22} />
                 </button>
               </div>

               <form 
                key={editingUser?.id || 'new-user'}
                autoComplete="off"
                onSubmit={(e: any) => {
                  e.preventDefault();
                  const form = {
                    name: e.target.userName.value,
                    email: e.target.email.value,
                    password: e.target.password.value,
                    role: modalUserRole,
                    avatar: e.target.avatar.value,
                    allowedModules: userModalModules
                  };
                  if (editingUser) handleUpdateUser(form);
                  else handleCreateUser(form);
                }}
                className="flex-1 overflow-y-auto custom-scrollbar pr-1 pb-4"
               >
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                    <div className="space-y-5">
                      <div className="space-y-2">
                          <label className="block text-[10px] font-black text-[#0F172A] uppercase tracking-widest px-1">Nombre y Apellidos</label>
                          <input name="userName" autoComplete="off" className="w-full bg-[#F8FAFC] border-2 border-slate-200 rounded-2xl px-5 py-4 outline-none font-bold text-sm text-[#0F172A] placeholder:text-slate-400 focus:border-blue-500 transition-all" defaultValue={editingUser?.name} required />
                      </div>
                      <div className="space-y-2">
                          <label className="block text-[10px] font-black text-[#0F172A] uppercase tracking-widest px-1">Email Corporativo</label>
                          <input name="email" type="email" autoComplete="off" className="w-full bg-[#F8FAFC] border-2 border-slate-200 rounded-2xl px-5 py-4 outline-none font-bold text-sm text-[#0F172A] placeholder:text-slate-400 focus:border-blue-500 transition-all" defaultValue={editingUser?.email} required />
                      </div>
                      <div className="space-y-2">
                          <label className="block text-[10px] font-black text-[#0F172A] uppercase tracking-widest px-1">Credencial de Acceso</label>
                          <div className="relative">
                              <input 
                                  name="password" 
                                  type={showPassword ? "text" : "password"} 
                                  autoComplete="new-password"
                                  className="w-full bg-[#F8FAFC] border-2 border-slate-200 rounded-2xl pl-5 pr-14 py-4 outline-none font-bold text-sm text-[#0F172A] placeholder:text-slate-400 focus:border-blue-500 transition-all italic" 
                                  defaultValue={editingUser?.password} 
                                  placeholder={editingUser ? "Mantener actual" : "Asignar provisoria"} 
                                  required={!editingUser}
                              />
                              <button 
                                  type="button"
                                  onClick={() => setShowPassword(!showPassword)}
                                  className="absolute right-4 top-1/2 -translate-y-1/2 p-2.5 text-[#0F172A] hover:text-blue-600 transition-colors cursor-pointer"
                              >
                                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                              </button>
                          </div>
                      </div>
                      <div className="space-y-2">
                          <label className="block text-[10px] font-black text-[#0F172A] uppercase tracking-widest px-1">Responsabilidad / Rol</label>
                          <select 
                              name="role" 
                              disabled={(editingUser?.email || '').toLowerCase().trim() === 'administracion@estudiocoach.com'}
                              className="w-full bg-[#F8FAFC] border-2 border-slate-200 rounded-2xl px-5 py-4 outline-none font-black text-xs text-[#0F172A] uppercase tracking-widest focus:border-blue-500 cursor-pointer disabled:opacity-60" 
                              value={modalUserRole}
                              onChange={(e) => {
                                  const newRole = resolveValidRoleId(e.target.value);
                                  setModalUserRole(newRole);
                                  if (newRole !== 'admin') setPendingAdminConfirm(false);
                                  if (isUsingDefaults) {
                                      const defaults = rolePermissions[newRole] || customRoles.find(cr => cr.id === newRole)?.permissions || [];
                                      setUserModalModules(defaults);
                                  }
                              }}
                          >
                            {!roles.some(r => r.id === modalUserRole) && (
                              <option value={modalUserRole} className="bg-white text-[#0F172A]">{modalUserRole}</option>
                            )}
                            {roles.map(r => <option key={r.id} value={r.id} className="bg-white text-[#0F172A]">{r.label}</option>)}
                          </select>
                          {modalUserRole === 'admin' && (!editingUser || editingUser.role !== 'admin') && (
                            <label className="mt-2 flex items-start gap-2.5 p-3 rounded-xl bg-red-50 border border-red-200 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={pendingAdminConfirm}
                                onChange={(e) => setPendingAdminConfirm(e.target.checked)}
                                className="mt-0.5 rounded border-red-300 text-red-600 focus:ring-red-500"
                              />
                              <span className="text-[11px] font-bold text-red-700 leading-snug">
                                Confirmar que deseas otorgar permisos totales de <strong>Administrador</strong> a este usuario.
                              </span>
                            </label>
                          )}
                      </div>
                      <div className="space-y-3">
                          <label className="block text-[10px] font-black text-[#0F172A] uppercase tracking-widest px-1">Imagen de Perfil</label>
                          <div className="flex items-center gap-6">
                              <div className="w-24 h-24 rounded-[28px] bg-slate-50 border-2 border-dashed border-slate-200 flex items-center justify-center overflow-hidden relative group/avt shadow-sm">
                                  {isUploading ? (
                                    <Loader2 size={32} className="text-blue-600 animate-spin" />
                                  ) : (tempAvatar || editingUser?.avatar) ? (
                                      <img src={tempAvatar || editingUser?.avatar} className="w-full h-full object-cover" />
                                  ) : (
                                      <Camera size={32} strokeWidth={1} className="text-slate-400" />
                                  )}
                                  <label className="absolute inset-0 bg-blue-600/10 opacity-0 group-hover/avt:opacity-100 transition-all flex items-center justify-center cursor-pointer">
                                      <Plus size={24} className="text-blue-600" />
                                      <input type="file" className="hidden" accept="image/*" onChange={async (e) => {
                                          const file = e.target.files?.[0];
                                          if (file) {
                                              try {
                                                setIsUploading(true);
                                                const url = await uploadFile(file, `users/temp/${Date.now()}`);
                                                setTempAvatar(url);
                                              } catch (err) {
                                                console.error("Error al subir imagen:", err);
                                                toast.error("Error al subir avatar. Verifique la conexión o firebase.");
                                              } finally {
                                                setIsUploading(false);
                                              }
                                          }
                                      }} />
                                  </label>
                              </div>
                              <div className="flex-1">
                                <p className="text-[10px] font-bold text-[#0F172A] uppercase tracking-wider leading-relaxed">Retrato profesional recomendado para la identidad de equipo. Ratio 1:1.</p>
                              </div>
                              <input name="avatar" type="hidden" value={tempAvatar || editingUser?.avatar || ''} />
                          </div>
                      </div>
                    </div>

                    <div className="space-y-4 flex flex-col">
                      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                        <div>
                          <label className="block text-[10px] font-black text-[#0F172A] uppercase tracking-widest italic">Módulos Asignados al Usuario</label>
                          <p className="text-[10px] font-bold text-blue-600 uppercase tracking-wider mt-0.5">
                            {availableModules.filter(m => userModalModules.includes(m.id)).length} de {availableModules.length} activos
                          </p>
                        </div>
                        <button 
                          type="button"
                          onClick={() => {
                            const newDefaults = !isUsingDefaults;
                            setIsUsingDefaults(newDefaults);
                            if (newDefaults) {
                                const defaults = rolePermissions[modalUserRole] || customRoles.find(cr => cr.id === modalUserRole)?.permissions || [];
                                setUserModalModules(defaults);
                            }
                          }}
                          className={`text-[9px] font-black uppercase tracking-wider px-3 py-1.5 rounded-lg border transition-all cursor-pointer ${isUsingDefaults ? 'bg-blue-600 text-white border-blue-600' : 'bg-[#0F172A] text-white border-[#0F172A]'}`}
                        >
                          {isUsingDefaults ? 'Siguiendo Rol (Clic p/ Personalizar)' : 'Personalizado (Restaurar Rol)'}
                        </button>
                      </div>
                      
                      <div className="flex-1 max-h-[420px] overflow-y-auto custom-scrollbar border border-slate-200 rounded-2xl divide-y divide-slate-200 bg-white">
                          {availableModules.map(module => {
                              const isSelected = userModalModules.includes(module.id);
                              return (
                                  <div 
                                      key={module.id}
                                      className={`flex items-center justify-between gap-3 px-4 py-2.5 transition-colors ${isSelected ? 'bg-blue-50/40' : 'bg-white hover:bg-slate-50'}`}
                                  >
                                      <span className="text-[11px] font-black uppercase tracking-wide text-[#0F172A]">
                                          {module.label}
                                      </span>
                                      <div className="inline-flex items-center rounded-xl border border-slate-300 bg-slate-100 p-0.5 shrink-0">
                                          <button
                                              type="button"
                                              onClick={() => {
                                                  setIsUsingDefaults(false);
                                                  if (!isSelected) {
                                                      setUserModalModules(prev => [...prev, module.id]);
                                                  }
                                              }}
                                              className={`px-3 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer ${
                                                  isSelected
                                                      ? 'bg-emerald-600 text-white shadow-xs'
                                                      : 'bg-transparent text-[#0F172A] hover:bg-white'
                                              }`}
                                          >
                                              Sí
                                          </button>
                                          <button
                                              type="button"
                                              onClick={() => {
                                                  setIsUsingDefaults(false);
                                                  if (isSelected) {
                                                      setUserModalModules(prev => prev.filter(m => m !== module.id));
                                                  }
                                              }}
                                              className={`px-3 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer ${
                                                  !isSelected
                                                      ? 'bg-[#0F172A] text-white shadow-xs'
                                                      : 'bg-transparent text-[#0F172A] hover:bg-white'
                                              }`}
                                          >
                                              No
                                          </button>
                                      </div>
                                  </div>
                              );
                          })}
                      </div>
                      <div className="pt-2">
                           <button 
                             type="submit" 
                             disabled={isSaving}
                             className="w-full py-4 bg-[#0F172A] text-white rounded-[20px] font-black uppercase tracking-widest text-xs shadow-xl shadow-slate-200 hover:bg-blue-600 transition-all active:scale-95 flex items-center justify-center gap-3 disabled:opacity-50 cursor-pointer"
                           >
                               {isSaving && <Loader2 size={16} className="animate-spin text-white" />}
                               {editingUser ? 'Actualizar Credencial de Miembro' : 'Vincular Invitado al Equipo'}
                           </button>
                       </div>
                    </div>
                  </div>
               </form>
            </motion.div>
          </div>
        )}

        {/* ASSIGNMENT MODAL */}
        {assigningToClientId && (
            <div className="fixed inset-0 z-[140] flex items-center justify-center p-0 md:p-6 bg-[#0F172A]/90 backdrop-blur-xl" onClick={() => setAssigningToClientId(null)}>
                <motion.div 
                    initial={{ y: "100%", opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    exit={{ y: "100%", opacity: 0 }}
                    transition={{ type: "spring", damping: 25, stiffness: 200 }}
                    className="bg-white md:rounded-[48px] shadow-2xl w-full h-full md:h-auto md:max-h-[90vh] md:max-w-md p-6 md:p-10 flex flex-col"
                    onClick={e => e.stopPropagation()}
                >
                    <div className="flex items-center justify-between mb-8 sticky top-0 bg-white z-10 pb-4 border-b md:border-none">
                      <div>
                        <h3 className="text-2xl font-black text-[#0F172A] uppercase italic tracking-tighter flex items-center gap-3">
                            <Users size={28} className="text-blue-600" />
                            Escuadra Asignada
                        </h3>
                        <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mt-1">Configuración de Personal</p>
                      </div>
                      <button onClick={() => setAssigningToClientId(null)} className="p-4 bg-slate-100 text-[#0F172A] rounded-full">
                        <X size={24} />
                      </button>
                    </div>

                    <div className="space-y-3 flex-1 overflow-y-auto pr-2 custom-scrollbar pb-6">
                        {(Array.from(new Map(users.map(u => [u.id, u])).values()) as User[]).map(user => {
                            const client = clients.find(c => c.id === assigningToClientId);
                            const isAssigned = client?.assignedUsers?.includes(user.id);
                            return (
                                <button 
                                    key={user.id}
                                    onClick={() => toggleUserAssignment(assigningToClientId, user.id)}
                                    className={`w-full flex items-center justify-between p-5 rounded-[24px] border-2 transition-all ${isAssigned ? 'bg-blue-50 border-blue-600 shadow-xl shadow-blue-50' : 'bg-slate-50 border-transparent hover:border-slate-100'}`}
                                >
                                    <div className="flex items-center gap-4 text-left">
                                        <div className="w-12 h-12 rounded-2xl overflow-hidden bg-white shadow-md border border-white">
                                            {user.avatar ? <img src={user.avatar} className="w-full h-full object-cover" /> : <div className="w-full h-full flex items-center justify-center text-xs font-black bg-slate-100 uppercase">{user.name[0]}</div>}
                                        </div>
                                        <div>
                                            <p className="text-sm font-black text-[#0F172A] uppercase leading-none mb-1.5 italic transition-colors group-hover:text-blue-600">{user.name}</p>
                                            <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest">{user.role}</p>
                                        </div>
                                    </div>
                                    <div className={`w-8 h-8 rounded-xl border-2 flex items-center justify-center transition-all ${isAssigned ? 'bg-blue-600 border-blue-600 text-white shadow-lg shadow-blue-200' : 'border-slate-300'}`}>
                                        {isAssigned && <CheckCircle2 size={16} />}
                                    </div>
                                </button>
                            );
                        })}
                    </div>
                    <button 
                        onClick={() => setAssigningToClientId(null)}
                        className="w-full mt-auto py-5 bg-[#0F172A] text-white rounded-[24px] font-black uppercase tracking-widest text-[10px] hover:bg-blue-600 transition-all shadow-xl shadow-slate-200 active:scale-95"
                    >
                        Confirmar Equipo
                    </button>
                </motion.div>
            </div>
        )}
      </AnimatePresence>
    </motion.div>
  );
};
