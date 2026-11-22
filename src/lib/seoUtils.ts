import { AgentLandingPage, NeighborhoodPillarPage, ShowcaseProperty } from '../types';

const DEFAULT_TITLE = 'Estudio Coach - Sistema de Gestión';
const DEFAULT_DESCRIPTION =
  'Sistema de gestión para agencia de marketing inmobiliario, conectando Google Drive con una interfaz web escalable.';

export const sanitizeSeoSlug = (raw: string): string => {
  return (raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');
};

export const countWords = (text?: string): number => {
  const clean = (text || '').trim();
  if (!clean) return 0;
  return clean.split(/\s+/).filter(Boolean).length;
};

export const parseLocationParts = (location?: string): { neighborhood: string; city: string } => {
  const parts = (location || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (parts.length >= 2) {
    return { neighborhood: parts[0], city: parts.slice(1).join(', ') };
  }
  return { neighborhood: parts[0] || '', city: '' };
};

export const buildPropertyH1Formula = (property: Partial<ShowcaseProperty>): string => {
  const propType = (property.seo?.propertyType || 'Casa').trim();
  const op = (property.seo?.operationType || 'Venta').toLowerCase();
  const parsed = parseLocationParts(property.location);
  const neighborhood = (property.seo?.neighborhood || parsed.neighborhood || '').trim();
  const diff = (property.seo?.keyDifferential || '').trim();

  if (neighborhood && diff) {
    return `${propType} en ${op} en ${neighborhood} con ${diff}`;
  }
  if (neighborhood) {
    return `${propType} en ${op} en ${neighborhood}${property.name ? ` · ${property.name}` : ''}`;
  }
  return property.name?.trim() || `${propType} en ${op}`;
};

export const buildPropertySeoSlug = (property: Partial<ShowcaseProperty>): string => {
  const propType = property.seo?.propertyType || 'casa';
  const op = (property.seo?.operationType || 'venta').toLowerCase();
  const parsed = parseLocationParts(property.location);
  const neighborhood = property.seo?.neighborhood || parsed.neighborhood || '';
  const city = property.seo?.city || parsed.city || '';
  const diff = property.seo?.keyDifferential || property.specs?.rooms || property.name || '';

  const composed = [propType, op, diff, neighborhood, city]
    .map((s) => (s || '').trim())
    .filter(Boolean)
    .join(' ');

  return sanitizeSeoSlug(composed) || sanitizeSeoSlug(property.name || '') || 'propiedad-exclusiva';
};

export const buildNeighborhoodPillarSlug = (neighborhood: string): string => {
  const clean = sanitizeSeoSlug(neighborhood);
  return clean ? `casas-en-venta-en-${clean}` : '';
};

export const generatePropertySeoDefaults = (
  property: Partial<ShowcaseProperty>,
  clientName?: string
) => {
  const name = (property.name || 'Propiedad Exclusiva').trim();
  const parsed = parseLocationParts(property.location);
  const neighborhood = (property.seo?.neighborhood || parsed.neighborhood || '').trim();
  const city = (property.seo?.city || parsed.city || '').trim();
  const locationLabel = [neighborhood, city].filter(Boolean).join(', ') || (property.location || '').trim();
  const op = property.seo?.operationType || 'Venta';
  const propType = property.seo?.propertyType || 'Casa';
  const priceStr = property.seo?.price
    ? ` | ${property.seo?.currency || 'USD'} ${property.seo.price}`
    : '';
  const area = property.specs?.area ? `${property.specs.area}` : '';
  const rooms = property.specs?.rooms ? `${property.specs.rooms}` : '';

  const h1Title = property.seo?.h1Title?.trim() || buildPropertyH1Formula(property);

  const rawTitle = h1Title
    ? `${h1Title}${city && !h1Title.toLowerCase().includes(city.toLowerCase()) ? `, ${city}` : ''}`
    : locationLabel
    ? `${name} en ${op} - ${locationLabel}`
    : `${name} en ${op}${clientName ? ` | ${clientName}` : ''}`;
  const metaTitle = rawTitle.slice(0, 60);

  const highlights = [propType, locationLabel, area, rooms].filter(Boolean).join(' · ');
  const descBase = (property.description || '').trim();
  const rawDescription = descBase
    ? `${highlights ? `${highlights}. ` : ''}${descBase}${priceStr}`
    : `Descubre ${h1Title}. ${highlights ? `${highlights}. ` : ''}Entorno, conectividad, video cinematográfico y ficha completa.${priceStr}`;
  const metaDescription = rawDescription.slice(0, 158);

  const slug = sanitizeSeoSlug(property.slug || '') || buildPropertySeoSlug(property);

  const keywordPool = [
    `${propType.toLowerCase()} en ${op.toLowerCase()}${neighborhood ? ` en ${neighborhood.toLowerCase()}` : ''}`,
    neighborhood && city ? `casas en venta en ${neighborhood.toLowerCase()} ${city.toLowerCase()}` : '',
    name.toLowerCase(),
    property.seo?.keyDifferential ? property.seo.keyDifferential.toLowerCase() : '',
    clientName ? clientName.toLowerCase() : '',
  ].filter(Boolean);

  return {
    slug,
    h1Title,
    neighborhood,
    city,
    metaTitle,
    metaDescription,
    keywords: Array.from(new Set(keywordPool)),
    ogImageUrl: property.seo?.ogImageUrl || property.thumbnail || '',
  };
};

const upsertMetaTag = (attr: 'name' | 'property', key: string, content: string) => {
  if (typeof document === 'undefined') return;
  let el = document.querySelector(`meta[${attr}="${key}"]`) as HTMLMetaElement | null;
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
};

const upsertCanonicalLink = (href: string) => {
  if (typeof document === 'undefined') return;
  let el = document.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
  if (!el) {
    el = document.createElement('link');
    el.setAttribute('rel', 'canonical');
    document.head.appendChild(el);
  }
  el.setAttribute('href', href);
};

const upsertJsonLd = (id: string, schemaObject: Record<string, unknown> | null) => {
  if (typeof document === 'undefined') return;
  const existing = document.getElementById(id);
  if (!schemaObject) {
    if (existing) existing.remove();
    return;
  }
  let script = existing as HTMLScriptElement | null;
  if (!script) {
    script = document.createElement('script');
    script.id = id;
    script.type = 'application/ld+json';
    document.head.appendChild(script);
  }
  script.textContent = JSON.stringify(schemaObject);
};

const extractFirstNumber = (raw?: string): number | undefined => {
  if (!raw) return undefined;
  const match = raw.replace(',', '.').match(/\d+(\.\d+)?/);
  return match ? Number(match[0]) : undefined;
};

export const applyPropertySeoToDocument = (
  property: ShowcaseProperty,
  options?: { clientName?: string; canonicalUrl?: string }
) => {
  if (typeof document === 'undefined') return;

  const fallback = generatePropertySeoDefaults(property, options?.clientName);
  const title = property.seo?.metaTitle?.trim() || fallback.metaTitle;
  const description = property.seo?.metaDescription?.trim() || fallback.metaDescription;
  const ogImage = property.seo?.ogImageUrl?.trim() || property.thumbnail || '';
  const keywords = (property.seo?.keywords || fallback.keywords).filter(Boolean).join(', ');
  const slug = sanitizeSeoSlug(property.slug || property.id || property.name || '');
  const canonicalUrl =
    options?.canonicalUrl ||
    property.seo?.canonicalUrl?.trim() ||
    (slug ? `${window.location.origin}/propiedades/${slug}` : window.location.href);
  const robots = property.seo?.indexingEnabled === false ? 'noindex, nofollow' : 'index, follow';

  document.title = title;
  upsertMetaTag('name', 'description', description);
  if (keywords) upsertMetaTag('name', 'keywords', keywords);
  upsertMetaTag('name', 'robots', robots);
  upsertCanonicalLink(canonicalUrl);

  upsertMetaTag('property', 'og:type', 'website');
  upsertMetaTag('property', 'og:title', title);
  upsertMetaTag('property', 'og:description', description);
  upsertMetaTag('property', 'og:url', canonicalUrl);
  if (ogImage) {
    upsertMetaTag('property', 'og:image', ogImage);
  }

  upsertMetaTag('name', 'twitter:card', ogImage ? 'summary_large_image' : 'summary');
  upsertMetaTag('name', 'twitter:title', title);
  upsertMetaTag('name', 'twitter:description', description);
  if (ogImage) {
    upsertMetaTag('name', 'twitter:image', ogImage);
  }

  const parsedLoc = parseLocationParts(property.location);
  const city = property.seo?.city || parsedLoc.city || '';
  const neighborhood = property.seo?.neighborhood || parsedLoc.neighborhood || '';
  const images = [ogImage, ...(property.photos || [])].filter(Boolean).slice(0, 8);
  const numericPrice = (property.seo?.price || '').replace(/[^\d.,]/g, '').replace(',', '.');
  const floorAreaVal = extractFirstNumber(property.specs?.area);
  const roomsVal = extractFirstNumber(property.specs?.rooms);
  const bathroomsVal = extractFirstNumber(property.specs?.bathrooms);
  const latNum = extractFirstNumber(property.seo?.latitude);
  const lngNum = extractFirstNumber(property.seo?.longitude);
  const isSold = property.seo?.commercialStatus === 'vendida';

  const residenceNode: Record<string, unknown> = {
    '@type': 'SingleFamilyResidence',
    '@id': `${canonicalUrl}#residence`,
    name: property.seo?.h1Title || property.name || title,
    description: property.seo?.hyperlocalEditorial || property.description || description,
    url: canonicalUrl,
    image: images.length > 0 ? images : undefined,
    numberOfRooms: roomsVal,
    numberOfBathroomsTotal: bathroomsVal,
    floorSize: floorAreaVal
      ? {
          '@type': 'QuantitativeValue',
          value: floorAreaVal,
          unitCode: 'MTK',
        }
      : undefined,
    address:
      city || neighborhood || property.location
        ? {
            '@type': 'PostalAddress',
            addressLocality: city || property.location,
            addressRegion: neighborhood || undefined,
          }
        : undefined,
    geo:
      latNum !== undefined && lngNum !== undefined
        ? {
            '@type': 'GeoCoordinates',
            latitude: latNum,
            longitude: lngNum,
          }
        : undefined,
    offers: {
      '@type': 'Offer',
      url: canonicalUrl,
      price: !isSold && numericPrice ? numericPrice : undefined,
      priceCurrency: property.seo?.currency || 'USD',
      availability: isSold ? 'https://schema.org/SoldOut' : 'https://schema.org/InStock',
    },
  };

  const breadcrumbItems: Array<Record<string, unknown>> = [
    { '@type': 'ListItem', position: 1, name: 'Inicio', item: window.location.origin },
    {
      '@type': 'ListItem',
      position: 2,
      name: `${property.seo?.propertyType || 'Casas'} en ${property.seo?.operationType || 'Venta'}`,
      item: `${window.location.origin}/propiedades/${slug}`,
    },
  ];
  let pos = 3;
  if (city) {
    breadcrumbItems.push({ '@type': 'ListItem', position: pos++, name: city });
  }
  if (neighborhood) {
    const pillarSlug = buildNeighborhoodPillarSlug(neighborhood);
    breadcrumbItems.push({
      '@type': 'ListItem',
      position: pos++,
      name: neighborhood,
      item: pillarSlug ? `${window.location.origin}/${pillarSlug}` : undefined,
    });
  }
  breadcrumbItems.push({
    '@type': 'ListItem',
    position: pos,
    name: property.seo?.h1Title || property.name || title,
    item: canonicalUrl,
  });

  const graph: Array<Record<string, unknown>> = [
    residenceNode,
    {
      '@type': 'BreadcrumbList',
      itemListElement: breadcrumbItems,
    },
  ];

  const validFaqs = (property.seo?.faqs || []).filter(
    (f) => f.question?.trim() && f.answer?.trim()
  );
  if (validFaqs.length > 0) {
    graph.push({
      '@type': 'FAQPage',
      mainEntity: validFaqs.map((f) => ({
        '@type': 'Question',
        name: f.question.trim(),
        acceptedAnswer: {
          '@type': 'Answer',
          text: f.answer.trim(),
        },
      })),
    });
  }

  upsertJsonLd('property-seo-jsonld', {
    '@context': 'https://schema.org',
    '@graph': graph,
  });
};

export const applyNeighborhoodPillarSeoToDocument = (pillar: NeighborhoodPillarPage) => {
  if (typeof document === 'undefined') return;
  const canonicalUrl = `${window.location.origin}/${pillar.slug}`;
  const title = pillar.metaTitle || `Casas en Venta en ${pillar.neighborhood}${pillar.city ? `, ${pillar.city}` : ''}`;
  const description = pillar.metaDescription || pillar.guideText.slice(0, 158);

  document.title = title;
  upsertMetaTag('name', 'description', description);
  if (pillar.keywords?.length) {
    upsertMetaTag('name', 'keywords', pillar.keywords.join(', '));
  }
  upsertMetaTag('name', 'robots', 'index, follow');
  upsertCanonicalLink(canonicalUrl);
  upsertMetaTag('property', 'og:type', 'website');
  upsertMetaTag('property', 'og:title', title);
  upsertMetaTag('property', 'og:description', description);
  upsertMetaTag('property', 'og:url', canonicalUrl);
  if (pillar.coverImage) upsertMetaTag('property', 'og:image', pillar.coverImage);

  upsertJsonLd('property-seo-jsonld', {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: pillar.title || title,
    description,
    url: canonicalUrl,
  });
};

export const applyAgentLandingSeoToDocument = (config: Partial<AgentLandingPage>) => {
  if (typeof document === 'undefined') return;
  const title = config.agentProfile?.title
    ? `${config.agentProfile.title} | Real Estate Exclusivo`
    : DEFAULT_TITLE;
  const description =
    config.agentProfile?.bio?.trim() ||
    config.hero?.subtitle?.trim() ||
    DEFAULT_DESCRIPTION;
  const image = config.agentProfile?.photoUrl || config.hero?.backgroundImageUrl || '';
  const url = config.slug
    ? `${window.location.origin}/landing/${config.slug}`
    : window.location.href;

  document.title = title;
  upsertMetaTag('name', 'description', description.slice(0, 160));
  upsertMetaTag('name', 'robots', 'index, follow');
  upsertCanonicalLink(url);
  upsertMetaTag('property', 'og:type', 'profile');
  upsertMetaTag('property', 'og:title', title);
  upsertMetaTag('property', 'og:description', description.slice(0, 160));
  upsertMetaTag('property', 'og:url', url);
  if (image) upsertMetaTag('property', 'og:image', image);
  upsertMetaTag('name', 'twitter:card', image ? 'summary_large_image' : 'summary');
  upsertMetaTag('name', 'twitter:title', title);
  upsertMetaTag('name', 'twitter:description', description.slice(0, 160));
  upsertJsonLd('property-seo-jsonld', null);
};

export const restoreDefaultDocumentSeo = () => {
  if (typeof document === 'undefined') return;
  document.title = DEFAULT_TITLE;
  upsertMetaTag('name', 'description', DEFAULT_DESCRIPTION);
  upsertMetaTag('property', 'og:title', 'Estudio Coach');
  upsertMetaTag('property', 'og:description', DEFAULT_DESCRIPTION);
  upsertJsonLd('property-seo-jsonld', null);
};
