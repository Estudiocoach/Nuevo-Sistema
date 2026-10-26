import { ShowcaseProperty } from '../components/PropertyShowcase';

export const SHOWCASE_PROPERTIES: ShowcaseProperty[] = [
  {
    id: 'prop1',
    name: 'Residencia Los Olivos',
    location: 'Pilar, Buenos Aires',
    description: 'Una pieza arquitectónica donde la luz es la protagonista. Rodeada de naturaleza, esta residencia combina materiales nobles con un diseño minimalista de vanguardia.',
    mainVideoUrl: 'https://www.youtube.com/embed/dQw4w9WgXcQ',
    horizontalVideoUrl: 'https://www.youtube.com/embed/dQw4w9WgXcQ',
    thumbnail: 'https://images.unsplash.com/photo-1613490493576-7fde63acd811?auto=format&fit=crop&q=80&w=2071',
    photos: [
      'https://images.unsplash.com/photo-1512917774080-9991f1c4c750?auto=format&fit=crop&q=80&w=2070',
      'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&q=80&w=2070',
      'https://images.unsplash.com/photo-1600607687940-47fa08229a9c?auto=format&fit=crop&q=80&w=2070',
      'https://images.unsplash.com/photo-1600566753190-17f0bcd2a6c4?auto=format&fit=crop&q=80&w=2070',
      'https://images.unsplash.com/photo-1600585154526-990dced4db0d?auto=format&fit=crop&q=80&w=2070',
      'https://images.unsplash.com/photo-1600566752734-2a0cd4219747?auto=format&fit=crop&q=80&w=2070',
      'https://images.unsplash.com/photo-1600047509807-ba8f99d2cdde?auto=format&fit=crop&q=80&w=1984',
      'https://images.unsplash.com/photo-1600121848594-d8644e57abab?auto=format&fit=crop&q=80&w=2070',
      'https://images.unsplash.com/photo-1600574119685-212a1045bb60?auto=format&fit=crop&q=80&w=2070',
      'https://images.unsplash.com/photo-1512918728675-ed5a9ecdebfd?auto=format&fit=crop&q=80&w=2070'
    ],
    reels: ['reel1', 'reel2', 'reel3'],
    specs: { area: '450m²', rooms: '5 Amb', bathrooms: '4 Baños', extra: 'Piscina Infinity' },
    directorComment: 'Buscamos capturar la calma absoluta. Cada toma fue planeada para seguir el recorrido natural del sol sobre los ventanales.',
    producerTestimony: 'Fue un desafío técnico iluminar correctamente los espacios tan amplios, pero el resultado cinematográfico es inigualable.',
    producerName: 'Federico Rossi',
    year: '2024'
  },
  {
    id: 'prop2',
    name: 'Penthouse Alvear',
    location: 'Recoleta, CABA',
    description: 'El epítome del lujo urbano. Ubicado en el corazón de Recoleta, este penthouse ofrece las vistas más exclusivas de la ciudad con un interiorismo de clase mundial.',
    mainVideoUrl: 'https://www.youtube.com/embed/dQw4w9WgXcQ',
    horizontalVideoUrl: 'https://www.youtube.com/embed/dQw4w9WgXcQ',
    thumbnail: 'https://images.unsplash.com/photo-1512918728675-ed5a9ecdebfd?auto=format&fit=crop&q=80&w=2070',
    photos: [
      'https://images.unsplash.com/photo-1600566752355-35792bedcfea?auto=format&fit=crop&q=80&w=2070',
      'https://images.unsplash.com/photo-1600574119685-212a1045bb60?auto=format&fit=crop&q=80&w=2070',
      'https://images.unsplash.com/photo-1600210492493-09449159ad5e?auto=format&fit=crop&q=80&w=2070',
      'https://images.unsplash.com/photo-1600607687644-c7171b42498f?auto=format&fit=crop&q=80&w=2070'
    ],
    reels: ['reel1', 'reel2', 'reel3'],
    specs: { area: '320m²', rooms: '4 Amb', bathrooms: '3 Baños', extra: 'Terraza Privada' },
    directorComment: 'La ciudad desde arriba exigía un ritmo más dinámico. Usamos drones FPV para lograr una sensación de vuelo constante.',
    producerTestimony: 'Trabajar en alturas con equipos pesados requiere precisión. Logramos planos que parecen salidos de una película de Hollywood.',
    producerName: 'Santiago Méndez',
    year: '2024'
  },
  {
    id: 'prop3',
    name: 'Mansión Nordelta',
    location: 'Tigre, Buenos Aires',
    description: 'Imponente propiedad al agua con un diseño náutico contemporáneo. Un refugio de lujo con salida directa al canal y espacios integrados para el disfrute.',
    mainVideoUrl: 'https://www.youtube.com/embed/dQw4w9WgXcQ',
    horizontalVideoUrl: 'https://www.youtube.com/embed/dQw4w9WgXcQ',
    thumbnail: 'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&q=80&w=2075',
    photos: [
      'https://images.unsplash.com/photo-1600585154526-990dced4db0d?auto=format&fit=crop&q=80&w=2070',
      'https://images.unsplash.com/photo-1600566752734-2a0cd4219747?auto=format&fit=crop&q=80&w=2070',
      'https://images.unsplash.com/photo-1600047509807-ba8f99d2cdde?auto=format&fit=crop&q=80&w=1984',
      'https://images.unsplash.com/photo-1600121848594-d8644e57abab?auto=format&fit=crop&q=80&w=2070'
    ],
    reels: ['reel1', 'reel2', 'reel3'],
    specs: { area: '680m²', rooms: '7 Amb', bathrooms: '6 Baños', extra: 'Muelle Privado' },
    directorComment: 'El agua es un espejo. Jugamos con los reflejos del atardecer para crear una atmósfera romántica y sofisticada.',
    producerTestimony: 'La amplitud de la propiedad nos permitió usar cámaras de gran formato para capturar cada detalle del interiorismo.',
    producerName: 'Matias G. Coach',
    year: '2023'
  },
  {
    id: 'prop4',
    name: 'Loft Palermo Soho',
    location: 'Palermo, CABA',
    description: 'Estilo industrial con terminaciones de alta gama. Un espacio diáfano diseñado para mentes creativas en el barrio más vibrante de la ciudad.',
    mainVideoUrl: 'https://www.youtube.com/embed/dQw4w9WgXcQ',
    horizontalVideoUrl: 'https://www.youtube.com/embed/dQw4w9WgXcQ',
    thumbnail: 'https://images.unsplash.com/photo-1558211583-d26f610c1eb1?auto=format&fit=crop&q=80&w=2106',
    photos: [
      'https://images.unsplash.com/photo-1536376074432-bf12177d4f4f?auto=format&fit=crop&q=80&w=2070',
      'https://images.unsplash.com/photo-1493809842364-78817add7ffb?auto=format&fit=crop&q=80&w=2070',
      'https://images.unsplash.com/photo-1484154218962-a197022b5858?auto=format&fit=crop&q=80&w=2074',
      'https://images.unsplash.com/photo-1502005229762-cf1b2da7c5d6?auto=format&fit=crop&q=80&w=2069'
    ],
    reels: ['reel1', 'reel2', 'reel3'],
    specs: { area: '120m²', rooms: '2 Amb', bathrooms: '2 Baños', extra: 'Doble Altura' },
    directorComment: 'Lo urbano tiene su propia poesía. Los contrastes de texturas entre el ladrillo y el acero fueron nuestro foco visual.',
    producerTestimony: 'Un rodaje ágil para una propiedad ágil. La luz natural de los ventanales industriales hizo la mitad del trabajo.',
    producerName: 'Julian V.',
    year: '2024'
  },
  {
    id: 'prop5',
    name: 'Chateau San Isidro',
    location: 'San Isidro, Buenos Aires',
    description: 'Una joya del patrimonio arquitectónico restaurada a la perfección. Elegancia clásica francesa con todas las comodidades de la vida moderna.',
    mainVideoUrl: 'https://www.youtube.com/embed/dQw4w9WgXcQ',
    horizontalVideoUrl: 'https://www.youtube.com/embed/dQw4w9WgXcQ',
    thumbnail: 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&q=80&w=2070',
    photos: [
      'https://images.unsplash.com/photo-1600574119685-212a1045bb60?auto=format&fit=crop&q=80&w=2070',
      'https://images.unsplash.com/photo-1600607687940-47fa08229a9c?auto=format&fit=crop&q=80&w=2070',
      'https://images.unsplash.com/photo-1600566753190-17f0bcd2a6c4?auto=format&fit=crop&q=80&w=2070',
      'https://images.unsplash.com/photo-1600047509807-ba8f99d2cdde?auto=format&fit=crop&q=80&w=1984'
    ],
    reels: ['reel1', 'reel2', 'reel3'],
    specs: { area: '550m²', rooms: '6 Amb', bathrooms: '5 Baños', extra: 'Cava Privada' },
    directorComment: 'Cada rincón de esta casa cuenta una historia. El desafío fue equilibrar la majestuosidad con la calidez de un hogar.',
    producerTestimony: 'La simetría fue nuestra guía. Planos centrados y movimientos suaves para respetar la arquitectura de la casa.',
    producerName: 'Laura Fontana',
    year: '2023'
  },
  {
    id: 'prop6',
    name: 'Villa del Lago',
    location: 'Villa Carlos Paz, Córdoba',
    description: 'Arquitectura integrada a la montaña con vistas panorámicas al Lago San Roque. Un refugio de paz con un diseño que desafía la gravedad.',
    mainVideoUrl: 'https://www.youtube.com/embed/dQw4w9WgXcQ',
    horizontalVideoUrl: 'https://www.youtube.com/embed/dQw4w9WgXcQ',
    thumbnail: 'https://images.unsplash.com/photo-1512918728675-ed5a9ecdebfd?auto=format&fit=crop&q=80&w=2070',
    photos: [
      'https://images.unsplash.com/photo-1600585154526-990dced4db0d?auto=format&fit=crop&q=80&w=2070',
      'https://images.unsplash.com/photo-1600566752734-2a0cd4219747?auto=format&fit=crop&q=80&w=2070',
      'https://images.unsplash.com/photo-1600047509807-ba8f99d2cdde?auto=format&fit=crop&q=80&w=1984',
      'https://images.unsplash.com/photo-1600121848594-d8644e57abab?auto=format&fit=crop&q=80&w=2070'
    ],
    reels: ['reel1', 'reel2', 'reel3'],
    specs: { area: '400m²', rooms: '4 Amb', bathrooms: '4 Baños', extra: 'Borde Infinito' },
    directorComment: 'La naturaleza cordobesa es el marco perfecto. Usamos luz de hora dorada para resaltar la textura de la piedra.',
    producerTestimony: 'El terreno inclinado fue un reto para estabilizar los drones, pero logramos tomas de seguimiento únicas.',
    producerName: 'Facundo Ruiz',
    year: '2024'
  }
];
