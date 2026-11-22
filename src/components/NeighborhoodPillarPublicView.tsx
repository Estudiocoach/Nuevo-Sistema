import React, { useEffect } from 'react';
import { MapPin, ArrowRight, Home, ChevronRight } from 'lucide-react';
import { NeighborhoodPillarPage, PropertyLandingPage } from '../types';
import { applyNeighborhoodPillarSeoToDocument } from '../lib/seoUtils';
import Logo from './ui/Logo';

interface NeighborhoodPillarPublicViewProps {
  pillar: NeighborhoodPillarPage;
  properties: PropertyLandingPage[];
}

export default function NeighborhoodPillarPublicView({
  pillar,
  properties,
}: NeighborhoodPillarPublicViewProps) {
  useEffect(() => {
    applyNeighborhoodPillarSeoToDocument(pillar);
  }, [pillar]);

  return (
    <div className="min-h-screen bg-[#050505] text-white font-sans">
      {/* Hero */}
      <section className="relative min-h-[60vh] flex items-center justify-center overflow-hidden px-6 py-24">
        <div className="absolute inset-0 z-0">
          <div className="absolute inset-0 bg-gradient-to-b from-black/75 via-black/60 to-[#050505] z-10" />
          {pillar.coverImage && (
            <img
              src={pillar.coverImage}
              alt={pillar.coverImageAlt || `Propiedades en ${pillar.neighborhood}`}
              className="w-full h-full object-cover opacity-50"
            />
          )}
        </div>

        <div className="relative z-20 max-w-5xl mx-auto text-center space-y-6">
          <nav
            aria-label="Breadcrumb"
            className="flex items-center justify-center flex-wrap gap-2 text-[11px] font-bold uppercase tracking-widest text-white/60"
          >
            <a href="/" className="hover:text-white transition-colors">
              Inicio
            </a>
            <ChevronRight size={12} />
            <span>Casas en Venta</span>
            {pillar.city && (
              <>
                <ChevronRight size={12} />
                <span>{pillar.city}</span>
              </>
            )}
            <ChevronRight size={12} />
            <span className="text-blue-400">{pillar.neighborhood}</span>
          </nav>

          <h1 className="text-4xl md:text-7xl font-black uppercase italic tracking-tighter leading-none">
            {pillar.title || `Casas en Venta en ${pillar.neighborhood}`}
          </h1>

          {pillar.city && (
            <div className="flex items-center justify-center gap-2 text-xs font-black uppercase tracking-widest text-blue-400">
              <MapPin size={14} />
              {pillar.neighborhood}, {pillar.city}
            </div>
          )}
        </div>
      </section>

      {/* Guia de Barrio */}
      {pillar.guideText && (
        <section className="py-16 px-6 border-y border-white/10 bg-black">
          <div className="max-w-4xl mx-auto space-y-6">
            <span className="text-[10px] font-black uppercase tracking-[0.4em] text-blue-500 block">
              Guía del Barrio
            </span>
            <p className="text-base md:text-lg text-white/80 leading-relaxed whitespace-pre-line font-medium">
              {pillar.guideText}
            </p>
          </div>
        </section>
      )}

      {/* Listado Dinamico de Propiedades Disponibles */}
      <section className="py-20 px-6 max-w-6xl mx-auto space-y-12">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <span className="text-[10px] font-black uppercase tracking-[0.4em] text-blue-500 block mb-2">
              Inventario Disponible
            </span>
            <h2 className="text-3xl md:text-5xl font-black uppercase italic tracking-tighter">
              Propiedades en {pillar.neighborhood}
            </h2>
          </div>
          <span className="text-xs font-black uppercase tracking-widest text-white/50">
            {properties.length} disponible(s)
          </span>
        </div>

        {properties.length === 0 ? (
          <div className="p-16 rounded-[36px] border border-white/10 bg-white/5 text-center space-y-3">
            <Home size={28} className="mx-auto text-white/30" />
            <p className="text-sm font-bold text-white/70">
              Actualmente no hay propiedades activas cargadas en {pillar.neighborhood}.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            {properties.map((prop) => (
              <a
                key={prop.id}
                href={`/propiedades/${prop.slug}`}
                className="group bg-white/5 border border-white/10 rounded-[32px] overflow-hidden hover:border-blue-500/60 transition-all block"
              >
                <div className="aspect-[4/3] bg-black overflow-hidden relative">
                  {prop.thumbnail ? (
                    <img
                      src={prop.thumbnail}
                      alt={prop.seo?.thumbnailAlt || `${prop.name} en ${pillar.neighborhood}`}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-white/20">
                      <Home size={32} />
                    </div>
                  )}
                  {prop.seo?.price && (
                    <span className="absolute bottom-4 left-4 bg-black/75 backdrop-blur-md px-3.5 py-1.5 rounded-xl text-xs font-black text-white">
                      {prop.seo.currency || 'USD'} {prop.seo.price}
                    </span>
                  )}
                </div>
                <div className="p-6 space-y-3">
                  <h3 className="text-xl font-black uppercase italic tracking-tight group-hover:text-blue-400 transition-colors">
                    {prop.seo?.h1Title || prop.name}
                  </h3>
                  <p className="text-xs text-white/60 font-semibold">
                    {[prop.specs?.area, prop.specs?.rooms, prop.specs?.bathrooms]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                  <div className="pt-3 flex items-center gap-2 text-[11px] font-black uppercase tracking-widest text-blue-400">
                    Ver Propiedad <ArrowRight size={14} />
                  </div>
                </div>
              </a>
            ))}
          </div>
        )}
      </section>

      <footer className="py-16 px-6 bg-black border-t border-white/10 text-center">
        <Logo className="w-12 h-12 mx-auto mb-4 opacity-30" />
        <p className="text-[10px] font-black text-white/30 uppercase tracking-[0.4em]">
          Estudio Coach · Real Estate SEO
        </p>
      </footer>
    </div>
  );
}
