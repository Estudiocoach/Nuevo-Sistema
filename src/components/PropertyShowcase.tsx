import { toast } from 'sonner';
import React, { useState, useEffect } from 'react';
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
  ChevronDown,
  TrendingUp,
  Star,
  Send,
  Check,
  Clock,
  HelpCircle,
  Home,
  ArrowRight
} from 'lucide-react';
import Logo from './ui/Logo';
import { ShowcaseProperty, PropertyFormField, LandingLead, Quarter, PropertyLandingPage } from '../types';
import { db } from '../services/firebase';
import { collection, addDoc } from 'firebase/firestore';
import { fetchSimilarPropertiesInNeighborhood } from '../lib/propertyLandingsService';
import { buildNeighborhoodPillarSlug, parseLocationParts } from '../lib/seoUtils';
import { broadcastPublicLeadPush } from '../lib/pushService';

interface PropertyShowcaseProps {
  property: ShowcaseProperty;
  onClose: () => void;
  clientId?: string;
  quarter?: Quarter;
  hideCloseButton?: boolean;
}

const getYouTubeEmbedUrl = (urlOrId?: string): string | null => {
  if (!urlOrId) return null;
  const trimmed = urlOrId.trim();
  if (!trimmed) return null;
  if (trimmed.includes('youtube.com/embed/')) return trimmed;
  const match = trimmed.match(/(?:youtu\.be\/|youtube\.com\/(?:embed\/|v\/|watch\?v=|watch\?.+&v=|shorts\/))([a-zA-Z0-9_-]{6,})/);
  if (match && match[1]) {
    return `https://www.youtube.com/embed/${match[1]}?autoplay=0&controls=1&rel=0`;
  }
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) {
    return `https://www.youtube.com/embed/${trimmed}?autoplay=0&controls=1&rel=0`;
  }
  return trimmed;
};

const getInstagramReelEmbedUrl = (reelUrlOrCode: string): string => {
  const trimmed = reelUrlOrCode.trim();
  if (trimmed.includes('/embed')) return trimmed;
  const match = trimmed.match(/instagram\.com\/(?:reel|reels|p)\/([a-zA-Z0-9_-]+)/);
  const code = match && match[1] ? match[1] : trimmed.replace(/^\/+|\/+$/g, '');
  return `https://www.instagram.com/reel/${code}/embed`;
};

const getCurrentQuarter = (): Quarter => {
  const month = new Date().getMonth();
  if (month < 3) return 'Q1';
  if (month < 6) return 'Q2';
  if (month < 9) return 'Q3';
  return 'Q4';
};

const PropertyShowcase: React.FC<PropertyShowcaseProps> = ({ property, onClose, clientId, quarter, hideCloseButton = false }) => {
  const photos = (property.photos || []).filter(p => p && p.trim() !== '');
  const reels = (property.reels || []).filter(r => r && r.trim() !== '');
  const filmEmbedUrl = getYouTubeEmbedUrl(property.horizontalVideoUrl || property.mainVideoUrl);

  const [formValues, setFormValues] = useState<Record<string, string>>({});
  const [submittingForm, setSubmittingForm] = useState(false);
  const [submittedSuccess, setSubmittedSuccess] = useState(false);
  const [openFaqId, setOpenFaqId] = useState<string | null>(null);
  const [similarProperties, setSimilarProperties] = useState<PropertyLandingPage[]>([]);

  const isSold = property.seo?.commercialStatus === 'vendida';
  const parsedLoc = parseLocationParts(property.location);
  const seoNeighborhood = property.seo?.neighborhood || parsedLoc.neighborhood;
  const seoCity = property.seo?.city || parsedLoc.city;
  const pillarSlug = seoNeighborhood ? buildNeighborhoodPillarSlug(seoNeighborhood) : '';
  const hyperlocalText = (property.seo?.hyperlocalEditorial || '').trim();
  const pointsOfInterest = (property.seo?.pointsOfInterest || []).filter(p => p.label?.trim());
  const faqs = (property.seo?.faqs || []).filter(f => f.question?.trim() && f.answer?.trim());
  const mapQuery =
    property.seo?.latitude && property.seo?.longitude
      ? `${property.seo.latitude},${property.seo.longitude}`
      : property.seo?.mapEmbedQuery?.trim() ||
        [seoNeighborhood, seoCity].filter(Boolean).join(', ') ||
        property.location ||
        '';

  useEffect(() => {
    if (!isSold) {
      setSimilarProperties([]);
      return;
    }
    let mounted = true;
    fetchSimilarPropertiesInNeighborhood(property, 3).then((list) => {
      if (mounted) setSimilarProperties(list);
    });
    return () => {
      mounted = false;
    };
  }, [isSold, property.id, property.clientId, property.seo?.neighborhood]);

  // Default fields if no custom fields are set
  const defaultFields: PropertyFormField[] = [
    { id: 'f_name', label: 'Nombre Completo', type: 'text', placeholder: 'Escriba su nombre...', required: true },
    { id: 'f_email', label: 'Email de Contacto', type: 'email', placeholder: 'email@ejemplo.com', required: true },
    { id: 'f_phone', label: 'WhatsApp / Teléfono', type: 'tel', placeholder: '+54 9...', required: true },
    { id: 'f_msg', label: 'Mensaje (Opcional)', type: 'textarea', placeholder: 'Estoy interesado en recibir más detalles de esta propiedad...', required: false }
  ];

  const fieldsToRender: PropertyFormField[] = 
    property.customFormFields && property.customFormFields.length > 0 
      ? property.customFormFields 
      : defaultFields;

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientId) {
      toast.info('Vista previa: guarda y publica tu landing para capturar leads reales.');
      return;
    }
    setSubmittingForm(true);
    try {
      const emailField = fieldsToRender.find(f => f.type === 'email' || /email|correo/i.test(f.label));
      const phoneField = fieldsToRender.find(f => f.type === 'tel' || /tel|whatsapp|cel/i.test(f.label));
      const nameField = fieldsToRender.find(f => f.type === 'text' && /nombre|name|apellido/i.test(f.label)) || fieldsToRender.find(f => f.type === 'text');

      const extractedName =
        (nameField && formValues[nameField.label]) ||
        formValues['Nombre Completo'] ||
        formValues['Nombre'] ||
        Object.values(formValues).find(v => v && v.trim()) ||
        'Lead Propiedad';
      const extractedEmail =
        (emailField && formValues[emailField.label]) ||
        formValues['Email de Contacto'] ||
        formValues['Email'] ||
        formValues['email'] ||
        '';
      const extractedPhone =
        (phoneField && formValues[phoneField.label]) ||
        formValues['WhatsApp / Teléfono'] ||
        formValues['Teléfono'] ||
        formValues['phone'] ||
        '';

      const leadData: Partial<LandingLead> = {
        name: extractedName,
        email: extractedEmail,
        phone: extractedPhone,
        date: new Date().toLocaleString(),
        clientId,
        quarter: quarter || getCurrentQuarter(),
        sourceLandingId: property.id || property.name,
        status: 'nuevo',
        additionalData: {
          propertyName: property.name,
          propertyId: property.id,
          ...formValues
        }
      };

      await addDoc(collection(db, 'leads'), leadData);
      void broadcastPublicLeadPush({
        leadName: extractedName,
        propertyName: property.name,
        clientId,
      });
      setSubmittedSuccess(true);
      toast.success('Solicitud enviada correctamente. Un asesor lo contactará pronto.');
      setFormValues({});
    } catch (error) {
      console.error('Error al enviar formulario:', error);
      toast.error('No se pudo enviar la solicitud. Por favor intenta nuevamente.');
    } finally {
      setSubmittingForm(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[100] bg-black overflow-y-auto custom-scrollbar"
    >
      {/* Cinematic Close Button */}
      {!hideCloseButton && (
        <button 
          onClick={onClose}
          className="fixed top-8 right-8 z-[110] p-4 bg-white/10 hover:bg-white/20 backdrop-blur-md rounded-full text-white transition-all border border-white/20 group cursor-pointer"
        >
          <X size={24} className="group-hover:rotate-90 transition-transform duration-500" />
        </button>
      )}

      {/* 1. Hero Section - Immersive Video/Image */}
      <section className="relative h-screen flex items-center justify-center overflow-hidden">
        <div className="absolute inset-0 z-0">
          <div className="absolute inset-0 bg-gradient-to-b from-black/60 via-transparent to-black z-10" />
          {property.thumbnail?.trim() ? (
            <img 
              src={property.thumbnail} 
              className="w-full h-full object-cover scale-105"
              alt={property.seo?.thumbnailAlt || `${property.name} en ${property.location || 'ubicación exclusiva'}`}
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-slate-900 via-black to-slate-950" />
          )}
        </div>

        <div className="relative z-20 text-center px-6 max-w-5xl mx-auto">
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 1, delay: 0.2 }}
          >
            {(seoNeighborhood || seoCity) && (
              <nav
                aria-label="Breadcrumb"
                className="flex items-center justify-center flex-wrap gap-1.5 text-[10px] font-bold uppercase tracking-[0.2em] text-white/55 mb-5"
              >
                <a href="/" className="hover:text-white transition-colors">Inicio</a>
                <ChevronRight size={11} />
                <span>{property.seo?.propertyType || 'Casas'} en {property.seo?.operationType || 'Venta'}</span>
                {seoCity && (
                  <>
                    <ChevronRight size={11} />
                    <span>{seoCity}</span>
                  </>
                )}
                {seoNeighborhood && (
                  <>
                    <ChevronRight size={11} />
                    {pillarSlug ? (
                      <a href={`/${pillarSlug}`} className="text-blue-400 hover:underline">
                        {seoNeighborhood}
                      </a>
                    ) : (
                      <span>{seoNeighborhood}</span>
                    )}
                  </>
                )}
                <ChevronRight size={11} />
                <span className="text-white/85 truncate max-w-[200px]">{property.name}</span>
              </nav>
            )}

            {isSold ? (
              <span className="inline-block px-5 py-2 bg-rose-600/90 backdrop-blur-md text-white rounded-full text-[11px] font-black uppercase tracking-[0.35em] mb-8 border border-rose-400/30 italic">
                Propiedad Vendida
              </span>
            ) : (
              <span className="inline-block px-4 py-1.5 bg-white/20 backdrop-blur-md text-white rounded-full text-[10px] font-black uppercase tracking-[0.4em] mb-8 border border-white/10 italic">
                Exclusive Production {property.year}
              </span>
            )}
            <h1 className="text-5xl md:text-8xl font-black text-white tracking-tighter italic uppercase leading-[0.88] mb-8">
              {property.seo?.h1Title || property.name}
            </h1>
            <div className="flex items-center justify-center flex-wrap gap-4 text-white/60 font-black uppercase text-xs tracking-widest italic">
              <span className="flex items-center gap-2">
                <MapPin size={16} className="text-blue-500" />
                {property.location}
              </span>
              {!isSold && property.seo?.price && (
                <span className="text-white bg-white/10 border border-white/15 px-4 py-1.5 rounded-xl not-italic">
                  {property.seo.currency || 'USD'} {property.seo.price}
                </span>
              )}
            </div>

            {/* CTA Button below title to scroll directly to the contact form */}
            <div className="mt-10 flex justify-center">
              <button
                onClick={() => {
                  document.getElementById('property-contact-form')?.scrollIntoView({ behavior: 'smooth' });
                }}
                className="px-8 py-4 bg-gradient-to-r from-blue-600 via-indigo-600 to-blue-600 hover:from-blue-500 hover:to-indigo-500 text-white rounded-2xl font-black uppercase text-xs tracking-[0.25em] transition-all shadow-2xl shadow-blue-600/50 hover:scale-105 active:scale-95 italic flex items-center gap-3 border border-blue-400/30 cursor-pointer group"
              >
                <MessageSquare size={16} className="group-hover:scale-110 transition-transform" />
                {isSold ? 'Consultar Similares en la Zona' : 'Solicitar Información'}
              </button>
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
      {filmEmbedUrl && (
        <section className="py-32 px-6 bg-[#050505]">
          <div className="max-w-7xl mx-auto">
            <div className="text-center mb-20">
              <span className="text-[10px] font-black text-blue-500 uppercase tracking-[0.4em] block mb-4 italic">El Film</span>
              <h2 className="text-4xl md:text-6xl font-black text-white tracking-tighter italic uppercase">Cinematografía Inmobiliaria</h2>
            </div>

            <div className="aspect-video bg-white/5 rounded-[40px] overflow-hidden border border-white/10 shadow-2xl relative group">
              <iframe 
                className="w-full h-full"
                src={filmEmbedUrl} 
                title={property.name} 
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" 
                allowFullScreen
              />
            </div>
          </div>
        </section>
      )}

      {/* 3. "El Porqué" Section - Full Image with Text */}
      <section className="relative min-h-[90vh] flex items-center justify-center overflow-hidden">
        <div className="absolute inset-0 z-0">
          <div className="absolute inset-0 bg-black/40 z-10" />
          {(photos[0] || property.thumbnail)?.trim() ? (
            <img 
              src={photos[0] || property.thumbnail} 
              className="w-full h-full object-cover"
              alt={property.seo?.photoAlts?.[0] || property.seo?.thumbnailAlt || `${property.name} vista principal`}
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-b from-black via-slate-950 to-black" />
          )}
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
            { label: 'Superficie', value: property.specs?.area || '-', icon: <Maximize2 size={20} /> },
            { label: 'Ambientes', value: property.specs?.rooms || '-', icon: <TrendingUp size={20} /> },
            { label: 'Baños', value: property.specs?.bathrooms || '-', icon: <Info size={20} /> },
            { label: 'Destacados', value: property.specs?.extra || 'Exclusivo', icon: <Star size={20} /> },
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

      {/* 4B. Editorial Hiperlocal (only when configured) */}
      {hyperlocalText && (
        <section className="py-24 px-6 bg-[#050505] border-b border-white/10">
          <div className="max-w-4xl mx-auto space-y-6">
            <span className="text-[10px] font-black text-blue-500 uppercase tracking-[0.4em] block italic">
              La Experiencia de Vivir Aquí
            </span>
            <h2 className="text-2xl md:text-4xl font-black text-white italic uppercase tracking-tighter">
              {seoNeighborhood ? `Vida en ${seoNeighborhood}` : property.name}
            </h2>
            <p className="text-base md:text-lg text-white/75 leading-relaxed whitespace-pre-line font-medium">
              {hyperlocalText}
            </p>
          </div>
        </section>
      )}

      {/* 5. Photo Gallery Section */}
      {photos.length > 0 && (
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
                  <img
                    src={photo}
                    loading="lazy"
                    className="w-full h-auto object-cover"
                    alt={property.seo?.photoAlts?.[i] || `${property.name} fotografía ${i + 1}${seoNeighborhood ? ` en ${seoNeighborhood}` : ''}`}
                  />
                </motion.div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* 6. Entorno y Conectividad (only when configured) */}
      {(pointsOfInterest.length > 0 || (property.seo?.latitude && property.seo?.longitude) || property.seo?.mapEmbedQuery) && (
        <section className="py-24 px-6 bg-[#050505] border-t border-white/10">
          <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
            <div className="space-y-6">
              <span className="text-[10px] font-black text-blue-500 uppercase tracking-[0.4em] block italic">
                Entorno y Conectividad
              </span>
              <h3 className="text-3xl md:text-4xl font-black text-white uppercase italic tracking-tighter">
                Puntos de Interés Cercanos
              </h3>
              {pointsOfInterest.length > 0 && (
                <div className="space-y-3">
                  {pointsOfInterest.map((poi) => (
                    <div
                      key={poi.id}
                      className="flex items-center justify-between gap-4 p-4 rounded-2xl bg-white/5 border border-white/10"
                    >
                      <span className="text-sm font-bold text-white flex items-center gap-2.5">
                        <MapPin size={15} className="text-blue-500 shrink-0" />
                        {poi.label}
                      </span>
                      <span className="text-xs font-black text-blue-400 uppercase tracking-wider flex items-center gap-1.5 shrink-0">
                        <Clock size={13} />
                        {poi.travelTime}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
            {mapQuery && (
              <div className="aspect-[16/10] rounded-[32px] overflow-hidden border border-white/10 bg-black shadow-2xl">
                <iframe
                  title={`Mapa de ${property.name}`}
                  className="w-full h-full border-0"
                  loading="lazy"
                  src={`https://maps.google.com/maps?q=${encodeURIComponent(mapQuery)}&z=14&output=embed`}
                />
              </div>
            )}
          </div>
        </section>
      )}

      {/* 7. Preguntas Frecuentes FAQ (only when configured) */}
      {faqs.length > 0 && (
        <section className="py-24 px-6 bg-black border-t border-white/10">
          <div className="max-w-4xl mx-auto space-y-10">
            <div className="text-center space-y-3">
              <span className="text-[10px] font-black text-blue-500 uppercase tracking-[0.4em] block italic">
                Información Clave
              </span>
              <h3 className="text-3xl md:text-4xl font-black text-white uppercase italic tracking-tighter">
                Preguntas Frecuentes
              </h3>
            </div>
            <div className="space-y-4">
              {faqs.map((faq) => {
                const isOpen = openFaqId === faq.id;
                return (
                  <div
                    key={faq.id}
                    className="rounded-3xl bg-white/5 border border-white/10 overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => setOpenFaqId(isOpen ? null : faq.id)}
                      className="w-full px-6 py-5 flex items-center justify-between gap-4 text-left cursor-pointer"
                    >
                      <span className="text-sm md:text-base font-black text-white flex items-center gap-3">
                        <HelpCircle size={16} className="text-blue-500 shrink-0" />
                        {faq.question}
                      </span>
                      <ChevronDown
                        size={18}
                        className={`text-white/50 shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''}`}
                      />
                    </button>
                    {isOpen && (
                      <div className="px-6 pb-6 pt-1 text-sm text-white/75 leading-relaxed border-t border-white/5">
                        {faq.answer}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* 8. Reels & Social Impact */}
      {reels.length > 0 && (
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
                        className="w-full h-full opacity-80 group-hover:opacity-100 transition-opacity border-0"
                        src={getInstagramReelEmbedUrl(reel)}
                        title={`Content #${i + 1}`}
                     />
                     <div className="absolute top-6 left-6 z-20 pointer-events-none">
                        <p className="text-[8px] font-black text-white bg-black/40 backdrop-blur-md px-2 py-1 rounded-full uppercase tracking-widest italic">Content #{i+1}</p>
                     </div>
                  </div>
               ))}
            </div>
          </div>
        </section>
      )}

      {/* 9. Customizable Contact Form Section - Unique per property */}
      <section id="property-contact-form" className="py-40 px-6 bg-[#0A0A0A] border-t border-white/5">
        <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-2 gap-20 items-center">
          <div>
            <span className="text-[10px] font-black text-blue-500 uppercase tracking-[0.4em] block mb-6 italic">Inversión Exclusiva</span>
            <h2 className="text-4xl md:text-6xl font-black text-white tracking-tighter italic uppercase leading-tight mb-8">
              {property.customFormTitle || '¿Desea conocer más sobre esta propiedad?'}
            </h2>
            <p className="text-lg text-white/60 font-medium italic mb-10 leading-relaxed">
              {property.customFormSubtitle || 'Complete el formulario y un asesor senior de nuestra red se pondrá en contacto con usted de manera inmediata para coordinar una visita privada.'}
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

          <div className="bg-white/5 p-10 md:p-16 rounded-[64px] border border-white/10 backdrop-blur-xl shadow-2xl relative">
             {submittedSuccess ? (
               <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} className="text-center py-12 space-y-6">
                 <div className="w-20 h-20 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 mx-auto flex items-center justify-center">
                    <Check size={40} />
                 </div>
                 <h3 className="text-2xl font-black text-white uppercase italic tracking-tight">¡Solicitud Recibida!</h3>
                 <p className="text-sm text-white/70 font-medium italic max-w-sm mx-auto">
                   Gracias por contactarnos. Un asesor especializado se comunicará contigo a la brevedad sobre {property.name}.
                 </p>
                 <button 
                   onClick={() => setSubmittedSuccess(false)}
                   className="mt-4 px-6 py-3 bg-white/10 hover:bg-white/20 text-white rounded-xl text-xs font-black uppercase tracking-widest italic transition-all cursor-pointer"
                 >
                   Enviar otra consulta
                 </button>
               </motion.div>
             ) : (
               <form className="space-y-6" onSubmit={handleFormSubmit}>
                  {fieldsToRender.map((field) => (
                    <div key={field.id || field.label} className="space-y-1">
                      <label className="text-[10px] font-black text-white/50 uppercase tracking-widest italic ml-4 flex items-center gap-1">
                        {field.label}
                        {field.required && <span className="text-rose-400">*</span>}
                      </label>

                      {field.type === 'textarea' ? (
                        <textarea
                          rows={4}
                          required={field.required}
                          placeholder={field.placeholder || 'Escriba aquí...'}
                          value={formValues[field.label] || ''}
                          onChange={(e) => setFormValues(prev => ({ ...prev, [field.label]: e.target.value }))}
                          className="w-full bg-white/5 border border-white/10 rounded-2xl p-5 text-white placeholder:text-white/20 outline-none focus:border-blue-500/50 transition-all font-medium italic resize-none"
                        />
                      ) : (field.type === 'select' || field.type === 'opciones') ? (
                        <select
                          required={field.required}
                          value={formValues[field.label] || ''}
                          onChange={(e) => setFormValues(prev => ({ ...prev, [field.label]: e.target.value }))}
                          className="w-full bg-[#141414] border border-white/10 rounded-2xl p-5 text-white outline-none focus:border-blue-500/50 transition-all font-medium italic cursor-pointer"
                        >
                          <option value="">{field.placeholder || 'Seleccionar opción...'}</option>
                          {field.options && field.options.length > 0 ? (
                            field.options.map((opt, oIdx) => (
                              <option key={oIdx} value={opt}>{opt}</option>
                            ))
                          ) : (
                            <>
                              <option value="Opción 1">Opción 1</option>
                              <option value="Opción 2">Opción 2</option>
                            </>
                          )}
                        </select>
                      ) : (
                        <input 
                          type={field.type} 
                          required={field.required}
                          placeholder={field.placeholder || ''} 
                          value={formValues[field.label] || ''}
                          onChange={(e) => setFormValues(prev => ({ ...prev, [field.label]: e.target.value }))}
                          className="w-full bg-white/5 border border-white/10 rounded-2xl p-5 text-white placeholder:text-white/20 outline-none focus:border-blue-500/50 transition-all font-medium italic"
                        />
                      )}
                    </div>
                  ))}

                  <button 
                    type="submit"
                    disabled={submittingForm}
                    className="w-full py-6 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white rounded-2xl font-black uppercase text-xs tracking-[0.3em] transition-all shadow-xl shadow-blue-600/30 active:scale-[0.98] mt-6 italic flex items-center justify-center gap-3 cursor-pointer disabled:opacity-50"
                  >
                    {submittingForm ? 'Enviando...' : (property.customFormButtonText || 'Solicitar Información Privada')}
                    <Send size={16} />
                  </button>
               </form>
             )}
          </div>
        </div>
      </section>

      {/* 10. Director's Cut & Testimony */}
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

      {/* 11. Propiedades Similares cuando esta propiedad está Vendida */}
      {isSold && similarProperties.length > 0 && (
        <section className="py-24 px-6 bg-[#050505] border-t border-white/10">
          <div className="max-w-7xl mx-auto space-y-10">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div>
                <span className="text-[10px] font-black text-emerald-400 uppercase tracking-[0.4em] block mb-2 italic">
                  Inventario Activo en la Zona
                </span>
                <h3 className="text-3xl md:text-4xl font-black text-white uppercase italic tracking-tighter">
                  Propiedades Similares {seoNeighborhood ? `en ${seoNeighborhood}` : 'Disponibles'}
                </h3>
              </div>
              {pillarSlug && (
                <a
                  href={`/${pillarSlug}`}
                  className="inline-flex items-center gap-2 text-xs font-black uppercase tracking-widest text-blue-400 hover:text-white transition-colors"
                >
                  Ver Guía de {seoNeighborhood} <ArrowRight size={14} />
                </a>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {similarProperties.map((sim) => (
                <a
                  key={sim.id}
                  href={`/propiedades/${sim.slug}`}
                  className="group bg-white/5 border border-white/10 rounded-[28px] overflow-hidden hover:border-blue-500/60 transition-all block"
                >
                  <div className="aspect-[4/3] bg-black overflow-hidden relative">
                    {sim.thumbnail?.trim() ? (
                      <img
                        src={sim.thumbnail}
                        alt={sim.seo?.thumbnailAlt || sim.name}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-white/20">
                        <Home size={28} />
                      </div>
                    )}
                    {sim.seo?.price && (
                      <span className="absolute bottom-3 left-3 bg-black/75 backdrop-blur-md px-3 py-1 rounded-xl text-[11px] font-black text-white">
                        {sim.seo.currency || 'USD'} {sim.seo.price}
                      </span>
                    )}
                  </div>
                  <div className="p-5 space-y-2">
                    <h4 className="text-base font-black text-white uppercase italic truncate group-hover:text-blue-400">
                      {sim.seo?.h1Title || sim.name}
                    </h4>
                    <p className="text-xs text-white/50 truncate">{sim.location}</p>
                  </div>
                </a>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Footer Area */}
      <footer className="py-20 px-6 bg-black border-t border-white/10 text-center">
        <Logo className="w-16 h-16 mx-auto mb-8 opacity-20" />
        <p className="text-[10px] font-black text-white/20 uppercase tracking-[0.5em] italic">Producido por Estudio Coach © 2026</p>
      </footer>
    </motion.div>
  );
};

export default PropertyShowcase;

