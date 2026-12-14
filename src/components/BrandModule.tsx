import React, { useState, useEffect, useMemo } from 'react';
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
  Building2,
  UserCheck,
  Film,
  X
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { doc, setDoc, deleteDoc, collection, query, where } from 'firebase/firestore';
import { toast } from 'sonner';
import { db } from '../services/firebase';
import { getDocsSmart, invalidateFsCache, FS_TTL_STATIC, FS_TTL_OPERATIONAL } from '../services/firestoreCache';
import { BrandCategory, BrandAsset, BrandAssetType, Client, User } from '../types';
import { GooglePhotosSection } from './GooglePhotosSection';

interface BrandModuleProps {
  activeClientId: string;
  clients: Client[];
  activeQuarter: string;
  users?: User[];
  onSelectClient?: (clientId: string) => void;
}

type BrandMenuId = 'elementos_graficos' | 'marca_personal' | 'historias';

interface SubcategoryDef {
  id: string;
  name: string;
  defaultType: BrandAssetType;
}

interface BrandMenuDef {
  id: BrandMenuId;
  name: string;
  subtitle: string;
  cover: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
  kind: 'subcategories' | 'stories';
  subcategories?: SubcategoryDef[];
}

const DEFAULT_STORY_COVER =
  'https://images.unsplash.com/photo-1611162617474-5b21e879e113?q=80&w=800&auto=format&fit=crop';

const BRAND_MENUS: BrandMenuDef[] = [
  {
    id: 'elementos_graficos',
    name: 'Elementos Gráficos',
    subtitle: 'Logos, Fuentes, Colores, Iconos, Gráficos y Voz de la marca',
    cover: 'https://images.unsplash.com/photo-1626785774573-4b799315345d?q=80&w=800&auto=format&fit=crop',
    icon: Component,
    kind: 'subcategories',
    subcategories: [
      { id: 'logos', name: 'Logos', defaultType: 'image' },
      { id: 'fuentes', name: 'Fuentes', defaultType: 'font' },
      { id: 'colores', name: 'Colores', defaultType: 'color' },
      { id: 'iconos', name: 'Iconos', defaultType: 'image' },
      { id: 'graficos', name: 'Gráficos', defaultType: 'image' },
      { id: 'voz_de_la_marca', name: 'Voz de la marca', defaultType: 'text' },
    ],
  },
  {
    id: 'marca_personal',
    name: 'Marca Personal',
    subtitle: 'Fotos, Plantillas, ACM, Prebuying y Prelisting',
    cover: 'https://images.unsplash.com/photo-1586717791821-3f44a563cc4c?q=80&w=800&auto=format&fit=crop',
    icon: UserCheck,
    kind: 'subcategories',
    subcategories: [
      { id: 'fotos', name: 'Fotos', defaultType: 'image' },
      { id: 'plantillas', name: 'Plantillas', defaultType: 'link' },
      { id: 'acm', name: 'ACM', defaultType: 'file' },
      { id: 'prebuying', name: 'Prebuying', defaultType: 'file' },
      { id: 'prelisting', name: 'Prelisting', defaultType: 'file' },
    ],
  },
  {
    id: 'historias',
    name: 'Historias',
    subtitle: 'Links y títulos de historias destacadas',
    cover: 'https://images.unsplash.com/photo-1614850523296-d8c1af93d400?q=80&w=800&auto=format&fit=crop',
    icon: Film,
    kind: 'stories',
  },
];

const SUBCATEGORY_TO_MENU: Record<string, BrandMenuId> = {};
BRAND_MENUS.forEach((menu) => {
  menu.subcategories?.forEach((sub) => {
    SUBCATEGORY_TO_MENU[sub.id] = menu.id;
  });
});

function resolveAssetLocation(
  asset: BrandAsset,
  legacyCategoryNameById: Record<string, string>
): { menuId: BrandMenuId; subcategoryId: string | null } {
  const metaMenu = asset.metadata?.menuId as BrandMenuId | undefined;
  const metaSub = asset.metadata?.subcategoryId as string | undefined;

  if (metaMenu === 'historias') {
    return { menuId: 'historias', subcategoryId: null };
  }
  if (metaSub && SUBCATEGORY_TO_MENU[metaSub]) {
    return { menuId: SUBCATEGORY_TO_MENU[metaSub], subcategoryId: metaSub };
  }

  const catIdLower = (asset.categoryId || '').toLowerCase();
  const catNameLower = (legacyCategoryNameById[asset.categoryId] || '').toLowerCase();
  const combined = `${catIdLower} ${catNameLower}`.trim();

  if (combined.includes('historia') || combined.includes('story') || combined.includes('stories')) {
    return { menuId: 'historias', subcategoryId: null };
  }

  // Exact or canonical subcategory suffixes
  for (const [subId, menuId] of Object.entries(SUBCATEGORY_TO_MENU)) {
    const subSpace = subId.replace(/_/g, ' ');
    if (
      catIdLower.endsWith(`_${subId}`) ||
      catNameLower === subSpace ||
      catNameLower === subId
    ) {
      return { menuId, subcategoryId: subId };
    }
  }

  // Legacy category name mapping
  if (combined.includes('voz')) return { menuId: 'elementos_graficos', subcategoryId: 'voz_de_la_marca' };
  if (combined.includes('icono')) return { menuId: 'elementos_graficos', subcategoryId: 'iconos' };
  if (combined.includes('prebuying') || combined.includes('pre-buying')) {
    return { menuId: 'marca_personal', subcategoryId: 'prebuying' };
  }
  if (combined.includes('prelisting') || combined.includes('pre-listing')) {
    return { menuId: 'marca_personal', subcategoryId: 'prelisting' };
  }
  if (combined.includes('acm')) return { menuId: 'marca_personal', subcategoryId: 'acm' };
  if (combined.includes('plantilla') || combined.includes('template') || combined.includes('acceso')) {
    return { menuId: 'marca_personal', subcategoryId: 'plantillas' };
  }
  if (combined.includes('foto') || combined.includes('photo')) {
    return { menuId: 'marca_personal', subcategoryId: 'fotos' };
  }
  if (combined.includes('logos_colores_fuentes') || combined.includes('logos, colores')) {
    if (asset.type === 'color') return { menuId: 'elementos_graficos', subcategoryId: 'colores' };
    if (asset.type === 'font') return { menuId: 'elementos_graficos', subcategoryId: 'fuentes' };
    if (asset.type === 'text') return { menuId: 'elementos_graficos', subcategoryId: 'voz_de_la_marca' };
    return { menuId: 'elementos_graficos', subcategoryId: 'logos' };
  }
  if (combined.includes('logo')) return { menuId: 'elementos_graficos', subcategoryId: 'logos' };
  if (combined.includes('fuente') || combined.includes('tipograf') || combined.includes('font')) {
    return { menuId: 'elementos_graficos', subcategoryId: 'fuentes' };
  }
  if (combined.includes('color') || combined.includes('paleta')) {
    return { menuId: 'elementos_graficos', subcategoryId: 'colores' };
  }
  if (combined.includes('elementos_graficos') || combined.includes('elementos gráficos') || combined.includes('grafico') || combined.includes('gráfico')) {
    if (asset.type === 'color') return { menuId: 'elementos_graficos', subcategoryId: 'colores' };
    if (asset.type === 'font') return { menuId: 'elementos_graficos', subcategoryId: 'fuentes' };
    if (asset.type === 'text') return { menuId: 'elementos_graficos', subcategoryId: 'voz_de_la_marca' };
    return { menuId: 'elementos_graficos', subcategoryId: 'graficos' };
  }
  if (combined.includes('marca personal') || combined.includes('marca_personal')) {
    return { menuId: 'marca_personal', subcategoryId: 'fotos' };
  }

  // Fallback by asset type
  if (asset.type === 'color') return { menuId: 'elementos_graficos', subcategoryId: 'colores' };
  if (asset.type === 'font') return { menuId: 'elementos_graficos', subcategoryId: 'fuentes' };
  if (asset.type === 'text') return { menuId: 'elementos_graficos', subcategoryId: 'voz_de_la_marca' };
  return { menuId: 'elementos_graficos', subcategoryId: 'graficos' };
}

export const BrandModule: React.FC<BrandModuleProps> = ({
  activeClientId,
  clients,
  users = [],
  onSelectClient
}) => {
  const [legacyCategoryNameById, setLegacyCategoryNameById] = useState<Record<string, string>>({});
  const [allAssets, setAllAssets] = useState<BrandAsset[]>([]);
  const [selectedMenuId, setSelectedMenuId] = useState<BrandMenuId | null>(null);
  const [selectedSubcategoryId, setSelectedSubcategoryId] = useState<string>('');
  const [isAddingAsset, setIsAddingAsset] = useState(false);
  const [isAddingStory, setIsAddingStory] = useState(false);
  const [selectedAsset, setSelectedAsset] = useState<BrandAsset | null>(null);
  const [isLoading, setIsLoading] = useState(true);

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
    setSelectedMenuId(null);
    setSelectedSubcategoryId('');
    setSelectedAsset(null);
    setIsAddingAsset(false);
    setIsAddingStory(false);
    setAllAssets([]);
    setLegacyCategoryNameById({});
    setIsLoading(resolvedClientId !== 'all');
  }, [resolvedClientId]);

  // Read-only legacy brand_categories lookup (cached 6h) so existing assets still resolve to the new 3 menus
  useEffect(() => {
    if (!resolvedClientId || resolvedClientId === 'all' || candidateClientIds.length === 0) return;
    let cancelled = false;

    const q = candidateClientIds.length === 1
      ? query(collection(db, 'brand_categories'), where('clientId', '==', candidateClientIds[0]))
      : query(collection(db, 'brand_categories'), where('clientId', 'in', candidateClientIds));

    getDocsSmart<BrandCategory>(q, `brand_categories_${resolvedClientId}`, { ttlMs: FS_TTL_STATIC })
      .then((docs) => {
        if (cancelled) return;
        const map: Record<string, string> = {};
        docs.forEach(data => {
          if (data?.name) map[data.id] = data.name;
        });
        setLegacyCategoryNameById(map);
      })
      .catch((error) => {
        console.warn('Firestore warning reading legacy brand_categories lookup:', error);
      });

    return () => { cancelled = true; };
  }, [resolvedClientId, candidateClientIds.join('|')]);

  // Cache-first fetch for brand_assets belonging to the active company
  useEffect(() => {
    if (!resolvedClientId || resolvedClientId === 'all' || candidateClientIds.length === 0) {
      setIsLoading(false);
      return;
    }
    let cancelled = false;

    const q = candidateClientIds.length === 1
      ? query(collection(db, 'brand_assets'), where('clientId', '==', candidateClientIds[0]))
      : query(collection(db, 'brand_assets'), where('clientId', 'in', candidateClientIds));

    getDocsSmart<BrandAsset>(q, `brand_assets_${resolvedClientId}`, { ttlMs: FS_TTL_OPERATIONAL })
      .then((docs) => {
        if (cancelled) return;
        const sorted = [...docs].sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
        setAllAssets(sorted);
        setIsLoading(false);
      })
      .catch((error) => {
        if (cancelled) return;
        console.warn('Firestore error loading brand assets:', error);
        toast.error('No se pudieron cargar los recursos de ADN de Marca');
        setIsLoading(false);
      });

    return () => { cancelled = true; };
  }, [resolvedClientId, candidateClientIds.join('|')]);

  const activeMenu = useMemo(
    () => BRAND_MENUS.find(m => m.id === selectedMenuId) || null,
    [selectedMenuId]
  );

  // Ensure a valid subcategory is selected when opening a subcategory-based menu
  useEffect(() => {
    if (activeMenu?.kind === 'subcategories' && activeMenu.subcategories?.length) {
      const exists = activeMenu.subcategories.some(s => s.id === selectedSubcategoryId);
      if (!exists) {
        setSelectedSubcategoryId(activeMenu.subcategories[0].id);
      }
    }
  }, [activeMenu, selectedSubcategoryId]);

  const activeSubcategory = useMemo(() => {
    if (!activeMenu?.subcategories) return null;
    return activeMenu.subcategories.find(s => s.id === selectedSubcategoryId) || activeMenu.subcategories[0] || null;
  }, [activeMenu, selectedSubcategoryId]);

  const groupedCounts = useMemo(() => {
    const byMenu: Record<BrandMenuId, number> = {
      elementos_graficos: 0,
      marca_personal: 0,
      historias: 0,
    };
    const bySubcategory: Record<string, number> = {};

    allAssets.forEach((asset) => {
      const loc = resolveAssetLocation(asset, legacyCategoryNameById);
      byMenu[loc.menuId] = (byMenu[loc.menuId] || 0) + 1;
      if (loc.subcategoryId) {
        bySubcategory[loc.subcategoryId] = (bySubcategory[loc.subcategoryId] || 0) + 1;
      }
    });

    return { byMenu, bySubcategory };
  }, [allAssets, legacyCategoryNameById]);

  const visibleSubcategoryAssets = useMemo(() => {
    if (!activeMenu || activeMenu.kind !== 'subcategories' || !activeSubcategory) return [];
    return allAssets.filter((asset) => {
      const loc = resolveAssetLocation(asset, legacyCategoryNameById);
      return loc.menuId === activeMenu.id && loc.subcategoryId === activeSubcategory.id;
    });
  }, [allAssets, legacyCategoryNameById, activeMenu, activeSubcategory]);

  const storyAssets = useMemo(() => {
    return allAssets.filter((asset) => {
      const loc = resolveAssetLocation(asset, legacyCategoryNameById);
      return loc.menuId === 'historias';
    });
  }, [allAssets, legacyCategoryNameById]);

  const handleOpenMenu = (menu: BrandMenuDef) => {
    setSelectedMenuId(menu.id);
    if (menu.kind === 'subcategories' && menu.subcategories?.length) {
      setSelectedSubcategoryId(menu.subcategories[0].id);
    } else {
      setSelectedSubcategoryId('');
    }
  };

  const handleDeleteStory = async (id: string) => {
    if (confirm('¿Eliminar historia?')) {
      try {
        setAllAssets(prev => prev.filter(a => a.id !== id));
        await deleteDoc(doc(db, 'brand_assets', id));
        invalidateFsCache('brand_assets_');
        toast.success('Historia eliminada');
      } catch (err) {
        console.error(err);
        toast.error('Error al eliminar la historia');
      }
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
        {!activeMenu ? (
          <div className="space-y-10">
            <motion.div
              key="grid"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="grid grid-cols-1 md:grid-cols-3 gap-6"
            >
              {isLoading && allAssets.length === 0 ? (
                [0, 1, 2].map((skeletonIdx) => (
                  <div key={skeletonIdx} className="h-36 bg-slate-100 animate-pulse rounded-[28px] border border-slate-200" />
                ))
              ) : (
                BRAND_MENUS.map((menu) => {
                  const IconComponent = menu.icon;
                  const count = groupedCounts.byMenu[menu.id] || 0;
                  return (
                    <motion.div
                      key={menu.id}
                      layoutId={`menu-${menu.id}`}
                      onClick={() => handleOpenMenu(menu)}
                      className="group relative h-36 bg-white rounded-[28px] border border-slate-200 shadow-sm hover:shadow-xl transition-all overflow-hidden cursor-pointer"
                    >
                      <img
                        src={menu.cover}
                        alt={menu.name}
                        className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-700"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-slate-900/90 via-slate-900/45 to-slate-900/15" />

                      <div className="absolute top-3.5 left-5 right-5 flex items-center justify-between">
                        <div className="p-2 rounded-xl bg-white/15 backdrop-blur-md text-white border border-white/20">
                          <IconComponent size={16} />
                        </div>
                        <span className="px-2.5 py-1 rounded-lg bg-white/15 backdrop-blur-md text-white text-[10px] font-black uppercase tracking-wider border border-white/20">
                          {count} {count === 1 ? 'recurso' : 'recursos'}
                        </span>
                      </div>

                      <div className="absolute bottom-3.5 left-5 right-5">
                        <h3 className="text-lg font-black text-white italic uppercase tracking-tighter leading-tight mb-1 truncate">
                          {menu.name}
                        </h3>
                        <div className="flex items-center gap-2">
                          <div className="h-1 w-7 bg-blue-500 rounded-full shrink-0" />
                          <p className="text-[10px] font-bold text-white/80 uppercase tracking-wider truncate">
                            {menu.subtitle}
                          </p>
                        </div>
                      </div>
                    </motion.div>
                  );
                })
              )}
            </motion.div>

            {/* Google Photos section directly beneath the 3 predetermined menus */}
            <div className="pt-8 border-t border-slate-200/60">
              <GooglePhotosSection clientId={resolvedClientId} candidateClientIds={candidateClientIds} />
            </div>
          </div>
        ) : activeMenu.kind === 'stories' ? (
          <motion.div
            key="stories-view"
            initial={{ opacity: 0, x: 50 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -50 }}
            className="bg-white rounded-3xl sm:rounded-[40px] border border-slate-200 shadow-sm overflow-hidden"
          >
            <div className="p-4 sm:p-6 md:p-8 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4 sm:gap-6 bg-slate-50/50">
              <div className="flex items-center gap-3 sm:gap-6 min-w-0">
                <button
                  onClick={() => setSelectedMenuId(null)}
                  className="p-3 sm:p-4 bg-white text-[#0F172A] rounded-2xl sm:rounded-3xl shadow-sm hover:shadow-xl hover:scale-110 transition-all cursor-pointer shrink-0"
                >
                  <ChevronLeft size={22} />
                </button>
                <div className="min-w-0">
                  <h2 className="text-2xl sm:text-3xl font-black text-[#0F172A] italic uppercase tracking-tighter leading-none">
                    Historias
                  </h2>
                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-2 italic truncate">
                    Álbumes y links de historias • {activeCompanyName}
                  </p>
                </div>
              </div>

              <button
                onClick={() => setIsAddingStory(true)}
                className="w-full sm:w-auto justify-center px-5 sm:px-8 py-3 sm:py-4 bg-[#0F172A] text-white rounded-2xl sm:rounded-[24px] font-black uppercase italic tracking-tighter text-sm flex items-center gap-2 hover:bg-blue-600 hover:scale-[1.02] active:scale-95 transition-all shadow-xl shadow-blue-900/10 cursor-pointer"
              >
                <Plus size={18} />
                Agregar Historia
              </button>
            </div>

            <div className="p-4 sm:p-8 md:p-12 min-h-[300px] sm:min-h-[420px]">
              {storyAssets.length === 0 ? (
                <div className="text-center py-16 border border-dashed border-slate-200 rounded-[32px] bg-slate-50/50">
                  <p className="text-slate-400 font-medium text-xs px-4">
                    No hay historias agregadas todavía. Agrega un link y un título para empezar.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  {storyAssets.map(story => (
                    <a
                      key={story.id}
                      href={story.value}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="group relative h-64 bg-white rounded-3xl sm:rounded-[40px] border border-slate-200 shadow-sm hover:shadow-2xl transition-all overflow-hidden cursor-pointer block"
                    >
                      <img
                        src={story.metadata?.coverUrl || DEFAULT_STORY_COVER}
                        alt={story.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-700 bg-slate-100"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-slate-900/80 via-slate-900/20 to-transparent" />

                      <div className="absolute bottom-6 left-6 right-6 sm:left-8 sm:right-8">
                        <h3 className="text-xl font-black text-white italic uppercase tracking-tighter leading-none mb-2 truncate">
                          {story.name}
                        </h3>
                        <div className="flex items-center gap-2">
                          <div className="h-1 w-8 bg-blue-500 rounded-full" />
                          <p className="text-[10px] font-bold text-white/70 uppercase tracking-widest italic flex items-center gap-1">
                            Abrir Historia <ExternalLink size={10} />
                          </p>
                        </div>
                      </div>

                      <button
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          handleDeleteStory(story.id);
                        }}
                        className="absolute top-4 right-4 sm:top-6 sm:right-6 p-2.5 bg-red-500/90 text-white hover:bg-red-600 rounded-2xl opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-all hover:scale-105 z-10 cursor-pointer"
                        title="Eliminar historia"
                      >
                        <Trash2 size={14} />
                      </button>
                    </a>
                  ))}
                </div>
              )}
            </div>
          </motion.div>
        ) : (
          <motion.div
            key="details"
            initial={{ opacity: 0, x: 50 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -50 }}
            className="bg-white rounded-3xl sm:rounded-[40px] border border-slate-200 shadow-sm overflow-hidden"
          >
            <div className="p-4 sm:p-6 md:p-8 border-b border-slate-100 space-y-5 sm:space-y-6 bg-slate-50/50">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 sm:gap-6">
                <div className="flex items-center gap-3 sm:gap-6 min-w-0">
                  <button
                    onClick={() => setSelectedMenuId(null)}
                    className="p-3 sm:p-4 bg-white text-[#0F172A] rounded-2xl sm:rounded-3xl shadow-sm hover:shadow-xl hover:scale-110 transition-all cursor-pointer shrink-0"
                  >
                    <ChevronLeft size={22} />
                  </button>
                  <div className="min-w-0">
                    <h2 className="text-2xl sm:text-3xl font-black text-[#0F172A] italic uppercase tracking-tighter leading-none truncate">
                      {activeMenu.name}
                    </h2>
                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-2 italic truncate">
                      Lineamiento • {activeCompanyName}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3 w-full sm:w-auto">
                  <button
                    onClick={() => setIsAddingAsset(true)}
                    className="w-full sm:w-auto justify-center px-5 sm:px-8 py-3 sm:py-4 bg-[#0F172A] text-white rounded-2xl sm:rounded-[24px] font-black uppercase italic tracking-tighter text-sm flex items-center gap-2 hover:bg-blue-600 hover:scale-[1.02] active:scale-95 transition-all shadow-xl shadow-blue-900/10 cursor-pointer"
                  >
                    <Plus size={18} />
                    Añadir {activeSubcategory?.name || 'Recurso'}
                  </button>
                </div>
              </div>

              {/* Subcategories Navigation */}
              {activeMenu.subcategories && (
                <div className="flex flex-wrap items-center gap-2 pt-2">
                  {activeMenu.subcategories.map((sub) => {
                    const isActive = activeSubcategory?.id === sub.id;
                    const count = groupedCounts.bySubcategory[sub.id] || 0;
                    return (
                      <button
                        key={sub.id}
                        type="button"
                        onClick={() => setSelectedSubcategoryId(sub.id)}
                        className={`px-3 sm:px-4 py-2 sm:py-2.5 rounded-2xl text-[11px] sm:text-xs font-black uppercase tracking-wider transition-all flex items-center gap-2 cursor-pointer ${
                          isActive
                            ? 'bg-[#0F172A] text-white shadow-md'
                            : 'bg-white text-slate-500 hover:text-[#0F172A] border border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        <span>{sub.name}</span>
                        <span
                          className={`px-1.5 py-0.5 rounded-lg text-[10px] ${
                            isActive ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-500'
                          }`}
                        >
                          {count}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="p-4 sm:p-8 md:p-12 min-h-[300px] sm:min-h-[420px]">
              {visibleSubcategoryAssets.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-20 opacity-30 text-center">
                  <Filter size={60} className="mb-6" />
                  <p className="font-black uppercase italic tracking-tighter text-lg sm:text-xl">
                    Sin recursos en {activeSubcategory?.name || activeMenu.name}
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-6">
                  {visibleSubcategoryAssets.map((asset) => (
                    <AssetCard
                      key={asset.id}
                      asset={asset}
                      onClick={() => setSelectedAsset(asset)}
                      onDeleted={(deletedId) => setAllAssets(prev => prev.filter(a => a.id !== deletedId))}
                    />
                  ))}
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Modals for Asset and Story creation */}
      <AnimatePresence>
        {isAddingAsset && activeMenu && activeSubcategory && (
          <AssetModal
            onClose={() => setIsAddingAsset(false)}
            onCreated={(newAsset) =>
              setAllAssets(prev => (prev.some(a => a.id === newAsset.id) ? prev : [newAsset, ...prev]))
            }
            categoryId={`${resolvedClientId}_${activeSubcategory.id}`}
            clientId={resolvedClientId}
            menuId={activeMenu.id}
            subcategoryId={activeSubcategory.id}
            subcategoryName={activeSubcategory.name}
            defaultType={activeSubcategory.defaultType}
          />
        )}
        {isAddingStory && (
          <StoryModal
            onClose={() => setIsAddingStory(false)}
            onCreated={(newStory) =>
              setAllAssets(prev => (prev.some(a => a.id === newStory.id) ? prev : [newStory, ...prev]))
            }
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

const StoryModal: React.FC<{
  onClose: () => void;
  onCreated?: (story: BrandAsset) => void;
  clientId: string;
}> = ({ onClose, onCreated, clientId }) => {
  const [title, setTitle] = useState('');
  const [storyUrl, setStoryUrl] = useState('');
  const [autodetectedCover, setAutodetectedCover] = useState('');
  const [isLoadingInfo, setIsLoadingInfo] = useState(false);

  useEffect(() => {
    if (!storyUrl) {
      setAutodetectedCover('');
      return;
    }
    const isGooglePhotos = storyUrl.includes('photos.app.goo.gl') || storyUrl.includes('photos.google.com');
    if (!isGooglePhotos) return;

    const timer = setTimeout(async () => {
      setIsLoadingInfo(true);
      try {
        const response = await fetch(`/api/google-photos/info?url=${encodeURIComponent(storyUrl)}`);
        if (response.ok) {
          const data = await response.json();
          if (data.success) {
            setAutodetectedCover(data.coverUrl);
            if (!title && data.name) {
              setTitle(data.name);
            }
          }
        }
      } catch (err) {
        console.error('Error auto-fetching story cover:', err);
      } finally {
        setIsLoadingInfo(false);
      }
    }, 800);

    return () => clearTimeout(timer);
  }, [storyUrl]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!storyUrl.trim() || !title.trim()) return;

    setIsLoadingInfo(true);
    let cover = autodetectedCover;
    const isGooglePhotos = storyUrl.includes('photos.app.goo.gl') || storyUrl.includes('photos.google.com');

    if (!cover && isGooglePhotos) {
      try {
        const response = await fetch(`/api/google-photos/info?url=${encodeURIComponent(storyUrl)}`);
        if (response.ok) {
          const data = await response.json();
          if (data.coverUrl) cover = data.coverUrl;
        }
      } catch (err) {
        console.error(err);
      }
    }

    if (!cover) {
      cover = DEFAULT_STORY_COVER;
    }

    const id = `story_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const newStory: BrandAsset = {
      id,
      categoryId: `${clientId}_historias`,
      clientId,
      name: title.trim(),
      type: 'link',
      value: storyUrl.trim(),
      metadata: {
        menuId: 'historias',
        coverUrl: cover,
      },
      createdAt: new Date().toISOString(),
    };

    try {
      await setDoc(doc(db, 'brand_assets', id), newStory);
      invalidateFsCache('brand_assets_');
      onCreated?.(newStory);
      toast.success('Historia guardada');
      onClose();
    } catch (err) {
      console.error(err);
      toast.error('No se pudo guardar la historia');
    } finally {
      setIsLoadingInfo(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-[#0F172A]/40 backdrop-blur-sm z-50 flex items-center justify-center p-2.5 sm:p-4">
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="bg-white rounded-3xl sm:rounded-[32px] border border-slate-100 p-5 sm:p-8 w-full max-w-md shadow-2xl relative max-h-[92dvh] overflow-y-auto"
      >
        <button
          onClick={onClose}
          className="absolute top-4 right-4 sm:top-6 sm:right-6 p-2 text-slate-400 hover:bg-slate-100 rounded-xl transition-all"
        >
          <X size={18} />
        </button>

        <div className="mb-6">
          <h4 className="text-2xl font-black text-[#0F172A] italic uppercase tracking-tighter">Nueva Historia</h4>
          <p className="text-slate-400 font-medium text-xs mt-1 font-sans">
            Carga el link y un título para guardar el acceso directo a la historia.
          </p>
        </div>

        <form onSubmit={handleSave} className="space-y-5">
          <div className="space-y-1.5">
            <label className="text-[9px] font-black uppercase text-slate-400 tracking-wider">Link (URL)</label>
            <input
              type="url"
              value={storyUrl}
              onChange={e => setStoryUrl(e.target.value)}
              placeholder="https://..."
              required
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-xs font-bold outline-none focus:border-blue-500 transition-all text-slate-700 font-sans"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex justify-between items-center">
              <label className="text-[9px] font-black uppercase text-slate-400 tracking-wider">Título</label>
              {isLoadingInfo && (
                <span className="text-[9px] font-bold text-blue-600 animate-pulse uppercase tracking-wider">
                  Cargando vista previa...
                </span>
              )}
            </div>
            <input
              type="text"
              value={title}
              onChange={e => setTitle(e.target.value)}
              placeholder="Ej. Historias Destacadas Mayo"
              required
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-xs font-bold outline-none focus:border-blue-500 transition-all text-slate-700 font-sans"
            />
          </div>

          {autodetectedCover && (
            <div className="space-y-2">
              <label className="text-[9px] font-black uppercase text-slate-400 tracking-wider block">Portada Detectada</label>
              <div className="relative aspect-video rounded-2xl overflow-hidden bg-slate-100 border border-slate-200">
                <img src={autodetectedCover} alt="Portada detectada" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={isLoadingInfo}
            className="w-full bg-[#0F172A] hover:bg-blue-600 disabled:bg-slate-400 text-white rounded-xl py-3.5 text-xs font-black uppercase tracking-widest transition-all shadow-lg flex items-center justify-center gap-2 cursor-pointer"
          >
            {isLoadingInfo ? 'Guardando...' : 'Guardar Historia'}
          </button>
        </form>
      </motion.div>
    </div>
  );
};

const AssetCard: React.FC<{ asset: BrandAsset; onClick: () => void; onDeleted?: (id: string) => void }> = ({
  asset,
  onClick,
  onDeleted,
}) => {
  const handleDelete = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (confirm('¿Eliminar este recurso?')) {
      try {
        onDeleted?.(asset.id);
        await deleteDoc(doc(db, 'brand_assets', asset.id));
        invalidateFsCache('brand_assets_');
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

const AssetDetailModal: React.FC<{ asset: BrandAsset; onClose: () => void }> = ({ asset, onClose }) => {
  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    toast.success('Copiado al portapapeles');
  };

  return (
    <div className="fixed inset-0 z-[110] flex items-center justify-center p-2.5 sm:p-4">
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
        className="relative w-full max-w-lg bg-white rounded-3xl sm:rounded-[40px] shadow-2xl overflow-hidden max-h-[92dvh] flex flex-col"
      >
        <div className="p-5 sm:p-8 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 sm:gap-4 min-w-0">
            <div className="p-2.5 sm:p-3 bg-white rounded-2xl text-blue-600 shadow-sm shrink-0">
              {asset.type === 'color' && <Palette size={22} />}
              {asset.type === 'image' && <ImageIcon size={22} />}
              {asset.type === 'link' && <LinkIcon size={22} />}
              {asset.type === 'font' && <Type size={22} />}
              {asset.type === 'text' && <FileText size={22} />}
              {asset.type === 'file' && <Download size={22} />}
            </div>
            <div className="min-w-0">
              <h2 className="text-xl sm:text-2xl font-black text-[#0F172A] italic uppercase tracking-tighter leading-none truncate">{asset.name}</h2>
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-2 italic">
                {asset.type === 'color'
                  ? 'Color de marca'
                  : asset.type === 'image'
                    ? 'Recurso visual'
                    : asset.type === 'link'
                      ? 'Acceso directo'
                      : asset.type === 'font'
                        ? 'Tipografía'
                        : asset.type === 'text'
                          ? 'Lineamiento'
                          : 'Archivo'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2.5 sm:p-3 bg-white text-slate-400 hover:text-slate-600 rounded-2xl shadow-sm transition-all shrink-0"
          >
            <Plus size={20} className="rotate-45" />
          </button>
        </div>

        <div className="p-5 sm:p-8 space-y-6 sm:space-y-8 overflow-y-auto flex-1">
          {asset.type === 'color' && (
            <div className="space-y-6">
              <div
                className="w-full h-32 rounded-[32px] shadow-inner border border-slate-100 flex items-center justify-center"
                style={{ backgroundColor: asset.value }}
              >
                <span className="text-sm font-black uppercase tracking-widest px-4 py-2 rounded-full bg-white/20 backdrop-blur-md border border-white/30 text-white mix-blend-difference">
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
                  <p className="text-sm font-black text-[#0F172A] mt-4 uppercase tracking-tighter italic">
                    Familia: {asset.metadata.family}
                  </p>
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

        <div className="p-5 sm:p-8 bg-slate-50 border-t border-slate-200 shrink-0">
          <button
            onClick={onClose}
            className="w-full py-3.5 sm:py-4 bg-white text-[#0F172A] border border-slate-200 rounded-[20px] font-black uppercase italic tracking-tighter text-sm hover:bg-slate-100 transition-all"
          >
            Cerrar Detalles
          </button>
        </div>
      </motion.div>
    </div>
  );
};

const AssetModal: React.FC<{
  onClose: () => void;
  onCreated?: (asset: BrandAsset) => void;
  categoryId: string;
  clientId: string;
  menuId: BrandMenuId;
  subcategoryId: string;
  subcategoryName: string;
  defaultType?: BrandAssetType;
}> = ({ onClose, onCreated, categoryId, clientId, menuId, subcategoryId, subcategoryName, defaultType = 'image' }) => {
  const [type, setType] = useState<BrandAssetType>(defaultType);
  const [name, setName] = useState('');
  const [value, setValue] = useState(defaultType === 'color' ? '#0F172A' : '');
  const [desc, setDesc] = useState('');
  const [fontFamily, setFontFamily] = useState('');

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const id = Math.random().toString(36).substr(2, 9);
    const metadata: Record<string, any> = {
      menuId,
      subcategoryId,
    };
    if (type === 'font' && fontFamily.trim()) {
      metadata.family = fontFamily.trim();
    }

    const newAsset: BrandAsset = {
      id,
      categoryId,
      clientId,
      name,
      type,
      value,
      description: desc,
      metadata,
      createdAt: new Date().toISOString(),
    };
    await setDoc(doc(db, 'brand_assets', id), newAsset);
    invalidateFsCache('brand_assets_');
    onCreated?.(newAsset);
    toast.success('Recurso guardado');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-2.5 sm:p-4">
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
        className="relative w-full max-w-xl bg-white rounded-3xl sm:rounded-[40px] shadow-2xl overflow-hidden max-h-[92dvh] overflow-y-auto"
      >
        <div className="p-5 sm:p-8 md:p-10 bg-slate-50 border-b border-slate-200">
          <span className="text-[10px] font-black text-blue-600 uppercase tracking-widest block mb-2">
            {subcategoryName}
          </span>
          <h2 className="text-2xl sm:text-3xl font-black text-[#0F172A] italic uppercase tracking-tighter leading-none">Añadir Recurso</h2>
          <div className="flex flex-wrap gap-2 mt-4">
            {(['image', 'color', 'font', 'text', 'link', 'file'] as BrandAssetType[]).map(t => (
              <button
                key={t}
                type="button"
                onClick={() => setType(t)}
                className={`px-3 sm:px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${
                  type === t
                    ? 'bg-blue-600 text-white shadow-lg shadow-blue-900/20'
                    : 'bg-white text-slate-400 hover:text-slate-600 border border-slate-200'
                }`}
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

        <form onSubmit={handleSave} className="p-5 sm:p-8 md:p-10 space-y-5 sm:space-y-6">
          <div className="space-y-2">
            <label className="text-[10px] font-black text-[#0F172A] uppercase tracking-widest ml-2 sm:ml-4">Nombre del recurso</label>
            <input
              required
              value={name}
              onChange={e => setName(e.target.value)}
              className="w-full h-14 sm:h-16 px-4 sm:px-8 bg-slate-50 rounded-[20px] border border-slate-200 focus:border-blue-500 outline-none transition-all font-bold text-[#0F172A]"
              placeholder={`Ej: ${subcategoryName} principal...`}
            />
          </div>

          <div className="space-y-2">
            <label className="text-[10px] font-black text-[#0F172A] uppercase tracking-widest ml-4">
              {type === 'color' ? 'Valor Hexadecimal' : type === 'font' ? 'Texto de Muestra' : type === 'text' ? 'Contenido' : 'URL'}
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
              <label className="text-[10px] font-black text-[#0F172A] uppercase tracking-widest ml-4">
                Nombre de la Familia tipográfica
              </label>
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
