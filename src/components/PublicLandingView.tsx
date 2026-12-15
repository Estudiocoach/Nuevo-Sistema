import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  MessageCircle, 
  Globe, 
  ChevronDown,
  Play,
  ArrowRight,
  CheckCircle,
  Camera,
  ChevronRight,
  Share2
} from 'lucide-react';
import Logo from './ui/Logo';
import { AgentLandingPage, LandingLead, PropertyLandingPage, Quarter, ShowcaseProperty } from '../types';
import { db } from '../services/firebase';
import { collection, addDoc } from 'firebase/firestore';
import { toast } from 'sonner';
import PropertyShowcase from './PropertyShowcase';
import { fetchClientPropertyLandings, findPublicPropertyLanding } from '../lib/propertyLandingsService';
import { applyAgentLandingSeoToDocument, applyPropertySeoToDocument } from '../lib/seoUtils';
import { broadcastPublicLeadPush } from '../lib/pushService';

interface PublicLandingViewProps {
  config: Partial<AgentLandingPage>;
}

const normalizeExternalUrl = (rawUrl?: string, platform?: string): string => {
  if (!rawUrl) return '';
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  if (platform === 'whatsapp') {
    if (/^https?:\/\//i.test(trimmed)) return trimmed;
    if (trimmed.startsWith('wa.me/')) return `https://${trimmed}`;
    const digits = trimmed.replace(/\D/g, '');
    return digits ? `https://wa.me/${digits}` : '';
  }
  if (platform === 'instagram') {
    if (/^https?:\/\//i.test(trimmed)) return trimmed;
    const handle = trimmed.replace(/^@/, '');
    return handle ? `https://www.instagram.com/${handle}` : '';
  }
  if (/^(https?:\/\/|mailto:|tel:|#)/i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
};

const getYouTubeEmbedUrl = (urlOrId?: string): string | null => {
  if (!urlOrId) return null;
  const trimmed = urlOrId.trim();
  if (!trimmed) return null;
  if (trimmed.includes('youtube.com/embed/')) return trimmed;
  const match = trimmed.match(/(?:youtu\.be\/|youtube\.com\/(?:embed\/|v\/|watch\?v=|watch\?.+&v=|shorts\/))([a-zA-Z0-9_-]{6,})/);
  if (match && match[1]) {
    return `https://www.youtube.com/embed/${match[1]}`;
  }
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) {
    return `https://www.youtube.com/embed/${trimmed}`;
  }
  return null;
};

export default function PublicLandingView({ config }: PublicLandingViewProps) {
  const [formData, setFormData] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [selectedProperty, setSelectedProperty] = useState<ShowcaseProperty | null>(null);
  const [resolvedProperties, setResolvedProperties] = useState<ShowcaseProperty[]>(
    (config.propertyCatalog?.properties || []).slice(0, 3)
  );

  // Sync featured properties (max 3) from standalone property_landings when clientId & featuredPropertyIds are present
  useEffect(() => {
    let mounted = true;
    const fallbackProps = (config.propertyCatalog?.properties || []).slice(0, 3);

    if (!config.clientId) {
      setResolvedProperties(fallbackProps);
      return;
    }

    const featuredIds = Array.isArray(config.featuredPropertyIds)
      ? config.featuredPropertyIds.slice(0, 3)
      : null;

    fetchClientPropertyLandings(config.clientId)
      .then((standaloneProps: PropertyLandingPage[]) => {
        if (!mounted) return;
        if (featuredIds !== null) {
          const picked = featuredIds
            .map((id) => standaloneProps.find((p) => p.id === id))
            .filter((p): p is PropertyLandingPage => Boolean(p));
          setResolvedProperties(picked.length > 0 ? picked.slice(0, 3) : fallbackProps);
        } else if (standaloneProps.length > 0) {
          const catalogIds = (config.propertyCatalog?.properties || []).map((p) => p.id);
          const matched = standaloneProps.filter((sp) => catalogIds.includes(sp.id));
          setResolvedProperties(
            (matched.length > 0 ? matched : standaloneProps).slice(0, 3)
          );
        } else {
          setResolvedProperties(fallbackProps);
        }
      })
      .catch(() => {
        if (mounted) setResolvedProperties(fallbackProps);
      });

    return () => {
      mounted = false;
    };
  }, [config.clientId, config.featuredPropertyIds, config.propertyCatalog?.properties]);

  // Resolve direct ?property= / ?cine= parameter from featured list OR standalone property_landings
  useEffect(() => {
    let mounted = true;
    const params = new URLSearchParams(window.location.search);
    const propId = params.get('property') || params.get('cine');
    if (!propId) return;

    const candidates = [
      ...resolvedProperties,
      ...(config.propertyCatalog?.properties || []),
    ];
    const localFound = candidates.find(
      (p, idx) =>
        (p.id || '') === propId ||
        (p.slug || '') === propId ||
        String(idx) === propId ||
        p.name?.toLowerCase().replace(/\s+/g, '-') === propId.toLowerCase()
    );

    if (localFound) {
      setSelectedProperty(localFound);
      return;
    }

    findPublicPropertyLanding(propId, config.clientId)
      .then((found) => {
        if (mounted && found) setSelectedProperty(found);
      })
      .catch(() => {});

    return () => {
      mounted = false;
    };
  }, [resolvedProperties, config.propertyCatalog?.properties, config.clientId]);

  // Dynamically manage SEO metadata when switching between Agent Landing and Property Landing
  useEffect(() => {
    if (selectedProperty) {
      applyPropertySeoToDocument(selectedProperty, {
        clientName: config.agentProfile?.title,
        canonicalUrl: selectedProperty.slug
          ? `${window.location.origin}/propiedades/${selectedProperty.slug}`
          : window.location.href,
      });
    } else {
      applyAgentLandingSeoToDocument(config);
    }
  }, [selectedProperty, config]);

  const scrollToForm = () => {
    const el = document.getElementById('contact-form');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const getCurrentQuarter = (): Quarter => {
    const month = new Date().getMonth();
    if (month < 3) return 'Q1';
    if (month < 6) return 'Q2';
    if (month < 9) return 'Q3';
    return 'Q4';
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!config.clientId) {
      toast.info('Vista previa: guarda la configuración antes de recibir leads reales.');
      return;
    }

    setIsSubmitting(true);
    try {
      const fields = config.hero?.formFields || [];
      const emailField = fields.find(f => f.type === 'email' || /email|correo/i.test(f.label));
      const phoneField = fields.find(f => f.type === 'tel' || /tel|whatsapp|cel/i.test(f.label));
      const nameField = fields.find(f => f.type === 'text' && /nombre|name|apellido/i.test(f.label)) || fields.find(f => f.type === 'text');

      const extractedName =
        (nameField && formData[nameField.label]) ||
        formData['Nombre Completo'] ||
        formData['Nombre'] ||
        formData['name'] ||
        Object.values(formData).find(v => v && v.trim()) ||
        'Lead sin nombre';
      const extractedEmail =
        (emailField && formData[emailField.label]) ||
        formData['Tu Email'] ||
        formData['Email'] ||
        formData['email'] ||
        '';
      const extractedPhone =
        (phoneField && formData[phoneField.label]) ||
        formData['WhatsApp / Teléfono'] ||
        formData['Teléfono'] ||
        formData['phone'] ||
        '';

      const lead: Partial<LandingLead> = {
        name: extractedName,
        email: extractedEmail,
        phone: extractedPhone,
        date: new Date().toLocaleString(),
        clientId: config.clientId,
        quarter: getCurrentQuarter(),
        sourceLandingId: config.id || config.slug || 'unknown',
        status: 'nuevo',
        additionalData: formData
      };

      await addDoc(collection(db, 'leads'), lead);
      void broadcastPublicLeadPush({
        leadName: extractedName,
        clientName: config.agentProfile?.title || 'Landing Agente',
        clientId: config.clientId,
      });
      setIsSuccess(true);
      setFormData({});
      toast.success('¡Tu mensaje ha sido enviado con éxito!');
    } catch (error) {
      console.error("Error submitting lead:", error);
      toast.error('Hubo un error al enviar tu mensaje. Por favor intenta de nuevo.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const heroBgUrl =
    config.hero?.backgroundImageUrl ||
    (config.hero as any)?.bgImage ||
    (config.hero as any)?.backgroundImage ||
    config.agentProfile?.photoUrl ||
    '';

  const promoEmbedUrl = getYouTubeEmbedUrl(config.promotionalVideo?.videoId);
  const portalHref = normalizeExternalUrl(config.propertyCatalog?.portalLink);
  const ctaHref = normalizeExternalUrl(config.ctaBar?.linkUrl);

  return (
    <div className="bg-slate-50 min-h-screen font-sans selection:bg-blue-100 selection:text-blue-900">
      
      {/* HERO SECTION WITH AGENT PROFILE */}
      <section className="relative min-h-[90vh] flex flex-col items-center justify-center pt-32 pb-24 px-6 overflow-hidden bg-slate-950" id="hero">
        {/* Background Overlay & Image */}
        <div className="absolute inset-0 z-0 overflow-hidden pointer-events-none">
          {heroBgUrl ? (
            <>
              <img 
                src={heroBgUrl} 
                alt="Hero Background" 
                className="w-full h-full object-cover blur-[2px] scale-105 opacity-45 transition-all duration-1000" 
              />
              <div className="absolute inset-0 bg-slate-950/35" />
              <div className="absolute inset-0 bg-gradient-to-b from-slate-950/50 via-transparent to-slate-950/85" />
            </>
          ) : (
            <div className="absolute inset-0 bg-gradient-to-br from-slate-950 via-slate-900 to-blue-950" />
          )}
        </div>

        <div className="absolute -top-20 -right-20 w-96 h-96 bg-blue-500/10 rounded-full blur-3xl z-0" />
        
        <div className="max-w-6xl w-full relative z-20">
          <motion.div 
            initial={{ opacity: 0, y: 40 }} 
            animate={{ opacity: 1, y: 0 }}
            className="space-y-10 text-center items-center flex flex-col"
          >
            {config.agentProfile?.photoUrl && (
              <div className="w-28 h-28 md:w-32 md:h-32 rounded-[2rem] overflow-hidden border-4 border-white/20 shadow-2xl shadow-black/50 bg-slate-900">
                <img
                  src={config.agentProfile.photoUrl}
                  alt={config.agentProfile.title || 'Agente'}
                  className="w-full h-full object-cover"
                />
              </div>
            )}

            <div className="space-y-4">
              <label className="inline-block text-[10px] font-black text-blue-400 uppercase tracking-[0.6em] italic mb-2 drop-shadow-xl">Tu Agente RE/MAX</label>
              <h1 className="text-3xl md:text-4xl lg:text-5xl font-black text-white leading-[0.9] uppercase italic tracking-tighter drop-shadow-[0_10px_20px_rgba(0,0,0,0.5)]">
                {config.agentProfile?.title || 'Conoce más de mí'}
              </h1>
              <div className="w-16 h-1 bg-blue-600 rounded-full mx-auto my-6 shadow-lg shadow-blue-600/30" />
              <p className="text-sm md:text-md lg:text-lg text-white font-medium max-w-4xl mx-auto leading-relaxed italic drop-shadow-lg opacity-95">
                {config.agentProfile?.bio || "Soy un apasionado del sector inmobiliario, comprometido en ayudar a mis clientes a dar el gran paso hacia su nuevo hogar."}
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-4 pt-4">
              <button 
                type="button"
                onClick={scrollToForm}
                className="bg-blue-600 text-white px-7 py-3.5 rounded-xl text-[10px] font-black uppercase tracking-[0.2em] shadow-2xl shadow-blue-900/60 hover:scale-105 hover:bg-blue-500 transition-all active:scale-95 flex items-center gap-3 group cursor-pointer"
              >
                ¿Quieres comercializar?
              </button>

              <div className="flex items-center gap-2">
                 {(config.agentProfile?.socialLinks || []).map((social, sIdx) => {
                   const href = normalizeExternalUrl(social.url, social.platform);
                   if (!href) return null;
                   const isWhatsapp = social.platform === 'whatsapp';
                   const isInstagram = social.platform === 'instagram';
                   return (
                     <a
                       key={`${social.platform}_${sIdx}`}
                       href={href}
                       target="_blank"
                       rel="noopener noreferrer"
                       aria-label={social.platform}
                       className={`w-10 h-10 bg-white/10 backdrop-blur-xl rounded-xl flex items-center justify-center text-white transition-all border border-white/20 shadow-2xl ${
                         isWhatsapp ? 'hover:bg-emerald-500' : isInstagram ? 'hover:bg-pink-600' : 'hover:bg-blue-600'
                       }`}
                     >
                       {isWhatsapp ? (
                         <MessageCircle size={16} />
                       ) : isInstagram ? (
                         <svg viewBox="0 0 24 24" className="w-4 h-4 fill-none stroke-current" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                           <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
                           <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
                           <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
                         </svg>
                       ) : (
                         <Share2 size={16} />
                       )}
                     </a>
                   );
                 })}
              </div>
            </div>
          </motion.div>
        </div>

        <motion.div 
          animate={{ y: [0, 10, 0] }} 
          transition={{ repeat: Infinity, duration: 2 }}
          className="absolute bottom-10"
        >
          <ChevronDown className="text-slate-300" size={32} />
        </motion.div>
      </section>

      {/* FEATURED LINKS (3 COLUMNS) */}
      <section className="py-20 px-6 max-w-6xl mx-auto">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          {config.featuredLinks?.map((link, idx) => {
            const href = normalizeExternalUrl(link.linkUrl);
            return (
              <motion.a
                key={link.id || idx}
                href={href || '#contact-form'}
                target={href ? "_blank" : undefined}
                rel={href ? "noopener noreferrer" : undefined}
                onClick={!href ? (e) => { e.preventDefault(); scrollToForm(); } : undefined}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                transition={{ delay: idx * 0.1 }}
                viewport={{ once: true }}
                className="group bg-white p-2 rounded-[40px] shadow-lg shadow-slate-200/50 border border-slate-100 block"
              >
                <div className="aspect-square bg-slate-100 rounded-[32px] mb-6 overflow-hidden relative">
                  {link.imageUrl || (link as any).image ? (
                    <img src={link.imageUrl || (link as any).image} alt={link.title} className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-700" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-slate-200">
                      <Globe size={48} />
                    </div>
                  )}
                  <div className="absolute inset-0 bg-blue-600/0 group-hover:bg-blue-600/20 transition-colors" />
                </div>
                <div className="px-6 pb-6 text-center">
                  <h4 className="text-xl font-black text-[#0F172A] uppercase italic tracking-tighter leading-none mb-2">{link.title}</h4>
                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest leading-none">{link.subtitle}</p>
                </div>
              </motion.a>
            );
          })}
        </div>
      </section>

      {/* PROPERTIES SECTION - STYLE COPIED FROM CINE INMOBILIARIO */}
      <section className="py-24 bg-[#F8FAFC] px-6" id="catalog">
        <div className="max-w-6xl mx-auto space-y-16 relative z-10">
          <div className="text-center space-y-4">
            <span className="text-[10px] font-black text-blue-600 uppercase tracking-[0.4em] block mb-4 italic">Showcase</span>
            <h2 className="text-4xl md:text-5xl font-black text-[#0F172A] tracking-tighter italic uppercase">
              {config.propertyCatalog?.title || 'Cine Inmobiliario.'}
            </h2>
            <div className="w-20 h-1.5 bg-blue-600 mx-auto rounded-full" />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            {resolvedProperties.slice(0, 3).map((property, idx) => (
              <motion.div 
                key={property.id || idx}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: idx * 0.1 }}
                whileHover={{ y: -10 }}
                onClick={() => setSelectedProperty(property)}
                className="group cursor-pointer bg-white rounded-[40px] overflow-hidden border border-slate-200 shadow-sm hover:shadow-2xl transition-all"
              >
                <div className="aspect-[4/3] overflow-hidden relative bg-slate-100">
                  {property.thumbnail ? (
                    <img 
                      src={property.thumbnail} 
                      className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-110" 
                      alt={property.name} 
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-slate-300">
                      <Camera size={32} />
                    </div>
                  )}
                  <div className="absolute inset-0 bg-black/20 group-hover:bg-transparent transition-colors" />
                  <div className="absolute top-6 left-6">
                    <span className="px-3 py-1 bg-white/90 backdrop-blur-md rounded-full text-[8px] font-black uppercase tracking-widest text-[#0F172A] italic">
                      {property.location || 'Exclusiva'}
                    </span>
                  </div>
                  <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                     <div className="w-16 h-16 bg-white rounded-full flex items-center justify-center text-[#0F172A] shadow-xl">
                        <Play size={20} fill="currentColor" className="ml-1" />
                     </div>
                  </div>
                </div>
                <div className="p-8">
                   <div className="flex items-center gap-2 text-blue-600 mb-3">
                      <Camera size={14} />
                      <span className="text-[9px] font-black uppercase tracking-widest italic">Producción Estudio Coach</span>
                   </div>
                   <h3 className="text-2xl font-black text-[#0F172A] italic uppercase tracking-tighter group-hover:text-blue-600 transition-colors leading-none truncate">
                     {property.name || 'Propiedad en Exclusiva'}
                   </h3>
                   <div className="mt-8 pt-6 border-t border-slate-100 flex items-center justify-between">
                      <div className="flex gap-4">
                         <div className="flex flex-col">
                            <span className="text-[8px] font-black text-slate-400 uppercase tracking-widest">Metros</span>
                            <span className="text-xs font-black text-slate-900 uppercase">{property.specs?.area || 'N/A'}</span>
                         </div>
                         <div className="flex flex-col border-l border-slate-100 pl-4">
                            <span className="text-[8px] font-black text-slate-400 uppercase tracking-widest">Ambientes</span>
                            <span className="text-xs font-black text-slate-900 uppercase">{property.specs?.rooms || 'N/A'}</span>
                         </div>
                      </div>
                      <div className="text-slate-200 group-hover:text-blue-600 transition-colors">
                         <ChevronRight size={24} />
                      </div>
                   </div>
                </div>
              </motion.div>
            ))}
          </div>

          {portalHref && (
            <div className="text-center pt-8">
              <a 
                href={portalHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex max-w-full items-center justify-center gap-3 sm:gap-4 bg-[#0F172A] text-white px-6 sm:px-12 py-4 sm:py-5 rounded-[24px] text-[11px] font-black uppercase tracking-wider sm:tracking-widest hover:bg-blue-600 transition-all shadow-2xl shadow-slate-200 group"
              >
                Ver todas las propiedades en RE/MAX
                <ArrowRight size={18} className="group-hover:translate-x-1 transition-transform shrink-0" />
              </a>
            </div>
          )}
        </div>
      </section>

      {/* CTA BAR */}
      <section className="py-12 bg-blue-600 px-4 sm:px-6">
        <div className="max-w-6xl mx-auto flex flex-col md:flex-row items-center justify-between gap-6 sm:gap-8 text-center md:text-left">
           <h3 className="text-xl sm:text-2xl lg:text-3xl font-black text-white uppercase italic tracking-tighter">{config.ctaBar?.title || '¿Buscas vender tu propiedad con el mejor equipo?'}</h3>
           {ctaHref ? (
             <a 
              href={ctaHref}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full sm:w-auto text-center bg-[#0F172A] text-white px-6 sm:px-10 py-4 sm:py-5 rounded-2xl text-xs font-black uppercase tracking-widest hover:scale-105 transition-all shadow-2xl shrink-0"
             >
               {config.ctaBar?.buttonText || 'Explorar Portal'}
             </a>
           ) : (
             <button
               type="button"
               onClick={scrollToForm}
               className="w-full sm:w-auto bg-[#0F172A] text-white px-6 sm:px-10 py-4 sm:py-5 rounded-2xl text-xs font-black uppercase tracking-widest hover:scale-105 transition-all shadow-2xl shrink-0 cursor-pointer"
             >
               {config.ctaBar?.buttonText || 'Dejar Contacto'}
             </button>
           )}
        </div>
      </section>

      {/* LEAD CAPTURE FORM SECTION */}
      <section className="py-24 px-6 bg-white overflow-hidden relative" id="contact-form">
        <div className="absolute top-1/2 left-0 w-96 h-96 bg-blue-50 rounded-full blur-[120px] -z-10 -translate-y-1/2" />
        <div className="max-w-3xl mx-auto">
          <motion.div 
            initial={{ opacity: 0, y: 30 }} 
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="bg-slate-50 p-8 lg:p-12 rounded-[48px] shadow-xl shadow-slate-200/50 border border-white"
          >
            <AnimatePresence mode="wait">
              {isSuccess ? (
                <motion.div 
                  key="success"
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className="py-12 text-center space-y-6"
                >
                  <div className="w-20 h-20 bg-emerald-100 rounded-full flex items-center justify-center mx-auto text-emerald-600">
                    <CheckCircle size={40} />
                  </div>
                  <div className="space-y-2">
                    <h3 className="text-3xl font-black text-[#0F172A] uppercase italic tracking-tighter">¡Gracias!</h3>
                    <p className="text-slate-500 font-medium italic">Tu mensaje ha sido recibido. Me pondré en contacto contigo a la brevedad.</p>
                  </div>
                  <button 
                    onClick={() => setIsSuccess(false)}
                    className="text-xs font-black text-blue-600 uppercase tracking-widest hover:underline"
                  >
                    Enviar otro mensaje
                  </button>
                </motion.div>
              ) : (
                <motion.div key="form" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                  <h3 className="text-3xl font-black text-[#0F172A] uppercase italic tracking-tighter mb-8 text-center">
                    {config.hero?.formTitle || 'Solicita Información'}
                  </h3>
                  <form className="space-y-6" onSubmit={handleSubmit}>
                    {config.hero?.formFields && config.hero.formFields.length > 0 ? (
                      config.hero.formFields.map((field) => (
                        <div key={field.id} className="space-y-2">
                          <label className="block text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] ml-2">
                            {field.label} {field.required && <span className="text-rose-500">*</span>}
                          </label>
                          {field.type === 'textarea' ? (
                            <textarea
                              placeholder={field.placeholder}
                              required={field.required}
                              value={formData[field.label] || ''}
                              onChange={(e) => setFormData({ ...formData, [field.label]: e.target.value })}
                              className="w-full bg-white border border-slate-100 rounded-2xl px-6 py-4 text-sm font-bold focus:bg-white focus:border-blue-500 outline-none transition-all shadow-sm resize-none"
                              rows={4}
                            />
                          ) : (field.type === 'select' || field.type === 'opciones') ? (
                            <select
                              required={field.required}
                              value={formData[field.label] || ''}
                              onChange={(e) => setFormData({ ...formData, [field.label]: e.target.value })}
                              className="w-full bg-white border border-slate-100 rounded-2xl px-6 py-4 text-sm font-bold focus:bg-white focus:border-blue-500 outline-none transition-all shadow-sm cursor-pointer"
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
                              placeholder={field.placeholder}
                              required={field.required}
                              value={formData[field.label] || ''}
                              onChange={(e) => setFormData({ ...formData, [field.label]: e.target.value })}
                              className="w-full bg-white border border-slate-100 rounded-2xl px-6 py-4 text-sm font-bold focus:bg-white focus:border-blue-500 outline-none transition-all shadow-sm"
                            />
                          )}
                        </div>
                      ))
                    ) : (
                      <>
                        <div className="space-y-2">
                          <label className="block text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] ml-2">Nombre Completo *</label>
                          <input 
                            type="text" 
                            placeholder="Nombre Completo" 
                            required
                            value={formData['Nombre Completo'] || ''}
                            onChange={(e) => setFormData({ ...formData, 'Nombre Completo': e.target.value })}
                            className="w-full bg-white border border-slate-100 rounded-2xl px-6 py-4 text-sm font-bold focus:bg-white focus:border-blue-500 outline-none transition-all shadow-sm"
                          />
                        </div>
                        <div className="space-y-2">
                          <label className="block text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] ml-2">Tu Email *</label>
                          <input 
                            type="email" 
                            placeholder="Tu Email" 
                            required
                            value={formData['Tu Email'] || ''}
                            onChange={(e) => setFormData({ ...formData, 'Tu Email': e.target.value })}
                            className="w-full bg-white border border-slate-100 rounded-2xl px-6 py-4 text-sm font-bold focus:bg-white focus:border-blue-500 outline-none transition-all shadow-sm"
                          />
                        </div>
                        <div className="space-y-2">
                          <label className="block text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] ml-2">WhatsApp / Teléfono *</label>
                          <input 
                            type="tel" 
                            placeholder="WhatsApp / Teléfono" 
                            required
                            value={formData['WhatsApp / Teléfono'] || ''}
                            onChange={(e) => setFormData({ ...formData, 'WhatsApp / Teléfono': e.target.value })}
                            className="w-full bg-white border border-slate-100 rounded-2xl px-6 py-4 text-sm font-bold focus:bg-white focus:border-blue-500 outline-none transition-all shadow-sm"
                          />
                        </div>
                      </>
                    )}
                    <button 
                      type="submit"
                      disabled={isSubmitting}
                      className="w-full bg-blue-600 text-white py-6 rounded-2xl text-xs font-black uppercase tracking-[0.2em] shadow-xl shadow-blue-200 hover:scale-[1.02] active:scale-[0.98] transition-all disabled:opacity-50 disabled:cursor-not-allowed mt-4 cursor-pointer"
                    >
                      {isSubmitting ? 'Enviando...' : (config.hero?.buttonText || 'Enviar Mensaje')}
                    </button>
                  </form>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        </div>
      </section>

      {/* MINIMALIST PROMOTIONAL SECTION */}
      <section className="py-24 bg-white px-6 border-t border-slate-100">
        <div className="max-w-4xl mx-auto text-center space-y-12">
          {promoEmbedUrl && (
            <div className="max-w-3xl mx-auto aspect-video bg-black rounded-[40px] overflow-hidden shadow-2xl border-4 border-slate-50 group">
               <iframe 
                className="w-full h-full"
                src={promoEmbedUrl}
                title="Video Promocional"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            </div>
          )}

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="space-y-4"
          >
            <h2 className="text-3xl md:text-4xl font-black text-[#0F172A] uppercase italic tracking-tighter leading-tight drop-shadow-sm">
              {config.promotionalVideo?.title || 'Contenido de Calidad y Servicio Exclusivo'}
            </h2>
            <div className="w-20 h-1 bg-blue-600 mx-auto rounded-full" />
            <p className="text-md md:text-lg text-slate-500 font-medium leading-relaxed max-w-2xl mx-auto italic pt-2">
              {config.promotionalVideo?.description || 'Dedicación exclusiva para cada propiedad, transformando la manera en que se comercializa el real estate.'}
            </p>
          </motion.div>
        </div>
      </section>

      {/* CTA BAR */}
      <section className="py-16 sm:py-20 bg-[#0F172A] relative overflow-hidden">
        <div className="absolute inset-0 bg-blue-600/10" />
        <div className="max-w-6xl mx-auto px-4 sm:px-6 relative z-10">
          <div className="bg-white/5 backdrop-blur-3xl rounded-3xl sm:rounded-[40px] border border-white/10 p-6 sm:p-12 md:p-16 flex flex-col md:flex-row items-center justify-between gap-6 sm:gap-10">
            <div className="space-y-4 text-center md:text-left max-w-xl">
              <h2 className="text-2xl md:text-4xl font-black text-white uppercase italic tracking-tighter leading-tight">
                {config.ctaBar?.title || '¿Listo para llevar tu propiedad al siguiente nivel?'}
              </h2>
              <div className="w-16 h-1 bg-blue-600 mx-auto md:mx-0 rounded-full" />
            </div>
            <motion.button 
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              onClick={scrollToForm}
              className="w-full sm:w-auto bg-white text-[#0F172A] px-6 sm:px-10 py-4 sm:py-5 rounded-[28px] text-xs font-black uppercase tracking-[0.15em] shadow-2xl hover:bg-blue-600 hover:text-white transition-all whitespace-normal sm:whitespace-nowrap text-center"
            >
              {config.ctaBar?.buttonText || "Agendar Entrevista"}
            </motion.button>
          </div>
        </div>
      </section>

      {/* DEJA TU CONTACTO BUTTON (Now secondary since we have CTA Bar) */}
      <section className="py-16 sm:py-20 bg-white text-center px-4">
         <motion.button 
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
          onClick={scrollToForm}
          className="bg-slate-50 text-slate-400 px-6 sm:px-12 py-4 sm:py-6 rounded-[32px] text-[10px] font-black uppercase tracking-[0.2em] border border-slate-100 max-w-full"
         >
           {config.footer?.leadsButtonText || "Deja tu contacto"}
         </motion.button>
      </section>

      {/* FOOTER */}
      <footer className="py-20 bg-white border-t border-slate-100 text-center px-6">
         <div className="max-w-md mx-auto space-y-6 flex flex-col items-center">
            <Logo className="w-20 h-20" />
            <h2 className="text-2xl font-black text-[#0F172A] uppercase italic tracking-tighter leading-none">Estudio Coach</h2>
            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest leading-loose">
              {config.footer?.bottomText || "© 2024 Estudio Coach. Todas las producciones y diseños son propiedad intelectual del equipo. Potenciado por RE/MAX."}
            </p>
         </div>
      </footer>

      {/* FLOATING CTA BUTTON */}
      <motion.button 
        onClick={scrollToForm}
        initial={{ y: 100 }}
        animate={{ y: 0 }}
        className="fixed bottom-6 right-6 z-50 bg-blue-600 text-white px-6 py-4 rounded-[20px] text-[10px] font-black uppercase tracking-widest shadow-2xl shadow-blue-900/40 hover:scale-105 active:scale-95 transition-all"
      >
        Deja tu contacto
      </motion.button>

      {/* PROPERTY SHOWCASE MODAL */}
      <AnimatePresence>
        {selectedProperty && (
          <PropertyShowcase 
            property={selectedProperty} 
            clientId={config.clientId}
            quarter={getCurrentQuarter()}
            onClose={() => setSelectedProperty(null)} 
          />
        )}
      </AnimatePresence>

    </div>
  );
}
