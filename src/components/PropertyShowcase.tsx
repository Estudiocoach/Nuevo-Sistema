import { toast } from 'sonner';
import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  X, 
  Play, 
  Info, 
  MessageSquare, 
  Camera, 
  MapPin, 
  Maximize2, 
  Quote,
  ChevronRight,
  TrendingUp,
  Star
} from 'lucide-react';
import Logo from './ui/Logo';

export interface ShowcaseProperty {
  id: string;
  name: string;
  location: string;
  description: string;
  mainVideoUrl: string; // YouTube or Vimeo embed
  horizontalVideoUrl: string;
  photos: string[];
  reels: string[]; // Instagram embed URLs or IDs
  specs: {
    area: string;
    rooms: string;
    bathrooms: string;
    extra?: string;
  };
  directorComment: string;
  producerTestimony: string;
  producerName: string;
  thumbnail: string;
  year: string;
}

interface PropertyShowcaseProps {
  property: ShowcaseProperty;
  onClose: () => void;
}

const PropertyShowcase: React.FC<PropertyShowcaseProps> = ({ property, onClose }) => {
  const photos = (property.photos || []).filter(p => p && p.trim() !== '');
  const reels = (property.reels || []).filter(r => r && r.trim() !== '');

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[100] bg-black overflow-y-auto custom-scrollbar"
    >
      {/* Cinematic Close Button */}
      <button 
        onClick={onClose}
        className="fixed top-8 right-8 z-[110] p-4 bg-white/10 hover:bg-white/20 backdrop-blur-md rounded-full text-white transition-all border border-white/20 group"
      >
        <X size={24} className="group-hover:rotate-90 transition-transform duration-500" />
      </button>

      {/* 1. Hero Section - Immersive Video/Image */}
      <section className="relative h-screen flex items-center justify-center overflow-hidden">
        <div className="absolute inset-0 z-0">
          <div className="absolute inset-0 bg-gradient-to-b from-black/60 via-transparent to-black z-10" />
          <img 
            src={property.thumbnail} 
            className="w-full h-full object-cover scale-105"
            alt={property.name}
          />
        </div>

        <div className="relative z-20 text-center px-6 max-w-5xl mx-auto">
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 1, delay: 0.2 }}
          >
            <span className="inline-block px-4 py-1.5 bg-white/20 backdrop-blur-md text-white rounded-full text-[10px] font-black uppercase tracking-[0.4em] mb-8 border border-white/10 italic">
              Exclusive Production {property.year}
            </span>
            <h1 className="text-6xl md:text-9xl font-black text-white tracking-tighter italic uppercase leading-[0.8] mb-8">
              {property.name}
            </h1>
            <div className="flex items-center justify-center gap-4 text-white/60 font-black uppercase text-xs tracking-widest italic">
              <MapPin size={16} className="text-blue-500" />
              {property.location}
            </div>
          </motion.div>
          
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 1 }}
            className="absolute bottom-10 left-1/2 -translate-x-1/2"
          >
            <div className="w-px h-24 bg-gradient-to-b from-transparent via-white/50 to-transparent flex flex-col items-center justify-end">
               <motion.div 
                animate={{ y: [0, 10, 0] }}
                transition={{ duration: 2, repeat: Infinity }}
                className="w-1 h-1 bg-white rounded-full mb-4"
               />
            </div>
          </motion.div>
        </div>
      </section>

      {/* 2. Commercial Film (Horizontal Video) */}
      <section className="py-32 px-6 bg-[#050505]">
        <div className="max-w-7xl mx-auto">
          <div className="text-center mb-20">
            <span className="text-[10px] font-black text-blue-500 uppercase tracking-[0.4em] block mb-4 italic">El Film</span>
            <h2 className="text-4xl md:text-6xl font-black text-white tracking-tighter italic uppercase">Cinematografía Inmobiliaria</h2>
          </div>

          <div className="aspect-video bg-white/5 rounded-[40px] overflow-hidden border border-white/10 shadow-2xl relative group">
            <iframe 
              className="w-full h-full"
              src={`${property.horizontalVideoUrl || property.mainVideoUrl}?autoplay=0&controls=1&rel=0`} 
              title={property.name} 
              frameBorder="0" 
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" 
              allowFullScreen
            ></iframe>
          </div>
        </div>
      </section>

      {/* 3. "El Porqué" Section - Full Image with Text */}
      <section className="relative min-h-[90vh] flex items-center justify-center overflow-hidden">
        <div className="absolute inset-0 z-0">
          <div className="absolute inset-0 bg-black/40 z-10" />
          <img 
            src={photos[0] || property.thumbnail} 
            className="w-full h-full object-cover"
            alt="Propiedad"
          />
        </div>
        <div className="relative z-20 max-w-4xl mx-auto text-center px-6">
          <span className="text-[9px] font-black text-blue-500 bg-white/10 backdrop-blur-md px-3 py-1 rounded-full uppercase tracking-[0.4em] inline-block mb-6 italic border border-white/10">Nuestra Selección</span>
          <h2 className="text-2xl md:text-3xl font-black text-white/90 tracking-tighter italic uppercase mb-6 leading-tight max-w-2xl mx-auto">
            {property.description}
          </h2>
        </div>
      </section>

      {/* 4. Characteristics Bar - Horizontal */}
      <section className="py-12 px-6 bg-black border-y border-white/10 overflow-x-auto no-scrollbar">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-8 min-w-max md:min-w-0">
          {[
            { label: 'Superficie', value: property.specs.area, icon: <Maximize2 size={20} /> },
            { label: 'Ambientes', value: property.specs.rooms, icon: <TrendingUp size={20} /> },
            { label: 'Baños', value: property.specs.bathrooms, icon: <Info size={20} /> },
            { label: 'Destacados', value: property.specs.extra || 'Exclusivo', icon: <Star size={20} /> },
          ].map((spec, i) => (
            <div key={i} className="flex items-center gap-4 px-8 border-r border-white/10 last:border-0">
              <div className="text-blue-500">{spec.icon}</div>
              <div>
                <p className="text-[10px] font-black text-white/40 uppercase tracking-widest italic">{spec.label}</p>
                <p className="text-lg font-black text-white uppercase italic">{spec.value}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 5. Photo Gallery Section */}
      <section className="py-32 px-6 bg-black">
        <div className="max-w-7xl mx-auto">
          <div className="flex items-center justify-between mb-20">
             <h3 className="text-4xl font-black text-white italic uppercase tracking-tighter">Galería Publicitaria</h3>
             <Camera className="text-white/20" size={32} />
          </div>
          
          <div className="columns-1 md:columns-2 lg:columns-3 gap-6 space-y-6">
            {photos.map((photo, i) => (
              <motion.div 
                key={i}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6, delay: i * 0.1 }}
                whileHover={{ scale: 0.98 }}
                className="rounded-[40px] overflow-hidden border border-white/10 break-inside-avoid shadow-2xl"
              >
                <img src={photo} className="w-full h-auto object-cover" alt={`Galería ${i}`} />
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* 6. Reels & Social Impact */}
      <section className="py-32 px-6 bg-black">
        <div className="max-w-7xl mx-auto">
          <div className="flex items-center justify-between mb-20">
             <h3 className="text-4xl font-black text-white italic uppercase tracking-tighter flex items-center gap-4">
                Viral Micro-Content
             </h3>
             <span className="hidden md:block text-[10px] font-black text-white/20 uppercase tracking-[0.4em] italic">Social Media Strategy</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-8">
             {reels.map((reel, i) => (
                <div key={i} className="aspect-[9/16] bg-white/5 rounded-[40px] border border-white/10 overflow-hidden relative group">
                   <iframe 
                      className="w-full h-full opacity-80 group-hover:opacity-100 transition-opacity"
                      src={reel.includes('embed') ? reel : `https://www.instagram.com/reel/${reel}/embed`}
                      frameBorder="0"
                      scrolling="no"
                      allowtransparency="true"
                   />
                   <div className="absolute top-6 left-6 z-20 pointer-events-none">
                      <p className="text-[8px] font-black text-white bg-black/40 backdrop-blur-md px-2 py-1 rounded-full uppercase tracking-widest italic">Content #{i+1}</p>
                   </div>
                </div>
             ))}
          </div>
        </div>
      </section>

      {/* 7. Director's Cut & Testimony */}
      <section className="py-40 px-6 bg-[#050505] overflow-hidden relative">
        <div className="absolute top-0 right-0 p-32 opacity-[0.02]">
           <Logo className="w-[500px] h-[500px]" />
        </div>
        <div className="max-w-5xl mx-auto space-y-32 relative z-10">
          <div className="text-left border-l-4 border-blue-600 pl-10">
            <span className="text-[10px] font-black text-blue-500 uppercase tracking-[0.4em] block mb-6 italic">Director's Note</span>
            <p className="text-2xl md:text-4xl font-black text-white italic uppercase tracking-tighter leading-tight max-w-3xl">
              "{property.directorComment}"
            </p>
          </div>

          {property.producerTestimony && (
            <div className="bg-white/5 p-12 md:p-20 rounded-[64px] border border-white/10 relative">
               <span className="text-[10px] font-black text-blue-500 uppercase tracking-[0.4em] block mb-8 italic text-center">Testimonio Producción</span>
               <p className="text-xl md:text-2xl text-white/70 font-medium italic text-center leading-relaxed mb-10">
                 "{property.producerTestimony}"
               </p>
               <div className="flex flex-col items-center">
                  <div className="w-20 h-20 rounded-2xl bg-white/10 mb-4 flex items-center justify-center text-blue-500">
                     <Star size={32} fill="currentColor" />
                  </div>
                  <p className="text-sm font-black text-white uppercase italic tracking-widest">{property.producerName}</p>
                  <p className="text-[10px] font-bold text-white/40 uppercase tracking-[0.3em] mt-1">Production Lead</p>
               </div>
            </div>
          )}
        </div>
      </section>

      {/* 8. Contact Form Section - Final Hook */}
      <section className="py-40 px-6 bg-[#0A0A0A] border-t border-white/5">
        <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-2 gap-20 items-center">
          <div>
            <span className="text-[10px] font-black text-blue-500 uppercase tracking-[0.4em] block mb-6 italic">Inversión Exclusiva</span>
            <h2 className="text-5xl md:text-7xl font-black text-white tracking-tighter italic uppercase leading-none mb-8">
              ¿Desea conocer más sobre esta propiedad?
            </h2>
            <p className="text-xl text-white/50 font-medium italic mb-10">
              Complete el formulario y un asesor senior de nuestra red se pondrá en contacto con usted de manera inmediata para coordinar una visita privada.
            </p>
            <div className="flex items-center gap-6">
              <div className="w-16 h-16 rounded-2xl bg-white/5 flex items-center justify-center text-blue-500 border border-white/10">
                <MapPin size={24} />
              </div>
              <div>
                <p className="text-xs font-black text-white/40 uppercase tracking-widest italic">Ubicación</p>
                <p className="text-lg font-black text-white italic uppercase">{property.location}</p>
              </div>
            </div>
          </div>

          <div className="bg-white/5 p-10 md:p-16 rounded-[64px] border border-white/10 backdrop-blur-xl">
             <form className="space-y-6" onSubmit={(e) => { e.preventDefault(); toast.success('Solicitud enviada correctamente. Un asesor lo contactará pronto.'); }}>
                <div className="space-y-1">
                   <label className="text-[10px] font-black text-white/40 uppercase tracking-widest italic ml-4">Nombre Completo</label>
                   <input 
                    type="text" 
                    required 
                    placeholder="Escriba su nombre..." 
                    className="w-full bg-white/5 border border-white/10 rounded-2xl p-5 text-white placeholder:text-white/20 outline-none focus:border-blue-500/50 transition-all font-medium italic"
                   />
                </div>
                <div className="space-y-1">
                   <label className="text-[10px] font-black text-white/40 uppercase tracking-widest italic ml-4">Email de Contacto</label>
                   <input 
                    type="email" 
                    required 
                    placeholder="email@ejemplo.com" 
                    className="w-full bg-white/5 border border-white/10 rounded-2xl p-5 text-white placeholder:text-white/20 outline-none focus:border-blue-500/50 transition-all font-medium italic"
                   />
                </div>
                <div className="space-y-1">
                   <label className="text-[10px] font-black text-white/40 uppercase tracking-widest italic ml-4">WhatsApp / Teléfono</label>
                   <input 
                    type="tel" 
                    required 
                    placeholder="+54 9..." 
                    className="w-full bg-white/5 border border-white/10 rounded-2xl p-5 text-white placeholder:text-white/20 outline-none focus:border-blue-500/50 transition-all font-medium italic"
                   />
                </div>
                <div className="space-y-1">
                   <label className="text-[10px] font-black text-white/40 uppercase tracking-widest italic ml-4">Mensaje (Opcional)</label>
                   <textarea 
                    rows={4}
                    placeholder="Estoy interesado en..." 
                    className="w-full bg-white/5 border border-white/10 rounded-2xl p-5 text-white placeholder:text-white/20 outline-none focus:border-blue-500/50 transition-all font-medium italic resize-none"
                   ></textarea>
                </div>
                <button 
                  type="submit"
                  className="w-full py-6 bg-blue-600 hover:bg-blue-700 text-white rounded-2xl font-black uppercase text-xs tracking-[0.3em] transition-all shadow-xl shadow-blue-600/20 active:scale-[0.98] mt-4 italic"
                >
                  Solicitar Información Privada
                </button>
             </form>
          </div>
        </div>
      </section>

      {/* Footer Area */}
      <footer className="py-20 px-6 bg-black border-t border-white/10 text-center">
        <Logo className="w-16 h-16 mx-auto mb-8 opacity-20" />
        <p className="text-[10px] font-black text-white/20 uppercase tracking-[0.5em] italic">Producido por Estudio Coach © 2026</p>
      </footer>
    </motion.div>
  );
};

export default PropertyShowcase;
