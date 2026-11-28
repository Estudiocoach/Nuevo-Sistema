import React, { useState, useEffect, useMemo, useRef } from 'react';
import { 
  Plus, 
  Filter, 
  ChevronLeft, 
  Download, 
  Trash2, 
  ExternalLink, 
  Image as ImageIcon, 
  Type, 
  Palette, 
  FileText, 
  Link as LinkIcon, 
  Copy,
  Component,
  Zap,
  Users,
  Building2
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { doc, setDoc, deleteDoc, collection, query, where, onSnapshot } from 'firebase/firestore';
import { toast } from 'sonner';
import { db } from '../services/firebase';
import { invalidateFsCache } from '../services/firestoreCache';
import { BrandCategory, BrandAsset, BrandAssetType, Client, User } from '../types';
import { GooglePhotosSection } from './GooglePhotosSection';

interface BrandModuleProps {
  activeClientId: string;
  clients: Client[];
  activeQuarter: string;
  users?: User[];
  onSelectClient?: (clientId: string) => void;
}

const CATEGORY_DEFAULTS = [
  { id: 'accesos', name: 'Accesos directos', icon: LinkIcon, cover: 'https://images.unsplash.com/photo-1586717791821-3f44a563cc4c?q=80&w=800&auto=format&fit=crop' },
  { id: 'logos_colores_fuentes', name: 'Logos, Colores y Fuentes', icon: Palette, cover: 'https://images.unsplash.com/photo-1626785774573-4b799315345d?q=80&w=800&auto=format&fit=crop' },
  { id: 'elementos_graficos', name: 'Elementos Gráficos', icon: Component, cover: 'https://images.unsplash.com/photo-1614850523296-d8c1af93d400?q=80&w=800&auto=format&fit=crop' },
];

export const BrandModule: React.FC<BrandModuleProps> = ({
  activeClientId,
  clients,
  users = [],
  onSelectClient
}) => {
  const [categories, setCategories] = useState<BrandCategory[]>([]);
  const [assets, setAssets] = useState<BrandAsset[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<BrandCategory | null>(null);
  const [isAddingCategory, setIsAddingCategory] = useState(false);
  const [isAddingAsset, setIsAddingAsset] = useState(false);
  const [selectedAsset, setSelectedAsset] = useState<BrandAsset | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const seededClientsRef = useRef<Set<string>>(new Set());

  const matchedClient = useMemo(() => {
    if (!activeClientId || activeClientId === 'all') return null;
    const lower = activeClientId.toLowerCase();
    return (
      clients.find(
        c =>
          c.id === activeClientId ||
          (c.name && c.name.toLowerCase() === lower) ||
          (c.fantasyName && c.fantasyName.toLowerCase() === lower)
      ) || null
    );
  }, [activeClientId, clients]);

  const resolvedClientId = activeClientId === 'all' ? 'all' : (matchedClient?.id || activeClientId);

  const candidateClientIds = useMemo(() => {
    if (!resolvedClientId || resolvedClientId === 'all') return [];
    const list = [
      resolvedClientId,
      matchedClient?.id,
      matchedClient?.name,
      matchedClient?.fantasyName
    ].filter((v): v is string => Boolean(v && v.trim()));
    return Array.from(new Set(list)).slice(0, 10);
  }, [resolvedClientId, matchedClient]);

  const assignedTeamMembers = useMemo(() => {
    if (!matchedClient) return [];
    const assignedSet = new Set(matchedClient.assignedUsers || []);
    return users.filter(u => {
      if (u.role === 'client') return false;
      if (assignedSet.has(u.id)) return true;
      if (u.assignedClientIds?.includes(matchedClient.id)) return true;
      if (matchedClient.name && u.assignedClientIds?.includes(matchedClient.name)) return true;
      return false;
    });
  }, [users, matchedClient]);

  // Reset UI navigation & stale state immediately whenever the selected company changes
  useEffect(() => {
    setSelectedCategory(null);
    setSelectedAsset(null);
    setIsAddingAsset(false);
    setIsAddingCategory(false);
    setAssets([]);
    setCategories([]);
    setIsLoading(resolvedClientId !== 'all');
  }, [resolvedClientId]);

  // Real-time Categories listener per selected company (shared live across all assigned team members)
  useEffect(() => {
    if (!resolvedClientId || resolvedClientId === 'all' || candidateClientIds.length === 0) {
      setIsLoading(false);
      return;
    }

    const q = candidateClientIds.length === 1
      ? query(collection(db, 'brand_categories'), where('clientId', '==', candidateClientIds[0]))
      : query(collection(db, 'brand_categories'), where('clientId', 'in', candidateClientIds));

    const unsub = onSnapshot(
      q,
      (snap) => {
        const fetched = snap.docs.map(d => ({ id: d.id, ...d.data() }) as BrandCategory);
        const defaultOrderByName = new Map(CATEGORY_DEFAULTS.map((d, idx) => [d.name.toLowerCase(), idx]));

        // Check if any of the 3 core categories are missing and seed ONLY missing ones
        const missingDefaults = CATEGORY_DEFAULTS.filter((def) => {
          const expectedId = `${resolvedClientId}_${def.id}`;
          return !fetched.some(
            cat =>
              cat.id === expectedId ||
              (cat.name || '').trim().toLowerCase() === def.name.toLowerCase()
          );
        });

        if (missingDefaults.length > 0 && !seededClientsRef.current.has(resolvedClientId)) {
          seededClientsRef.current.add(resolvedClientId);
          Promise.all(
            missingDefaults.map((def) => {
              const id = `${resolvedClientId}_${def.id}`;
              const idx = CATEGORY_DEFAULTS.findIndex(d => d.id === def.id);
              const catObj: BrandCategory = {
                id,
                clientId: resolvedClientId,
                name: def.name,
                coverImage: def.cover,
                order: idx,
                description: `Repositorio de ${def.name}`
              };
              return setDoc(doc(db, 'brand_categories', id), catObj, { merge: true });
            })
          )
            .then(() => invalidateFsCache(`brand_categories_${resolvedClientId}`))
            .catch((err) => {
              console.warn("Firestore error seeding brand categories:", err);
            });
        }

        // Deduplicate by category name for the 3 defaults (prefer canonical `${resolvedClientId}_*` if duplicated), keep custom categories too
        const deduped = new Map<string, BrandCategory>();
        fetched.forEach((cat) => {
          const nameKey = (cat.name || '').trim().toLowerCase();
          if (defaultOrderByName.has(nameKey)) {
            const existing = deduped.get(nameKey);
            if (!existing || cat.clientId === resolvedClientId) {
              deduped.set(nameKey, cat);
            }
          } else {
            deduped.set(cat.id, cat);
          }
        });

        // Include optimistic placeholders for missing defaults while seed write completes
        missingDefaults.forEach((def) => {
          const nameKey = def.name.toLowerCase();
          if (!deduped.has(nameKey)) {
            const idx = CATEGORY_DEFAULTS.findIndex(d => d.id === def.id);
            deduped.set(nameKey, {
              id: `${resolvedClientId}_${def.id}`,
              clientId: resolvedClientId,
              name: def.name,
              coverImage: def.cover,
              order: idx,
              description: `Repositorio de ${def.name}`
            });
          }
        });

        const sorted = Array.from(deduped.values()).sort((a, b) => {
          const aDef = defaultOrderByName.get((a.name || '').trim().toLowerCase());
          const bDef = defaultOrderByName.get((b.name || '').trim().toLowerCase());
          if (aDef !== undefined && bDef !== undefined) return aDef - bDef;
          if (aDef !== undefined) return -1;
          if (bDef !== undefined) return 1;
          return (a.order ?? 99) - (b.order ?? 99);
        });

        setCategories(sorted);
        setIsLoading(false);
      },
      (error) => {
        console.warn("Firestore error loading brand categories:", error);
        toast.error('No se pudieron cargar las categorías de ADN de Marca');
        setIsLoading(false);
      }
    );

    return () => unsub();
  }, [resolvedClientId, candidateClientIds.join('|')]);

  // Real-time Assets listener for the open category (live sync across all team members)
  useEffect(() => {
    if (!selectedCategory) {
      setAssets([]);
      return;
    }

    const q = query(
      collection(db, 'brand_assets'),
      where('categoryId', '==', selectedCategory.id)
    );

    const unsub = onSnapshot(
      q,
      (snap) => {
        const docs = snap.docs
          .map(d => ({ id: d.id, ...d.data() }) as BrandAsset)
          .filter(a => !a.clientId || candidateClientIds.length === 0 || candidateClientIds.includes(a.clientId));
        const sorted = [...docs].sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
        setAssets(sorted);
      },
      (error) => {
        console.warn("Firestore error loading brand assets:", error);
        toast.error('No se pudieron cargar los recursos de marca');
      }
    );

    return () => unsub();
  }, [selectedCategory?.id, candidateClientIds.join('|')]);

  const handleDeleteCategory = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (confirm('¿Estás seguro de eliminar esta categoría y todos sus recursos?')) {
      setCategories(prev => prev.filter(c => c.id !== id));
      await deleteDoc(doc(db, 'brand_categories', id));
      invalidateFsCache(`brand_categories_${resolvedClientId}`);
    }
  };

  if (resolvedClientId === 'all') {
    return (
      <div className="flex flex-col items-center justify-center p-10 md:p-16 bg-slate-50/70 rounded-[40px] border-2 border-dashed border-slate-200 space-y-6">
        <div className="p-4 bg-blue-50 rounded-3xl text-blue-600">
          <Zap size={40} />
        </div>
        <div className="text-center space-y-2">
          <h3 className="text-2xl font-black text-[#0F172A] italic uppercase tracking-tighter">Selecciona una Empresa</h3>
          <p className="text-slate-500 font-medium max-w-md text-sm">
            El ADN de marca corresponde a cada empresa para que todo su equipo asignado trabaje bajo la misma línea de comunicación.
          </p>
        </div>

        {clients.length > 0 && onSelectClient && (
          <div className="flex flex-wrap items-center justify-center gap-3 max-w-2xl pt-2">
            {clients.map(c => (
              <button
                key={c.id}
                type="button"
                onClick={() => onSelectClient(c.id)}
                className="flex items-center gap-3 px-4 py-2.5 bg-white hover:bg-blue-50 border border-slate-200 hover:border-blue-300 rounded-2xl shadow-xs transition-all cursor-pointer"
              >
                <div className="w-7 h-7 rounded-xl bg-slate-100 overflow-hidden flex items-center justify-center shrink-0">
                  {c.logo ? (
                    <img src={c.logo} alt={c.name} className="w-full h-full object-cover" />
                  ) : (
                    <Building2 size={14} className="text-slate-400" />
                  )}
                </div>
                <span className="text-xs font-black uppercase tracking-tight text-[#0F172A]">
                  {c.fantasyName || c.name}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    );
  }

  const activeCompanyName = matchedClient?.fantasyName || matchedClient?.name || 'Empresa seleccionada';

  return (
    <div className="space-y-8">
      {/* Active Company & Assigned Team Visibility Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white px-5 py-3.5 rounded-[24px] border border-slate-200/80 shadow-xs">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center overflow-hidden shrink-0">
            {matchedClient?.logo ? (
              <img src={matchedClient.logo} alt={activeCompanyName} className="w-full h-full object-cover" />
            ) : (
              <Building2 size={16} className="text-slate-400" />
            )}
          </div>
          <div className="min-w-0">
            <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest block">
              ADN Compartido de la Empresa
            </span>
            <h4 className="text-sm font-black text-[#0F172A] uppercase italic tracking-tight truncate">
              {activeCompanyName}
            </h4>
          </div>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <span className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-slate-500">
            <Users size={13} className="text-blue-600" />
            Equipo asignado ({assignedTeamMembers.length}):
          </span>
          {assignedTeamMembers.length > 0 ? (
            <div className="flex items-center -space-x-1.5">
              {assignedTeamMembers.slice(0, 6).map(member => (
                <div
                  key={member.id}
                  title={`${member.name} (${member.role})`}
                  className="w-7 h-7 rounded-full border-2 border-white bg-blue-50 text-blue-700 flex items-center justify-center text-[10px] font-black overflow-hidden shadow-xs"
                >
                  {member.avatar ? (
                    <img src={member.avatar} alt={member.name} className="w-full h-full object-cover" />
                  ) : (
                    (member.name || 'U')[0].toUpperCase()
                  )}
                </div>
              ))}
              {assignedTeamMembers.length > 6 && (
                <span className="w-7 h-7 rounded-full border-2 border-white bg-slate-100 text-slate-600 flex items-center justify-center text-[9px] font-black">
                  +{assignedTeamMembers.length - 6}
                </span>
              )}
            </div>
          ) : (
            <span className="text-[10px] font-bold text-slate-400 italic">
              Visible para dirección y miembros asignados
            </span>
          )}
        </div>
      </div>

      <AnimatePresence mode="wait">
        {!selectedCategory ? (
          <div className="space-y-10">
            <motion.div 
              key="grid"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="grid grid-cols-1 md:grid-cols-3 gap-6"
            >
              {isLoading && categories.length === 0 ? (
                [0, 1, 2].map((skeletonIdx) => (
                  <div key={skeletonIdx} className="h-32 bg-slate-100 animate-pulse rounded-[28px] border border-slate-200" />
                ))
              ) : (
                categories.map((cat) => (
                  <motion.div
                    key={cat.id}
                    layoutId={`cat-${cat.id}`}
                    onClick={() => setSelectedCategory(cat)}
                    className="group relative h-32 bg-white rounded-[28px] border border-slate-200 shadow-sm hover:shadow-xl transition-all overflow-hidden cursor-pointer"
                  >
                    {cat.coverImage?.trim() ? (
                      <img 
                        src={cat.coverImage} 
                        alt={cat.name}
                        className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-700"
                      />
                    ) : (
                      <div className="w-full h-full bg-gradient-to-br from-slate-800 to-slate-950" />
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-900/85 via-slate-900/35 to-transparent" />
                    
                    <div className="absolute bottom-3.5 left-5 right-5">
                      <h3 className="text-lg font-black text-white italic uppercase tracking-tighter leading-tight mb-1 truncate">
                        {cat.name}
                      </h3>
                      <div className="flex items-center gap-2">
                        <div className="h-1 w-7 bg-blue-500 rounded-full" />
                        <p className="text-[10px] font-bold text-white/80 uppercase tracking-widest italic">Ver Repositorio</p>
                      </div>
                    </div>
                  </motion.div>
                ))
              )}
            </motion.div>

            {/* Google Photos section directly beneath categories */}
            <div className="pt-8 border-t border-slate-200/60">
              <GooglePhotosSection clientId={resolvedClientId} candidateClientIds={candidateClientIds} />
            </div>
          </div>
        ) : (
          <motion.div
            key="details"
            initial={{ opacity: 0, x: 50 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -50 }}
            className="bg-white rounded-[40px] border border-slate-200 shadow-sm overflow-hidden"
          >
            <div className="p-8 border-b border-slate-100 flex flex-wrap items-center justify-between gap-6 bg-slate-50/50">
              <div className="flex items-center gap-6">
                <button 
                  onClick={() => setSelectedCategory(null)}
                  className="p-4 bg-white text-[#0F172A] rounded-3xl shadow-sm hover:shadow-xl hover:scale-110 transition-all"
                >
                  <ChevronLeft size={24} />
                </button>
                <div>
                  <h2 className="text-3xl font-black text-[#0F172A] italic uppercase tracking-tighter leading-none">
                    {selectedCategory.name}
                  </h2>
                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-2 italic">
                    Lineamiento • {activeCompanyName}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <button 
                  onClick={() => setIsAddingAsset(true)}
                  className="px-8 py-4 bg-[#0F172A] text-white rounded-[24px] font-black uppercase italic tracking-tighter text-sm flex items-center gap-2 hover:bg-blue-600 hover:scale-[1.02] active:scale-95 transition-all shadow-xl shadow-blue-900/10"
                >
                  <Plus size={18} />
                  Añadir Recurso
                </button>
              </div>
            </div>

            <div className="p-8 md:p-12 min-h-[420px]">
              {assets.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-20 opacity-30">
                  <Filter size={60} className="mb-6" />
                  <p className="font-black uppercase italic tracking-tighter text-xl">Sin recursos aún</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                  {assets.map((asset) => (
                    <AssetCard
                      key={asset.id}
                      asset={asset}
                      onClick={() => setSelectedAsset(asset)}
                      onDeleted={(deletedId) => setAssets(prev => prev.filter(a => a.id !== deletedId))}
                    />
                  ))}
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Modals for Category and Asset creation */}
      <AnimatePresence>
        {isAddingCategory && (
          <CategoryModal 
            onClose={() => setIsAddingCategory(false)} 
            onCreated={(newCat) => setCategories(prev => [...prev, newCat])}
            clientId={resolvedClientId}
            order={categories.length}
          />
        )}
        {isAddingAsset && selectedCategory && (
          <AssetModal 
            onClose={() => setIsAddingAsset(false)} 
            onCreated={(newAsset) => setAssets(prev => (prev.some(a => a.id === newAsset.id) ? prev : [newAsset, ...prev]))}
            categoryId={selectedCategory.id}
            clientId={resolvedClientId}
          />
        )}
        {selectedAsset && (
          <AssetDetailModal 
            asset={selectedAsset} 
            onClose={() => setSelectedAsset(null)} 
          />
        )}
      </AnimatePresence>
    </div>
  );
};

const AssetCard: React.FC<{ asset: BrandAsset, onClick: () => void, onDeleted?: (id: string) => void }> = ({ asset, onClick, onDeleted }) => {
  const handleDelete = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (confirm('¿Eliminar este recurso?')) {
      try {
        onDeleted?.(asset.id);
        await deleteDoc(doc(db, 'brand_assets', asset.id));
        invalidateFsCache(`brand_assets_${asset.categoryId}`);
        toast.success('Recurso eliminado');
      } catch (err) {
        console.error(err);
        toast.error('Error al eliminar recurso');
      }
    }
  };

  return (
    <motion.div 
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      onClick={onClick}
      className="group bg-white border border-slate-200 rounded-3xl p-4 flex items-center gap-4 hover:shadow-md transition-all cursor-pointer"
    >
      <div className="p-3 bg-slate-50 rounded-2xl text-blue-600 flex-shrink-0">
        {asset.type === 'color' && <Palette size={18} />}
        {asset.type === 'image' && <ImageIcon size={18} />}
        {asset.type === 'link' && <LinkIcon size={18} />}
        {asset.type === 'font' && <Type size={18} />}
        {asset.type === 'text' && <FileText size={18} />}
        {asset.type === 'file' && <Download size={18} />}
      </div>

      <div className="flex-1 min-w-0">
        <h4 className="text-sm font-black text-[#0F172A] uppercase italic truncate">{asset.name}</h4>
        {asset.description && (
          <p className="text-[10px] text-slate-400 font-medium truncate">{asset.description}</p>
        )}
      </div>

      {asset.type === 'color' && (
        <div className="w-10 h-10 rounded-2xl shadow-inner border border-slate-100 flex-shrink-0" style={{ backgroundColor: asset.value }} />
      )}

      {asset.type === 'image' && asset.value?.trim() && (
        <img src={asset.value} className="w-16 h-10 rounded-xl object-cover flex-shrink-0" alt={asset.name} />
      )}

      <button 
        onClick={handleDelete}
        className="p-2 text-slate-300 hover:text-red-500 transition-colors opacity-100 sm:opacity-0 sm:group-hover:opacity-100"
      >
        <Trash2 size={16} />
      </button>
    </motion.div>
  );
};

const AssetDetailModal: React.FC<{ asset: BrandAsset, onClose: () => void }> = ({ asset, onClose }) => {
  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    toast.success('Copiado al portapapeles');
  };

  return (
    <div className="fixed inset-0 z-[110] flex items-center justify-center p-4">
      <motion.div 
        initial={{ opacity: 0 }} 
        animate={{ opacity: 1 }} 
        exit={{ opacity: 0 }} 
        onClick={onClose}
        className="absolute inset-0 bg-slate-900/60 backdrop-blur-md" 
      />
      
      <motion.div 
        initial={{ scale: 0.9, y: 20 }}
        animate={{ scale: 1, y: 0 }}
        exit={{ scale: 0.9, y: 20 }}
        className="relative w-full max-w-lg bg-white rounded-[40px] shadow-2xl overflow-hidden"
      >
        <div className="p-8 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className="p-3 bg-white rounded-2xl text-blue-600 shadow-sm">
              {asset.type === 'color' && <Palette size={24} />}
              {asset.type === 'image' && <ImageIcon size={24} />}
              {asset.type === 'link' && <LinkIcon size={24} />}
              {asset.type === 'font' && <Type size={24} />}
              {asset.type === 'text' && <FileText size={24} />}
              {asset.type === 'file' && <Download size={24} />}
            </div>
            <div>
              <h2 className="text-2xl font-black text-[#0F172A] italic uppercase tracking-tighter leading-none">{asset.name}</h2>
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-2 italic">
                {asset.type === 'color' ? 'Color de marca' : 
                 asset.type === 'image' ? 'Recurso visual' : 
                 asset.type === 'link' ? 'Acceso directo' : 
                 asset.type === 'font' ? 'Tipografía' : 
                 asset.type === 'text' ? 'Lineamiento' : 'Archivo'}
              </p>
            </div>
          </div>
          <button 
            onClick={onClose}
            className="p-3 bg-white text-slate-400 hover:text-slate-600 rounded-2xl shadow-sm transition-all"
          >
            <Plus size={20} className="rotate-45" />
          </button>
        </div>

        <div className="p-8 space-y-8">
          {asset.type === 'color' && (
            <div className="space-y-6">
              <div 
                className="w-full h-32 rounded-[32px] shadow-inner border border-slate-100 flex items-center justify-center"
                style={{ backgroundColor: asset.value }}
              >
                <span className={`text-sm font-black uppercase tracking-widest px-4 py-2 rounded-full bg-white/20 backdrop-blur-md border border-white/30 text-white mix-blend-difference`}>
                  {asset.value}
                </span>
              </div>
              <div className="flex items-center justify-between p-6 bg-slate-50 rounded-[24px] border border-slate-200">
                <div>
                  <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">Código Hex</p>
                  <p className="text-lg font-black text-[#0F172A] font-mono">{asset.value}</p>
                </div>
                <button 
                  onClick={() => copyToClipboard(asset.value)}
                  className="p-4 bg-white text-[#0F172A] rounded-2xl shadow-sm hover:shadow-md active:scale-95 transition-all flex items-center gap-2"
                >
                  <Copy size={18} />
                </button>
              </div>
            </div>
          )}

          {asset.type === 'image' && (
            <div className="space-y-6">
              <div className="w-full rounded-[32px] overflow-hidden border border-slate-200 bg-slate-50">
                <img src={asset.value} className="w-full h-auto object-contain max-h-[300px]" alt={asset.name} />
              </div>
              <div className="flex items-center gap-3">
                <a 
                  href={asset.value} 
                  target="_blank" 
                  rel="noopener noreferrer"
                  className="flex-1 py-4 bg-[#0F172A] text-white rounded-[20px] font-black uppercase italic tracking-tighter text-sm flex items-center justify-center gap-2 hover:bg-blue-600 transition-all shadow-lg"
                >
                  <ExternalLink size={18} />
                  Ver original
                </a>
                <button 
                  onClick={() => copyToClipboard(asset.value)}
                  className="p-4 bg-slate-100 text-[#0F172A] rounded-[20px] hover:bg-slate-200 transition-all"
                  title="Copiar URL"
                >
                  <Copy size={18} />
                </button>
              </div>
            </div>
          )}

          {(asset.type === 'link' || asset.type === 'file') && (
            <div className="space-y-6">
              <div className="p-6 bg-slate-50 rounded-[24px] border border-slate-200 overflow-hidden">
                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2">URL del recurso</p>
                <p className="text-sm font-bold text-blue-600 truncate underline">{asset.value}</p>
              </div>
              <div className="flex items-center gap-3">
                <a 
                  href={asset.value} 
                  target="_blank" 
                  rel="noopener noreferrer"
                  className="flex-1 py-4 bg-[#0F172A] text-white rounded-[20px] font-black uppercase italic tracking-tighter text-sm flex items-center justify-center gap-2 hover:bg-blue-600 transition-all shadow-lg"
                >
                  <ExternalLink size={18} />
                  Abrir enlace
                </a>
                <button 
                  onClick={() => copyToClipboard(asset.value)}
                  className="p-4 bg-slate-100 text-[#0F172A] rounded-[20px] hover:bg-slate-200 transition-all"
                  title="Copiar Link"
                >
                  <Copy size={18} />
                </button>
              </div>
            </div>
          )}

          {asset.type === 'font' && (
            <div className="space-y-6">
              <div className="p-8 bg-slate-50 rounded-[32px] border border-slate-200 text-center">
                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-4">Muestra de tipografía</p>
                <div 
                  className="text-4xl text-[#0F172A] min-h-[60px] flex items-center justify-center"
                  style={{ fontFamily: asset.metadata?.family || 'inherit' }}
                >
                  {asset.value}
                </div>
                {asset.metadata?.family && (
                  <p className="text-sm font-black text-[#0F172A] mt-4 uppercase tracking-tighter italic">Familia: {asset.metadata.family}</p>
                )}
              </div>
            </div>
          )}

          {asset.type === 'text' && (
            <div className="p-8 bg-slate-50 rounded-[32px] border border-slate-200">
              <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-4">Contenido del lineamiento</p>
              <div className="text-lg font-medium text-[#0F172A] leading-relaxed whitespace-pre-wrap">
                {asset.value}
              </div>
            </div>
          )}

          {asset.description && (
            <div className="pt-6 border-t border-slate-100">
              <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2 italic">Comentario / Descripción</p>
              <p className="text-sm text-slate-600 font-medium leading-relaxed italic">
                "{asset.description}"
              </p>
            </div>
          )}
        </div>

        <div className="p-8 bg-slate-50 border-t border-slate-200">
          <button 
            onClick={onClose}
            className="w-full py-4 bg-white text-[#0F172A] border border-slate-200 rounded-[20px] font-black uppercase italic tracking-tighter text-sm hover:bg-slate-100 transition-all"
          >
            Cerrar Detalles
          </button>
        </div>
      </motion.div>
    </div>
  );
};

const CategoryModal: React.FC<{ onClose: () => void, onCreated?: (cat: BrandCategory) => void, clientId: string, order: number }> = ({ onClose, onCreated, clientId, order }) => {
  const [name, setName] = useState('');
  const [cover, setCover] = useState(CATEGORY_DEFAULTS[0].cover);
  const [desc, setDesc] = useState('');

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const id = Math.random().toString(36).substr(2, 9);
    const newCat: BrandCategory = {
      id,
      clientId,
      name,
      coverImage: cover,
      description: desc,
      order
    };
    await setDoc(doc(db, 'brand_categories', id), newCat);
    invalidateFsCache(`brand_categories_${clientId}`);
    onCreated?.(newCat);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
      <motion.div 
        initial={{ opacity: 0 }} 
        animate={{ opacity: 1 }} 
        exit={{ opacity: 0 }} 
        onClick={onClose}
        className="absolute inset-0 bg-slate-900/60 backdrop-blur-md" 
      />
      
      <motion.div 
        initial={{ scale: 0.9, y: 20 }}
        animate={{ scale: 1, y: 0 }}
        exit={{ scale: 0.9, y: 20 }}
        className="relative w-full max-w-xl bg-white rounded-[40px] shadow-2xl overflow-hidden"
      >
        <div className="p-10 bg-slate-50 border-b border-slate-200">
          <h2 className="text-3xl font-black text-[#0F172A] italic uppercase tracking-tighter leading-none">Nueva Categoría</h2>
          <p className="text-slate-500 font-bold uppercase tracking-widest text-xs mt-3">ADN de Marca</p>
        </div>

        <form onSubmit={handleSave} className="p-10 space-y-6">
          <div className="space-y-2">
            <label className="text-[10px] font-black text-[#0F172A] uppercase tracking-widest ml-4">Nombre de la categoría</label>
            <input 
              required
              value={name}
              onChange={e => setName(e.target.value)}
              className="w-full h-16 px-8 bg-slate-50 rounded-[20px] border border-slate-200 focus:border-blue-500 outline-none transition-all font-bold text-[#0F172A]"
              placeholder="Ej: Voz de la marca, Iconografía..."
            />
          </div>

          <div className="space-y-2">
            <label className="text-[10px] font-black text-[#0F172A] uppercase tracking-widest ml-4">Imagen de Portada (URL)</label>
            <input 
              required
              value={cover}
              onChange={e => setCover(e.target.value)}
              className="w-full h-16 px-8 bg-slate-50 rounded-[20px] border border-slate-200 focus:border-blue-500 outline-none transition-all font-bold text-[#0F172A]"
              placeholder="URL de imagen..."
            />
          </div>

          <div className="space-y-2">
            <label className="text-[10px] font-black text-[#0F172A] uppercase tracking-widest ml-4">Descripción breve</label>
            <textarea 
              value={desc}
              onChange={e => setDesc(e.target.value)}
              className="w-full p-8 bg-slate-50 rounded-[20px] border border-slate-200 focus:border-blue-500 outline-none transition-all font-bold text-[#0F172A] min-h-[100px]"
              placeholder="¿Qué contiene esta sección?"
            />
          </div>

          <div className="flex gap-4 pt-4">
            <button 
              type="button"
              onClick={onClose}
              className="flex-1 py-4 bg-slate-100 text-slate-500 rounded-[20px] font-black uppercase italic tracking-tighter text-sm hover:bg-slate-200 transition-all"
            >
              Cancelar
            </button>
            <button 
              type="submit"
              className="flex-1 py-4 bg-[#0F172A] text-white rounded-[20px] font-black uppercase italic tracking-tighter text-sm hover:bg-blue-600 transition-all shadow-lg"
            >
              Crear Categoría
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
};

const AssetModal: React.FC<{ onClose: () => void, onCreated?: (asset: BrandAsset) => void, categoryId: string, clientId: string }> = ({ onClose, onCreated, categoryId, clientId }) => {
  const [type, setType] = useState<BrandAssetType>('image');
  const [name, setName] = useState('');
  const [value, setValue] = useState('');
  const [desc, setDesc] = useState('');
  const [fontFamily, setFontFamily] = useState('');

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const id = Math.random().toString(36).substr(2, 9);
    const newAsset: BrandAsset = {
      id,
      categoryId,
      clientId,
      name,
      type,
      value,
      description: desc,
      metadata: type === 'font' ? { family: fontFamily } : {},
      createdAt: new Date().toISOString()
    };
    await setDoc(doc(db, 'brand_assets', id), newAsset);
    invalidateFsCache(`brand_assets_${categoryId}`);
    onCreated?.(newAsset);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
      <motion.div 
        initial={{ opacity: 0 }} 
        animate={{ opacity: 1 }} 
        exit={{ opacity: 0 }} 
        onClick={onClose}
        className="absolute inset-0 bg-slate-900/60 backdrop-blur-md" 
      />
      
      <motion.div 
        initial={{ scale: 0.9, y: 20 }}
        animate={{ scale: 1, y: 0 }}
        exit={{ scale: 0.9, y: 20 }}
        className="relative w-full max-w-xl bg-white rounded-[40px] shadow-2xl overflow-hidden"
      >
        <div className="p-10 bg-slate-50 border-b border-slate-200">
          <h2 className="text-3xl font-black text-[#0F172A] italic uppercase tracking-tighter leading-none">Añadir Recurso</h2>
          <div className="flex gap-2 mt-4">
            {(['image', 'color', 'font', 'text', 'link', 'file'] as BrandAssetType[]).map(t => (
              <button
                key={t}
                onClick={() => setType(t)}
                className={`px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${type === t ? 'bg-blue-600 text-white shadow-lg shadow-blue-900/20' : 'bg-white text-slate-400 hover:text-slate-600 border border-slate-200'}`}
              >
                {t === 'image' && 'Imagen'}
                {t === 'color' && 'Color'}
                {t === 'font' && 'Fuente'}
                {t === 'text' && 'Texto'}
                {t === 'link' && 'Link'}
                {t === 'file' && 'Archivo'}
              </button>
            ))}
          </div>
        </div>

        <form onSubmit={handleSave} className="p-10 space-y-6">
          <div className="space-y-2">
            <label className="text-[10px] font-black text-[#0F172A] uppercase tracking-widest ml-4">Nombre del recurso</label>
            <input 
              required
              value={name}
              onChange={e => setName(e.target.value)}
              className="w-full h-16 px-8 bg-slate-50 rounded-[20px] border border-slate-200 focus:border-blue-500 outline-none transition-all font-bold text-[#0F172A]"
              placeholder="Ej: Logo Principal, Color Primario..."
            />
          </div>

          <div className="space-y-2">
            <label className="text-[10px] font-black text-[#0F172A] uppercase tracking-widest ml-4">
              {type === 'color' ? 'Valor Hexadecimal' : (type === 'font' ? 'Texto de Muestra' : (type === 'text' ? 'Contenido' : 'URL'))}
            </label>
            {type === 'color' ? (
              <div className="flex gap-4">
                <input 
                  type="color"
                  value={value || '#000000'}
                  onChange={e => setValue(e.target.value)}
                  className="w-16 h-16 rounded-xl overflow-hidden border-none"
                />
                <input 
                  required
                  value={value}
                  onChange={e => setValue(e.target.value)}
                  className="flex-1 h-16 px-8 bg-slate-50 rounded-[20px] border border-slate-200 focus:border-blue-500 outline-none transition-all font-mono font-bold text-[#0F172A]"
                  placeholder="#000000"
                />
              </div>
            ) : type === 'text' ? (
              <textarea 
                required
                value={value}
                onChange={e => setValue(e.target.value)}
                className="w-full p-8 bg-slate-50 rounded-[20px] border border-slate-200 focus:border-blue-500 outline-none transition-all font-bold text-[#0F172A] min-h-[120px]"
                placeholder="Escribe el lineamiento aquí..."
              />
            ) : (
              <input 
                required
                value={value}
                onChange={e => setValue(e.target.value)}
                className="w-full h-16 px-8 bg-slate-50 rounded-[20px] border border-slate-200 focus:border-blue-500 outline-none transition-all font-bold text-[#0F172A]"
                placeholder={type === 'font' ? 'AaBbCc...' : 'https://...'}
              />
            )}
          </div>

          {type === 'font' && (
            <div className="space-y-2">
              <label className="text-[10px] font-black text-[#0F172A] uppercase tracking-widest ml-4">Nombre de la Familia tipográfica</label>
              <input 
                value={fontFamily}
                onChange={e => setFontFamily(e.target.value)}
                className="w-full h-16 px-8 bg-slate-50 rounded-[20px] border border-slate-200 focus:border-blue-500 outline-none transition-all font-bold text-[#0F172A]"
                placeholder="Ej: Inter, Space Grotesk..."
              />
            </div>
          )}

          <div className="space-y-2">
            <label className="text-[10px] font-black text-[#0F172A] uppercase tracking-widest ml-4">Descripción (opcional)</label>
            <input 
              value={desc}
              onChange={e => setDesc(e.target.value)}
              className="w-full h-16 px-8 bg-slate-50 rounded-[20px] border border-slate-200 focus:border-blue-500 outline-none transition-all font-bold text-[#0F172A]"
              placeholder="¿Para qué sirve este recurso?"
            />
          </div>

          <div className="flex gap-4 pt-4">
            <button 
              type="button"
              onClick={onClose}
              className="flex-1 py-4 bg-slate-100 text-slate-500 rounded-[20px] font-black uppercase italic tracking-tighter text-sm hover:bg-slate-200 transition-all"
            >
              Cancelar
            </button>
            <button 
              type="submit"
              className="flex-1 py-4 bg-blue-600 text-white rounded-[20px] font-black uppercase italic tracking-tighter text-sm hover:bg-blue-700 transition-all shadow-lg shadow-blue-900/20"
            >
              Guardar Recurso
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
};
