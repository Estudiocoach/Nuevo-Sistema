import React, { useState, useEffect } from 'react';
import { 
  Plus, 
  Search, 
  Filter, 
  ChevronLeft, 
  ChevronRight,
  Download, 
  Trash2, 
  ExternalLink, 
  Image as ImageIcon, 
  Type, 
  Palette, 
  FileText, 
  Link as LinkIcon, 
  Upload, 
  Copy,
  Layout,
  MessageSquare,
  Smile,
  Component,
  Zap
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { doc, setDoc, deleteDoc, collection, query, where } from 'firebase/firestore';
import { db } from '../services/firebase';
import { getDocsSmart, invalidateFsCache, FS_TTL_OPERATIONAL } from '../services/firestoreCache';
import { BrandCategory, BrandAsset, BrandAssetType, Client } from '../types';
import { GooglePhotosSection } from './GooglePhotosSection';

interface BrandModuleProps {
  activeClientId: string;
  clients: Client[];
  activeQuarter: string;
}

const CATEGORY_DEFAULTS = [
  { id: 'accesos', name: 'Accesos directos', icon: LinkIcon, cover: 'https://images.unsplash.com/photo-1586717791821-3f44a563cc4c?q=80&w=800&auto=format&fit=crop' },
  { id: 'logos_colores_fuentes', name: 'Logos, Colores y Fuentes', icon: Palette, cover: 'https://images.unsplash.com/photo-1626785774573-4b799315345d?q=80&w=800&auto=format&fit=crop' },
  { id: 'elementos_graficos', name: 'Elementos Gráficos', icon: Component, cover: 'https://images.unsplash.com/photo-1614850523296-d8c1af93d400?q=80&w=800&auto=format&fit=crop' },
];

export const BrandModule: React.FC<BrandModuleProps> = ({ activeClientId, clients, activeQuarter }) => {
  const [categories, setCategories] = useState<BrandCategory[]>([]);
  const [assets, setAssets] = useState<BrandAsset[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<BrandCategory | null>(null);
  const [isAddingCategory, setIsAddingCategory] = useState(false);
  const [isAddingAsset, setIsAddingAsset] = useState(false);
  const [selectedAsset, setSelectedAsset] = useState<BrandAsset | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // Load Categories once per activeClientId
  useEffect(() => {
    if (!activeClientId || activeClientId === 'all') return;
    let isMounted = true;

    const loadCategories = async () => {
      try {
        const q = query(
          collection(db, 'brand_categories'),
          where('clientId', '==', activeClientId)
        );
        const fetched = await getDocsSmart<BrandCategory>(q, `brand_categories_${activeClientId}`, { ttlMs: FS_TTL_OPERATIONAL });
        if (!isMounted) return;

        const targetNames = ['Accesos directos', 'Logos, Colores y Fuentes', 'Elementos Gráficos'];
        const filtered = fetched.filter(cat => targetNames.includes(cat.name));

        if (filtered.length < 3) {
          const seeded: BrandCategory[] = [];
          const seedOps = CATEGORY_DEFAULTS.map((cat, idx) => {
            const id = `${activeClientId}_${cat.id}`;
            const catObj: BrandCategory = {
              id,
              clientId: activeClientId,
              name: cat.name,
              coverImage: cat.cover,
              order: idx,
              description: `Repositorio de ${cat.name}`
            };
            seeded.push(catObj);
            return setDoc(doc(db, 'brand_categories', id), catObj, { merge: true });
          });
          await Promise.all(seedOps);
          invalidateFsCache(`brand_categories_${activeClientId}`);
          if (isMounted) {
            setCategories(seeded.sort((a, b) => a.order - b.order));
            setIsLoading(false);
          }
        } else {
          setCategories(filtered.sort((a, b) => a.order - b.order));
          setIsLoading(false);
        }
      } catch (error) {
        console.warn("Firestore error loading brand categories:", error);
        if (isMounted) setIsLoading(false);
      }
    };

    loadCategories();
    return () => { isMounted = false; };
  }, [activeClientId]);

  // Load Assets once per selectedCategory (sort in JS to avoid composite index requirement)
  useEffect(() => {
    if (!selectedCategory) {
      setAssets([]);
      return;
    }
    let isMounted = true;

    const q = query(
      collection(db, 'brand_assets'),
      where('categoryId', '==', selectedCategory.id)
    );

    getDocsSmart<BrandAsset>(q, `brand_assets_${selectedCategory.id}`, { ttlMs: FS_TTL_OPERATIONAL })
      .then((docs) => {
        if (!isMounted) return;
        const sorted = [...docs].sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
        setAssets(sorted);
      })
      .catch((error) => {
        console.warn("Firestore error loading brand assets:", error);
      });

    return () => { isMounted = false; };
  }, [selectedCategory?.id]);

  const handleDeleteCategory = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (confirm('¿Estás seguro de eliminar esta categoría y todos sus recursos?')) {
      setCategories(prev => prev.filter(c => c.id !== id));
      await deleteDoc(doc(db, 'brand_categories', id));
      invalidateFsCache(`brand_categories_${activeClientId}`);
    }
  };

  if (activeClientId === 'all') {
    return (
      <div className="flex flex-col items-center justify-center p-20 bg-slate-50/50 rounded-[40px] border-2 border-dashed border-slate-200">
        <Zap size={60} className="text-blue-200 mb-6" />
        <h3 className="text-2xl font-black text-[#0F172A] italic uppercase tracking-tighter">Selecciona una Cuenta</h3>
        <p className="text-slate-500 font-medium text-center max-w-sm mt-3">
          El ADN de marca se gestiona por cliente. Selecciona una cuenta específica para ver sus lineamientos.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-10">
      <AnimatePresence mode="wait">
        {!selectedCategory ? (
          <div className="space-y-12">
            <motion.div 
              key="grid"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="grid grid-cols-1 md:grid-cols-3 gap-6"
            >
              {categories.map((cat) => (
                <motion.div
                  key={cat.id}
                  layoutId={`cat-${cat.id}`}
                  onClick={() => setSelectedCategory(cat)}
                  className="group relative h-64 bg-white rounded-[40px] border border-slate-200 shadow-sm hover:shadow-2xl transition-all overflow-hidden cursor-pointer"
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
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-900/80 via-slate-900/20 to-transparent" />
                  
                  <div className="absolute bottom-6 left-8 right-8">
                    <h3 className="text-xl font-black text-white italic uppercase tracking-tighter leading-none mb-2">
                      {cat.name}
                    </h3>
                    <div className="flex items-center gap-2">
                      <div className="h-1 w-8 bg-blue-500 rounded-full" />
                      <p className="text-[10px] font-bold text-white/70 uppercase tracking-widest italic">Ver Repositorio</p>
                    </div>
                  </div>
                </motion.div>
              ))}
            </motion.div>

            {/* Google Photos section directly beneath categories */}
            <div className="pt-8 border-t border-slate-200/60">
              <GooglePhotosSection clientId={activeClientId} />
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
                    Lineamiento • {clients.find(c => c.id === activeClientId)?.name}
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

            <div className="p-12 min-h-[500px]">
              {assets.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-20 opacity-30">
                  <Filter size={60} className="mb-6" />
                  <p className="font-black uppercase italic tracking-tighter text-xl">Sin recursos aún</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-8">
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

      {/* Modals for Category and Asset creation would go here */}
      <AnimatePresence>
        {isAddingCategory && (
          <CategoryModal 
            onClose={() => setIsAddingCategory(false)} 
            onCreated={(newCat) => setCategories(prev => [...prev, newCat])}
            clientId={activeClientId}
            order={categories.length}
          />
        )}
        {isAddingAsset && selectedCategory && (
          <AssetModal 
            onClose={() => setIsAddingAsset(false)} 
            onCreated={(newAsset) => setAssets(prev => [newAsset, ...prev])}
            categoryId={selectedCategory.id}
            clientId={activeClientId}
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
      onDeleted?.(asset.id);
      await deleteDoc(doc(db, 'brand_assets', asset.id));
      invalidateFsCache(`brand_assets_${asset.categoryId}`);
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
  };

  return (
    <motion.div 
      initial={{ opacity: 0, scale: 0.9 }}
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
        className="p-2 text-slate-300 hover:text-red-500 transition-colors opacity-0 group-hover:opacity-100"
      >
        <Trash2 size={16} />
      </button>
    </motion.div>
  );
};

const AssetDetailModal: React.FC<{ asset: BrandAsset, onClose: () => void }> = ({ asset, onClose }) => {
  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    // You could add a toast here if available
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
