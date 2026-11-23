export const AGENT_LANDING_DEFAULT_CONFIG = {
  hero: {
    title: "TU PROPIEDAD, PRESENTADA COMO UNA PELÍCULA.",
    subtitle: "Elevamos el estándar de comercialización inmobiliaria. No solo mostramos tu casa, contamos su historia para atraer al comprador ideal.",
    buttonText: "Dejar mis datos"
  },
  featuredLinks: [
    { id: '1', title: 'Ver Propiedades', subtitle: 'Explora nuestro catálogo', imageUrl: '', linkUrl: '' },
    { id: '2', title: 'Tasación Online', subtitle: 'Conoce el valor de tu casa', imageUrl: '', linkUrl: '' },
    { id: '3', title: 'Mi WhatsApp', subtitle: 'Atención inmediata', imageUrl: '', linkUrl: '' }
  ],
  propertyCatalog: {
    title: 'Cine Inmobiliario.',
    properties: [
      { 
        id: '1', 
        name: 'Residencia Los Olivos', 
        location: 'Nordelta, Buenos Aires', 
        description: 'Una pieza arquitectónica donde la luz es la protagonista. Rodeada de naturaleza, esta residencia combina materiales nobles con un diseño minimalista de vanguardia.', 
        mainVideoUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', 
        horizontalVideoUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', 
        thumbnail: 'https://images.unsplash.com/photo-1613490493576-7fde63acd811?auto=format&fit=crop&q=80&w=2071', 
        photos: [
          'https://images.unsplash.com/photo-1613490493576-7fde63acd811?auto=format&fit=crop&q=80&w=2071',
          'https://images.unsplash.com/photo-1613977257363-707ba9343219?auto=format&fit=crop&q=80&w=2070',
          'https://images.unsplash.com/photo-1613977257592-4871e5fcd7c4?auto=format&fit=crop&q=80&w=2070'
        ], 
        reels: [], 
        specs: { area: '450m²', rooms: '5 Amb', bathrooms: '4 Baños', extra: 'Piscina Infinity' },
        directorComment: 'Lo que más me impactó al filmar esta propiedad fue cómo la luz del atardecer atraviesa el living principal, creando un juego de sombras único.', 
        producerTestimony: 'Una de nuestras mejores producciones del año. El nivel de detalle en los acabados hizo que cada plano pareciera de revista.', 
        producerName: 'Andrés Larrosa', 
        year: new Date().getFullYear().toString()
      }
    ],
    portalLink: ''
  },
  ctaBar: {
    title: '¿Buscas vender tu propiedad con el mejor equipo?',
    buttonText: 'Explorar Portal RE/MAX',
    linkUrl: ''
  },
  agentProfile: {
    title: 'Conoce más de mi',
    photoUrl: '',
    bio: '',
    socialLinks: [
      { platform: 'instagram', url: '' },
      { platform: 'whatsapp', url: '' }
    ]
  },
  promotionalVideo: {
    title: 'Muestra de calidad y servicio',
    videoId: '',
    description: ''
  },
  footer: {
    leadsButtonText: 'Deja tu contacto',
    bottomText: '© 2024 Estudio Coach. Todas las producciones y diseños son propiedad intelectual del equipo. Potenciado por RE/MAX.'
  }
};
