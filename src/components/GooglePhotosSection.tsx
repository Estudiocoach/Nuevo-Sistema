import React, { useState, useEffect } from 'react';
import { Plus, Trash2, ExternalLink, X } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { doc, setDoc, deleteDoc, collection, query, where } from 'firebase/firestore';
import { db } from '../services/firebase';
import { getDocsSmart, invalidateFsCache, FS_TTL_OPERATIONAL } from '../services/firestoreCache';
import { GooglePhotosAlbum } from '../types';

interface GooglePhotosSectionProps {
  clientId: string;
  candidateClientIds?: string[];
}

export const GooglePhotosSection: React.FC<GooglePhotosSectionProps> = ({ clientId, candidateClientIds }) => {
  const [albums, setAlbums] = useState<GooglePhotosAlbum[]>([]);
  const [isAdding, setIsAdding] = useState(false);
  const [newName, setNewName] = useState('');
  const [newAlbumUrl, setNewAlbumUrl] = useState('');
  const [autodetectedCover, setAutodetectedCover] = useState('');
  const [isLoadingInfo, setIsLoadingInfo] = useState(false);

  const idsKey = (candidateClientIds && candidateClientIds.length > 0 ? candidateClientIds : [clientId]).slice(0, 10).join('|');

  useEffect(() => {
    setAlbums([]);
    if (!clientId || clientId === 'all') return;
    const ids = idsKey.split('|').filter(Boolean);
    if (ids.length === 0) return;
    let cancelled = false;

    const q = ids.length === 1
      ? query(collection(db, 'brand_google_photos'), where('clientId', '==', ids[0]))
      : query(collection(db, 'brand_google_photos'), where('clientId', 'in', ids));

    getDocsSmart<GooglePhotosAlbum>(q, `brand_google_photos_${clientId}`, { ttlMs: FS_TTL_OPERATIONAL })
      .then((docs) => {
        if (!cancelled) setAlbums(docs);
      })
      .catch((error) => {
        console.warn("Firestore error fetching brand_google_photos:", error);
      });

    return () => { cancelled = true; };
  }, [clientId, idsKey]);

  // Autodetect metadata when URL changes
  useEffect(() => {
    if (!newAlbumUrl) {
      setAutodetectedCover('');
      return;
    }
    const isGooglePhotos = newAlbumUrl.includes('photos.app.goo.gl') || newAlbumUrl.includes('photos.google.com');
    if (!isGooglePhotos) return;

    const timer = setTimeout(async () => {
      setIsLoadingInfo(true);
      try {
        const response = await fetch(`/api/google-photos/info?url=${encodeURIComponent(newAlbumUrl)}`);
        if (response.ok) {
          const data = await response.json();
          if (data.success) {
            setAutodetectedCover(data.coverUrl);
            if (!newName) {
              setNewName(data.name);
            }
          }
        }
      } catch (err) {
        console.error("Error auto-fetching info:", err);
      } finally {
        setIsLoadingInfo(false);
      }
    }, 800);

    return () => clearTimeout(timer);
  }, [newAlbumUrl]);

  const handleDelete = async (id: string) => {
    if (confirm('¿Eliminar álbum?')) {
      setAlbums(prev => prev.filter(a => a.id !== id));
      await deleteDoc(doc(db, 'brand_google_photos', id));
      invalidateFsCache('brand_google_photos_');
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAlbumUrl) return;

    setIsLoadingInfo(true);
    let cover = autodetectedCover;
    let finalName = newName.trim();

    // Final attempt if not yet loaded
    if (!cover) {
      try {
        const response = await fetch(`/api/google-photos/info?url=${encodeURIComponent(newAlbumUrl)}`);
        if (response.ok) {
          const data = await response.json();
          cover = data.coverUrl;
          if (!finalName) {
            finalName = data.name;
          }
        }
      } catch (err) {
        console.error(err);
      }
    }

    if (!cover) {
      cover = 'https://images.unsplash.com/photo-1542038784456-1ea8e935640e?w=500&auto=format&fit=crop&q=60';
    }
    if (!finalName) {
      finalName = 'Álbum de Google Photos';
    }

    const id = `album_${Date.now()}`;
    const newAlbum: GooglePhotosAlbum = {
      id,
      clientId,
      name: finalName,
      coverUrl: cover,
      albumUrl: newAlbumUrl
    };

    setAlbums(prev => [...prev, newAlbum]);
    await setDoc(doc(db, 'brand_google_photos', id), newAlbum);
    invalidateFsCache('brand_google_photos_');

    setNewName('');
    setNewAlbumUrl('');
    setAutodetectedCover('');
    setIsLoadingInfo(false);
    setIsAdding(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between px-2">
        <div className="flex items-center gap-3">
          <div className="w-2 h-8 bg-blue-600 rounded-full" />
          <h3 className="text-xl font-black text-[#0F172A] italic uppercase tracking-tighter">Álbumes Google Photos</h3>
        </div>
        <button onClick={() => { setIsAdding(true); setNewName(''); setNewAlbumUrl(''); setAutodetectedCover(''); }} className="p-2 py-2 px-4 bg-[#0F172A] hover:bg-blue-600 text-white rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center gap-1">
          <Plus size={14} /> Agregar Álbum
        </button>
      </div>

      {albums.length === 0 ? (
        <div className="text-center py-8 border border-dashed border-slate-200 rounded-[32px] bg-slate-50/50">
          <p className="text-slate-400 font-medium text-xs">No hay álbumes de Google Photos agregados todavía.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {albums.map(album => (
            <a 
              key={album.id} 
              href={album.albumUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="group relative h-64 bg-white rounded-[40px] border border-slate-200 shadow-sm hover:shadow-2xl transition-all overflow-hidden cursor-pointer block"
            >
              <img 
                src={album.coverUrl || 'https://images.unsplash.com/photo-1542038784456-1ea8e935640e?w=500&auto=format&fit=crop&q=60'} 
                alt={album.name} 
                referrerPolicy="no-referrer" 
                className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-700 bg-slate-100" 
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-900/80 via-slate-900/20 to-transparent" />
              
              <div className="absolute bottom-6 left-8 right-8">
                <h3 className="text-xl font-black text-white italic uppercase tracking-tighter leading-none mb-2">
                  {album.name}
                </h3>
                <div className="flex items-center gap-2">
                  <div className="h-1 w-8 bg-blue-500 rounded-full" />
                  <p className="text-[10px] font-bold text-white/70 uppercase tracking-widest italic flex items-center gap-1">
                    Abrir Álbum <ExternalLink size={10} />
                  </p>
                </div>
              </div>

              <button 
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  handleDelete(album.id);
                }} 
                className="absolute top-6 right-6 p-2.5 bg-red-500/90 text-white hover:bg-red-600 rounded-2xl opacity-0 group-hover:opacity-100 transition-all hover:scale-105 z-10"
                title="Eliminar álbum"
              >
                <Trash2 size={14}/>
              </button>
            </a>
          ))}
        </div>
      )}

      {/* Modal form */}
      <AnimatePresence>
        {isAdding && (
          <div className="fixed inset-0 bg-[#0F172A]/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-[32px] border border-slate-100 p-8 w-full max-w-md shadow-2xl relative"
            >
              <button 
                onClick={() => setIsAdding(false)} 
                className="absolute top-6 right-6 p-2 text-slate-400 hover:bg-slate-100 rounded-xl transition-all"
              >
                <X size={18} />
              </button>

              <div className="mb-6">
                <h4 className="text-2xl font-black text-[#0F172A] italic uppercase tracking-tighter">Nuevo Álbum</h4>
                <p className="text-slate-400 font-medium text-xs mt-1 font-sans">Pega el link y obtendremos la foto de portada automáticamente.</p>
              </div>

              <form onSubmit={handleCreate} className="space-y-5">
                <div className="space-y-1.5">
                  <label className="text-[9px] font-black uppercase text-slate-400 tracking-wider">URL del Álbum de Google Photos</label>
                  <input 
                    type="url" 
                    value={newAlbumUrl} 
                    onChange={e => setNewAlbumUrl(e.target.value)}
                    placeholder="https://photos.app.goo.gl/..." 
                    required
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-xs font-bold outline-none focus:border-blue-500 transition-all text-slate-700 font-sans"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex justify-between items-center">
                    <label className="text-[9px] font-black uppercase text-slate-400 tracking-wider">Nombre del Álbum (Opcional)</label>
                    {isLoadingInfo && (
                      <span className="text-[9px] font-bold text-blue-600 animate-pulse uppercase tracking-wider">Cargando datos...</span>
                    )}
                  </div>
                  <input 
                    type="text" 
                    value={newName} 
                    onChange={e => setNewName(e.target.value)}
                    placeholder={isLoadingInfo ? "Detectando nombre..." : "Ej. Sesión de fotos corporativas"} 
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
                  className="w-full bg-[#0F172A] hover:bg-blue-600 disabled:bg-slate-400 text-white rounded-xl py-3.5 text-xs font-black uppercase tracking-widest transition-all shadow-lg flex items-center justify-center gap-2"
                >
                  {isLoadingInfo ? "Obteniendo datos..." : "Guardar Álbum"}
                </button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};
