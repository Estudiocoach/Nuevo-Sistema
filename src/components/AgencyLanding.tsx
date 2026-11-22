import React, { useState, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import Logo from './ui/Logo';
import { 
  Play, 
  Users, 
  Target, 
  Lightbulb, 
  Zap, 
  MessageSquare, 
  ChevronRight, 
  ChevronLeft, 
  ArrowRight, 
  Star, 
  Brain, 
  Rocket, 
  Smartphone,
  Video,
  LineChart,
  ShieldCheck,
  Heart,
  Globe,
  CheckCircle,
  X,
  Camera,
  MapPin,
  Music2
} from 'lucide-react';

import { LANDING_DEFAULT_CONFIG } from '../constants/landingDefaults';
import PropertyShowcase, { ShowcaseProperty } from './PropertyShowcase';
import { SHOWCASE_PROPERTIES } from '../constants/showcaseProperties';

interface AgencyLandingProps {
  onLogin: () => void;
  brands: any[];
  config?: any;
}

const AgencyLanding: React.FC<AgencyLandingProps> = ({ onLogin, brands, config: externalConfig }) => {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [activeVideo, setActiveVideo] = useState<string | null>(null);
  const [selectedShowcase, setSelectedShowcase] = useState<ShowcaseProperty | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  const config = externalConfig || LANDING_DEFAULT_CONFIG;
  
  // Dynamic Lists with priority for config, fallback to default
  const landingValues = config.values?.items || LANDING_DEFAULT_CONFIG.values.items;
  const valuesTitle = config.values?.title || LANDING_DEFAULT_CONFIG.values.title;

  const landingPortfolio = (config.portfolio?.items || LANDING_DEFAULT_CONFIG.portfolio.items).filter((item: any) => item.title || item.videoUrl);
  const portfolioHeader = config.portfolio?.header || LANDING_DEFAULT_CONFIG.portfolio.header;
  const portfolioTitle = config.portfolio?.title || LANDING_DEFAULT_CONFIG.portfolio.title;

  const landingServices = config.services?.items || LANDING_DEFAULT_CONFIG.services.items;
  const servicesTitle = config.services?.title || LANDING_DEFAULT_CONFIG.services.title;

  const landingBrands = config.brands?.items || brands; // Use config brands if present, else fallback to prop
  const brandsTitle = config.brands?.title || LANDING_DEFAULT_CONFIG.brands.title;

  const landingShowcase = (config.showcase?.items || SHOWCASE_PROPERTIES).filter((item: any) => item.name || item.mainVideoUrl);
  const showcaseTitle = config.showcase?.title || "Cine Inmobiliario.";

  const iconMap: Record<string, React.ReactNode> = {
    'Zap': <Zap size={40} />,
    'Brain': <Brain size={40} />,
    'Target': <Target size={40} />,
    'ShieldCheck': <ShieldCheck size={40} />,
    'Heart': <Heart size={40} />,
    'Rocket': <Rocket size={40} />,
    'Users': <Users size={40} />,
    'Smartphone': <Smartphone size={40} />,
    'Video': <Video size={40} />,
    'LineChart': <LineChart size={40} />,
    'Globe': <Globe size={40} />,
    'Star': <Star size={40} />
  };

  // Form State
  const [formData, setFormData] = useState({
    name: '',
    brand: '',
    email: '',
    message: ''
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitStatus, setSubmitStatus] = useState<'idle' | 'success' | 'error'>('idle');

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setSubmitStatus('idle');

    try {
      const response = await fetch('/api/agency-contact', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(formData),
      });

      if (!response.ok) throw new Error('Error al enviar el mensaje');
      
      setSubmitStatus('success');
      setFormData({ name: '', brand: '', email: '', message: '' });
    } catch (error) {
      console.error('Error submitting form:', error);
      setSubmitStatus('error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const scroll = (direction: 'left' | 'right') => {
    if (scrollContainerRef.current) {
      const { current } = scrollContainerRef;
      const scrollAmount = current.clientWidth * 0.8;
      current.scrollBy({
        left: direction === 'left' ? -scrollAmount : scrollAmount,
        behavior: 'smooth'
      });
    }
  };

  const sections = [
    { id: 'hero', label: 'Inicio' },
    { id: 'callout', label: 'Propósito' },
    { id: 'work', label: 'Cine Inmobiliario' },
    { id: 'about', label: 'Somos Estudio Coach' },
    { id: 'services', label: 'Servicios' },
    { id: 'esto-somos', label: 'Esto Somos' },
    { id: 'values', label: 'Valores' },
    { id: 'testimonios', label: 'Testimonios' },
    { id: 'contact', label: 'Contacto' },
  ];

  const scrollTo = (id: string) => {
    const element = document.getElementById(id);
    if (element) {
      const offset = 80;
      const elementPosition = element.getBoundingClientRect().top;
      const offsetPosition = elementPosition + window.pageYOffset - offset;

      window.scrollTo({
        top: offsetPosition,
        behavior: 'smooth'
      });
    }
    setIsMobileMenuOpen(false);
  };

  return (
    <div className="bg-[#F8FAFC] min-h-screen font-sans">
      {/* Navigation Bar */}
      <nav className="fixed top-0 left-0 right-0 z-50 bg-white/80 backdrop-blur-xl border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-6 h-20 flex items-center justify-between">
          <div className="flex items-center gap-3 cursor-pointer" onClick={() => scrollTo('hero')}>
            <Logo className="w-12 h-12" />
            <span className="text-xl font-black text-[#0F172A] tracking-tighter uppercase italic hidden sm:block">Estudio Coach</span>
          </div>

          <div className="flex items-center gap-6">
            <div className="hidden lg:flex items-center gap-10">
              {sections.filter(s => s.id !== 'hero' && s.id !== 'callout').map(s => (
                <button 
                  key={s.id}
                  onClick={() => scrollTo(s.id)}
                  className="text-[10px] font-black text-slate-500 uppercase tracking-widest hover:text-blue-600 transition-colors italic"
                >
                  {s.label}
                </button>
              ))}
            </div>

            <button 
              onClick={() => onLogin()}
              className="px-5 py-2.5 bg-[#0F172A] text-white hover:bg-blue-600 rounded-full text-[10px] font-black uppercase tracking-widest transition-all cursor-pointer shadow-lg shadow-slate-200"
            >
              Iniciar Sesión
            </button>
          </div>
        </div>
      </nav>

      {/* 1. Hero Section */}
      <section id="hero" className="relative pt-32 pb-20 md:pt-48 md:pb-40 px-6 overflow-hidden min-h-[90vh] flex items-center">
        {/* ... existing hero code ... */}
        <div className="absolute inset-0 z-0 overflow-hidden">
          <img 
            src={config?.hero?.bgImage || LANDING_DEFAULT_CONFIG.hero.bgImage} 
            className="w-full h-full object-cover select-none pointer-events-none blur-sm scale-105"
            alt="Agencia"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-900/90 to-slate-900/40 z-10" />
          
          <motion.div 
            animate={{ 
              scale: [1, 1.2, 1],
              rotate: [0, 90, 0],
            }}
            transition={{ duration: 20, repeat: Infinity }}
            className="absolute -top-20 -right-20 w-96 h-96 bg-blue-500/20 blur-[120px] rounded-full z-10" 
          />
        </div>

        <div className="max-w-7xl mx-auto relative z-20">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-16 items-center">
            <motion.div 
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.8 }}
            >
              <span className="inline-block px-4 py-1.5 bg-white/10 backdrop-blur-md border border-white/20 text-white rounded-full text-[10px] font-black uppercase tracking-[0.2em] mb-6 drop-shadow">
                Agencia de Contenido Viral
              </span>
              <h1 className="text-6xl md:text-8xl font-black text-white tracking-tighter italic leading-[0.9] mb-8 uppercase drop-shadow-lg">
                {config?.hero?.title || LANDING_DEFAULT_CONFIG.hero.title}
              </h1>
              <p className="text-lg text-white/80 font-medium max-w-md leading-relaxed mb-10 drop-shadow">
                {config?.hero?.subtitle || LANDING_DEFAULT_CONFIG.hero.subtitle}
              </p>
              <div className="flex flex-col sm:flex-row items-center gap-6">
                <button 
                  onClick={() => scrollTo('work')}
                  className="w-full sm:w-auto bg-white text-[#0F172A] px-10 py-5 rounded-full text-md font-black uppercase tracking-[0.1em] flex items-center justify-center gap-3 hover:bg-slate-200 transition-all shadow-2xl"
                >
                  Ver Nuestro Trabajo <ChevronRight size={20} />
                </button>
              </div>
            </motion.div>

            <motion.div 
              initial={{ opacity: 0, scale: 0.8, rotate: -2 }}
              animate={{ opacity: 1, scale: 1, rotate: 0 }}
              transition={{ duration: 1, delay: 0.2 }}
              className="relative"
            >
              <div className="aspect-[4/5] bg-slate-200 rounded-[40px] overflow-hidden shadow-2xl relative border-8 border-white group">
                <img 
                  src={config?.hero?.mainImage || LANDING_DEFAULT_CONFIG.hero.mainImage} 
                  className="w-full h-full object-cover grayscale hover:grayscale-0 transition-all duration-1000"
                  alt="Equipo Estudio Coach"
                />
                <div className="absolute inset-0 bg-blue-600/20 mix-blend-overlay" />
                <div className="absolute inset-0 flex items-center justify-center">
                   <div className="w-20 h-20 bg-white/30 backdrop-blur-md rounded-full flex items-center justify-center text-white scale-100 group-hover:scale-110 transition-transform cursor-pointer">
                      <Play size={32} fill="currentColor" />
                   </div>
                </div>
              </div>
              <div className="absolute -bottom-10 -left-10 bg-white p-6 rounded-[32px] shadow-2xl border border-slate-100 max-w-[240px]">
                <div className="flex items-center gap-3 mb-3">
                  <div className="flex -space-x-2">
                    {[1,2,3].map(i => (
                      <div key={i} className="w-8 h-8 rounded-full border-2 border-white bg-slate-200 flex items-center justify-center">
                        <Users size={12} />
                      </div>
                    ))}
                  </div>
                  <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">+50 Clientes Felices</span>
                </div>
                <p className="text-sm font-bold text-[#0F172A]">Resultados validados por marcas líderes.</p>
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* 2. Frase Impacto */}
      <section id="callout" className="py-32 px-6 bg-[#0F172A] text-white overflow-hidden relative">
        <motion.div 
          initial={{ opacity: 0 }}
          whileInView={{ opacity: 1 }}
          className="absolute inset-0 opacity-10"
          style={{ backgroundImage: 'radial-gradient(circle at 2px 2px, white 1px, transparent 0)', backgroundSize: '40px 40px' }}
        />
        <div className="max-w-4xl mx-auto text-center relative z-10">
          <motion.h2 
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            className="text-4xl md:text-6xl font-black tracking-tight italic leading-tight text-white uppercase"
          >
            "{config.callout?.text || 'Esto es lo que hacemos: transformamos visiones en resultados virales.'}"
          </motion.h2>
        </div>
      </section>

      {/* 3. Cine Inmobiliario (Showcase) */}
      <section id="work" className="py-40 px-6 bg-[#F8FAFC] overflow-hidden">
        {/* ... existing showcase code ... */}
        <div className="max-w-7xl mx-auto">
          <div className="text-center mb-24">
            <span className="text-[10px] font-black text-blue-600 uppercase tracking-[0.4em] block mb-4 italic">Showcase</span>
            <h2 className="text-5xl md:text-7xl font-black text-[#0F172A] tracking-tighter italic uppercase">{showcaseTitle}</h2>
            <p className="text-slate-500 font-medium max-w-2xl mx-auto mt-6 italic">
              Elevamos el estándar de la industria. No solo mostramos propiedades, contamos historias que conectan con el estilo de vida de cada comprador.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            {landingShowcase.map((prop: any, i: number) => (
              <motion.div
                key={prop.id}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.1 }}
                whileHover={{ y: -10 }}
                onClick={() => setSelectedShowcase(prop)}
                className="group cursor-pointer bg-white rounded-[40px] overflow-hidden border border-slate-200 shadow-sm hover:shadow-2xl transition-all"
              >
                <div className="aspect-[4/3] overflow-hidden relative">
                  {prop.thumbnail?.trim() ? (
                    <img src={prop.thumbnail} className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-110" alt={prop.name} />
                  ) : (
                    <div className="w-full h-full bg-slate-200" />
                  )}
                  <div className="absolute inset-0 bg-black/20 group-hover:bg-transparent transition-colors" />
                  <div className="absolute top-6 left-6">
                    <span className="px-3 py-1 bg-white/90 backdrop-blur-md rounded-full text-[8px] font-black uppercase tracking-widest text-[#0F172A]">{prop.location}</span>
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
                   <h3 className="text-2xl font-black text-[#0F172A] italic uppercase tracking-tighter group-hover:text-blue-600 transition-colors leading-none">{prop.name}</h3>
                   <div className="mt-6 flex items-center justify-between">
                      <div className="flex gap-4">
                         <div className="flex flex-col">
                            <span className="text-[8px] font-black text-slate-400 uppercase tracking-widest">Metros</span>
                            <span className="text-xs font-black text-slate-900">{prop.specs.area}</span>
                         </div>
                         <div className="flex flex-col border-l border-slate-100 pl-4">
                            <span className="text-[8px] font-black text-slate-400 uppercase tracking-widest">Ambientes</span>
                            <span className="text-xs font-black text-slate-900">{prop.specs.rooms}</span>
                         </div>
                      </div>
                      <div className="text-slate-300 group-hover:text-blue-600 transition-colors">
                         <ChevronRight size={24} />
                      </div>
                   </div>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* 4. Somos Estudio Coach */}
      <section id="about" className="py-40 px-6 bg-white">
        {/* ... existing about code ... */}
        <div className="max-w-7xl mx-auto">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-20 items-center">
            <div className="order-2 lg:order-1">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
                <div className="aspect-square bg-blue-600 rounded-[32px] flex flex-col items-center justify-center text-white p-6 shadow-xl shadow-blue-200">
                  <span className="text-5xl font-black mb-2 italic">07+</span>
                  <p className="text-[10px] font-black uppercase tracking-widest text-center opacity-80 italic">Años de Trayectoria</p>
                </div>
                <div className="aspect-square bg-slate-900 rounded-[32px] flex flex-col items-center justify-center text-white p-6 shadow-xl">
                   <Target size={40} className="mb-4 text-blue-400" />
                   <p className="text-[10px] font-black uppercase tracking-widest text-center opacity-80 italic">Resultados Enfocados</p>
                </div>
                <div className="aspect-square bg-white rounded-[32px] flex flex-col items-center justify-center text-[#0F172A] p-6 shadow-xl border border-slate-100">
                   <Users size={40} className="mb-4 text-blue-600" />
                   <p className="text-[10px] font-black uppercase tracking-widest text-center opacity-80 italic">Equipo Especialista</p>
                </div>
              </div>
              <div className="mt-8 p-10 bg-[#F8FAFC] rounded-[40px] border border-slate-200 shadow-sm">
                <p className="text-lg text-[#0F172A] font-black italic uppercase leading-tight mb-4">
                  "No vendemos vistas, vendemos autoridad."
                </p>
                <div className="w-12 h-1 bg-blue-600 rounded-full" />
              </div>
            </div>

            <div className="order-1 lg:order-2 space-y-12">
              <div>
                <span className="text-[10px] font-black text-blue-600 uppercase tracking-[0.3em] block mb-4">Culture & Team</span>
                <h2 className="text-5xl font-black text-[#0F172A] tracking-tighter italic mb-6 uppercase">{config.about?.title || 'SOMOS ESTUDIO COACH.'}</h2>
                <p className="text-slate-600 font-medium leading-relaxed italic">
                  {config.about?.description || 'No somos una agencia tradicional. Somos tu partner estratégico en la era digital.'}
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="p-8 bg-white rounded-[32px] border border-slate-200 shadow-sm relative overflow-hidden group">
                  <div className="absolute top-0 right-0 w-16 h-16 bg-blue-50 group-hover:bg-blue-100 transition-colors rounded-bl-3xl" />
                  <div className="relative z-10">
                    <Rocket className="text-blue-600 mb-6" size={28} />
                    <h4 className="text-md font-black text-[#0F172A] uppercase tracking-tight mb-2 italic">Nuestra Misión</h4>
                    <p className="text-[11px] text-slate-500 font-bold uppercase tracking-wide leading-relaxed">{config.about?.mission || 'Democratizar la viralidad para marcas con propósito real.'}</p>
                  </div>
                </div>
                <div className="p-8 bg-slate-900 rounded-[32px] text-white shadow-xl relative overflow-hidden">
                  <div className="absolute top-0 right-0 w-16 h-16 bg-white/5 rounded-bl-3xl" />
                  <div className="relative z-10">
                    <Globe className="text-blue-400 mb-6" size={28} />
                    <h4 className="text-md font-black text-white uppercase tracking-tight mb-2 italic">Nuestra Visión</h4>
                    <p className="text-[11px] text-white/60 font-bold uppercase tracking-wide leading-relaxed">{config.about?.vision || 'Ser el estándar global de creación de contenido estratégico.'}</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 5. Nuestros Servicios */}
      <section id="services" className="py-40 px-6 bg-[#F8FAFC]">
        {/* ... existing services code ... */}
        <div className="max-w-7xl mx-auto">
          <div className="text-center mb-24">
            <span className="text-[10px] font-black text-blue-600 uppercase tracking-[0.3em] block mb-4">Áreas de Expertise</span>
            <h2 className="text-5xl md:text-7xl font-black text-[#0F172A] tracking-tighter italic uppercase">{servicesTitle}</h2>
          </div>
 
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            {landingServices.map((service: any, i: number) => (
              <motion.div 
                key={i}
                whileHover={{ y: -5 }}
                className="p-10 bg-white border border-slate-200 rounded-[40px] hover:border-blue-500 hover:bg-blue-50 transition-all group"
              >
                <div className="w-16 h-16 bg-[#F8FAFC] rounded-[20px] flex items-center justify-center text-[#0F172A] group-hover:text-blue-600 shadow-sm mb-8 transition-colors">
                  {/* @ts-ignore */}
                  {typeof service.icon === 'string' ? (iconMap[service.icon] || <Zap />) : service.icon}
                </div>
                <h3 className="text-2xl font-black text-[#0F172A] tracking-tight mb-4 group-hover:text-blue-600 transition-colors uppercase italic">{service.title}</h3>
                <p className="text-slate-500 font-medium leading-relaxed">{service.desc}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* 6. Esto Somos (Video) */}
      <section id="esto-somos" className="py-40 px-6 bg-white overflow-hidden">
        {/* ... existing esto somos code ... */}
        <div className="max-w-7xl mx-auto text-center">
          <div className="mb-20">
            <span className="text-[10px] font-black text-blue-600 uppercase tracking-[0.3em] block mb-4">Presentación</span>
            <h2 className="text-5xl md:text-7xl font-black text-[#0F172A] tracking-tighter italic leading-none uppercase">Esto somos.</h2>
          </div>
          
          <div className="max-w-5xl mx-auto">
            <div className="relative aspect-video bg-black rounded-[40px] overflow-hidden shadow-2xl border-8 border-white group">
              <iframe 
                className="w-full h-full"
                src={`${config.showreel?.videoUrl || 'https://www.youtube.com/embed/dQw4w9WgXcQ'}?autoplay=0&controls=1&rel=0`} 
                title="YouTube video player" 
                frameBorder="0" 
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" 
                allowFullScreen
              ></iframe>
              <div className="absolute top-4 left-4 bg-blue-600 text-white px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest z-10 shadow-lg">
                Estudio Coach Showreel
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 7. Valores que nos define */}
      <section id="values" className="py-40 px-6 bg-[#0F172A] text-white">
        {/* ... existing values code ... */}
        <div className="max-w-7xl mx-auto">
          <div className="grid grid-cols-1 lg:grid-cols-4 gap-12">
            <div>
              <h2 className="text-4xl font-black tracking-tighter italic mb-6 text-white uppercase leading-tight">{valuesTitle}</h2>
              <div className="w-16 h-1.5 bg-blue-600 rounded-full" />
            </div>
            {landingValues.map((v: any, i: number) => (
              <div key={v.id || i} className="space-y-4">
                <div className="text-blue-400">
                   {/* @ts-ignore */}
                  {typeof v.icon === 'string' ? (iconMap[v.icon] || <Zap size={40} />) : v.icon}
                </div>
                <h4 className="text-xl font-black uppercase italic tracking-tight text-white">{v.title}</h4>
                <p className="text-white font-medium text-sm leading-relaxed opacity-80">{v.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 8. Testimonios de nuestros clientes */}
      <section id="testimonios" className="py-40 px-6 bg-white overflow-hidden">
        {/* ... existing testimonials code ... */}
        <div className="max-w-7xl mx-auto">
          <div className="text-center mb-24">
            <span className="text-[10px] font-black text-blue-600 uppercase tracking-[0.3em] block mb-4">Experiencias Reales</span>
            <h2 className="text-5xl md:text-7xl font-black text-[#0F172A] tracking-tighter italic uppercase">Voces de Éxito.</h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
             {[
               { name: "Andrés Larrosa", role: "CEO Marcas Top", text: "La capacidad de Estudio Coach para entender nuestra esencia y traducirla en contenido viral fue la clave de nuestro crecimiento este año.", rating: 5 },
               { name: "Lucía Fernández", role: "Director Inmobiliario", text: "El Cine Inmobiliario cambió la forma en que presentamos nuestras propiedades. Nunca habíamos tenido tantos leads calificados.", rating: 5 },
               { name: "Martín Gómez", role: "Founder Tech Startup", text: "Estrategia 360 y ejecución impecable. Son mucho más que una productora, son arquitectos de autoridad digital.", rating: 5 }
             ].map((t, i) => (
               <motion.div 
                key={i}
                whileHover={{ y: -5 }}
                className="p-10 bg-[#F8FAFC] rounded-[40px] border border-slate-100 shadow-sm"
               >
                 <div className="flex gap-1 text-amber-400 mb-6">
                    {[...Array(t.rating)].map((_, i) => <Star key={i} size={16} fill="currentColor" />)}
                 </div>
                 <p className="text-lg text-slate-600 font-medium italic leading-relaxed mb-8">"{t.text}"</p>
                 <div>
                    <h4 className="text-md font-black text-[#0F172A] uppercase italic leading-none">{t.name}</h4>
                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-2">{t.role}</p>
                 </div>
               </motion.div>
             ))}
          </div>

          <div className="mt-32 pt-20 border-t border-slate-100">
            <p className="text-center text-[10px] font-black text-slate-400 uppercase tracking-[0.4em] mb-16 italic">{brandsTitle}</p>
            <div className="flex flex-wrap justify-center gap-12 md:gap-20 items-center">
               {landingBrands.map((brand: any, i: number) => (
                 <a key={brand.id || i} href={brand.instagram || '#'} target="_blank" rel="noopener noreferrer" className="opacity-40 hover:opacity-100 transition-opacity flex flex-col items-center gap-4 grayscale hover:grayscale-0">
                    <div className="w-16 h-16 bg-white rounded-full flex items-center justify-center overflow-hidden border border-slate-200">
                       {brand.avatar ? <img src={brand.avatar} className="w-full h-full object-cover" alt={brand.name} /> : <div className="text-slate-300 font-black italic">{brand.name?.charAt(0)}</div>}
                    </div>
                </a>
               ))}
            </div>
          </div>
        </div>
      </section>

      {/* 9. Contacto */}
      <section id="contact" className="py-40 px-6 bg-[#F8FAFC] relative">
        <div className="max-w-7xl mx-auto">
          {/* ... existing contact code ... */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-24">
            <div>
              <span className="text-[10px] font-black text-blue-600 uppercase tracking-[0.3em] block mb-4">¿Hablamos?</span>
              <h2 className="text-5xl md:text-7xl font-black text-[#0F172A] tracking-tighter italic mb-10 uppercase">
                {config.contact?.title || '¿TE GUSTARÍA CONTRATAR NUESTROS SERVICIOS?'}
          </h2>
          <p className="text-lg text-slate-500 font-medium leading-relaxed italic mb-8 -mt-6">
            {config.contact?.subtitle || 'Lleva tu propiedad o marca personal al estándar cinematográfico que merece.'}
          </p>
              <div className="space-y-6">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 bg-slate-100 rounded-2xl flex items-center justify-center text-[#0F172A]">
                    <MessageSquare size={20} />
                  </div>
                  <div>
                    <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest leading-none mb-1">Escríbenos</p>
                    <p className="text-lg font-bold text-[#0F172A]">hola@estudiocoach.com</p>
                  </div>
                </div>
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 bg-slate-100 rounded-2xl flex items-center justify-center text-[#0F172A]">
                    <Smartphone size={20} />
                  </div>
                  <div>
                    <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest leading-none mb-1">WhatsApp</p>
                    <p className="text-lg font-bold text-[#0F172A]">+54 9 11 1234-5678</p>
                  </div>
                </div>
              </div>
            </div>

            <div className="bg-[#F8FAFC] p-10 md:p-16 rounded-[48px] border border-slate-200">
               {submitStatus === 'success' ? (
                 <motion.div 
                   initial={{ opacity: 0, scale: 0.9 }}
                   animate={{ opacity: 1, scale: 1 }}
                   className="h-full flex flex-col items-center justify-center text-center py-10"
                 >
                   <div className="w-20 h-20 bg-green-100 text-green-600 rounded-full flex items-center justify-center mb-6">
                     <CheckCircle size={40} />
                   </div>
                   <h3 className="text-3xl font-black text-[#0F172A] italic uppercase tracking-tighter mb-4">¡Mensaje Enviado!</h3>
                   <p className="text-slate-500 font-medium max-w-xs mb-8">Gracias por contactarnos. Nuestro equipo se pondrá en contacto contigo muy pronto.</p>
                   <button 
                     onClick={() => setSubmitStatus('idle')}
                     className="text-blue-600 font-black uppercase tracking-widest text-xs hover:underline"
                   >
                     Enviar otro mensaje
                   </button>
                 </motion.div>
               ) : (
                 <form className="space-y-6" onSubmit={handleFormSubmit}>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <div className="space-y-2">
                         <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-4">Nombre Completo</label>
                         <input 
                           type="text" 
                           placeholder="John Doe" 
                           value={formData.name}
                           onChange={e => setFormData({...formData, name: e.target.value})}
                           className="w-full bg-white border border-slate-200 rounded-2xl p-4 focus:ring-2 focus:ring-blue-600 outline-none font-medium" 
                           required 
                         />
                      </div>
                      <div className="space-y-2">
                         <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-4">Empresa / Marca</label>
                         <input 
                           type="text" 
                           placeholder="Mi Marca SRL" 
                           value={formData.brand}
                           onChange={e => setFormData({...formData, brand: e.target.value})}
                           className="w-full bg-white border border-slate-200 rounded-2xl p-4 focus:ring-2 focus:ring-blue-600 outline-none font-medium" 
                         />
                      </div>
                    </div>
                    <div className="space-y-2">
                         <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-4">Correo Electrónico</label>
                         <input 
                           type="email" 
                           placeholder="hola@example.com" 
                           value={formData.email}
                           onChange={e => setFormData({...formData, email: e.target.value})}
                           className="w-full bg-white border border-slate-200 rounded-2xl p-4 focus:ring-2 focus:ring-blue-600 outline-none font-medium" 
                           required 
                         />
                    </div>
                    <div className="space-y-2">
                         <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-4">¿En qué podemos ayudarte?</label>
                         <textarea 
                           rows={4} 
                           placeholder="Cuéntanos sobre tu proyecto..." 
                           value={formData.message}
                           onChange={e => setFormData({...formData, message: e.target.value})}
                           className="w-full bg-white border border-slate-200 rounded-2xl p-4 focus:ring-2 focus:ring-blue-600 outline-none font-medium resize-none" 
                           required 
                         />
                    </div>

                    {submitStatus === 'error' && (
                      <p className="text-xs font-bold text-rose-500 uppercase tracking-widest text-center italic">Hubo un error al enviar el mensaje. Reintenta por favor.</p>
                    )}

                    <button 
                      type="submit" 
                      disabled={isSubmitting}
                      className={`w-full ${isSubmitting ? 'bg-slate-400 animate-pulse' : 'bg-blue-600 hover:bg-[#0F172A]'} text-white py-5 rounded-2xl text-md font-black uppercase tracking-widest transition-all shadow-xl shadow-blue-200`}
                    >
                      {isSubmitting ? 'Enviando...' : 'Enviar Mensaje'}
                    </button>
                 </form>
               )}
            </div>
          </div>
        </div>
      </section>

      {/* Footer / Logo Final */}
      <footer className="pt-32 pb-20 px-6 bg-white border-t border-slate-100">
         <div className="max-w-7xl mx-auto">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-16 mb-20">
               <div className="col-span-1 md:col-span-2 space-y-8">
                  <div className="flex items-center gap-4">
                     <Logo className="w-16 h-16" />
                     <h2 className="text-2xl font-black text-[#0F172A] tracking-tighter uppercase italic">Estudio Coach</h2>
                  </div>
                  <p className="text-slate-500 font-medium leading-relaxed max-w-sm">
                     Transformamos propiedades en experiencias cinematográficas. Estrategia digital y producción de alto impacto para el sector inmobiliario de lujo.
                  </p>
                  <div className="flex items-center gap-6">
                    <a href={config.social?.tiktok || "#"} target="_blank" rel="noopener noreferrer" className="w-10 h-10 bg-slate-50 border border-slate-100 rounded-xl flex items-center justify-center text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition-all">
                       <Music2 size={20} />
                    </a>
                  </div>
               </div>

               <div>
                  <h4 className="text-xs font-black text-[#0F172A] uppercase tracking-widest mb-8 italic">Explorar</h4>
                  <ul className="space-y-4">
                     {sections.filter(s => s.id !== 'hero' && s.id !== 'callout').map(s => (
                        <li key={s.id}>
                           <button 
                             onClick={() => scrollTo(s.id)}
                             className="text-sm font-bold text-slate-400 hover:text-blue-600 transition-colors uppercase italic"
                           >
                              {s.label}
                           </button>
                        </li>
                     ))}
                  </ul>
               </div>

               <div>
                  <h4 className="text-xs font-black text-[#0F172A] uppercase tracking-widest mb-8 italic">Contacto</h4>
                  <ul className="space-y-4 text-sm font-bold text-slate-500 uppercase italic">
                     <li>{config?.contact?.address || LANDING_DEFAULT_CONFIG.contact.address}</li>
                     <li>{config?.contact?.email || LANDING_DEFAULT_CONFIG.contact.email}</li>
                     <li>{config?.contact?.phone || LANDING_DEFAULT_CONFIG.contact.phone}</li>
                  </ul>
               </div>
            </div>

            <div className="pt-10 border-t border-slate-100">
               <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-8">
                  <div className="max-w-2xl">
                     <p className="text-[10px] font-medium text-slate-400 leading-relaxed uppercase tracking-tighter">
                        {config?.legal?.disclaimer || LANDING_DEFAULT_CONFIG.legal.disclaimer}
                     </p>
                  </div>
                  <p className="text-[10px] font-black text-slate-300 uppercase tracking-[0.3em] flex-shrink-0">
                     {config?.legal?.companyInfo || LANDING_DEFAULT_CONFIG.legal.companyInfo}
                  </p>
               </div>
            </div>
         </div>
      </footer>
      
      <AnimatePresence>
        {selectedShowcase && (
          <PropertyShowcase 
            property={selectedShowcase} 
            onClose={() => setSelectedShowcase(null)} 
          />
        )}
      </AnimatePresence>
    </div>
  );
};

export default AgencyLanding;
