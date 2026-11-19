import React, { useState, useEffect, useMemo } from 'react';
import { motion } from 'motion/react';
import { 
  Image as ImageIcon, 
  Link as LinkIcon, 
  Play, 
  User, 
  Layout, 
  Save, 
  Eye, 
  Plus, 
  Trash2,
  Video,
  Type,
  ExternalLink,
  MessageSquare,
  X,
  ChevronDown,
  ChevronUp,
  Target,
  Copy,
  Check,
  Loader2
} from 'lucide-react';
import { AgentLandingPage, Client, ShowcaseProperty, PropertyFormField, LandingLead, Quarter } from '../types';
import PublicLandingView from './PublicLandingView';
import LeadsModule from './LeadsModule';
import { db } from '../services/firebase';
import { getDocsSmart, invalidateFsCache, FS_TTL_OPERATIONAL } from '../services/firestoreCache';
import { collection, query, where, setDoc, doc, getDocs } from 'firebase/firestore';
import { toast } from 'sonner';
import { uploadFile } from '../lib/storage';
import { AGENT_LANDING_DEFAULT_CONFIG } from '../constants/landingDefaults';

interface LandingModuleProps {
  clients: Client[];
  activeClientId?: string | null;
  leads?: LandingLead[];
  activeQuarter?: Quarter;
  onPassToCRM?: (lead: LandingLead) => void;
  onUpdateLeadStatus?: (leadId: string, status: LandingLead['status']) => void;
  onDeleteLead?: (leadId: string) => void;
}

const sanitizeSlug = (raw: string): string => {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');
};

const createDefaultLandingConfig = (client?: Client | null, clientId?: string): Partial<AgentLandingPage> => {
  const defaultSlug = client?.name ? sanitizeSlug(client.name) : (clientId ? `agente-${clientId.split('-')[0]}` : 'agente-demo');
  return {
    clientId: clientId || '',
    slug: defaultSlug || 'agente-demo',
    hero: {
      title: AGENT_LANDING_DEFAULT_CONFIG.hero.title,
      subtitle: AGENT_LANDING_DEFAULT_CONFIG.hero.subtitle,
      buttonText: AGENT_LANDING_DEFAULT_CONFIG.hero.buttonText,
      formTitle: 'Solicita Información',
      backgroundImageUrl: '',
      formFields: []
    },
    featuredLinks: AGENT_LANDING_DEFAULT_CONFIG.featuredLinks.map(l => ({ ...l })) as any,
    propertyCatalog: {
      ...AGENT_LANDING_DEFAULT_CONFIG.propertyCatalog,
      properties: AGENT_LANDING_DEFAULT_CONFIG.propertyCatalog.properties.map(p => ({ ...p }))
    },
    ctaBar: { ...AGENT_LANDING_DEFAULT_CONFIG.ctaBar },
    agentProfile: {
      ...AGENT_LANDING_DEFAULT_CONFIG.agentProfile,
      socialLinks: AGENT_LANDING_DEFAULT_CONFIG.agentProfile.socialLinks.map(s => ({ ...s })) as any
    },
    promotionalVideo: { ...AGENT_LANDING_DEFAULT_CONFIG.promotionalVideo },
    footer: { ...AGENT_LANDING_DEFAULT_CONFIG.footer }
  };
};

export default function LandingModule({
  clients,
  activeClientId,
  leads = [],
  activeQuarter = 'Q1',
  onPassToCRM,
  onUpdateLeadStatus,
  onDeleteLead
}: LandingModuleProps) {
  const [selectedClientId, setSelectedClientId] = useState<string>(
    activeClientId && activeClientId !== 'all' ? activeClientId : clients[0]?.id || ''
  );

  useEffect(() => {
    if (activeClientId && activeClientId !== 'all' && activeClientId !== selectedClientId) {
      setSelectedClientId(activeClientId);
    } else if ((!selectedClientId || activeClientId === 'all') && clients.length > 0 && !clients.some(c => c.id === selectedClientId)) {
      setSelectedClientId(clients[0].id);
    }
  }, [activeClientId, clients, selectedClientId]);

  const [viewMode, setViewMode] = useState<'editor' | 'preview' | 'leads'>('editor');
  const [activeSection, setActiveSection] = useState<'hero' | 'titles' | 'links' | 'catalog' | 'profile' | 'video' | 'footer'>('hero');
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [uploadingBg, setUploadingBg] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [uploadingLinks, setUploadingLinks] = useState<{ [key: string]: boolean }>({});
  const [expandedPropertyIds, setExpandedPropertyIds] = useState<Record<string, boolean>>({});
  const [landingConfig, setLandingConfig] = useState<Partial<AgentLandingPage>>(() =>
    createDefaultLandingConfig(clients[0], clients[0]?.id || '')
  );

  const selectedClient = useMemo(
    () => clients.find(c => c.id === selectedClientId) || null,
    [clients, selectedClientId]
  );

  const clientLeads = useMemo(() => {
    return leads.filter(l => {
      const matchesClient = !selectedClientId || l.clientId === selectedClientId;
      const matchesQuarter = !activeQuarter || !l.quarter || l.quarter.startsWith(activeQuarter);
      return matchesClient && matchesQuarter;
    });
  }, [leads, selectedClientId, activeQuarter]);

  const newLeadsCount = useMemo(
    () => clientLeads.filter(l => l.status === 'nuevo').length,
    [clientLeads]
  );

  useEffect(() => {
    if (!selectedClientId) return;
    let isMounted = true;
    setIsLoading(true);
    const clientObj = clients.find(c => c.id === selectedClientId) || null;
    const baseDefaults = createDefaultLandingConfig(clientObj, selectedClientId);

    const q = query(collection(db, 'landings'), where('clientId', '==', selectedClientId));
    getDocsSmart<AgentLandingPage>(q, `landings_${selectedClientId}`, { ttlMs: FS_TTL_OPERATIONAL })
      .then((docs) => {
        if (!isMounted) return;
        if (docs.length > 0) {
          const data = docs[0];
          const savedSocials = data.agentProfile?.socialLinks || [];
          const normalizedSocials = [
            savedSocials.find(s => s.platform === 'instagram') || { platform: 'instagram' as const, url: '' },
            savedSocials.find(s => s.platform === 'whatsapp') || { platform: 'whatsapp' as const, url: '' },
            ...savedSocials.filter(s => s.platform !== 'instagram' && s.platform !== 'whatsapp')
          ];
          setLandingConfig({
            ...baseDefaults,
            ...data,
            hero: { ...baseDefaults.hero, ...(data.hero || {}) },
            propertyCatalog: { ...baseDefaults.propertyCatalog, ...(data.propertyCatalog || {}) },
            ctaBar: { ...baseDefaults.ctaBar, ...(data.ctaBar || {}) },
            agentProfile: {
              ...baseDefaults.agentProfile,
              ...(data.agentProfile || {}),
              socialLinks: normalizedSocials
            },
            promotionalVideo: { ...baseDefaults.promotionalVideo, ...(data.promotionalVideo || {}) },
            footer: { ...baseDefaults.footer, ...(data.footer || {}) }
          } as AgentLandingPage);
        } else {
          setLandingConfig(baseDefaults);
        }
      })
      .catch((error) => {
        console.warn("Firestore error fetching landings in LandingModule:", error);
        if (isMounted) setLandingConfig(baseDefaults);
      })
      .finally(() => {
        if (isMounted) setIsLoading(false);
      });
    return () => { isMounted = false; };
  }, [selectedClientId]);

  const effectiveSlug = sanitizeSlug(landingConfig.slug || '') || `agente-${(selectedClientId || 'demo').split('-')[0]}`;
  const activeLandingUrl = `${window.location.origin}/landing/${effectiveSlug}`;

  const handleSave = async () => {
    if (!selectedClientId) {
      toast.error('Selecciona un cliente para guardar la Landing Page');
      return;
    }
    setIsSaving(true);
    try {
      const id = landingConfig.id || `landing_${selectedClientId}`;
      const cleanSlug = sanitizeSlug(landingConfig.slug || '') || `agente-${selectedClientId.split('-')[0]}`;

      // Check slug collision against other landing docs
      const slugCheckSnap = await getDocs(query(collection(db, 'landings'), where('slug', '==', cleanSlug)));
      const conflictingDoc = slugCheckSnap.docs.find(d => d.id !== id);
      if (conflictingDoc) {
        toast.error(`La URL "/landing/${cleanSlug}" ya está en uso por otro perfil. Elige otro slug.`);
        setIsSaving(false);
        return;
      }

      const fullConfig = {
        ...landingConfig,
        id,
        clientId: selectedClientId,
        slug: cleanSlug
      };
      await setDoc(doc(db, 'landings', id), fullConfig);
      setLandingConfig(fullConfig);
      invalidateFsCache(`landings_${selectedClientId}`);
      toast.success('Configuración de la Landing Page guardada correctamente');
    } catch (error) {
      console.error('Error al guardar la configuración:', error);
      toast.error('Hubo un error al guardar los cambios');
    } finally {
      setIsSaving(false);
    }
  };

  const updateNestedField = (section: string, field: string, value: any) => {
    setLandingConfig(prev => ({
      ...prev,
      [section]: {
        ...(prev[section as keyof AgentLandingPage] as any),
        [field]: value
      }
    }));
  };

  const handleUpload = async (file: File, path: string, section: string, field: string, setUploading: (v: boolean) => void) => {
    setUploading(true);
    try {
      const url = await uploadFile(file, path);
      updateNestedField(section, field, url);
      toast.success('Imagen subida correctamente');
    } catch (error) {
      console.error('Error uploading:', error);
      toast.error('Error al subir imagen');
    } finally {
      setUploading(false);
    }
  };

  const handleLinkImageUpload = async (file: File, idx: number) => {
    setUploadingLinks(prev => ({ ...prev, [idx]: true }));
    try {
      const url = await uploadFile(file, `landings/${selectedClientId}/links/${idx}`);
      const newLinks = [...(landingConfig.featuredLinks as any)];
      newLinks[idx] = { ...newLinks[idx], imageUrl: url };
      setLandingConfig(prev => ({ ...prev, featuredLinks: newLinks as any }));
      toast.success('Imagen subida correctamente');
    } catch (error) {
      toast.error('Error al subir imagen');
    } finally {
      setUploadingLinks(prev => ({ ...prev, [idx]: false }));
    }
  };

  const handleCopyLandingUrl = () => {
    navigator.clipboard.writeText(activeLandingUrl);
    setCopiedUrl(true);
    toast.success('URL de Landing Page copiada');
    setTimeout(() => setCopiedUrl(false), 2000);
  };

  return (
    <div className="space-y-8 pb-20">
      {/* Header */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-6">
        <div>
          <h2 className="text-4xl font-black text-[#0F172A] uppercase italic tracking-tighter">Editor de Landing Page</h2>
          <p className="text-slate-500 font-medium mt-1">
            Personaliza el perfil "Link in Bio" {selectedClient ? `de ${selectedClient.name}` : 'para clientes y redes sociales'}.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button 
            type="button"
            onClick={() => setViewMode(prev => prev === 'preview' ? 'editor' : 'preview')}
            className={`flex items-center gap-2.5 px-6 py-4 rounded-2xl text-xs font-black uppercase tracking-widest transition-all shadow-lg cursor-pointer ${
              viewMode === 'preview' ? 'bg-rose-500 text-white shadow-rose-200' : 'bg-white text-blue-600 border border-blue-100 shadow-blue-50 hover:bg-blue-50'
            }`}
          >
            {viewMode === 'preview' ? <X size={18} /> : <Eye size={18} />}
            {viewMode === 'preview' ? 'Cerrar Vista Previa' : 'Ver Vista Previa'}
          </button>

          <button 
            type="button"
            onClick={() => setViewMode(prev => prev === 'leads' ? 'editor' : 'leads')}
            className={`flex items-center gap-2.5 px-6 py-4 rounded-2xl text-xs font-black uppercase tracking-widest transition-all shadow-lg cursor-pointer ${
              viewMode === 'leads'
                ? 'bg-blue-600 text-white shadow-blue-200'
                : 'bg-white text-[#0F172A] border border-slate-200 hover:bg-slate-50'
            }`}
          >
            {viewMode === 'leads' ? <X size={18} /> : <Target size={18} />}
            <span>{viewMode === 'leads' ? 'Volver al Editor' : 'Leads Generados'}</span>
            {clientLeads.length > 0 && (
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                viewMode === 'leads'
                  ? 'bg-white/20 text-white'
                  : newLeadsCount > 0
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-100 text-slate-600'
              }`}>
                {clientLeads.length}
              </span>
            )}
          </button>

          {viewMode === 'editor' && (
            <button 
              type="button"
              onClick={handleSave}
              disabled={isSaving || isLoading}
              className="flex items-center gap-3 bg-[#0F172A] text-white px-8 py-4 rounded-2xl text-xs font-black uppercase tracking-widest hover:scale-[1.02] active:scale-[0.98] transition-all shadow-xl shadow-slate-200 disabled:opacity-50 cursor-pointer"
            >
              {isSaving ? <Loader2 size={18} className="animate-spin" /> : <Save size={18} />}
              {isSaving ? 'Guardando...' : 'Guardar Cambios'}
            </button>
          )}
        </div>
      </div>

      {viewMode === 'leads' ? (
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
          <LeadsModule
            clients={clients}
            leads={clientLeads}
            activeQuarter={activeQuarter}
            onPassToCRM={(lead) => onPassToCRM?.(lead)}
            onUpdateLeadStatus={onUpdateLeadStatus}
            onDeleteLead={onDeleteLead}
          />
        </motion.div>
      ) : viewMode === 'preview' ? (
        <motion.div 
          initial={{ opacity: 0, scale: 0.98 }}
          animate={{ opacity: 1, scale: 1 }}
          className="rounded-[48px] overflow-hidden border border-slate-200 shadow-2xl"
        >
          <div className="bg-white border-b border-slate-100 p-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 rounded-full bg-rose-400" />
              <div className="w-3 h-3 rounded-full bg-amber-400" />
              <div className="w-3 h-3 rounded-full bg-emerald-400" />
            </div>
            <div className="bg-slate-50 px-6 py-1.5 rounded-full text-[10px] font-bold text-slate-400 truncate max-w-md">
              {activeLandingUrl}
            </div>
            <div className="w-20" />
          </div>
          <div className="max-h-[80vh] overflow-y-auto custom-scrollbar">
            <PublicLandingView config={{ ...landingConfig, clientId: selectedClientId }} />
          </div>
        </motion.div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-3 space-y-2">
          {[
            { id: 'hero', label: 'Hero y Perfil', icon: <Layout size={18} /> },
            { id: 'titles', label: 'Títulos y Textos', icon: <Type size={18} /> },
            { id: 'links', label: 'Links Destacados', icon: <LinkIcon size={18} /> },
            { id: 'catalog', label: 'Cine Inmobiliario', icon: <Video size={18} /> },
            { id: 'profile', label: 'Formulario de Contacto', icon: <User size={18} /> },
            { id: 'video', label: 'Video Promocional', icon: <Play size={18} /> },
            { id: 'footer', label: 'Footer y Legal', icon: <Type size={18} /> },
          ].map(section => (
            <button
              key={section.id}
              type="button"
              onClick={() => setActiveSection(section.id as any)}
              className={`w-full flex items-center gap-4 px-6 py-4 rounded-2xl text-sm font-bold transition-all cursor-pointer ${
                activeSection === section.id 
                ? 'bg-blue-600 text-white shadow-lg shadow-blue-200 translate-x-2' 
                : 'bg-white text-slate-400 hover:bg-slate-50'
              }`}
            >
              {section.icon}
              {section.label}
            </button>
          ))}

          <div className="mt-8 p-6 bg-emerald-50 rounded-[32px] border border-emerald-100 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-[10px] font-black text-emerald-600 uppercase tracking-widest">Página Activa</h4>
              <button
                type="button"
                onClick={handleCopyLandingUrl}
                className="inline-flex items-center gap-1 text-[10px] font-black text-emerald-700 hover:text-emerald-900 bg-emerald-100/80 px-2.5 py-1 rounded-lg transition-colors cursor-pointer"
              >
                {copiedUrl ? <Check size={12} /> : <Copy size={12} />}
                {copiedUrl ? 'Copiada' : 'Copiar'}
              </button>
            </div>
            <a 
              href={`/landing/${effectiveSlug}`}
              target="_blank"
              rel="noreferrer"
              className="flex items-center justify-between gap-2 overflow-hidden group hover:bg-emerald-100/50 p-2 -m-2 rounded-xl transition-all"
            >
              <span className="text-[11px] font-bold text-emerald-900 truncate italic">
                {activeLandingUrl}
              </span>
              <ExternalLink size={14} className="text-emerald-500 shrink-0 group-hover:scale-110 transition-transform" />
            </a>
          </div>
        </div>

        {/* Editor Area */}
        <div className="lg:col-span-9">
          <div className="bg-white rounded-[48px] border border-slate-100 shadow-sm p-10 min-h-[600px] relative">
            {isLoading && (
              <div className="absolute inset-0 bg-white/80 backdrop-blur-xs z-20 rounded-[48px] flex items-center justify-center">
                <div className="flex items-center gap-3 text-slate-500 font-bold text-sm">
                  <Loader2 size={20} className="animate-spin text-blue-600" />
                  Cargando configuración...
                </div>
              </div>
            )}
            {activeSection === 'hero' && (
              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-8">
                <div className="space-y-6">
                  <div className="space-y-2">
                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Slug / URL Personalizada</label>
                    <div className="flex items-center bg-slate-50 border border-transparent rounded-2xl px-6 py-4 focus-within:bg-white focus-within:border-blue-500 transition-all">
                      <span className="text-xs font-bold text-slate-400 whitespace-nowrap">/landing/</span>
                        <input 
                        type="text" 
                        value={landingConfig.slug || ''}
                        onChange={(e) => setLandingConfig(prev => ({ ...prev, slug: e.target.value.toLowerCase().replace(/[^a-z0-9\s-]/g, '').replace(/\s+/g, '-') }))}
                        className="w-full bg-transparent border-none text-sm font-bold text-[#0F172A] outline-none ml-1"
                        placeholder="agente-demo"
                      />
                    </div>
                  </div>
                </div>

                {/* Profile Information */}
                <div className="pt-8 border-t border-slate-100 space-y-8">
                  <div className="flex items-center justify-between">
                    <h4 className="text-[11px] font-black text-[#0F172A] uppercase tracking-widest italic">Contenido Principal (Hero)</h4>
                    <span className="text-[9px] font-bold text-blue-500 bg-blue-50 px-3 py-1 rounded-full uppercase">Perfil del Agente</span>
                  </div>
                  
                  <div className="flex flex-col md:flex-row items-start gap-10">
                    <div className="w-48 h-64 bg-slate-100 rounded-[3rem] flex items-center justify-center text-slate-300 shrink-0 border-4 border-white shadow-2xl overflow-hidden relative group/photo">
                      {landingConfig.agentProfile?.photoUrl ? (
                        <img src={landingConfig.agentProfile?.photoUrl} alt="Agent" className="w-full h-full object-cover" />
                      ) : (
                        <User size={64} />
                      )}
                      <label className={`absolute inset-0 bg-black/60 transition-opacity flex items-center justify-center cursor-pointer ${uploadingPhoto ? 'opacity-100' : 'opacity-0 group-hover/photo:opacity-100'}`}>
                        <input 
                          type="file" 
                          className="hidden" 
                          accept="image/*"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) handleUpload(file, `landings/${selectedClientId}/profile`, 'agentProfile', 'photoUrl', setUploadingPhoto);
                          }}
                        />
                        <div className="text-center">
                          {uploadingPhoto ? (
                            <Loader2 className="text-white mx-auto mb-1 animate-spin" size={24} />
                          ) : (
                            <Plus className="text-white mx-auto mb-1" size={24} />
                          )}
                          <span className="text-[8px] font-black text-white uppercase tracking-tighter">
                            {uploadingPhoto ? 'Subiendo...' : 'Cambiar Foto'}
                          </span>
                        </div>
                      </label>
                    </div>
                    
                    <div className="flex-1 w-full space-y-6">
                       <div className="space-y-2">
                         <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest italic pl-1">Título de Presentación (Ej: "Conoce sobre mí")</label>
                         <input 
                           type="text" 
                           className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-6 py-4 text-lg focus:bg-white focus:border-blue-500 transition-all font-black uppercase italic tracking-tight"
                           placeholder="Conoce sobre mí"
                           value={landingConfig.agentProfile?.title || ''}
                           onChange={(e) => updateNestedField('agentProfile', 'title', e.target.value)}
                         />
                       </div>
                       <div className="space-y-2">
                         <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest italic pl-1">Biografía / Mensaje Principal</label>
                         <textarea 
                            rows={4} 
                            value={landingConfig.agentProfile?.bio}
                            onChange={(e) => updateNestedField('agentProfile', 'bio', e.target.value)}
                            placeholder="Escribe aquí tu mensaje principal para el hero..."
                            className="w-full bg-slate-50 border-transparent rounded-[32px] px-8 py-6 text-sm font-medium text-[#0F172A] focus:bg-white focus:border-blue-500 outline-none resize-none shadow-inner"
                         />
                       </div>
                    </div>
                  </div>

                  <div className="space-y-4">
                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest italic ml-2">Links de Contacto en Cabecera</label>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {landingConfig.agentProfile?.socialLinks.map((social, idx) => (
                        <div key={idx} className="flex items-center gap-4 bg-slate-50 p-5 rounded-3xl border border-slate-100 hover:border-blue-100 transition-colors">
                          <div className={`w-10 h-10 rounded-xl flex items-center justify-center text-white ${
                            social.platform === 'instagram' ? 'bg-gradient-to-tr from-amber-400 via-rose-500 to-purple-600' : 'bg-emerald-500'
                          }`}>
                            {social.platform === 'instagram' ? <MessageSquare size={18} /> : <MessageSquare size={18} />}
                          </div>
                          <div className="flex-1">
                            <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest">{social.platform}</span>
                            <input 
                              type="text" 
                              value={social.url}
                              onChange={(e) => {
                                const newSocials = [...(landingConfig.agentProfile?.socialLinks || [])];
                                newSocials[idx].url = e.target.value;
                                updateNestedField('agentProfile', 'socialLinks', newSocials);
                              }}
                              placeholder={`URL de ${social.platform}`}
                              className="w-full bg-transparent border-none text-xs font-bold outline-none text-slate-900"
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="p-8 bg-slate-900 rounded-[32px] border border-blue-50/50 text-center relative overflow-hidden group">
                  {landingConfig.hero?.backgroundImageUrl || (landingConfig.hero as any)?.bgImage || (landingConfig.hero as any)?.backgroundImage || (landingConfig.hero as any)?.image ? (
                    <div className="absolute inset-0 w-full h-full">
                      <img src={landingConfig.hero?.backgroundImageUrl || (landingConfig.hero as any)?.bgImage || (landingConfig.hero as any)?.backgroundImage || (landingConfig.hero as any)?.image} className="w-full h-full object-cover opacity-50" alt="Fondo" />
                    </div>
                  ) : null}
                  <div className="relative z-10 space-y-4">
                    <div>
                      <ImageIcon size={32} className="mx-auto text-blue-200 mb-2 drop-shadow-md" />
                      <p className="text-xs font-bold text-white uppercase tracking-widest drop-shadow-md">Fondo de Cabecera</p>
                    </div>

                    <div className="flex flex-col items-center gap-3">
                      <input 
                        type="url" 
                        placeholder="Pegar URL de imagen aquí..."
                        value={landingConfig.hero?.backgroundImageUrl || (landingConfig.hero as any)?.bgImage || (landingConfig.hero as any)?.backgroundImage || (landingConfig.hero as any)?.image || ''}
                        onChange={(e) => updateNestedField('hero', 'backgroundImageUrl', e.target.value)}
                        className="w-full max-w-sm mx-auto block bg-white/10 border border-white/20 rounded-xl px-4 py-2 text-sm text-white placeholder:text-white/50 focus:bg-white/20 focus:border-white/40 transition-all text-center"
                      />
                      
                      <div className="flex items-center gap-2">
                        <div className="h-px w-8 bg-white/20" />
                        <span className="text-[10px] font-black text-white/30 uppercase tracking-widest">O TAMBIÉN</span>
                        <div className="h-px w-8 bg-white/20" />
                      </div>

                      <label className="cursor-pointer bg-white text-blue-600 px-6 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-blue-50 transition-colors">
                        {uploadingBg ? 'Subiendo...' : 'Cargar desde mi PC'}
                        <input 
                          type="file" 
                          className="hidden" 
                          accept="image/*"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) handleUpload(file, `landings/${selectedClientId}/hero_bg`, 'hero', 'backgroundImageUrl', setUploadingBg);
                          }}
                        />
                      </label>
                    </div>
                  </div>
                </div>
              </motion.div>
            )}

            {activeSection === 'titles' && (
              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-8">
                <div className="grid grid-cols-1 gap-6">
                  <div className="space-y-2">
                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Título: Cine Inmobiliario</label>
                    <input 
                      type="text" 
                      value={landingConfig.propertyCatalog?.title}
                      onChange={(e) => updateNestedField('propertyCatalog', 'title', e.target.value)}
                      className="w-full bg-slate-50 border border-transparent rounded-2xl px-6 py-4 text-sm font-bold text-[#0F172A] focus:bg-white focus:border-blue-500 transition-all"
                    />
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Título: Llamado a la Acción (CTA Central)</label>
                      <input 
                        type="text" 
                        value={landingConfig.ctaBar?.title}
                        onChange={(e) => updateNestedField('ctaBar', 'title', e.target.value)}
                        className="w-full bg-slate-50 border border-transparent rounded-2xl px-6 py-4 text-sm font-bold text-[#0F172A] focus:bg-white focus:border-blue-500 transition-all"
                      />
                    </div>
                    <div className="space-y-2">
                      <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Texto Botón CTA</label>
                      <input 
                        type="text" 
                        value={landingConfig.ctaBar?.buttonText}
                        onChange={(e) => updateNestedField('ctaBar', 'buttonText', e.target.value)}
                        className="w-full bg-slate-50 border border-transparent rounded-2xl px-6 py-4 text-sm font-bold text-[#0F172A] focus:bg-white focus:border-blue-500 transition-all"
                      />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">URL Destino Botón CTA</label>
                    <input 
                      type="text" 
                      value={landingConfig.ctaBar?.linkUrl}
                      onChange={(e) => updateNestedField('ctaBar', 'linkUrl', e.target.value)}
                      className="w-full bg-slate-50 border border-transparent rounded-2xl px-6 py-4 text-sm font-bold text-[#0F172A] focus:bg-white focus:border-blue-500 transition-all"
                      placeholder="https://..."
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Título: Acerca del Agente (Perfil)</label>
                    <input 
                      type="text" 
                      value={landingConfig.agentProfile?.title}
                      onChange={(e) => updateNestedField('agentProfile', 'title', e.target.value)}
                      className="w-full bg-slate-50 border border-transparent rounded-2xl px-6 py-4 text-sm font-bold text-[#0F172A] focus:bg-white focus:border-blue-500 transition-all"
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Título: Video Promocional</label>
                    <input 
                      type="text" 
                      value={landingConfig.promotionalVideo?.title}
                      onChange={(e) => updateNestedField('promotionalVideo', 'title', e.target.value)}
                      className="w-full bg-slate-50 border border-transparent rounded-2xl px-6 py-4 text-sm font-bold text-[#0F172A] focus:bg-white focus:border-blue-500 transition-all"
                    />
                  </div>
                </div>
              </motion.div>
            )}

            {activeSection === 'links' && (
              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
                {landingConfig.featuredLinks?.map((link, idx) => (
                  <div key={link.id} className="p-6 bg-slate-50 rounded-[32px] border border-slate-100 flex flex-col md:flex-row items-center gap-6">
                    <div className="flex items-center gap-4 w-full md:w-auto">
                      <div className="w-20 h-20 bg-white rounded-2xl flex items-center justify-center text-slate-300 shrink-0 border border-slate-100 overflow-hidden relative group/img">
                        {link.imageUrl || (link as any).image ? (
                          <img src={link.imageUrl || (link as any).image} alt={link.title} className="w-full h-full object-cover" />
                        ) : (
                          <ImageIcon size={24} />
                        )}
                        <label className={`absolute inset-0 bg-black/60 transition-opacity flex items-center justify-center cursor-pointer ${uploadingLinks[idx] ? 'opacity-100' : 'opacity-0 group-hover/img:opacity-100'}`}>
                          <input 
                            type="file" 
                            className="hidden" 
                            accept="image/*"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) handleLinkImageUpload(file, idx);
                            }}
                          />
                          {uploadingLinks[idx] ? <Loader2 className="text-white animate-spin" size={20} /> : <Plus className="text-white" size={20} />}
                        </label>
                      </div>
                      <div className="flex-1 space-y-2">
                        <input 
                          type="url"
                          placeholder="URL de la imagen"
                          value={link.imageUrl || (link as any).image || ''}
                          onChange={(e) => {
                            const newLinks = [...(landingConfig.featuredLinks as any)];
                            newLinks[idx] = { ...newLinks[idx], imageUrl: e.target.value };
                            setLandingConfig({ ...landingConfig, featuredLinks: newLinks as any });
                          }}
                          className="w-full bg-white border border-slate-200 rounded-xl px-4 py-3 text-sm focus:border-blue-500 transition-all font-medium"
                        />
                        <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest pl-2">O sube una arriba</p>
                      </div>
                    </div>
                    <div className="flex-1 grid grid-cols-1 md:grid-cols-2 gap-4 w-full">
                      <input 
                        type="text" 
                        placeholder="Título" 
                        value={link.title || ''}
                        onChange={(e) => {
                          const newLinks = [...(landingConfig.featuredLinks as any)];
                          newLinks[idx] = { ...newLinks[idx], title: e.target.value };
                          setLandingConfig({ ...landingConfig, featuredLinks: newLinks as any });
                        }}
                        className="bg-white border-transparent rounded-xl px-4 py-3 text-sm font-bold text-[#0F172A] focus:border-blue-500 focus:outline-none" 
                      />
                      <input 
                        type="text" 
                        placeholder="Link URL (ej. https://...)" 
                        value={link.linkUrl || ''}
                        onChange={(e) => {
                          const newLinks = [...(landingConfig.featuredLinks as any)];
                          newLinks[idx] = { ...newLinks[idx], linkUrl: e.target.value };
                          setLandingConfig({ ...landingConfig, featuredLinks: newLinks as any });
                        }}
                        className="bg-white border-transparent rounded-xl px-4 py-3 text-sm font-bold text-[#0F172A] focus:border-blue-500 focus:outline-none" 
                      />
                      <input 
                        type="text" 
                        placeholder="Subtítulo" 
                        value={link.subtitle || ''}
                        onChange={(e) => {
                          const newLinks = [...(landingConfig.featuredLinks as any)];
                          newLinks[idx] = { ...newLinks[idx], subtitle: e.target.value };
                          setLandingConfig({ ...landingConfig, featuredLinks: newLinks as any });
                        }}
                        className="col-span-2 bg-white border-transparent rounded-xl px-4 py-3 text-[11px] font-medium text-slate-500 focus:border-blue-500 focus:outline-none" 
                      />
                    </div>
                  </div>
                ))}
              </motion.div>
            )}

            {activeSection === 'catalog' && (
              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-12">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 bg-blue-50 rounded-2xl flex items-center justify-center text-blue-600">
                      <Video size={24} />
                    </div>
                    <div>
                      <h3 className="text-lg font-black text-[#0F172A] italic uppercase tracking-tighter leading-none">CINE INMOBILIARIO (SHOWCASE)</h3>
                      <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-1">Gestión de Propiedades en Exclusiva</p>
                    </div>
                  </div>
                  <button 
                    type="button"
                    onClick={() => {
                      const newId = 'prop_' + Date.now() + '_' + Math.random().toString(36).substr(2, 6);
                      const currentProps = [...(landingConfig.propertyCatalog?.properties || [])];
                      const newProperty: ShowcaseProperty = { 
                        id: newId, 
                        name: 'NUEVA PROPIEDAD', 
                        location: '', 
                        description: '', 
                        mainVideoUrl: '', 
                        horizontalVideoUrl: '', 
                        thumbnail: '', 
                        photos: Array(10).fill(''), 
                        reels: Array(10).fill(''), 
                        specs: { area: '', rooms: '', bathrooms: '', extra: '' },
                        directorComment: '', 
                        producerTestimony: '', 
                        producerName: 'ESTUDIO COACH TEAM', 
                        year: new Date().getFullYear().toString()
                      };
                      currentProps.push(newProperty);
                      updateNestedField('propertyCatalog', 'properties', currentProps);
                      setExpandedPropertyIds(prev => ({ ...prev, [newId]: true }));
                      toast.success('Nueva pieza añadida');
                    }}
                    className="flex items-center gap-3 bg-[#0F172A] text-white px-8 py-4 rounded-2xl text-[10px] font-black uppercase tracking-widest shadow-xl hover:bg-blue-600 transition-all hover:scale-105 cursor-pointer"
                  >
                    <Plus size={16} /> Añadir Nueva Pieza
                  </button>
                </div>

                <div className="space-y-6">
                  {(landingConfig.propertyCatalog?.properties || []).map((property, idx) => {
                    const propKey = property.id || `prop_${idx}`;
                    const isExpanded = expandedPropertyIds[propKey] ?? false;

                    return (
                      <div 
                        key={propKey} 
                        className="bg-white rounded-[32px] md:rounded-[40px] border border-slate-200/80 shadow-md hover:shadow-xl p-6 md:p-8 transition-all relative overflow-hidden group"
                      >
                        <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-blue-600 to-indigo-600 opacity-0 group-hover:opacity-100 transition-opacity" />
                        
                        {/* Collapsible Card Header */}
                        <div 
                          onClick={() => setExpandedPropertyIds(prev => ({ ...prev, [propKey]: !isExpanded }))}
                          className="flex flex-col md:flex-row md:items-center justify-between gap-4 cursor-pointer"
                        >
                          <div className="flex items-center gap-4 min-w-0">
                            <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center font-black text-sm shrink-0">
                              #{idx + 1}
                            </div>
                            <div className="min-w-0">
                              <h4 className="text-lg md:text-xl font-black text-[#0F172A] uppercase italic tracking-tighter truncate">
                                {property.name || 'Nueva Pieza Sin Nombre'}
                              </h4>
                              <div className="flex items-center gap-2 mt-0.5">
                                <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest italic">
                                  {property.location || 'Exclusiva'}
                                </span>
                                {property.id && (
                                  <span className="text-[9px] font-bold text-blue-600 bg-blue-50 px-2 py-0.5 rounded-full">
                                    ID: {property.id}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-3 shrink-0 self-end md:self-auto">
                            <button 
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                const url = `${window.location.origin}/landing/${effectiveSlug}?property=${property.id || idx}`;
                                navigator.clipboard.writeText(url);
                                toast.success('¡URL única copiada al portapapeles!');
                              }}
                              className="px-4 py-2.5 bg-blue-50 text-blue-600 hover:bg-blue-100 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all flex items-center gap-2 shadow-sm cursor-pointer"
                              title="Copiar URL Única"
                            >
                              <LinkIcon size={14} /> Copiar URL Única
                            </button>

                            <button 
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                const currentProps = [...(landingConfig.propertyCatalog?.properties || [])];
                                currentProps.splice(idx, 1);
                                updateNestedField('propertyCatalog', 'properties', currentProps);
                                toast.success('Pieza eliminada');
                              }}
                              className="p-2.5 text-slate-300 hover:text-rose-500 hover:bg-rose-50 rounded-xl transition-all cursor-pointer"
                              title="Eliminar Pieza"
                            >
                              <X size={18} />
                            </button>

                            <div className="p-2.5 bg-slate-100 text-slate-600 rounded-xl group-hover:bg-blue-600 group-hover:text-white transition-all">
                              {isExpanded ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                            </div>
                          </div>
                        </div>

                        {/* Collapsible Body */}
                        {isExpanded && (
                          <div className="mt-8 pt-8 border-t border-slate-100 space-y-10 cursor-default" onClick={(e) => e.stopPropagation()}>
                            <div className="flex flex-col md:flex-row items-center justify-between gap-4 p-6 bg-blue-50/50 rounded-[28px] border border-blue-100">
                               <div className="min-w-0 flex-1">
                                  <span className="text-[9px] font-black text-blue-600 uppercase tracking-widest block mb-1 italic">URL Única de esta Propiedad</span>
                                  <p className="text-xs font-mono text-slate-700 truncate">
                                    {`${window.location.origin}/landing/${effectiveSlug}?property=${property.id || idx}`}
                                  </p>
                               </div>
                               <button 
                                 type="button"
                                 onClick={() => {
                                   const url = `${window.location.origin}/landing/${effectiveSlug}?property=${property.id || idx}`;
                                   navigator.clipboard.writeText(url);
                                   toast.success('¡URL única copiada al portapapeles!');
                                 }}
                                 className="px-6 py-3 bg-blue-600 text-white rounded-2xl text-[10px] font-black uppercase tracking-wider hover:bg-blue-700 transition-all shrink-0 shadow-lg shadow-blue-200 cursor-pointer"
                               >
                                 Copiar URL Única
                               </button>
                            </div>

                            <div className="space-y-12">
                               {/* Row 1: Name & Location */}
                               <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                                  <div className="space-y-2">
                                     <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest pl-4 italic">Nombre Comercial</label>
                                     <input 
                                       value={property.name}
                                       placeholder="LAS YUNGAS"
                                       onChange={(e) => {
                                         const newProps = [...(landingConfig.propertyCatalog?.properties || [])];
                                         newProps[idx].name = e.target.value;
                                         updateNestedField('propertyCatalog', 'properties', newProps);
                                       }}
                                       className="w-full bg-slate-50/50 border border-slate-100 rounded-[28px] px-8 py-6 text-xl font-black italic uppercase tracking-tighter text-[#0F172A] focus:bg-white focus:border-blue-500 outline-none transition-all"
                                     />
                                  </div>
                                  <div className="space-y-2">
                                     <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest pl-4 italic">Ubicación</label>
                                     <input 
                                       value={property.location}
                                       placeholder="San Miguel de Tucumán, Argentina"
                                       onChange={(e) => {
                                         const newProps = [...(landingConfig.propertyCatalog?.properties || [])];
                                         newProps[idx].location = e.target.value;
                                         updateNestedField('propertyCatalog', 'properties', newProps);
                                       }}
                                       className="w-full bg-slate-50/50 border border-slate-100 rounded-[28px] px-8 py-6 text-sm font-bold text-[#0F172A] focus:bg-white focus:border-blue-500 outline-none transition-all"
                                     />
                                  </div>
                               </div>

                               {/* Row 2: Description */}
                               <div className="space-y-2">
                                  <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest pl-4 italic">Descripción (El Porqué Seleccionamos)</label>
                                  <textarea 
                                    value={property.description}
                                    placeholder="Descripción de la propiedad..."
                                    onChange={(e) => {
                                      const newProps = [...(landingConfig.propertyCatalog?.properties || [])];
                                      newProps[idx].description = e.target.value;
                                      updateNestedField('propertyCatalog', 'properties', newProps);
                                    }}
                                    rows={4}
                                    className="w-full bg-slate-50/50 border border-slate-100 rounded-[32px] px-8 py-6 text-sm font-medium italic text-slate-600 focus:bg-white focus:border-blue-500 outline-none transition-all resize-none"
                                  />
                               </div>

                               {/* Row 3: Visuals */}
                               <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                                  <div className="space-y-2">
                                     <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest pl-4 italic">Miniatura Vertical (Thumbnail)</label>
                                     <input 
                                       value={property.thumbnail}
                                       placeholder="https://..."
                                       onChange={(e) => {
                                         const newProps = [...(landingConfig.propertyCatalog?.properties || [])];
                                         newProps[idx].thumbnail = e.target.value;
                                         updateNestedField('propertyCatalog', 'properties', newProps);
                                       }}
                                       className="w-full bg-slate-50/50 border border-slate-100 rounded-[28px] px-8 py-5 text-[11px] font-bold text-blue-600 focus:bg-white focus:border-blue-500 outline-none transition-all"
                                     />
                                  </div>
                                  <div className="space-y-2">
                                     <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest pl-4 italic">Video Horizontal Principal</label>
                                     <input 
                                       value={property.horizontalVideoUrl || property.mainVideoUrl}
                                       placeholder="https://youtube.com/watch?v=..."
                                       onChange={(e) => {
                                         const newProps = [...(landingConfig.propertyCatalog?.properties || [])];
                                         newProps[idx].horizontalVideoUrl = e.target.value;
                                         newProps[idx].mainVideoUrl = e.target.value;
                                         updateNestedField('propertyCatalog', 'properties', newProps);
                                       }}
                                       className="w-full bg-slate-50/50 border border-slate-100 rounded-[28px] px-8 py-5 text-[11px] font-bold text-blue-600 focus:bg-white focus:border-blue-500 outline-none transition-all"
                                     />
                                  </div>
                               </div>

                               {/* Row 4: Photo Gallery */}
                               <div className="space-y-6">
                                  <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest pl-4 block border-b border-slate-100 pb-2 italic">Galería de Fotos (Individualizada - Máx 10)</label>
                                  <div className="grid grid-cols-2 gap-4">
                                     {[...Array(10)].map((_, pIdx) => (
                                       <div key={pIdx} className="space-y-1">
                                         <span className="text-[7px] font-black text-slate-300 uppercase tracking-widest pl-2">Foto {pIdx + 1}</span>
                                         <input 
                                           value={property.photos?.[pIdx] || ''}
                                           placeholder="https://..."
                                           onChange={(e) => {
                                             const newProps = [...(landingConfig.propertyCatalog?.properties || [])];
                                             const newPhotos = [...(newProps[idx].photos || Array(10).fill(''))];
                                             newPhotos[pIdx] = e.target.value;
                                             newProps[idx].photos = newPhotos;
                                             updateNestedField('propertyCatalog', 'properties', newProps);
                                           }}
                                           className="w-full bg-white border border-slate-100 rounded-xl px-4 py-3 text-[10px] text-slate-500 outline-none focus:border-blue-500"
                                         />
                                       </div>
                                     ))}
                                  </div>
                               </div>

                               {/* Row 5: Reels */}
                               <div className="space-y-6">
                                  <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest pl-4 block border-b border-slate-100 pb-2 italic">Viral Micro Content / Reels (Individualizada - Máx 10)</label>
                                  <div className="grid grid-cols-2 gap-4">
                                     {[...Array(10)].map((_, rIdx) => (
                                       <div key={rIdx} className="space-y-1">
                                         <span className="text-[7px] font-black text-slate-300 uppercase tracking-widest pl-2">Reel {rIdx + 1}</span>
                                         <input 
                                           value={property.reels?.[rIdx] || ''}
                                           placeholder="https://..."
                                           onChange={(e) => {
                                             const newProps = [...(landingConfig.propertyCatalog?.properties || [])];
                                             const newReels = [...(newProps[idx].reels || Array(10).fill(''))];
                                             newReels[rIdx] = e.target.value;
                                             newProps[idx].reels = newReels;
                                             updateNestedField('propertyCatalog', 'properties', newProps);
                                           }}
                                           className="w-full bg-white border border-slate-100 rounded-xl px-4 py-3 text-[10px] text-slate-500 outline-none focus:border-blue-500"
                                         />
                                       </div>
                                     ))}
                                  </div>
                               </div>

                               {/* Row 6: Producer & Year */}
                               <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                                  <div className="space-y-2">
                                     <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest pl-4 italic">Nombre del Productor</label>
                                     <input 
                                       value={property.producerName}
                                       placeholder="ESTUDIO COACH TEAM"
                                       onChange={(e) => {
                                         const newProps = [...(landingConfig.propertyCatalog?.properties || [])];
                                         newProps[idx].producerName = e.target.value;
                                         updateNestedField('propertyCatalog', 'properties', newProps);
                                       }}
                                       className="w-full bg-slate-50/50 border border-slate-100 rounded-[28px] px-8 py-5 text-sm font-black uppercase tracking-widest text-[#0F172A] focus:bg-white focus:border-blue-500 outline-none transition-all"
                                     />
                                  </div>
                                  <div className="space-y-2">
                                     <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest pl-4 italic">Año de Producción</label>
                                     <input 
                                       value={property.year}
                                       placeholder="2026"
                                       onChange={(e) => {
                                         const newProps = [...(landingConfig.propertyCatalog?.properties || [])];
                                         newProps[idx].year = e.target.value;
                                         updateNestedField('propertyCatalog', 'properties', newProps);
                                       }}
                                       className="w-full bg-slate-50/50 border border-slate-100 rounded-[28px] px-8 py-5 text-sm font-black uppercase tracking-widest text-[#0F172A] focus:bg-white focus:border-blue-500 outline-none transition-all"
                                     />
                                  </div>
                               </div>

                               {/* Row 7: Specs */}
                               <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 pt-4">
                                  {[
                                    { label: 'M²', key: 'area' },
                                    { label: 'Amb.', key: 'rooms' },
                                    { label: 'Baños', key: 'bathrooms' },
                                    { label: 'Extra', key: 'extra' }
                                  ].map((spec) => (
                                    <div key={spec.key} className="space-y-2">
                                      <label className="text-[8px] font-black text-slate-400 uppercase tracking-widest pl-4 italic">{spec.label}</label>
                                      <input 
                                        type="text" 
                                        placeholder="123"
                                        value={(property.specs as any)?.[spec.key] || ''}
                                        onChange={(e) => {
                                           const newProps = [...(landingConfig.propertyCatalog?.properties || [])];
                                           newProps[idx].specs = { ...newProps[idx].specs, [spec.key]: e.target.value };
                                           updateNestedField('propertyCatalog', 'properties', newProps);
                                        }}
                                        className="w-full bg-slate-50/50 border border-slate-100 rounded-2xl px-6 py-4 text-xs font-black text-[#0F172A] focus:bg-white focus:border-blue-500 outline-none transition-all"
                                      />
                                    </div>
                                  ))}
                               </div>
                               
                               {/* Row 8: Agent Comment (Director's Note) */}
                               <div className="space-y-2">
                                  <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest pl-4 italic">Nota del Director (Comentario Agente)</label>
                                  <textarea 
                                    value={property.directorComment}
                                    placeholder="¿Qué destaca de esta propiedad?"
                                    onChange={(e) => {
                                      const newProps = [...(landingConfig.propertyCatalog?.properties || [])];
                                      newProps[idx].directorComment = e.target.value;
                                      updateNestedField('propertyCatalog', 'properties', newProps);
                                    }}
                                    rows={3}
                                    className="w-full bg-slate-100/50 border border-slate-100 rounded-[28px] px-8 py-6 text-sm font-bold italic text-slate-900 focus:bg-white focus:border-blue-500 outline-none transition-all resize-none"
                                  />
                               </div>

                               {/* Row 9: Formulario Único de esta Propiedad */}
                               <div className="p-6 md:p-8 bg-gradient-to-br from-blue-50/70 via-indigo-50/40 to-slate-50 rounded-[32px] border border-blue-100/80 space-y-6">
                                 <div className="flex items-center gap-3 border-b border-blue-100 pb-4">
                                   <div className="w-10 h-10 rounded-2xl bg-blue-600 text-white flex items-center justify-center font-black">
                                     <MessageSquare size={18} />
                                   </div>
                                   <div>
                                     <h5 className="text-sm font-black text-[#0F172A] uppercase italic tracking-wider">Formulario Único de esta Propiedad</h5>
                                     <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Personaliza los campos y mensajes del formulario para {property.name || 'esta propiedad'}</p>
                                   </div>
                                 </div>

                                 <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                                   <div className="space-y-2">
                                     <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest pl-2 italic">Título del Formulario</label>
                                     <input 
                                       type="text"
                                       value={property.customFormTitle || ''}
                                       placeholder="¿Desea conocer más sobre esta propiedad?"
                                       onChange={(e) => {
                                         const newProps = [...(landingConfig.propertyCatalog?.properties || [])];
                                         newProps[idx].customFormTitle = e.target.value;
                                         updateNestedField('propertyCatalog', 'properties', newProps);
                                       }}
                                       className="w-full bg-white border border-slate-200 rounded-2xl px-5 py-3 text-xs font-bold text-[#0F172A] focus:border-blue-500 outline-none transition-all"
                                     />
                                   </div>

                                   <div className="space-y-2">
                                     <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest pl-2 italic">Subtítulo del Formulario</label>
                                     <input 
                                       type="text"
                                       value={property.customFormSubtitle || ''}
                                       placeholder="Complete el formulario y un asesor senior..."
                                       onChange={(e) => {
                                         const newProps = [...(landingConfig.propertyCatalog?.properties || [])];
                                         newProps[idx].customFormSubtitle = e.target.value;
                                         updateNestedField('propertyCatalog', 'properties', newProps);
                                       }}
                                       className="w-full bg-white border border-slate-200 rounded-2xl px-5 py-3 text-xs font-medium text-slate-700 focus:border-blue-500 outline-none transition-all"
                                     />
                                   </div>

                                   <div className="space-y-2">
                                     <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest pl-2 italic">Texto Botón Enviar</label>
                                     <input 
                                       type="text"
                                       value={property.customFormButtonText || ''}
                                       placeholder="Solicitar Información Privada"
                                       onChange={(e) => {
                                         const newProps = [...(landingConfig.propertyCatalog?.properties || [])];
                                         newProps[idx].customFormButtonText = e.target.value;
                                         updateNestedField('propertyCatalog', 'properties', newProps);
                                       }}
                                       className="w-full bg-white border border-slate-200 rounded-2xl px-5 py-3 text-xs font-bold text-blue-600 focus:border-blue-500 outline-none transition-all"
                                     />
                                   </div>
                                 </div>

                                 {/* Custom Fields Manager */}
                                 <div className="space-y-4 pt-4 border-t border-blue-100">
                                   <div className="flex items-center justify-between">
                                     <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest italic">Campos Personalizados ({property.customFormFields?.length || 0})</label>
                                     <button
                                       type="button"
                                       onClick={() => {
                                         const newProps = [...(landingConfig.propertyCatalog?.properties || [])];
                                         const currentFields: PropertyFormField[] = [...(newProps[idx].customFormFields || [
                                           { id: 'f_name', label: 'Nombre Completo', type: 'text', placeholder: 'Escriba su nombre...', required: true },
                                           { id: 'f_email', label: 'Email de Contacto', type: 'email', placeholder: 'email@ejemplo.com', required: true },
                                           { id: 'f_phone', label: 'WhatsApp / Teléfono', type: 'tel', placeholder: '+54 9...', required: true },
                                           { id: 'f_msg', label: 'Mensaje (Opcional)', type: 'textarea', placeholder: 'Estoy interesado...', required: false }
                                         ])];
                                         const fieldId = 'f_' + Date.now();
                                         currentFields.push({ id: fieldId, label: 'Nuevo Campo', type: 'text', placeholder: 'Escriba...', required: false });
                                         newProps[idx].customFormFields = currentFields;
                                         updateNestedField('propertyCatalog', 'properties', newProps);
                                         toast.success('Campo añadido');
                                       }}
                                       className="px-4 py-2 bg-blue-600 text-white hover:bg-blue-700 rounded-xl text-[9px] font-black uppercase tracking-wider transition-all flex items-center gap-1.5 shadow-md shadow-blue-200 cursor-pointer"
                                     >
                                       <Plus size={14} /> Añadir Campo
                                     </button>
                                   </div>

                                   {(!property.customFormFields || property.customFormFields.length === 0) ? (
                                     <div className="p-4 bg-white/60 rounded-2xl border border-dashed border-slate-200 text-center text-xs font-medium text-slate-400 italic">
                                       Usando campos predeterminados (Nombre, Email, Teléfono, Mensaje). Haz clic en "Añadir Campo" para personalizar los campos de esta propiedad.
                                     </div>
                                   ) : (
                                     <div className="space-y-3">
                                       {property.customFormFields.map((fld, fIdx) => (
                                         <div key={fld.id || fIdx} className="p-4 bg-white rounded-2xl border border-slate-200 shadow-sm space-y-3">
                                           <div className="flex flex-col md:flex-row md:items-end gap-3">
                                             <div className="w-full md:w-1/3 space-y-1">
                                               <span className="text-[8px] font-bold text-slate-400 uppercase tracking-widest">Etiqueta</span>
                                               <input 
                                                 type="text"
                                                 value={fld.label}
                                                 onChange={(e) => {
                                                   const newProps = [...(landingConfig.propertyCatalog?.properties || [])];
                                                   const newFields = [...(newProps[idx].customFormFields || [])];
                                                   newFields[fIdx] = { ...newFields[fIdx], label: e.target.value };
                                                   newProps[idx].customFormFields = newFields;
                                                   updateNestedField('propertyCatalog', 'properties', newProps);
                                                 }}
                                                 className="w-full bg-slate-50 border border-slate-100 rounded-xl px-3 py-2 text-xs font-bold text-[#0F172A] outline-none"
                                               />
                                             </div>

                                             <div className="w-full md:w-1/4 space-y-1">
                                               <span className="text-[8px] font-bold text-slate-400 uppercase tracking-widest">Tipo</span>
                                               <select
                                                 value={fld.type}
                                                 onChange={(e) => {
                                                   const newProps = [...(landingConfig.propertyCatalog?.properties || [])];
                                                   const newFields = [...(newProps[idx].customFormFields || [])];
                                                   newFields[fIdx] = { ...newFields[fIdx], type: e.target.value as any };
                                                   newProps[idx].customFormFields = newFields;
                                                   updateNestedField('propertyCatalog', 'properties', newProps);
                                                 }}
                                                 className="w-full bg-slate-50 border border-slate-100 rounded-xl px-3 py-2 text-xs font-bold text-[#0F172A] outline-none"
                                               >
                                                 <option value="text">Texto Corto</option>
                                                 <option value="email">Email</option>
                                                 <option value="tel">Teléfono / WhatsApp</option>
                                                 <option value="textarea">Texto Largo / Mensaje</option>
                                                 <option value="select">Opciones (Desplegable)</option>
                                                 <option value="opciones">Opciones (Lista de Selección)</option>
                                               </select>
                                             </div>

                                             <div className="w-full md:w-1/3 space-y-1">
                                               <span className="text-[8px] font-bold text-slate-400 uppercase tracking-widest">Placeholder</span>
                                               <input 
                                                 type="text"
                                                 value={fld.placeholder || ''}
                                                 placeholder="Escriba..."
                                                 onChange={(e) => {
                                                   const newProps = [...(landingConfig.propertyCatalog?.properties || [])];
                                                   const newFields = [...(newProps[idx].customFormFields || [])];
                                                   newFields[fIdx] = { ...newFields[fIdx], placeholder: e.target.value };
                                                   newProps[idx].customFormFields = newFields;
                                                   updateNestedField('propertyCatalog', 'properties', newProps);
                                                 }}
                                                 className="w-full bg-slate-50 border border-slate-100 rounded-xl px-3 py-2 text-xs font-medium text-slate-600 outline-none"
                                               />
                                             </div>

                                             <div className="flex items-center gap-3 shrink-0 pt-2 md:pt-0">
                                               <label className="flex items-center gap-1.5 cursor-pointer text-[10px] font-bold text-slate-600">
                                                 <input 
                                                   type="checkbox"
                                                   checked={!!fld.required}
                                                   onChange={(e) => {
                                                     const newProps = [...(landingConfig.propertyCatalog?.properties || [])];
                                                     const newFields = [...(newProps[idx].customFormFields || [])];
                                                     newFields[fIdx] = { ...newFields[fIdx], required: e.target.checked };
                                                     newProps[idx].customFormFields = newFields;
                                                     updateNestedField('propertyCatalog', 'properties', newProps);
                                                   }}
                                                   className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                                                 />
                                                 Req.
                                               </label>

                                               <button
                                                 type="button"
                                                 onClick={() => {
                                                   const newProps = [...(landingConfig.propertyCatalog?.properties || [])];
                                                   const newFields = [...(newProps[idx].customFormFields || [])];
                                                   newFields.splice(fIdx, 1);
                                                   newProps[idx].customFormFields = newFields;
                                                   updateNestedField('propertyCatalog', 'properties', newProps);
                                                   toast.success('Campo eliminado');
                                                 }}
                                                 className="p-2 text-slate-400 hover:text-rose-500 hover:bg-rose-50 rounded-xl transition-all cursor-pointer"
                                               >
                                                 <Trash2 size={16} />
                                               </button>
                                             </div>
                                           </div>

                                           {(fld.type === 'select' || fld.type === 'opciones') && (
                                             <div className="space-y-1 pt-1">
                                               <span className="text-[8px] font-bold text-blue-500 uppercase tracking-widest">Opciones (separadas por coma)</span>
                                               <input
                                                 type="text"
                                                 value={(fld.options || []).join(', ')}
                                                 placeholder="Ej: Comprar, Visitar, Recibir Tasación"
                                                 onChange={(e) => {
                                                   const opts = e.target.value.split(',').map(o => o.trim()).filter(Boolean);
                                                   const newProps = [...(landingConfig.propertyCatalog?.properties || [])];
                                                   const newFields = [...(newProps[idx].customFormFields || [])];
                                                   newFields[fIdx] = { ...newFields[fIdx], options: opts };
                                                   newProps[idx].customFormFields = newFields;
                                                   updateNestedField('propertyCatalog', 'properties', newProps);
                                                 }}
                                                 className="w-full bg-blue-50/40 border border-blue-100 rounded-xl px-3 py-2 text-xs font-medium text-[#0F172A] outline-none focus:border-blue-400"
                                               />
                                             </div>
                                           )}
                                         </div>
                                       ))}
                                     </div>
                                   )}
                                 </div>
                               </div>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                <div className="pt-10 border-t border-slate-100 italic">
                   <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest block mb-4">Configuración del Call to Action (CTA)</label>
                   <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                     <div className="space-y-4">
                        <div className="space-y-2">
                           <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest pl-1 italic">Título de la Barra CTA</label>
                           <input 
                             type="text" 
                             value={landingConfig.ctaBar?.title}
                             onChange={(e) => updateNestedField('ctaBar', 'title', e.target.value)}
                             className="w-full bg-slate-50 border-transparent rounded-2xl px-6 py-4 text-sm font-bold shadow-inner"
                           />
                        </div>
                        <div className="space-y-2">
                           <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest pl-1 italic">Texto del Botón CTA</label>
                           <input 
                             type="text" 
                             value={landingConfig.ctaBar?.buttonText}
                             onChange={(e) => updateNestedField('ctaBar', 'buttonText', e.target.value)}
                             className="w-full bg-slate-50 border-transparent rounded-2xl px-6 py-4 text-sm font-bold shadow-inner"
                           />
                        </div>
                     </div>
                     <div className="space-y-4 bg-slate-900 rounded-[40px] p-8 text-center flex flex-col justify-center">
                        <label className="text-[10px] font-black text-blue-400 uppercase tracking-widest block italic mb-2">Link General Catálogo RE/MAX</label>
                        <input 
                          type="text" 
                          placeholder="https://..."
                          value={landingConfig.propertyCatalog?.portalLink}
                          onChange={(e) => updateNestedField('propertyCatalog', 'portalLink', e.target.value)}
                          className="w-full bg-white/10 border-white/10 rounded-2xl px-6 py-4 text-xs font-bold text-white text-center outline-none focus:bg-white/20 transition-all"
                        />
                        <p className="text-[8px] font-bold text-slate-500 uppercase tracking-[0.2em] mt-4 italic">Se utilizará en el botón "Ver todas las propiedades"</p>
                     </div>
                   </div>
                </div>
              </motion.div>
            )}

            {activeSection === 'profile' && (
              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-8">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                  <div className="space-y-2">
                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Título Formulario</label>
                    <input 
                      type="text" 
                      value={landingConfig.hero?.formTitle}
                      onChange={(e) => updateNestedField('hero', 'formTitle', e.target.value)}
                      className="w-full bg-slate-50 border border-transparent rounded-2xl px-6 py-4 text-sm font-bold text-[#0F172A] focus:bg-white focus:border-blue-500 transition-all"
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Texto Botón Formulario</label>
                    <input 
                      type="text" 
                      value={landingConfig.hero?.buttonText}
                      onChange={(e) => updateNestedField('hero', 'buttonText', e.target.value)}
                      className="w-full bg-slate-50 border border-transparent rounded-2xl px-6 py-4 text-sm font-bold text-[#0F172A] focus:bg-white focus:border-blue-500 transition-all"
                    />
                  </div>
                </div>

                <div className="pt-8 border-t border-slate-100 space-y-6">
                  <div className="flex items-center justify-between">
                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest italic">Campos del Formulario</label>
                    <button 
                      onClick={() => {
                        const newFields = [...(landingConfig.hero?.formFields || [])];
                        newFields.push({ id: Math.random().toString(36).substr(2, 9), label: 'Nuevo Campo', type: 'text', placeholder: 'Escribe aquí...', required: false });
                        updateNestedField('hero', 'formFields', newFields);
                      }}
                      className="flex items-center gap-2 text-blue-600 text-[10px] font-black uppercase tracking-widest hover:bg-blue-50 px-4 py-2 rounded-xl transition-colors"
                    >
                      <Plus size={14} /> Añadir Campo
                    </button>
                  </div>
                  
                  <div className="space-y-3">
                    {landingConfig.hero?.formFields?.map((field, idx) => (
                      <div key={field.id} className="bg-slate-50 p-4 rounded-2xl border border-slate-100 space-y-3">
                        <div className="flex items-center gap-4">
                          <div className="flex-1 grid grid-cols-1 md:grid-cols-3 gap-4">
                            <input 
                              type="text" 
                              value={field.label}
                              onChange={(e) => {
                                const newFields = [...(landingConfig.hero?.formFields || [])];
                                newFields[idx] = { ...newFields[idx], label: e.target.value };
                                updateNestedField('hero', 'formFields', newFields);
                              }}
                              className="bg-white border-transparent rounded-xl px-4 py-2 text-xs font-bold outline-none"
                              placeholder="Etiqueta"
                            />
                            <select 
                              value={field.type}
                              onChange={(e) => {
                                const newFields = [...(landingConfig.hero?.formFields || [])];
                                newFields[idx] = { ...newFields[idx], type: e.target.value as any };
                                updateNestedField('hero', 'formFields', newFields);
                              }}
                              className="bg-white border-transparent rounded-xl px-4 py-2 text-xs font-bold outline-none"
                            >
                              <option value="text">Texto</option>
                              <option value="email">Email</option>
                              <option value="tel">Teléfono</option>
                              <option value="number">Número</option>
                              <option value="textarea">Área de Texto Largo</option>
                              <option value="select">Opciones (Desplegable)</option>
                              <option value="opciones">Opciones (Lista de Selección)</option>
                            </select>
                            <div className="flex items-center gap-2 px-2">
                               <input 
                                type="checkbox" 
                                checked={field.required}
                                onChange={(e) => {
                                  const newFields = [...(landingConfig.hero?.formFields || [])];
                                  newFields[idx] = { ...newFields[idx], required: e.target.checked };
                                  updateNestedField('hero', 'formFields', newFields);
                                }}
                                id={`req-${field.id}`}
                               />
                               <label htmlFor={`req-${field.id}`} className="text-[10px] font-bold text-slate-400 uppercase">Obligatorio</label>
                            </div>
                          </div>
                          <button 
                            type="button"
                            onClick={() => {
                              const newFields = landingConfig.hero?.formFields?.filter((_, i) => i !== idx);
                              updateNestedField('hero', 'formFields', newFields);
                            }}
                            className="p-2 text-rose-400 hover:bg-rose-50 rounded-xl transition-colors cursor-pointer"
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                        {(field.type === 'select' || field.type === 'opciones') && (
                          <div className="space-y-1">
                            <span className="text-[9px] font-bold text-blue-500 uppercase tracking-widest pl-1">Opciones (separadas por coma)</span>
                            <input
                              type="text"
                              value={(field.options || []).join(', ')}
                              placeholder="Ej: Comprar, Vender, Tasar"
                              onChange={(e) => {
                                const opts = e.target.value.split(',').map(o => o.trim()).filter(Boolean);
                                const newFields = [...(landingConfig.hero?.formFields || [])];
                                newFields[idx] = { ...newFields[idx], options: opts };
                                updateNestedField('hero', 'formFields', newFields);
                              }}
                              className="w-full bg-white border border-blue-100 rounded-xl px-4 py-2 text-xs font-medium text-[#0F172A] outline-none focus:border-blue-400"
                            />
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </motion.div>
            )}

            {activeSection === 'video' && (
              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-8">
                <div className="space-y-2">
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Título de la Sección</label>
                  <input 
                    type="text" 
                    value={landingConfig.promotionalVideo?.title}
                    onChange={(e) => updateNestedField('promotionalVideo', 'title', e.target.value)}
                    className="w-full bg-slate-50 border border-transparent rounded-2xl px-6 py-4 text-sm font-bold text-[#0F172A] focus:bg-white focus:border-blue-500 transition-all"
                  />
                </div>
                <div className="space-y-4">
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Video Destacado (YouTube ID)</label>
                  <input 
                    type="text" 
                    value={landingConfig.promotionalVideo?.videoId}
                    onChange={(e) => updateNestedField('promotionalVideo', 'videoId', e.target.value)}
                    placeholder="dQw4w9WgXcQ"
                    className="w-full bg-slate-50 border-transparent rounded-2xl px-6 py-4 text-sm font-bold text-[#0F172A] focus:bg-white focus:border-blue-500"
                  />
                </div>
                <div className="space-y-4">
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Texto Descriptivo del Video (Derecha)</label>
                  <textarea 
                    rows={6} 
                    value={landingConfig.promotionalVideo?.description}
                    onChange={(e) => updateNestedField('promotionalVideo', 'description', e.target.value)}
                    placeholder="Describe lo que los usuarios verán en este video..."
                    className="w-full bg-slate-50 border-transparent rounded-[32px] px-8 py-6 text-sm font-medium text-[#0F172A] focus:bg-white focus:border-blue-500 resize-none"
                  />
                </div>
              </motion.div>
            )}

            {activeSection === 'footer' && (
              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-8">
                <div className="space-y-6">
                  <div className="space-y-2">
                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Texto Botón Pre-Footer ("Deja tu contacto")</label>
                    <input 
                      type="text" 
                      value={landingConfig.footer?.leadsButtonText}
                      onChange={(e) => updateNestedField('footer', 'leadsButtonText', e.target.value)}
                      className="w-full bg-slate-50 border border-transparent rounded-2xl px-6 py-4 text-sm font-bold"
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Copyright / Texto Final (Footer)</label>
                    <textarea 
                      rows={4}
                      value={landingConfig.footer?.bottomText}
                      onChange={(e) => updateNestedField('footer', 'bottomText', e.target.value)}
                      className="w-full bg-slate-50 border border-transparent rounded-2xl px-6 py-4 text-sm font-bold"
                    />
                  </div>
                </div>
              </motion.div>
            )}
          </div>
        </div>
      </div>
    )}
  </div>
);
}
