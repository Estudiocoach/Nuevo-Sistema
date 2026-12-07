import React, { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Video,
  Plus,
  Search,
  Globe,
  Link as LinkIcon,
  Copy,
  Check,
  Eye,
  Save,
  Trash2,
  ChevronDown,
  ChevronUp,
  Sparkles,
  MessageSquare,
  ExternalLink,
  Loader2,
  Home,
  CheckCircle2,
  Upload,
  Layout,
  Tag,
  MapPin,
  HelpCircle,
  FileText,
  ListChecks,
  AlertTriangle,
  Compass,
  Image as ImageIcon,
} from 'lucide-react';
import {
  AgentLandingPage,
  Client,
  NeighborhoodPillarPage,
  Property,
  PropertyFaqItem,
  PropertyFormField,
  PropertyLandingPage,
  PropertyPointOfInterest,
  Quarter,
} from '../types';
import {
  deleteNeighborhoodPillar,
  deletePropertyLanding,
  fetchClientNeighborhoodPillars,
  fetchClientPropertyLandings,
  saveNeighborhoodPillar,
  savePropertyLanding,
} from '../lib/propertyLandingsService';
import {
  applyPropertySeoToDocument,
  buildNeighborhoodPillarSlug,
  buildPropertyH1Formula,
  buildPropertySeoSlug,
  countWords,
  generatePropertySeoDefaults,
  parseLocationParts,
  restoreDefaultDocumentSeo,
  sanitizeSeoSlug,
} from '../lib/seoUtils';
import { uploadOptimizedSeoWebp } from '../lib/storage';
import { db } from '../services/firebase';
import { collection, query, where } from 'firebase/firestore';
import { getDocsSmart, FS_TTL_OPERATIONAL } from '../services/firestoreCache';
import PropertyShowcase from './PropertyShowcase';
import { toast } from 'sonner';

interface PropertyLandingsModuleProps {
  clients: Client[];
  activeClientId?: string | null;
  properties: Property[];
  activeQuarter?: Quarter;
  onNavigateToAgentLanding?: () => void;
  onClientChange?: (clientId: string) => void;
}

type PropertyEditorTab = 'content' | 'seo' | 'form';
type ModuleSectionTab = 'landings' | 'pillars' | 'checklist';

export default function PropertyLandingsModule({
  clients,
  activeClientId,
  properties,
  activeQuarter = 'Q1',
  onNavigateToAgentLanding,
  onClientChange,
}: PropertyLandingsModuleProps) {
  const [selectedClientId, setSelectedClientId] = useState<string>(
    activeClientId && activeClientId !== 'all' ? activeClientId : clients[0]?.id || ''
  );

  useEffect(() => {
    if (activeClientId && activeClientId !== 'all' && activeClientId !== selectedClientId) {
      setSelectedClientId(activeClientId);
    } else if (
      (!selectedClientId || activeClientId === 'all') &&
      clients.length > 0 &&
      !clients.some((c) => c.id === selectedClientId)
    ) {
      setSelectedClientId(clients[0].id);
    }
  }, [activeClientId, clients, selectedClientId]);

  const selectedClient = useMemo(
    () => clients.find((c) => c.id === selectedClientId) || null,
    [clients, selectedClientId]
  );

  const clientPortfolioProperties = useMemo(
    () => properties.filter((p) => p.clientId === selectedClientId),
    [properties, selectedClientId]
  );

  const [sectionTab, setSectionTab] = useState<ModuleSectionTab>('landings');
  const [items, setItems] = useState<PropertyLandingPage[]>([]);
  const [pillars, setPillars] = useState<NeighborhoodPillarPage[]>([]);
  const [agentLanding, setAgentLanding] = useState<Partial<AgentLandingPage> | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [savingPillarId, setSavingPillarId] = useState<string | null>(null);
  const [deletingPillarId, setDeletingPillarId] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [expandedPillarId, setExpandedPillarId] = useState<string | null>(null);
  const [editorTabs, setEditorTabs] = useState<Record<string, PropertyEditorTab>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [uploadingThumbId, setUploadingThumbId] = useState<string | null>(null);
  const [uploadingPhotoKey, setUploadingPhotoKey] = useState<string | null>(null);
  const [uploadingPillarCoverId, setUploadingPillarCoverId] = useState<string | null>(null);
  const [webpMetaInfo, setWebpMetaInfo] = useState<Record<string, string>>({});
  const [seoFileBaseMap, setSeoFileBaseMap] = useState<Record<string, string>>({});
  const [previewProperty, setPreviewProperty] = useState<PropertyLandingPage | null>(null);

  useEffect(() => {
    if (!selectedClientId) return;
    let isMounted = true;
    setIsLoading(true);

    Promise.all([
      fetchClientPropertyLandings(selectedClientId, selectedClient?.name),
      fetchClientNeighborhoodPillars(selectedClientId),
      getDocsSmart<AgentLandingPage>(
        query(collection(db, 'landings'), where('clientId', '==', selectedClientId)),
        `landings_${selectedClientId}`,
        { ttlMs: FS_TTL_OPERATIONAL }
      ),
    ])
      .then(([loadedProps, loadedPillars, landingDocs]) => {
        if (!isMounted) return;
        setItems(loadedProps);
        setPillars(loadedPillars);
        setAgentLanding(landingDocs[0] || null);
        if (loadedProps.length > 0 && !loadedProps.some((p) => p.id === expandedId)) {
          setExpandedId(null);
        }
      })
      .catch((err) => {
        console.error('Error loading property landings:', err);
        if (isMounted) toast.error('No se pudieron cargar las landings de propiedades.');
      })
      .finally(() => {
        if (isMounted) setIsLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [selectedClientId, selectedClient?.name]);

  useEffect(() => {
    if (previewProperty) {
      applyPropertySeoToDocument(previewProperty, { clientName: selectedClient?.name });
    } else {
      restoreDefaultDocumentSeo();
    }
    return () => {
      restoreDefaultDocumentSeo();
    };
  }, [previewProperty, selectedClient?.name]);

  const featuredIds = useMemo(() => {
    if (Array.isArray(agentLanding?.featuredPropertyIds)) {
      return agentLanding!.featuredPropertyIds.slice(0, 3);
    }
    return (agentLanding?.propertyCatalog?.properties || []).slice(0, 3).map((p) => p.id);
  }, [agentLanding]);

  const filteredItems = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    if (!term) return items;
    return items.filter(
      (item) =>
        (item.name || '').toLowerCase().includes(term) ||
        (item.location || '').toLowerCase().includes(term) ||
        (item.seo?.neighborhood || '').toLowerCase().includes(term) ||
        (item.seo?.city || '').toLowerCase().includes(term) ||
        (item.slug || '').toLowerCase().includes(term) ||
        (item.seo?.metaTitle || '').toLowerCase().includes(term)
    );
  }, [items, searchTerm]);

  const updateItemLocal = (id: string, patch: Partial<PropertyLandingPage>) => {
    setItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...patch } : item))
    );
  };

  const updateItemSeo = (
    id: string,
    seoPatch: Partial<NonNullable<PropertyLandingPage['seo']>>
  ) => {
    setItems((prev) =>
      prev.map((item) =>
        item.id === id
          ? {
              ...item,
              seo: {
                metaTitle: item.seo?.metaTitle || '',
                metaDescription: item.seo?.metaDescription || '',
                ...item.seo,
                ...seoPatch,
              },
            }
          : item
      )
    );
  };

  const handleCreateNew = () => {
    if (!selectedClientId) {
      toast.error('Selecciona primero un cliente para asociar la landing de propiedad.');
      return;
    }
    const newId = `prop_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const now = new Date().toISOString();
    const baseName = 'Nueva Propiedad Exclusiva';
    const newItem: PropertyLandingPage = {
      id: newId,
      clientId: selectedClientId,
      slug: `casa-venta-propiedad-exclusiva-${Date.now().toString().slice(-4)}`,
      isPublished: true,
      name: baseName,
      location: '',
      description: '',
      mainVideoUrl: '',
      horizontalVideoUrl: '',
      thumbnail: '',
      photos: Array(10).fill(''),
      reels: Array(10).fill(''),
      specs: { area: '', rooms: '', bathrooms: '', extra: '' },
      directorComment: '',
      producerTestimony: '',
      producerName: 'ESTUDIO COACH TEAM',
      year: new Date().getFullYear().toString(),
      seo: {
        metaTitle: `${baseName} | ${selectedClient?.name || 'Real Estate'}`,
        metaDescription:
          'Descubre esta propiedad exclusiva con ficha técnica, entorno, conectividad y video cinematográfico.',
        h1Title: '',
        city: '',
        neighborhood: '',
        keyDifferential: '',
        keywords: [],
        ogImageUrl: '',
        canonicalUrl: '',
        indexingEnabled: true,
        propertyType: 'Casa',
        operationType: 'Venta',
        price: '',
        currency: 'USD',
        thumbnailAlt: '',
        photoAlts: Array(10).fill(''),
        hyperlocalEditorial: '',
        connectivitySummary: '',
        pointsOfInterest: [],
        latitude: '',
        longitude: '',
        mapEmbedQuery: '',
        faqs: [],
        commercialStatus: 'disponible',
        soldRedirectUrl: '',
      },
      createdAt: now,
      updatedAt: now,
    };

    setSectionTab('landings');
    setItems((prev) => [newItem, ...prev]);
    setExpandedId(newId);
    setEditorTabs((prev) => ({ ...prev, [newId]: 'content' }));
    toast.success('Nueva landing de propiedad creada. Completa los datos y guarda.');
  };

  const handleSaveItem = async (item: PropertyLandingPage) => {
    if (!item.name?.trim()) {
      toast.error('Ingresa un nombre comercial para la propiedad.');
      return;
    }
    if (!item.clientId) {
      toast.error('Asocia la propiedad a un cliente antes de guardar.');
      return;
    }

    setSavingId(item.id);
    try {
      const seoDefaults = generatePropertySeoDefaults(item, selectedClient?.name);
      const toSave: PropertyLandingPage = {
        ...item,
        slug: sanitizeSeoSlug(item.slug || '') || seoDefaults.slug,
        seo: {
          ...seoDefaults,
          ...(item.seo || {}),
          h1Title: item.seo?.h1Title?.trim() || seoDefaults.h1Title,
          metaTitle: item.seo?.metaTitle?.trim() || seoDefaults.metaTitle,
          metaDescription: item.seo?.metaDescription?.trim() || seoDefaults.metaDescription,
          ogImageUrl: item.seo?.ogImageUrl?.trim() || item.thumbnail || '',
          indexingEnabled: item.seo?.indexingEnabled ?? true,
        },
      };

      const { saved, slugConflict } = await savePropertyLanding(toSave);
      if (slugConflict) {
        toast.error(
          `El slug "/propiedades/${toSave.slug}" ya está en uso por otra propiedad. Elige otro slug.`
        );
        setSavingId(null);
        return;
      }

      if (saved.clientId === selectedClientId) {
        setItems((prev) => prev.map((p) => (p.id === saved.id ? saved : p)));
      } else {
        setItems((prev) => prev.filter((p) => p.id !== saved.id));
        toast.info('Propiedad reasignada al nuevo cliente seleccionado.');
      }

      toast.success('Landing de propiedad y arquitectura SEO guardadas.');
    } catch (err) {
      console.error('Error saving property landing:', err);
      toast.error('Error al guardar la landing de propiedad.');
    } finally {
      setSavingId(null);
    }
  };

  const handleDeleteItem = async (item: PropertyLandingPage) => {
    setDeletingId(item.id);
    try {
      await deletePropertyLanding(item.id, item.clientId);
      setItems((prev) => prev.filter((p) => p.id !== item.id));
      if (expandedId === item.id) setExpandedId(null);
      toast.success('Landing de propiedad eliminada.');
    } catch (err) {
      console.error('Error deleting property landing:', err);
      toast.error('No se pudo eliminar la landing de propiedad.');
    } finally {
      setDeletingId(null);
    }
  };

  const buildDefaultThumbBaseName = (property: PropertyLandingPage) => {
    const barrio = sanitizeSeoSlug(
      property.seo?.neighborhood || parseLocationParts(property.location).neighborhood || property.slug || property.name
    );
    const propType = sanitizeSeoSlug(property.seo?.propertyType || 'casa');
    return `${propType}-venta-${barrio || 'propiedad'}-fachada`;
  };

  const handleUploadThumbnail = async (file: File, property: PropertyLandingPage) => {
    setUploadingThumbId(property.id);
    try {
      const baseName = seoFileBaseMap[property.id]?.trim() || buildDefaultThumbBaseName(property);
      const { url, fileName, sizeKb } = await uploadOptimizedSeoWebp(
        file,
        `property_landings/${selectedClientId}/${property.id}`,
        baseName
      );
      updateItemLocal(property.id, { thumbnail: url });
      setWebpMetaInfo((prev) => ({
        ...prev,
        [`thumb_${property.id}`]: `${fileName} (${sizeKb} KB)`,
      }));
      toast.success(`Portada optimizada a ${fileName} (${sizeKb} KB)`);
    } catch (err) {
      console.error('Upload error:', err);
      toast.error('Error al optimizar y subir imagen WebP');
    } finally {
      setUploadingThumbId(null);
    }
  };

  const handleUploadGalleryPhoto = async (
    file: File,
    property: PropertyLandingPage,
    photoIndex: number
  ) => {
    const key = `${property.id}_${photoIndex}`;
    setUploadingPhotoKey(key);
    try {
      const barrio = sanitizeSeoSlug(
        property.seo?.neighborhood || parseLocationParts(property.location).neighborhood || property.slug || property.name
      );
      const propType = sanitizeSeoSlug(property.seo?.propertyType || 'casa');
      const baseName = `${propType}-venta-${barrio || 'propiedad'}-foto-${photoIndex + 1}`;
      const { url, fileName, sizeKb } = await uploadOptimizedSeoWebp(
        file,
        `property_landings/${selectedClientId}/${property.id}`,
        baseName
      );
      const nextPhotos = [...(property.photos || Array(10).fill(''))];
      while (nextPhotos.length < 10) nextPhotos.push('');
      nextPhotos[photoIndex] = url;
      updateItemLocal(property.id, { photos: nextPhotos });
      setWebpMetaInfo((prev) => ({
        ...prev,
        [key]: `${fileName} (${sizeKb} KB)`,
      }));
      toast.success(`Foto ${photoIndex + 1} convertida a ${fileName} (${sizeKb} KB)`);
    } catch (err) {
      console.error('Gallery WebP upload error:', err);
      toast.error('Error al convertir o subir foto WebP');
    } finally {
      setUploadingPhotoKey(null);
    }
  };

  // --- Neighborhood Pillar Handlers ---
  const handleCreatePillar = () => {
    if (!selectedClientId) {
      toast.error('Selecciona un cliente primero.');
      return;
    }
    const newId = `pillar_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const now = new Date().toISOString();
    const newPillar: NeighborhoodPillarPage = {
      id: newId,
      clientId: selectedClientId,
      slug: 'casas-en-venta-en-nuevo-barrio',
      neighborhood: '',
      city: '',
      title: 'Casas en Venta en Nuevo Barrio',
      guideText: '',
      coverImage: '',
      coverImageAlt: '',
      metaTitle: 'Casas en Venta en Nuevo Barrio | Guía y Propiedades',
      metaDescription:
        'Explora propiedades disponibles, entorno, colegios, accesos y calidad de vida en el barrio.',
      keywords: [],
      createdAt: now,
      updatedAt: now,
    };
    setPillars((prev) => [newPillar, ...prev]);
    setExpandedPillarId(newId);
    toast.success('Nueva Página Pilar de Barrio creada.');
  };

  const updatePillarLocal = (id: string, patch: Partial<NeighborhoodPillarPage>) => {
    setPillars((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  };

  const handleSavePillar = async (pillar: NeighborhoodPillarPage) => {
    if (!pillar.neighborhood?.trim()) {
      toast.error('Ingresa el nombre del barrio o country.');
      return;
    }
    setSavingPillarId(pillar.id);
    try {
      const slug = sanitizeSeoSlug(pillar.slug) || buildNeighborhoodPillarSlug(pillar.neighborhood);
      const toSave: NeighborhoodPillarPage = {
        ...pillar,
        slug,
        title: pillar.title?.trim() || `Casas en Venta en ${pillar.neighborhood}`,
        metaTitle:
          pillar.metaTitle?.trim() ||
          `Casas en Venta en ${pillar.neighborhood}${pillar.city ? `, ${pillar.city}` : ''}`,
        metaDescription:
          pillar.metaDescription?.trim() ||
          pillar.guideText.slice(0, 158) ||
          `Propiedades disponibles en ${pillar.neighborhood}.`,
      };
      const { saved, slugConflict } = await saveNeighborhoodPillar(toSave);
      if (slugConflict) {
        toast.error(`La URL /${slug} ya existe. Usa otro nombre de barrio o slug.`);
        setSavingPillarId(null);
        return;
      }
      setPillars((prev) => prev.map((p) => (p.id === saved.id ? saved : p)));
      toast.success('Página Pilar de Barrio guardada.');
    } catch (err) {
      console.error('Error saving neighborhood pillar:', err);
      toast.error('No se pudo guardar la página pilar.');
    } finally {
      setSavingPillarId(null);
    }
  };

  const handleDeletePillar = async (pillar: NeighborhoodPillarPage) => {
    setDeletingPillarId(pillar.id);
    try {
      await deleteNeighborhoodPillar(pillar.id, pillar.clientId);
      setPillars((prev) => prev.filter((p) => p.id !== pillar.id));
      if (expandedPillarId === pillar.id) setExpandedPillarId(null);
      toast.success('Página Pilar eliminada.');
    } catch (err) {
      console.error('Error deleting pillar:', err);
      toast.error('No se pudo eliminar la página pilar.');
    } finally {
      setDeletingPillarId(null);
    }
  };

  const handleUploadPillarCover = async (file: File, pillar: NeighborhoodPillarPage) => {
    setUploadingPillarCoverId(pillar.id);
    try {
      const base = sanitizeSeoSlug(pillar.neighborhood || pillar.slug || 'barrio');
      const { url, fileName, sizeKb } = await uploadOptimizedSeoWebp(
        file,
        `neighborhood_pillars/${selectedClientId}/${pillar.id}`,
        `casas-venta-${base}-portada`
      );
      updatePillarLocal(pillar.id, { coverImage: url });
      setWebpMetaInfo((prev) => ({
        ...prev,
        [`pillar_${pillar.id}`]: `${fileName} (${sizeKb} KB)`,
      }));
      toast.success(`Portada WebP optimizada (${sizeKb} KB)`);
    } catch (err) {
      console.error('Pillar upload error:', err);
      toast.error('Error al subir imagen WebP');
    } finally {
      setUploadingPillarCoverId(null);
    }
  };

  const getDirectSeoUrl = (item: PropertyLandingPage) => {
    const slug = sanitizeSeoSlug(item.slug || item.id);
    return `${window.location.origin}/propiedades/${slug}`;
  };

  const copyText = (text: string, id: string, message: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    toast.success(message);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const getTab = (id: string): PropertyEditorTab => editorTabs[id] || 'content';

  const getSeoScoreSummary = (item: PropertyLandingPage) => {
    const titleLen = (item.seo?.metaTitle || '').trim().length;
    const descLen = (item.seo?.metaDescription || '').trim().length;
    const hasCleanSlug = Boolean(sanitizeSeoSlug(item.slug || ''));
    const hasH1Formula = Boolean((item.seo?.h1Title || '').trim().length >= 15);
    const words = countWords(item.seo?.hyperlocalEditorial);
    const hasThumbAndAlt = Boolean(item.thumbnail && item.seo?.thumbnailAlt?.trim());
    const hasPoiOrMap =
      (item.seo?.pointsOfInterest || []).some((p) => p.label?.trim()) ||
      Boolean(item.seo?.mapEmbedQuery?.trim() || (item.seo?.latitude && item.seo?.longitude));
    const validFaqsCount = (item.seo?.faqs || []).filter(
      (f) => f.question?.trim() && f.answer?.trim()
    ).length;

    let score = 0;
    if (titleLen >= 25 && titleLen <= 65) score += 15;
    else if (titleLen > 0) score += 7;
    if (descLen >= 90 && descLen <= 165) score += 15;
    else if (descLen > 0) score += 7;
    if (hasCleanSlug) score += 10;
    if (hasH1Formula) score += 15;
    if (words >= 350) score += 15;
    else if (words >= 150) score += 8;
    if (hasThumbAndAlt) score += 10;
    if (hasPoiOrMap) score += 10;
    if (validFaqsCount >= 3) score += 10;
    else if (validFaqsCount >= 1) score += 5;

    return Math.min(100, score);
  };

  const sitemapUrl = `${window.location.origin}/sitemap.xml`;

  const countActiveInNeighborhood = (barrio: string) => {
    const clean = sanitizeSeoSlug(barrio);
    if (!clean) return 0;
    return items.filter((p) => {
      if (p.seo?.commercialStatus === 'vendida') return false;
      const pBarrio = sanitizeSeoSlug(p.seo?.neighborhood || '');
      const pLoc = sanitizeSeoSlug(p.location || '');
      return pBarrio === clean || pLoc.includes(clean);
    }).length;
  };

  return (
    <div className="space-y-8 pb-20">
      {/* Header */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-6">
        <div>
          <div className="flex items-center gap-3 mb-2">
            <span className="text-[10px] font-black uppercase tracking-[0.25em] text-blue-600">
              Cine Inmobiliario & Arquitectura SEO
            </span>
          </div>
          <h2 className="text-4xl font-black text-[#0F172A] uppercase italic tracking-tighter">
            Landings de Propiedades
          </h2>
          <p className="text-slate-500 font-medium mt-1">
            Crea páginas dedicadas para{' '}
            <strong className="text-slate-800">{selectedClient?.name || 'tu cliente'}</strong> con
            URL limpia, H1 por intención de búsqueda, texto hiperlocal, entorno, FAQ y páginas pilar
            de barrio.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {onNavigateToAgentLanding && (
            <button
              type="button"
              onClick={onNavigateToAgentLanding}
              className="flex items-center gap-2 px-5 py-3.5 rounded-2xl bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-black uppercase tracking-widest transition-all cursor-pointer"
            >
              <Layout size={16} />
              Elegir Destacadas en Landing ({featuredIds.length}/3)
            </button>
          )}
          {sectionTab === 'pillars' ? (
            <button
              type="button"
              onClick={handleCreatePillar}
              className="flex items-center gap-2.5 bg-[#0F172A] text-white px-7 py-4 rounded-2xl text-xs font-black uppercase tracking-widest hover:bg-blue-600 transition-all shadow-xl shadow-slate-200 cursor-pointer"
            >
              <Plus size={18} />
              Nueva Página Pilar de Barrio
            </button>
          ) : (
            <button
              type="button"
              onClick={handleCreateNew}
              className="flex items-center gap-2.5 bg-[#0F172A] text-white px-7 py-4 rounded-2xl text-xs font-black uppercase tracking-widest hover:bg-blue-600 transition-all shadow-xl shadow-slate-200 cursor-pointer"
            >
              <Plus size={18} />
              Nueva Landing de Propiedad
            </button>
          )}
        </div>
      </div>

      {/* Section Switcher + Client Filter */}
      <div className="bg-white rounded-[28px] border border-slate-200/80 p-4 md:p-5 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-4 shadow-sm">
        <div className="inline-flex flex-wrap p-1.5 bg-slate-50 border border-slate-200/80 rounded-2xl gap-1">
          {[
            {
              id: 'landings' as const,
              label: `Landings de Propiedades (${items.length})`,
              icon: <Video size={15} />,
            },
            {
              id: 'pillars' as const,
              label: `Páginas Pilar de Barrio (${pillars.length})`,
              icon: <MapPin size={15} />,
            },
            {
              id: 'checklist' as const,
              label: 'Sitemap XML & Checklist SEO',
              icon: <ListChecks size={15} />,
            },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSectionTab(tab.id)}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer ${
                sectionTab === tab.id
                  ? 'bg-[#0F172A] text-white shadow-sm'
                  : 'text-slate-500 hover:text-slate-800 hover:bg-white'
              }`}
            >
              {tab.icon}
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          {sectionTab === 'landings' && (
            <div className="relative flex-1 sm:w-64">
              <Search
                size={16}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
              />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Buscar propiedad, barrio..."
                className="w-full bg-slate-50 border border-slate-200 rounded-2xl pl-10 pr-4 py-2.5 text-xs font-semibold text-[#0F172A] outline-none focus:bg-white focus:border-blue-500 transition-all"
              />
            </div>
          )}

          <div className="flex items-center gap-2.5 shrink-0">
            <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">
              Cliente:
            </span>
            <select
              value={selectedClientId}
              onChange={(e) => {
                const nextId = e.target.value;
                setSelectedClientId(nextId);
                onClientChange?.(nextId);
              }}
              className="bg-slate-50 border border-slate-200 rounded-2xl px-4 py-2.5 text-xs font-black uppercase tracking-wider text-[#0F172A] outline-none focus:border-blue-500 cursor-pointer"
            >
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* SECTION 1: PROPERTY LANDINGS */}
      {sectionTab === 'landings' && (
        <>
          {isLoading ? (
            <div className="bg-white rounded-[40px] border border-slate-100 p-16 flex items-center justify-center gap-3 text-slate-500 font-bold text-sm">
              <Loader2 size={20} className="animate-spin text-blue-600" />
              Cargando landings de propiedades...
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="bg-white rounded-[40px] border border-dashed border-slate-200 p-16 text-center space-y-5">
              <div className="w-16 h-16 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center mx-auto">
                <Video size={28} />
              </div>
              <div className="space-y-2 max-w-md mx-auto">
                <h3 className="text-xl font-black text-[#0F172A] uppercase italic tracking-tight">
                  {searchTerm
                    ? 'Sin coincidencias para tu búsqueda'
                    : 'Aún no hay landings de propiedades'}
                </h3>
                <p className="text-sm text-slate-500 font-medium">
                  Crea una landing independiente para cada propiedad de{' '}
                  {selectedClient?.name || 'este cliente'}, optimiza su arquitectura SEO para Google
                  y destaca hasta 3 en su landing principal.
                </p>
              </div>
              {!searchTerm && (
                <button
                  type="button"
                  onClick={handleCreateNew}
                  className="inline-flex items-center gap-2 bg-blue-600 text-white px-7 py-3.5 rounded-2xl text-xs font-black uppercase tracking-widest hover:bg-blue-700 transition-all cursor-pointer shadow-lg shadow-blue-200"
                >
                  <Plus size={16} />
                  Crear Primera Propiedad SEO
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-6">
              {filteredItems.map((property, idx) => {
                const isExpanded = expandedId === property.id;
                const currentTab = getTab(property.id);
                const isFeatured = featuredIds.includes(property.id);
                const seoScore = getSeoScoreSummary(property);
                const titleLen = (property.seo?.metaTitle || '').trim().length;
                const descLen = (property.seo?.metaDescription || '').trim().length;
                const editorialWords = countWords(property.seo?.hyperlocalEditorial);
                const directUrl = getDirectSeoUrl(property);
                const isSold = property.seo?.commercialStatus === 'vendida';
                const isReserved = property.seo?.commercialStatus === 'reservada';
                const parsedLoc = parseLocationParts(property.location);
                const previewCity = property.seo?.city || parsedLoc.city;
                const previewBarrio = property.seo?.neighborhood || parsedLoc.neighborhood;
                const pointsOfInterest = property.seo?.pointsOfInterest || [];
                const faqs = property.seo?.faqs || [];

                return (
                  <div
                    key={property.id}
                    className="bg-white rounded-[32px] border border-slate-200/80 shadow-sm hover:shadow-lg transition-all overflow-hidden"
                  >
                    {/* Card Header */}
                    <div
                      onClick={() => setExpandedId(isExpanded ? null : property.id)}
                      className="p-6 md:p-7 flex flex-col lg:flex-row lg:items-center justify-between gap-4 cursor-pointer"
                    >
                      <div className="flex items-center gap-4 min-w-0">
                        <div className="w-16 h-16 rounded-2xl bg-slate-100 overflow-hidden shrink-0 border border-slate-200 flex items-center justify-center text-slate-300">
                          {property.thumbnail ? (
                            <img
                              src={property.thumbnail}
                              alt={property.seo?.thumbnailAlt || property.name}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <Home size={24} />
                          )}
                        </div>
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2.5">
                            <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                              #{idx + 1}
                            </span>
                            <h3 className="text-lg md:text-xl font-black text-[#0F172A] uppercase italic tracking-tighter truncate">
                              {property.seo?.h1Title || property.name || 'Propiedad Sin Nombre'}
                            </h3>
                            {isFeatured && (
                              <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-lg">
                                <CheckCircle2 size={12} /> Destacada en Landing
                              </span>
                            )}
                            {isSold && (
                              <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider text-rose-700 bg-rose-50 border border-rose-200 px-2.5 py-0.5 rounded-lg">
                                Vendida (SEO Activo)
                              </span>
                            )}
                            {isReserved && (
                              <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-0.5 rounded-lg">
                                Reservada
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-semibold text-slate-500">
                            <span>{property.location || previewBarrio || 'Sin ubicación'}</span>
                            <span className="text-slate-300">•</span>
                            <span className="font-mono text-[11px] text-blue-600 truncate max-w-xs">
                              /propiedades/{sanitizeSeoSlug(property.slug || property.id)}
                            </span>
                            <span className="text-slate-300">•</span>
                            <span
                              className={`text-[11px] font-black uppercase tracking-wider ${
                                seoScore >= 80
                                  ? 'text-emerald-600'
                                  : seoScore >= 50
                                  ? 'text-amber-600'
                                  : 'text-rose-500'
                              }`}
                            >
                              SEO {seoScore}%
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Quick Actions */}
                      <div
                        className="flex flex-wrap items-center gap-2 shrink-0"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => setPreviewProperty(property)}
                          className="px-4 py-2.5 bg-slate-50 hover:bg-slate-100 text-slate-700 rounded-xl text-[11px] font-black uppercase tracking-wider flex items-center gap-1.5 cursor-pointer transition-colors"
                        >
                          <Eye size={14} /> Vista Previa
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            copyText(directUrl, property.id, 'URL limpia SEO de la propiedad copiada')
                          }
                          className="px-4 py-2.5 bg-blue-50 hover:bg-blue-100 text-blue-600 rounded-xl text-[11px] font-black uppercase tracking-wider flex items-center gap-1.5 cursor-pointer transition-colors"
                        >
                          {copiedId === property.id ? <Check size={14} /> : <Copy size={14} />}
                          {copiedId === property.id ? 'Copiada' : 'Copiar URL'}
                        </button>

                        <button
                          type="button"
                          onClick={() => handleSaveItem(property)}
                          disabled={savingId === property.id}
                          className="px-4 py-2.5 bg-[#0F172A] hover:bg-blue-600 text-white rounded-xl text-[11px] font-black uppercase tracking-wider flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-50"
                        >
                          {savingId === property.id ? (
                            <Loader2 size={14} className="animate-spin" />
                          ) : (
                            <Save size={14} />
                          )}
                          Guardar
                        </button>

                        <button
                          type="button"
                          onClick={() => handleDeleteItem(property)}
                          disabled={deletingId === property.id}
                          className="p-2.5 text-slate-300 hover:text-rose-500 hover:bg-rose-50 rounded-xl transition-colors cursor-pointer"
                          title="Eliminar landing de propiedad"
                        >
                          {deletingId === property.id ? (
                            <Loader2 size={16} className="animate-spin" />
                          ) : (
                            <Trash2 size={16} />
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => setExpandedId(isExpanded ? null : property.id)}
                          className="p-2.5 bg-slate-100 hover:bg-blue-600 hover:text-white text-slate-600 rounded-xl transition-colors cursor-pointer"
                        >
                          {isExpanded ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                        </button>
                      </div>
                    </div>

                    {/* Expanded Editor */}
                    <AnimatePresence>
                      {isExpanded && (
                        <motion.div
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: 'auto', opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          className="border-t border-slate-100"
                        >
                          <div className="p-6 md:p-8 space-y-8 bg-slate-50/40">
                            {/* Editor Sub-navigation + Direct URL Bar */}
                            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                              <div className="inline-flex flex-wrap p-1.5 bg-white border border-slate-200 rounded-2xl gap-1">
                                {[
                                  {
                                    id: 'content' as const,
                                    label: 'Cine, Fotos WebP & Estado',
                                    icon: <Video size={15} />,
                                  },
                                  {
                                    id: 'seo' as const,
                                    label: 'Anatomía SEO, Entorno & FAQ',
                                    icon: <Globe size={15} />,
                                  },
                                  {
                                    id: 'form' as const,
                                    label: 'Formulario de Leads',
                                    icon: <MessageSquare size={15} />,
                                  },
                                ].map((tab) => (
                                  <button
                                    key={tab.id}
                                    type="button"
                                    onClick={() =>
                                      setEditorTabs((prev) => ({
                                        ...prev,
                                        [property.id]: tab.id,
                                      }))
                                    }
                                    className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer ${
                                      currentTab === tab.id
                                        ? 'bg-blue-600 text-white shadow-sm'
                                        : 'text-slate-500 hover:text-slate-800 hover:bg-slate-50'
                                    }`}
                                  >
                                    {tab.icon}
                                    {tab.label}
                                  </button>
                                ))}
                              </div>

                              <div className="flex items-center gap-3 bg-white border border-blue-100 rounded-2xl px-4 py-2.5 min-w-0">
                                <LinkIcon size={14} className="text-blue-600 shrink-0" />
                                <span className="text-xs font-mono text-slate-600 truncate max-w-sm">
                                  {directUrl}
                                </span>
                                <a
                                  href={`/propiedades/${sanitizeSeoSlug(property.slug || property.id)}`}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="text-blue-600 hover:text-blue-800 shrink-0"
                                  title="Abrir página pública"
                                >
                                  <ExternalLink size={14} />
                                </a>
                              </div>
                            </div>

                            {/* TAB 1: CINE, FOTOS WEBP & ESTADO */}
                            {currentTab === 'content' && (
                              <div className="space-y-8 bg-white p-6 md:p-8 rounded-[32px] border border-slate-100">
                                {/* Association Row + Estado Comercial */}
                                <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pb-6 border-b border-slate-100">
                                  <div className="space-y-2">
                                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest pl-1">
                                      Cliente Asociado
                                    </label>
                                    <select
                                      value={property.clientId}
                                      onChange={(e) =>
                                        updateItemLocal(property.id, { clientId: e.target.value })
                                      }
                                      className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-5 py-3.5 text-sm font-bold text-[#0F172A] outline-none focus:bg-white focus:border-blue-500 cursor-pointer"
                                    >
                                      {clients.map((c) => (
                                        <option key={c.id} value={c.id}>
                                          {c.name}
                                        </option>
                                      ))}
                                    </select>
                                  </div>

                                  <div className="space-y-2">
                                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest pl-1">
                                      Vincular con Cartera Activa (Opcional)
                                    </label>
                                    <select
                                      value={property.linkedPropertyId || ''}
                                      onChange={(e) => {
                                        const linkedId = e.target.value;
                                        const found = clientPortfolioProperties.find(
                                          (p) => p.id === linkedId
                                        );
                                        const patch: Partial<PropertyLandingPage> = {
                                          linkedPropertyId: linkedId || undefined,
                                        };
                                        if (found) {
                                          if (
                                            !property.name ||
                                            property.name === 'Nueva Propiedad Exclusiva'
                                          ) {
                                            patch.name = found.name;
                                            patch.slug = buildPropertySeoSlug({
                                              ...property,
                                              name: found.name,
                                            });
                                          }
                                          if (!property.thumbnail && found.imageUrl) {
                                            patch.thumbnail = found.imageUrl;
                                          }
                                        }
                                        updateItemLocal(property.id, patch);
                                      }}
                                      className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-5 py-3.5 text-sm font-bold text-[#0F172A] outline-none focus:bg-white focus:border-blue-500 cursor-pointer"
                                    >
                                      <option value="">Sin vincular (Landing independiente)</option>
                                      {clientPortfolioProperties.map((p) => (
                                        <option key={p.id} value={p.id}>
                                          {p.name} ({p.status})
                                        </option>
                                      ))}
                                    </select>
                                  </div>

                                  <div className="space-y-2">
                                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest pl-1">
                                      Estado Comercial (Anti-404 SEO)
                                    </label>
                                    <select
                                      value={property.seo?.commercialStatus || 'disponible'}
                                      onChange={(e) =>
                                        updateItemSeo(property.id, {
                                          commercialStatus: e.target.value as any,
                                        })
                                      }
                                      className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-5 py-3.5 text-sm font-bold text-[#0F172A] outline-none focus:bg-white focus:border-blue-500 cursor-pointer"
                                    >
                                      <option value="disponible">Disponible</option>
                                      <option value="reservada">Reservada / En Negociación</option>
                                      <option value="vendida">
                                        Propiedad Vendida (Mantener URL SEO)
                                      </option>
                                    </select>
                                  </div>
                                </div>

                                {/* Sold Anti-404 Info Banner */}
                                {isSold && (
                                  <div className="p-5 rounded-2xl bg-rose-50/70 border border-rose-200 space-y-3">
                                    <div className="flex items-start gap-3">
                                      <AlertTriangle
                                        size={18}
                                        className="text-rose-600 shrink-0 mt-0.5"
                                      />
                                      <div className="space-y-1">
                                        <p className="text-xs font-black uppercase tracking-wider text-rose-800">
                                          Estrategia Anti-404 Activa para Propiedad Vendida
                                        </p>
                                        <p className="text-xs text-rose-700 font-medium leading-relaxed">
                                          Nunca borres esta URL: al estar marcada como{' '}
                                          <strong>Vendida</strong>, la landing reemplaza el precio
                                          por un cartel de &quot;Propiedad Vendida&quot; y muestra
                                          automáticamente debajo hasta 3 propiedades similares del
                                          mismo barrio para retener el tráfico posicionado en Google.
                                        </p>
                                      </div>
                                    </div>
                                    <div className="space-y-1.5 pt-1">
                                      <label className="text-[10px] font-black uppercase tracking-widest text-rose-800">
                                        Redirección 301 Opcional (Solo si decides darla de baja hacia
                                        la Página Pilar de Barrio)
                                      </label>
                                      <input
                                        type="text"
                                        value={property.seo?.soldRedirectUrl || ''}
                                        onChange={(e) =>
                                          updateItemSeo(property.id, {
                                            soldRedirectUrl: e.target.value,
                                          })
                                        }
                                        placeholder="Ej: /casas-en-venta-en-yerba-buena (dejar vacío para mantener activa)"
                                        className="w-full bg-white border border-rose-200 rounded-xl px-4 py-2.5 text-xs font-semibold text-[#0F172A] outline-none focus:border-rose-400"
                                      />
                                    </div>
                                  </div>
                                )}

                                {/* Name & Location */}
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                  <div className="space-y-2">
                                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest pl-1">
                                      Nombre Comercial de la Propiedad
                                    </label>
                                    <input
                                      type="text"
                                      value={property.name}
                                      placeholder="Ej: Residencia Las Yungas"
                                      onChange={(e) =>
                                        updateItemLocal(property.id, { name: e.target.value })
                                      }
                                      className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-6 py-4 text-lg font-black uppercase italic tracking-tight text-[#0F172A] focus:bg-white focus:border-blue-500 outline-none"
                                    />
                                  </div>

                                  <div className="space-y-2">
                                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest pl-1">
                                      Ubicación Completa (Barrio, Ciudad)
                                    </label>
                                    <input
                                      type="text"
                                      value={property.location}
                                      placeholder="Ej: Las Yungas, Yerba Buena"
                                      onChange={(e) =>
                                        updateItemLocal(property.id, { location: e.target.value })
                                      }
                                      className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-6 py-4 text-sm font-bold text-[#0F172A] focus:bg-white focus:border-blue-500 outline-none"
                                    />
                                  </div>
                                </div>

                                {/* Description */}
                                <div className="space-y-2">
                                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest pl-1">
                                    Descripción Principal (El Porqué Seleccionamos)
                                  </label>
                                  <textarea
                                    rows={4}
                                    value={property.description}
                                    placeholder="Describe los diferenciales arquitectónicos, luz, entorno..."
                                    onChange={(e) =>
                                      updateItemLocal(property.id, {
                                        description: e.target.value,
                                      })
                                    }
                                    className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-6 py-4 text-sm font-medium text-slate-700 focus:bg-white focus:border-blue-500 outline-none resize-none"
                                  />
                                </div>

                                {/* Portada WebP < 150 KB + Alt + Video */}
                                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                                  <div className="p-5 rounded-2xl bg-slate-50/70 border border-slate-200/80 space-y-3">
                                    <div className="flex items-center justify-between">
                                      <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest">
                                        Portada (.webp máx. 150 KB automático)
                                      </label>
                                      {webpMetaInfo[`thumb_${property.id}`] && (
                                        <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-lg">
                                          {webpMetaInfo[`thumb_${property.id}`]}
                                        </span>
                                      )}
                                    </div>
                                    <div className="flex gap-2">
                                      <input
                                        type="text"
                                        value={property.thumbnail}
                                        placeholder="https://..."
                                        onChange={(e) =>
                                          updateItemLocal(property.id, {
                                            thumbnail: e.target.value,
                                          })
                                        }
                                        className="flex-1 bg-white border border-slate-200 rounded-xl px-4 py-3 text-xs font-bold text-blue-600 focus:border-blue-500 outline-none"
                                      />
                                      <label className="px-4 py-3 bg-[#0F172A] hover:bg-blue-600 text-white rounded-xl text-[11px] font-black uppercase tracking-wider flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors">
                                        {uploadingThumbId === property.id ? (
                                          <Loader2 size={14} className="animate-spin" />
                                        ) : (
                                          <Upload size={14} />
                                        )}
                                        Subir .webp
                                        <input
                                          type="file"
                                          accept="image/*"
                                          className="hidden"
                                          onChange={(e) => {
                                            const file = e.target.files?.[0];
                                            if (file) handleUploadThumbnail(file, property);
                                          }}
                                        />
                                      </label>
                                    </div>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                      <input
                                        type="text"
                                        value={
                                          seoFileBaseMap[property.id] ??
                                          buildDefaultThumbBaseName(property)
                                        }
                                        onChange={(e) =>
                                          setSeoFileBaseMap((prev) => ({
                                            ...prev,
                                            [property.id]: e.target.value,
                                          }))
                                        }
                                        placeholder="Nombre archivo: casa-venta-barrio-fachada"
                                        className="bg-white border border-slate-200 rounded-xl px-3.5 py-2 text-[11px] font-mono text-slate-600 outline-none focus:border-blue-500"
                                      />
                                      <input
                                        type="text"
                                        value={property.seo?.thumbnailAlt || ''}
                                        onChange={(e) =>
                                          updateItemSeo(property.id, {
                                            thumbnailAlt: e.target.value,
                                          })
                                        }
                                        placeholder="Etiqueta ALT: Fachada casa en [Barrio] con jardín"
                                        className="bg-white border border-slate-200 rounded-xl px-3.5 py-2 text-[11px] font-semibold text-slate-700 outline-none focus:border-blue-500"
                                      />
                                    </div>
                                  </div>

                                  <div className="p-5 rounded-2xl bg-slate-50/70 border border-slate-200/80 space-y-3">
                                    <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest block">
                                      Video Horizontal Principal (YouTube)
                                    </label>
                                    <input
                                      type="text"
                                      value={property.horizontalVideoUrl || property.mainVideoUrl}
                                      placeholder="https://youtube.com/watch?v=..."
                                      onChange={(e) =>
                                        updateItemLocal(property.id, {
                                          horizontalVideoUrl: e.target.value,
                                          mainVideoUrl: e.target.value,
                                        })
                                      }
                                      className="w-full bg-white border border-slate-200 rounded-xl px-4 py-3 text-xs font-bold text-blue-600 focus:border-blue-500 outline-none"
                                    />
                                    <p className="text-[11px] text-slate-500 font-medium">
                                      Todas las imágenes subidas desde este creador se convierten
                                      automáticamente a formato <strong>.webp</strong> y se
                                      comprimen por debajo de <strong>150 KB</strong> con nombre SEO
                                      real.
                                    </p>
                                  </div>
                                </div>

                                {/* Specs */}
                                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                                  {[
                                    { label: 'M² Totales / Cubiertos', key: 'area', placeholder: '450m²' },
                                    { label: 'Ambientes / Dormitorios', key: 'rooms', placeholder: '4 Dormitorios' },
                                    { label: 'Baños', key: 'bathrooms', placeholder: '4 Baños' },
                                    { label: 'Diferencial Extra', key: 'extra', placeholder: 'Galería y Pileta' },
                                  ].map((spec) => (
                                    <div key={spec.key} className="space-y-1.5">
                                      <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest pl-1">
                                        {spec.label}
                                      </label>
                                      <input
                                        type="text"
                                        placeholder={spec.placeholder}
                                        value={(property.specs as any)?.[spec.key] || ''}
                                        onChange={(e) =>
                                          updateItemLocal(property.id, {
                                            specs: { ...property.specs, [spec.key]: e.target.value },
                                          })
                                        }
                                        className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-4 py-3 text-xs font-black text-[#0F172A] focus:bg-white focus:border-blue-500 outline-none"
                                      />
                                    </div>
                                  ))}
                                </div>

                                {/* Photo Gallery with WebP Upload + Alt */}
                                <div className="space-y-4">
                                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-2">
                                    <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest flex items-center gap-1.5">
                                      <ImageIcon size={13} /> Galería de Fotos Optimizada (.webp &lt; 150
                                      KB + Etiqueta ALT)
                                    </label>
                                    <span className="text-[10px] font-bold text-slate-400">
                                      Nombre automático: casa-venta-barrio-foto-N.webp
                                    </span>
                                  </div>
                                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    {[...Array(10)].map((_, pIdx) => {
                                      const photoKey = `${property.id}_${pIdx}`;
                                      const isUploading = uploadingPhotoKey === photoKey;
                                      return (
                                        <div
                                          key={pIdx}
                                          className="p-3.5 rounded-2xl bg-slate-50/70 border border-slate-200/70 space-y-2"
                                        >
                                          <div className="flex items-center justify-between">
                                            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                                              Foto {pIdx + 1}
                                            </span>
                                            {webpMetaInfo[photoKey] && (
                                              <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md">
                                                {webpMetaInfo[photoKey]}
                                              </span>
                                            )}
                                          </div>
                                          <div className="flex gap-2">
                                            <input
                                              value={property.photos?.[pIdx] || ''}
                                              placeholder={`URL Foto ${pIdx + 1} (https://...)`}
                                              onChange={(e) => {
                                                const nextPhotos = [
                                                  ...(property.photos || Array(10).fill('')),
                                                ];
                                                while (nextPhotos.length < 10) nextPhotos.push('');
                                                nextPhotos[pIdx] = e.target.value;
                                                updateItemLocal(property.id, {
                                                  photos: nextPhotos,
                                                });
                                              }}
                                              className="flex-1 bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-700 focus:border-blue-500 outline-none"
                                            />
                                            <label className="px-3 py-2 bg-white hover:bg-blue-50 border border-slate-200 text-slate-700 hover:text-blue-600 rounded-xl text-[10px] font-black uppercase tracking-wider flex items-center gap-1 cursor-pointer shrink-0 transition-colors">
                                              {isUploading ? (
                                                <Loader2 size={12} className="animate-spin" />
                                              ) : (
                                                <Upload size={12} />
                                              )}
                                              .webp
                                              <input
                                                type="file"
                                                accept="image/*"
                                                className="hidden"
                                                onChange={(e) => {
                                                  const file = e.target.files?.[0];
                                                  if (file)
                                                    handleUploadGalleryPhoto(
                                                      file,
                                                      property,
                                                      pIdx
                                                    );
                                                }}
                                              />
                                            </label>
                                          </div>
                                          <input
                                            type="text"
                                            value={property.seo?.photoAlts?.[pIdx] || ''}
                                            placeholder={`ALT descriptivo (Ej: Living luminoso con salida a galería en ${
                                              previewBarrio || 'Barrio'
                                            })`}
                                            onChange={(e) => {
                                              const nextAlts = [
                                                ...(property.seo?.photoAlts ||
                                                  Array(10).fill('')),
                                              ];
                                              while (nextAlts.length < 10) nextAlts.push('');
                                              nextAlts[pIdx] = e.target.value;
                                              updateItemSeo(property.id, { photoAlts: nextAlts });
                                            }}
                                            className="w-full bg-white border border-slate-200/80 rounded-xl px-3 py-2 text-[11px] font-medium text-slate-600 focus:border-blue-500 outline-none"
                                          />
                                        </div>
                                      );
                                    })}
                                  </div>
                                </div>

                                {/* Reels */}
                                <div className="space-y-3">
                                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest block border-b border-slate-100 pb-2">
                                    Reels / Viral Micro-Content (Máx. 10 URLs de Instagram)
                                  </label>
                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    {[...Array(10)].map((_, rIdx) => (
                                      <input
                                        key={rIdx}
                                        value={property.reels?.[rIdx] || ''}
                                        placeholder={`Reel ${rIdx + 1} (https://instagram.com/reel/...)`}
                                        onChange={(e) => {
                                          const nextReels = [
                                            ...(property.reels || Array(10).fill('')),
                                          ];
                                          while (nextReels.length < 10) nextReels.push('');
                                          nextReels[rIdx] = e.target.value;
                                          updateItemLocal(property.id, { reels: nextReels });
                                        }}
                                        className="w-full bg-slate-50 border border-slate-100 rounded-xl px-4 py-2.5 text-xs text-slate-600 focus:bg-white focus:border-blue-500 outline-none"
                                      />
                                    ))}
                                  </div>
                                </div>

                                {/* Director Note & Production */}
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                  <div className="space-y-2">
                                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest pl-1">
                                      Nota del Director (Comentario Agente)
                                    </label>
                                    <textarea
                                      rows={3}
                                      value={property.directorComment}
                                      placeholder="¿Qué destaca de esta propiedad?"
                                      onChange={(e) =>
                                        updateItemLocal(property.id, {
                                          directorComment: e.target.value,
                                        })
                                      }
                                      className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-5 py-3.5 text-sm font-semibold text-slate-800 focus:bg-white focus:border-blue-500 outline-none resize-none"
                                    />
                                  </div>

                                  <div className="space-y-4">
                                    <div className="grid grid-cols-2 gap-4">
                                      <div className="space-y-2">
                                        <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest pl-1">
                                          Productor
                                        </label>
                                        <input
                                          type="text"
                                          value={property.producerName}
                                          onChange={(e) =>
                                            updateItemLocal(property.id, {
                                              producerName: e.target.value,
                                            })
                                          }
                                          className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-4 py-3 text-xs font-black uppercase text-[#0F172A] focus:bg-white focus:border-blue-500 outline-none"
                                        />
                                      </div>
                                      <div className="space-y-2">
                                        <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest pl-1">
                                          Año
                                        </label>
                                        <input
                                          type="text"
                                          value={property.year}
                                          onChange={(e) =>
                                            updateItemLocal(property.id, {
                                              year: e.target.value,
                                            })
                                          }
                                          className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-4 py-3 text-xs font-black uppercase text-[#0F172A] focus:bg-white focus:border-blue-500 outline-none"
                                        />
                                      </div>
                                    </div>
                                    <div className="space-y-2">
                                      <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest pl-1">
                                        Testimonio de Producción (Opcional)
                                      </label>
                                      <input
                                        type="text"
                                        value={property.producerTestimony}
                                        placeholder="Comentario sobre la producción..."
                                        onChange={(e) =>
                                          updateItemLocal(property.id, {
                                            producerTestimony: e.target.value,
                                          })
                                        }
                                        className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-4 py-3 text-xs font-medium text-slate-700 focus:bg-white focus:border-blue-500 outline-none"
                                      />
                                    </div>
                                  </div>
                                </div>
                              </div>
                            )}

                            {/* TAB 2: ANATOMIA SEO, ENTORNO & FAQ */}
                            {currentTab === 'seo' && (
                              <div className="space-y-8 bg-white p-6 md:p-8 rounded-[32px] border border-slate-100">
                                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-slate-100">
                                  <div>
                                    <h4 className="text-lg font-black text-[#0F172A] uppercase italic tracking-tight">
                                      Anatomía SEO de la Landing Page
                                    </h4>
                                    <p className="text-xs text-slate-500 font-medium mt-0.5">
                                      URL limpia, fórmula H1 por intención real de búsqueda, texto
                                      editorial hiperlocal, mapa de conectividad y bloque FAQ.
                                    </p>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const nextSlug = buildPropertySeoSlug(property);
                                      const nextH1 = buildPropertyH1Formula(property);
                                      const updatedCandidate: PropertyLandingPage = {
                                        ...property,
                                        slug: nextSlug,
                                        seo: {
                                          ...(property.seo || { metaTitle: '', metaDescription: '' }),
                                          h1Title: nextH1,
                                        },
                                      };
                                      const generated = generatePropertySeoDefaults(
                                        updatedCandidate,
                                        selectedClient?.name
                                      );
                                      updateItemLocal(property.id, { slug: nextSlug });
                                      updateItemSeo(property.id, {
                                        h1Title: nextH1,
                                        metaTitle: generated.metaTitle,
                                        metaDescription: generated.metaDescription,
                                        keywords: generated.keywords,
                                        ogImageUrl: generated.ogImageUrl,
                                      });
                                      toast.success('URL limpia, fórmula H1 y metadatos generados');
                                    }}
                                    className="inline-flex items-center gap-2 px-5 py-3 bg-blue-50 hover:bg-blue-100 text-blue-600 rounded-2xl text-xs font-black uppercase tracking-wider cursor-pointer transition-colors shrink-0"
                                  >
                                    <Sparkles size={15} /> Generar URL, Fórmula H1 y SEO
                                  </button>
                                </div>

                                {/* Google Search + Breadcrumb Preview */}
                                <div className="p-6 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5">
                                  <span className="text-[10px] font-black uppercase tracking-widest text-slate-400 block">
                                    Vista Previa en Google Search & Migas de Pan
                                  </span>
                                  <div className="text-[11px] font-bold text-slate-500 flex flex-wrap items-center gap-1">
                                    <span>Inicio</span>
                                    <span>&gt;</span>
                                    <span>
                                      {property.seo?.propertyType || 'Casas'} en{' '}
                                      {property.seo?.operationType || 'Venta'}
                                    </span>
                                    {previewCity && (
                                      <>
                                        <span>&gt;</span>
                                        <span>{previewCity}</span>
                                      </>
                                    )}
                                    {previewBarrio && (
                                      <>
                                        <span>&gt;</span>
                                        <span>{previewBarrio}</span>
                                      </>
                                    )}
                                    <span>&gt;</span>
                                    <span className="text-slate-700">{property.name}</span>
                                  </div>
                                  <div className="text-xs text-emerald-700 font-medium truncate">
                                    {directUrl}
                                  </div>
                                  <div className="text-lg font-semibold text-[#1a0dab] leading-snug">
                                    {property.seo?.metaTitle ||
                                      property.seo?.h1Title ||
                                      `${property.name} | ${selectedClient?.name || 'Estudio Coach'}`}
                                  </div>
                                  <p className="text-sm text-slate-600 leading-relaxed max-w-2xl">
                                    {property.seo?.metaDescription ||
                                      property.description ||
                                      'Agrega una meta descripción entre 120 y 160 caracteres para mejorar el CTR en buscadores.'}
                                  </p>
                                </div>

                                {/* Structured Formula Inputs */}
                                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
                                  <div className="space-y-1.5">
                                    <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest pl-1">
                                      Tipo de Inmueble
                                    </label>
                                    <input
                                      type="text"
                                      value={property.seo?.propertyType || 'Casa'}
                                      onChange={(e) =>
                                        updateItemSeo(property.id, {
                                          propertyType: e.target.value,
                                        })
                                      }
                                      placeholder="Casa / Depto / Lote"
                                      className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-4 py-3 text-xs font-bold text-[#0F172A] outline-none focus:bg-white focus:border-blue-500"
                                    />
                                  </div>

                                  <div className="space-y-1.5">
                                    <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest pl-1">
                                      Operación
                                    </label>
                                    <select
                                      value={property.seo?.operationType || 'Venta'}
                                      onChange={(e) =>
                                        updateItemSeo(property.id, {
                                          operationType: e.target.value as any,
                                        })
                                      }
                                      className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-4 py-3 text-xs font-bold text-[#0F172A] outline-none cursor-pointer"
                                    >
                                      <option value="Venta">Venta</option>
                                      <option value="Alquiler">Alquiler</option>
                                      <option value="Alquiler Temporal">Alquiler Temporal</option>
                                      <option value="Pre-venta">Pre-venta</option>
                                    </select>
                                  </div>

                                  <div className="space-y-1.5">
                                    <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest pl-1">
                                      Barrio / Country
                                    </label>
                                    <input
                                      type="text"
                                      value={property.seo?.neighborhood || ''}
                                      onChange={(e) =>
                                        updateItemSeo(property.id, {
                                          neighborhood: e.target.value,
                                        })
                                      }
                                      placeholder="Ej: Las Yungas"
                                      className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-4 py-3 text-xs font-bold text-[#0F172A] outline-none focus:bg-white focus:border-blue-500"
                                    />
                                  </div>

                                  <div className="space-y-1.5">
                                    <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest pl-1">
                                      Ciudad
                                    </label>
                                    <input
                                      type="text"
                                      value={property.seo?.city || ''}
                                      onChange={(e) =>
                                        updateItemSeo(property.id, { city: e.target.value })
                                      }
                                      placeholder="Ej: Yerba Buena"
                                      className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-4 py-3 text-xs font-bold text-[#0F172A] outline-none focus:bg-white focus:border-blue-500"
                                    />
                                  </div>

                                  <div className="space-y-1.5">
                                    <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest pl-1">
                                      Diferencial Clave
                                    </label>
                                    <input
                                      type="text"
                                      value={property.seo?.keyDifferential || ''}
                                      onChange={(e) =>
                                        updateItemSeo(property.id, {
                                          keyDifferential: e.target.value,
                                        })
                                      }
                                      placeholder="4 dormitorios, galería y pileta"
                                      className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-4 py-3 text-xs font-bold text-[#0F172A] outline-none focus:bg-white focus:border-blue-500"
                                    />
                                  </div>
                                </div>

                                {/* H1 Formula & Clean Slug */}
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                  <div className="space-y-2">
                                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest pl-1">
                                      H1 con Intención de Búsqueda ([Tipo] en venta en [Barrio] con
                                      [Diferencial])
                                    </label>
                                    <input
                                      type="text"
                                      value={property.seo?.h1Title || ''}
                                      onChange={(e) =>
                                        updateItemSeo(property.id, { h1Title: e.target.value })
                                      }
                                      placeholder="Casa en venta en Las Yungas con 4 dormitorios, galería y pileta"
                                      className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-5 py-3.5 text-sm font-bold text-[#0F172A] focus:bg-white focus:border-blue-500 outline-none"
                                    />
                                  </div>

                                  <div className="space-y-2">
                                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest pl-1">
                                      URL Limpia y Descriptiva (Sin IDs ni parámetros)
                                    </label>
                                    <div className="flex items-center bg-slate-50 border border-slate-200 rounded-2xl px-4 py-3.5 focus-within:bg-white focus-within:border-blue-500">
                                      <span className="text-xs font-bold text-slate-400 shrink-0">
                                        /propiedades/
                                      </span>
                                      <input
                                        type="text"
                                        value={property.slug || ''}
                                        onChange={(e) =>
                                          updateItemLocal(property.id, {
                                            slug: e.target.value
                                              .toLowerCase()
                                              .replace(/[^a-z0-9\s-]/g, '')
                                              .replace(/\s+/g, '-'),
                                          })
                                        }
                                        placeholder="casa-venta-4-dormitorios-pileta-barrio-ciudad"
                                        className="w-full bg-transparent text-sm font-bold text-[#0F172A] outline-none ml-1"
                                      />
                                    </div>
                                  </div>
                                </div>

                                {/* Meta Title, Price, Currency & Meta Description */}
                                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                                  <div className="md:col-span-2 space-y-2">
                                    <div className="flex items-center justify-between pl-1">
                                      <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                                        Title Tag (&lt;title&gt; / og:title)
                                      </label>
                                      <span
                                        className={`text-[10px] font-black ${
                                          titleLen >= 30 && titleLen <= 60
                                            ? 'text-emerald-600'
                                            : titleLen > 60
                                            ? 'text-amber-600'
                                            : 'text-slate-400'
                                        }`}
                                      >
                                        {titleLen}/60
                                      </span>
                                    </div>
                                    <input
                                      type="text"
                                      value={property.seo?.metaTitle || ''}
                                      onChange={(e) =>
                                        updateItemSeo(property.id, { metaTitle: e.target.value })
                                      }
                                      placeholder="Casa en venta en Las Yungas con 4 dormitorios y pileta"
                                      className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-5 py-3.5 text-sm font-bold text-[#0F172A] focus:bg-white focus:border-blue-500 outline-none"
                                    />
                                  </div>

                                  <div className="space-y-2">
                                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest pl-1">
                                      Precio (JSON-LD Offer)
                                    </label>
                                    <input
                                      type="text"
                                      value={property.seo?.price || ''}
                                      onChange={(e) =>
                                        updateItemSeo(property.id, { price: e.target.value })
                                      }
                                      placeholder="320000"
                                      className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-4 py-3.5 text-sm font-bold text-[#0F172A] focus:bg-white focus:border-blue-500 outline-none"
                                    />
                                  </div>

                                  <div className="space-y-2">
                                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest pl-1">
                                      Moneda
                                    </label>
                                    <select
                                      value={property.seo?.currency || 'USD'}
                                      onChange={(e) =>
                                        updateItemSeo(property.id, {
                                          currency: e.target.value as any,
                                        })
                                      }
                                      className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-4 py-3.5 text-sm font-bold text-[#0F172A] outline-none cursor-pointer"
                                    >
                                      <option value="USD">USD</option>
                                      <option value="ARS">ARS</option>
                                      <option value="EUR">EUR</option>
                                    </select>
                                  </div>
                                </div>

                                <div className="space-y-2">
                                  <div className="flex items-center justify-between pl-1">
                                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                                      Meta Descripción (120–160 caracteres)
                                    </label>
                                    <span
                                      className={`text-[10px] font-black ${
                                        descLen >= 120 && descLen <= 160
                                          ? 'text-emerald-600'
                                          : descLen > 160
                                          ? 'text-amber-600'
                                          : 'text-slate-400'
                                      }`}
                                    >
                                      {descLen}/160
                                    </span>
                                  </div>
                                  <textarea
                                    rows={2}
                                    value={property.seo?.metaDescription || ''}
                                    onChange={(e) =>
                                      updateItemSeo(property.id, {
                                        metaDescription: e.target.value,
                                      })
                                    }
                                    placeholder="Describe barrio, metros, dormitorios y diferencial clave..."
                                    className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-5 py-3 text-sm font-medium text-slate-700 focus:bg-white focus:border-blue-500 outline-none resize-none"
                                  />
                                </div>

                                {/* Texto Editorial Hiperlocal (350-500 palabras) */}
                                <div className="p-6 rounded-3xl bg-slate-50/80 border border-slate-200/80 space-y-3">
                                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                    <div>
                                      <label className="text-xs font-black text-[#0F172A] uppercase tracking-wider flex items-center gap-2">
                                        <FileText size={15} className="text-blue-600" />
                                        Texto Editorial Hiperlocal (350 a 500 palabras)
                                      </label>
                                      <p className="text-[11px] text-slate-500 font-medium mt-0.5">
                                        Describe cómo se vive en la zona: orientación solar, calidad
                                        de aberturas, seguridad del barrio, accesos rápidos,
                                        colegios cercanos y entorno.
                                      </p>
                                    </div>
                                    <span
                                      className={`px-3 py-1.5 rounded-xl text-[11px] font-black uppercase tracking-wider shrink-0 w-fit ${
                                        editorialWords >= 350 && editorialWords <= 550
                                          ? 'bg-emerald-100 text-emerald-700'
                                          : editorialWords > 0
                                          ? 'bg-amber-100 text-amber-700'
                                          : 'bg-slate-200 text-slate-600'
                                      }`}
                                    >
                                      {editorialWords} / 350–500 palabras
                                    </span>
                                  </div>
                                  <textarea
                                    rows={7}
                                    value={property.seo?.hyperlocalEditorial || ''}
                                    onChange={(e) =>
                                      updateItemSeo(property.id, {
                                        hyperlocalEditorial: e.target.value,
                                      })
                                    }
                                    placeholder="Ejemplo: Ubicada sobre un lote con orientación solar norte que garantiza luz natural todo el día, esta residencia combina carpintería con doble vidrio hermético (DVH), seguridad 24 horas y salida directa en pocos minutos a colegios bilingües..."
                                    className="w-full bg-white border border-slate-200 rounded-2xl px-5 py-4 text-sm font-medium text-slate-700 focus:border-blue-500 outline-none resize-y leading-relaxed"
                                  />
                                </div>

                                {/* Entorno y Conectividad */}
                                <div className="p-6 rounded-3xl bg-slate-50/80 border border-slate-200/80 space-y-5">
                                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                    <div>
                                      <h5 className="text-xs font-black text-[#0F172A] uppercase tracking-wider flex items-center gap-2">
                                        <Compass size={15} className="text-blue-600" />
                                        Entorno, Mapa Interactivo y Conectividad
                                      </h5>
                                      <p className="text-[11px] text-slate-500 font-medium mt-0.5">
                                        Coordenadas para mapa y JSON-LD GeoCoordinates + puntos de
                                        interés con tiempos reales en auto o a pie.
                                      </p>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const next: PropertyPointOfInterest[] = [
                                          ...pointsOfInterest,
                                          {
                                            id: `poi_${Date.now()}`,
                                            label: '',
                                            travelTime: '',
                                          },
                                        ];
                                        updateItemSeo(property.id, { pointsOfInterest: next });
                                      }}
                                      className="px-4 py-2 bg-blue-600 text-white hover:bg-blue-700 rounded-xl text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5 cursor-pointer w-fit"
                                    >
                                      <Plus size={14} /> Agregar Punto de Interés
                                    </button>
                                  </div>

                                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                    <div className="space-y-1.5">
                                      <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest pl-1">
                                        Búsqueda para Mapa (o dirección)
                                      </label>
                                      <input
                                        type="text"
                                        value={property.seo?.mapEmbedQuery || ''}
                                        onChange={(e) =>
                                          updateItemSeo(property.id, {
                                            mapEmbedQuery: e.target.value,
                                          })
                                        }
                                        placeholder="Ej: Country Las Yungas, Yerba Buena"
                                        className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2.5 text-xs font-semibold text-[#0F172A] outline-none focus:border-blue-500"
                                      />
                                    </div>

                                    <div className="space-y-1.5">
                                      <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest pl-1">
                                        Latitud (GeoCoordinates)
                                      </label>
                                      <input
                                        type="text"
                                        value={property.seo?.latitude || ''}
                                        onChange={(e) =>
                                          updateItemSeo(property.id, { latitude: e.target.value })
                                        }
                                        placeholder="-26.8167"
                                        className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2.5 text-xs font-mono text-[#0F172A] outline-none focus:border-blue-500"
                                      />
                                    </div>

                                    <div className="space-y-1.5">
                                      <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest pl-1">
                                        Longitud (GeoCoordinates)
                                      </label>
                                      <input
                                        type="text"
                                        value={property.seo?.longitude || ''}
                                        onChange={(e) =>
                                          updateItemSeo(property.id, { longitude: e.target.value })
                                        }
                                        placeholder="-65.3167"
                                        className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2.5 text-xs font-mono text-[#0F172A] outline-none focus:border-blue-500"
                                      />
                                    </div>
                                  </div>

                                  {pointsOfInterest.length === 0 ? (
                                    <p className="text-xs text-slate-400 font-medium italic">
                                      Aún no hay puntos de interés cargados (ej: &quot;Colegio San
                                      Patricio&quot; · &quot;A 600 metros&quot;).
                                    </p>
                                  ) : (
                                    <div className="space-y-2.5">
                                      {pointsOfInterest.map((poi, poiIdx) => (
                                        <div
                                          key={poi.id || poiIdx}
                                          className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center"
                                        >
                                          <input
                                            type="text"
                                            value={poi.label}
                                            placeholder="Ej: Avenida Aconquija / Colegio / Centro Comercial"
                                            onChange={(e) => {
                                              const next = [...pointsOfInterest];
                                              next[poiIdx] = {
                                                ...next[poiIdx],
                                                label: e.target.value,
                                              };
                                              updateItemSeo(property.id, {
                                                pointsOfInterest: next,
                                              });
                                            }}
                                            className="flex-1 bg-white border border-slate-200 rounded-xl px-4 py-2.5 text-xs font-bold text-[#0F172A] outline-none focus:border-blue-500"
                                          />
                                          <input
                                            type="text"
                                            value={poi.travelTime}
                                            placeholder="Ej: A 4 minutos en auto / A 600 metros"
                                            onChange={(e) => {
                                              const next = [...pointsOfInterest];
                                              next[poiIdx] = {
                                                ...next[poiIdx],
                                                travelTime: e.target.value,
                                              };
                                              updateItemSeo(property.id, {
                                                pointsOfInterest: next,
                                              });
                                            }}
                                            className="sm:w-64 bg-white border border-slate-200 rounded-xl px-4 py-2.5 text-xs font-semibold text-blue-600 outline-none focus:border-blue-500"
                                          />
                                          <button
                                            type="button"
                                            onClick={() => {
                                              const next = pointsOfInterest.filter(
                                                (_, i) => i !== poiIdx
                                              );
                                              updateItemSeo(property.id, {
                                                pointsOfInterest: next,
                                              });
                                            }}
                                            className="p-2.5 text-slate-400 hover:text-rose-500 rounded-xl cursor-pointer self-end sm:self-auto"
                                          >
                                            <Trash2 size={15} />
                                          </button>
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                </div>

                                {/* Preguntas Frecuentes (FAQPage Schema) */}
                                <div className="p-6 rounded-3xl bg-slate-50/80 border border-slate-200/80 space-y-4">
                                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                    <div>
                                      <h5 className="text-xs font-black text-[#0F172A] uppercase tracking-wider flex items-center gap-2">
                                        <HelpCircle size={15} className="text-blue-600" />
                                        Preguntas Frecuentes (Bloque FAQ + Schema FAQPage)
                                      </h5>
                                      <p className="text-[11px] text-slate-500 font-medium mt-0.5">
                                        Responde búsquedas long-tail reales (permuta, financiación,
                                        expensas, escritura).
                                      </p>
                                    </div>
                                    <div className="flex flex-wrap gap-2">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          const templates: PropertyFaqItem[] = [
                                            {
                                              id: `faq_t1_${Date.now()}`,
                                              question: '¿Acepta permuta o financiación?',
                                              answer:
                                                'Consúltanos por opciones de entrega o recepción de propiedad/vehículo de menor valor como parte de pago.',
                                            },
                                            {
                                              id: `faq_t2_${Date.now() + 1}`,
                                              question: '¿Cuál es el valor aproximado de expensas?',
                                              answer:
                                                'Las expensas incluyen seguridad 24 hs y mantenimiento de áreas comunes. Solicita el detalle actualizado en el formulario.',
                                            },
                                            {
                                              id: `faq_t3_${Date.now() + 2}`,
                                              question: '¿Tiene escritura inmediata?',
                                              answer:
                                                'Sí, la documentación se encuentra en condiciones para avanzar con boleto y escritura.',
                                            },
                                          ];
                                          const existingQuestions = new Set(
                                            faqs.map((f) => f.question.trim().toLowerCase())
                                          );
                                          const merged = [
                                            ...faqs,
                                            ...templates.filter(
                                              (t) => !existingQuestions.has(t.question.toLowerCase())
                                            ),
                                          ];
                                          updateItemSeo(property.id, { faqs: merged });
                                          toast.success('Preguntas modelo cargadas');
                                        }}
                                        className="px-3.5 py-2 bg-white border border-slate-200 hover:border-blue-400 text-slate-700 rounded-xl text-[10px] font-black uppercase tracking-wider cursor-pointer"
                                      >
                                        Cargar 3 preguntas modelo
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          updateItemSeo(property.id, {
                                            faqs: [
                                              ...faqs,
                                              {
                                                id: `faq_${Date.now()}`,
                                                question: '',
                                                answer: '',
                                              },
                                            ],
                                          });
                                        }}
                                        className="px-4 py-2 bg-blue-600 text-white hover:bg-blue-700 rounded-xl text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5 cursor-pointer"
                                      >
                                        <Plus size={14} /> Agregar Pregunta
                                      </button>
                                    </div>
                                  </div>

                                  {faqs.length === 0 ? (
                                    <p className="text-xs text-slate-400 font-medium italic">
                                      No hay preguntas frecuentes cargadas. Usa &quot;Cargar 3
                                      preguntas modelo&quot; para comenzar en un clic.
                                    </p>
                                  ) : (
                                    <div className="space-y-3">
                                      {faqs.map((faq, fIdx) => (
                                        <div
                                          key={faq.id || fIdx}
                                          className="p-4 bg-white rounded-2xl border border-slate-200 space-y-2.5"
                                        >
                                          <div className="flex items-center gap-2">
                                            <input
                                              type="text"
                                              value={faq.question}
                                              placeholder="Ej: ¿Acepta permuta o financiación?"
                                              onChange={(e) => {
                                                const next = [...faqs];
                                                next[fIdx] = {
                                                  ...next[fIdx],
                                                  question: e.target.value,
                                                };
                                                updateItemSeo(property.id, { faqs: next });
                                              }}
                                              className="flex-1 bg-slate-50 border border-slate-200 rounded-xl px-4 py-2 text-xs font-black text-[#0F172A] outline-none focus:bg-white focus:border-blue-500"
                                            />
                                            <button
                                              type="button"
                                              onClick={() => {
                                                const next = faqs.filter((_, i) => i !== fIdx);
                                                updateItemSeo(property.id, { faqs: next });
                                              }}
                                              className="p-2 text-slate-400 hover:text-rose-500 rounded-xl cursor-pointer"
                                            >
                                              <Trash2 size={15} />
                                            </button>
                                          </div>
                                          <textarea
                                            rows={2}
                                            value={faq.answer}
                                            placeholder="Respuesta clara y directa para compradores e IA..."
                                            onChange={(e) => {
                                              const next = [...faqs];
                                              next[fIdx] = {
                                                ...next[fIdx],
                                                answer: e.target.value,
                                              };
                                              updateItemSeo(property.id, { faqs: next });
                                            }}
                                            className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2 text-xs font-medium text-slate-700 outline-none focus:bg-white focus:border-blue-500 resize-none"
                                          />
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                </div>

                                {/* Keywords, OG Image & Indexing */}
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                  <div className="space-y-2">
                                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest pl-1 flex items-center gap-1.5">
                                      <Tag size={12} /> Palabras Clave SEO (separadas por coma)
                                    </label>
                                    <input
                                      type="text"
                                      value={(property.seo?.keywords || []).join(', ')}
                                      onChange={(e) =>
                                        updateItemSeo(property.id, {
                                          keywords: e.target.value
                                            .split(',')
                                            .map((k) => k.trim())
                                            .filter(Boolean),
                                        })
                                      }
                                      placeholder="casa en venta las yungas, casa 4 dormitorios pileta yerba buena"
                                      className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-5 py-3.5 text-xs font-semibold text-[#0F172A] focus:bg-white focus:border-blue-500 outline-none"
                                    />
                                  </div>

                                  <div className="space-y-2">
                                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest pl-1">
                                      Imagen OpenGraph (og:image — usa Portada si está vacío)
                                    </label>
                                    <input
                                      type="text"
                                      value={property.seo?.ogImageUrl || ''}
                                      onChange={(e) =>
                                        updateItemSeo(property.id, { ogImageUrl: e.target.value })
                                      }
                                      placeholder={property.thumbnail || 'https://...'}
                                      className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-5 py-3.5 text-xs font-bold text-blue-600 focus:bg-white focus:border-blue-500 outline-none"
                                    />
                                  </div>
                                </div>

                                <label className="flex items-center gap-3 p-4 bg-slate-50 rounded-2xl border border-slate-200 cursor-pointer w-fit">
                                  <input
                                    type="checkbox"
                                    checked={property.seo?.indexingEnabled !== false}
                                    onChange={(e) =>
                                      updateItemSeo(property.id, {
                                        indexingEnabled: e.target.checked,
                                      })
                                    }
                                    className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                                  />
                                  <span className="text-xs font-bold text-slate-700">
                                    Incluir en Sitemap XML y permitir indexación (Google index,
                                    follow)
                                  </span>
                                </label>
                              </div>
                            )}

                            {/* TAB 3: FORMULARIO DE LEADS */}
                            {currentTab === 'form' && (
                              <div className="space-y-6 bg-white p-6 md:p-8 rounded-[32px] border border-slate-100">
                                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                                  <div className="space-y-2">
                                    <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest pl-1">
                                      Título del Formulario
                                    </label>
                                    <input
                                      type="text"
                                      value={property.customFormTitle || ''}
                                      placeholder="¿Desea conocer más sobre esta propiedad?"
                                      onChange={(e) =>
                                        updateItemLocal(property.id, {
                                          customFormTitle: e.target.value,
                                        })
                                      }
                                      className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-4 py-3 text-xs font-bold text-[#0F172A] outline-none focus:bg-white focus:border-blue-500"
                                    />
                                  </div>

                                  <div className="space-y-2">
                                    <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest pl-1">
                                      Subtítulo
                                    </label>
                                    <input
                                      type="text"
                                      value={property.customFormSubtitle || ''}
                                      placeholder="Complete el formulario y un asesor senior..."
                                      onChange={(e) =>
                                        updateItemLocal(property.id, {
                                          customFormSubtitle: e.target.value,
                                        })
                                      }
                                      className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-4 py-3 text-xs font-medium text-slate-700 outline-none focus:bg-white focus:border-blue-500"
                                    />
                                  </div>

                                  <div className="space-y-2">
                                    <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest pl-1">
                                      Texto Botón Enviar
                                    </label>
                                    <input
                                      type="text"
                                      value={property.customFormButtonText || ''}
                                      placeholder="Solicitar Información Privada"
                                      onChange={(e) =>
                                        updateItemLocal(property.id, {
                                          customFormButtonText: e.target.value,
                                        })
                                      }
                                      className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-4 py-3 text-xs font-bold text-blue-600 outline-none focus:bg-white focus:border-blue-500"
                                    />
                                  </div>
                                </div>

                                <div className="space-y-4 pt-4 border-t border-slate-100">
                                  <div className="flex items-center justify-between">
                                    <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest">
                                      Campos Personalizados ({property.customFormFields?.length || 0})
                                    </label>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const currentFields: PropertyFormField[] = [
                                          ...(property.customFormFields || [
                                            {
                                              id: 'f_name',
                                              label: 'Nombre Completo',
                                              type: 'text',
                                              placeholder: 'Escriba su nombre...',
                                              required: true,
                                            },
                                            {
                                              id: 'f_email',
                                              label: 'Email de Contacto',
                                              type: 'email',
                                              placeholder: 'email@ejemplo.com',
                                              required: true,
                                            },
                                            {
                                              id: 'f_phone',
                                              label: 'WhatsApp / Teléfono',
                                              type: 'tel',
                                              placeholder: '+54 9...',
                                              required: true,
                                            },
                                            {
                                              id: 'f_msg',
                                              label: 'Mensaje (Opcional)',
                                              type: 'textarea',
                                              placeholder: 'Estoy interesado...',
                                              required: false,
                                            },
                                          ]),
                                        ];
                                        currentFields.push({
                                          id: 'f_' + Date.now(),
                                          label: 'Nuevo Campo',
                                          type: 'text',
                                          placeholder: 'Escriba...',
                                          required: false,
                                        });
                                        updateItemLocal(property.id, {
                                          customFormFields: currentFields,
                                        });
                                      }}
                                      className="px-4 py-2 bg-blue-600 text-white hover:bg-blue-700 rounded-xl text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5 cursor-pointer"
                                    >
                                      <Plus size={14} /> Añadir Campo
                                    </button>
                                  </div>

                                  {!property.customFormFields ||
                                  property.customFormFields.length === 0 ? (
                                    <div className="p-5 bg-slate-50 rounded-2xl border border-dashed border-slate-200 text-center text-xs font-medium text-slate-400">
                                      Usando campos predeterminados (Nombre, Email, Teléfono,
                                      Mensaje). Pulsa &quot;Añadir Campo&quot; para personalizarlos.
                                    </div>
                                  ) : (
                                    <div className="space-y-3">
                                      {property.customFormFields.map((fld, fIdx) => (
                                        <div
                                          key={fld.id || fIdx}
                                          className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-3"
                                        >
                                          <div className="flex flex-col md:flex-row md:items-end gap-3">
                                            <div className="w-full md:w-1/3 space-y-1">
                                              <span className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">
                                                Etiqueta
                                              </span>
                                              <input
                                                type="text"
                                                value={fld.label}
                                                onChange={(e) => {
                                                  const next = [
                                                    ...(property.customFormFields || []),
                                                  ];
                                                  next[fIdx] = {
                                                    ...next[fIdx],
                                                    label: e.target.value,
                                                  };
                                                  updateItemLocal(property.id, {
                                                    customFormFields: next,
                                                  });
                                                }}
                                                className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-[#0F172A] outline-none"
                                              />
                                            </div>

                                            <div className="w-full md:w-1/4 space-y-1">
                                              <span className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">
                                                Tipo
                                              </span>
                                              <select
                                                value={fld.type}
                                                onChange={(e) => {
                                                  const next = [
                                                    ...(property.customFormFields || []),
                                                  ];
                                                  next[fIdx] = {
                                                    ...next[fIdx],
                                                    type: e.target.value as any,
                                                  };
                                                  updateItemLocal(property.id, {
                                                    customFormFields: next,
                                                  });
                                                }}
                                                className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-[#0F172A] outline-none"
                                              >
                                                <option value="text">Texto Corto</option>
                                                <option value="email">Email</option>
                                                <option value="tel">Teléfono / WhatsApp</option>
                                                <option value="textarea">
                                                  Texto Largo / Mensaje
                                                </option>
                                                <option value="select">
                                                  Opciones (Desplegable)
                                                </option>
                                                <option value="opciones">Opciones (Lista)</option>
                                              </select>
                                            </div>

                                            <div className="w-full md:w-1/3 space-y-1">
                                              <span className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">
                                                Placeholder
                                              </span>
                                              <input
                                                type="text"
                                                value={fld.placeholder || ''}
                                                onChange={(e) => {
                                                  const next = [
                                                    ...(property.customFormFields || []),
                                                  ];
                                                  next[fIdx] = {
                                                    ...next[fIdx],
                                                    placeholder: e.target.value,
                                                  };
                                                  updateItemLocal(property.id, {
                                                    customFormFields: next,
                                                  });
                                                }}
                                                className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-slate-600 outline-none"
                                              />
                                            </div>

                                            <div className="flex items-center gap-3 shrink-0">
                                              <label className="flex items-center gap-1.5 text-xs font-bold text-slate-600 cursor-pointer">
                                                <input
                                                  type="checkbox"
                                                  checked={!!fld.required}
                                                  onChange={(e) => {
                                                    const next = [
                                                      ...(property.customFormFields || []),
                                                    ];
                                                    next[fIdx] = {
                                                      ...next[fIdx],
                                                      required: e.target.checked,
                                                    };
                                                    updateItemLocal(property.id, {
                                                      customFormFields: next,
                                                    });
                                                  }}
                                                  className="rounded border-slate-300 text-blue-600"
                                                />
                                                Req.
                                              </label>
                                              <button
                                                type="button"
                                                onClick={() => {
                                                  const next = [
                                                    ...(property.customFormFields || []),
                                                  ];
                                                  next.splice(fIdx, 1);
                                                  updateItemLocal(property.id, {
                                                    customFormFields: next,
                                                  });
                                                }}
                                                className="p-2 text-slate-400 hover:text-rose-500 rounded-xl cursor-pointer"
                                              >
                                                <Trash2 size={15} />
                                              </button>
                                            </div>
                                          </div>

                                          {(fld.type === 'select' || fld.type === 'opciones') && (
                                            <input
                                              type="text"
                                              value={(fld.options || []).join(', ')}
                                              placeholder="Opciones separadas por coma: Comprar, Visitar, Recibir Tasación"
                                              onChange={(e) => {
                                                const opts = e.target.value
                                                  .split(',')
                                                  .map((o) => o.trim())
                                                  .filter(Boolean);
                                                const next = [
                                                  ...(property.customFormFields || []),
                                                ];
                                                next[fIdx] = { ...next[fIdx], options: opts };
                                                updateItemLocal(property.id, {
                                                  customFormFields: next,
                                                });
                                              }}
                                              className="w-full bg-white border border-blue-100 rounded-xl px-3 py-2 text-xs font-medium text-[#0F172A] outline-none"
                                            />
                                          )}
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              </div>
                            )}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* SECTION 2: PÁGINAS PILAR DE BARRIO */}
      {sectionTab === 'pillars' && (
        <div className="space-y-6">
          <div className="bg-blue-50/70 border border-blue-100 rounded-[28px] p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1 max-w-3xl">
              <h3 className="text-sm font-black uppercase tracking-wider text-blue-900">
                Páginas Pilar de Barrio (/casas-en-venta-en-[barrio])
              </h3>
              <p className="text-xs text-blue-800/80 font-medium leading-relaxed">
                Cada Página Pilar es una guía fija que nunca caduca: acumula autoridad SEO en
                Google durante todo el año, lista dinámicamente las propiedades disponibles del
                barrio y recibe enlaces internos desde las migas de pan de cada casa.
              </p>
            </div>
            <button
              type="button"
              onClick={handleCreatePillar}
              className="px-5 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-2xl text-xs font-black uppercase tracking-wider flex items-center gap-2 shrink-0 cursor-pointer"
            >
              <Plus size={16} /> Crear Pilar
            </button>
          </div>

          {pillars.length === 0 ? (
            <div className="bg-white rounded-[36px] border border-dashed border-slate-200 p-14 text-center space-y-4">
              <MapPin size={30} className="mx-auto text-blue-500" />
              <h4 className="text-lg font-black text-[#0F172A] uppercase italic">
                Sin Páginas Pilar de Barrio todavía
              </h4>
              <p className="text-xs text-slate-500 max-w-md mx-auto font-medium">
                Crea una página fija por cada barrio o country donde comercializas propiedades de{' '}
                {selectedClient?.name || 'tu cliente'}.
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              {pillars.map((pillar) => {
                const isOpen = expandedPillarId === pillar.id;
                const activeCount = countActiveInNeighborhood(pillar.neighborhood);
                const pillarUrl = `${window.location.origin}/${pillar.slug}`;

                return (
                  <div
                    key={pillar.id}
                    className="bg-white rounded-[32px] border border-slate-200/80 shadow-sm overflow-hidden"
                  >
                    <div
                      onClick={() => setExpandedPillarId(isOpen ? null : pillar.id)}
                      className="p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 cursor-pointer"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <h4 className="text-lg font-black text-[#0F172A] uppercase italic tracking-tight">
                            {pillar.title ||
                              `Casas en Venta en ${pillar.neighborhood || 'Barrio'}`}
                          </h4>
                          <span className="px-2.5 py-0.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-black uppercase">
                            {activeCount} activas en el barrio
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-3 text-xs font-semibold text-slate-500">
                          <span>
                            {[pillar.neighborhood, pillar.city].filter(Boolean).join(', ') ||
                              'Define barrio y ciudad'}
                          </span>
                          <span className="text-slate-300">•</span>
                          <span className="font-mono text-[11px] text-blue-600">
                            /{pillar.slug}
                          </span>
                        </div>
                      </div>

                      <div
                        className="flex flex-wrap items-center gap-2 shrink-0"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <a
                          href={`/${pillar.slug}`}
                          target="_blank"
                          rel="noreferrer"
                          className="px-4 py-2.5 bg-slate-50 hover:bg-slate-100 text-slate-700 rounded-xl text-[11px] font-black uppercase tracking-wider flex items-center gap-1.5"
                        >
                          <ExternalLink size={14} /> Ver Página
                        </a>
                        <button
                          type="button"
                          onClick={() =>
                            copyText(pillarUrl, pillar.id, 'URL de Página Pilar copiada')
                          }
                          className="px-4 py-2.5 bg-blue-50 hover:bg-blue-100 text-blue-600 rounded-xl text-[11px] font-black uppercase tracking-wider flex items-center gap-1.5 cursor-pointer"
                        >
                          {copiedId === pillar.id ? <Check size={14} /> : <Copy size={14} />}
                          Copiar URL
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSavePillar(pillar)}
                          disabled={savingPillarId === pillar.id}
                          className="px-4 py-2.5 bg-[#0F172A] hover:bg-blue-600 text-white rounded-xl text-[11px] font-black uppercase tracking-wider flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          {savingPillarId === pillar.id ? (
                            <Loader2 size={14} className="animate-spin" />
                          ) : (
                            <Save size={14} />
                          )}
                          Guardar
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeletePillar(pillar)}
                          disabled={deletingPillarId === pillar.id}
                          className="p-2.5 text-slate-300 hover:text-rose-500 hover:bg-rose-50 rounded-xl cursor-pointer"
                        >
                          {deletingPillarId === pillar.id ? (
                            <Loader2 size={16} className="animate-spin" />
                          ) : (
                            <Trash2 size={16} />
                          )}
                        </button>
                      </div>
                    </div>

                    {isOpen && (
                      <div className="p-6 md:p-8 border-t border-slate-100 bg-slate-50/40 space-y-6">
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                          <div className="space-y-1.5">
                            <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest pl-1">
                              Barrio / Country
                            </label>
                            <input
                              type="text"
                              value={pillar.neighborhood}
                              placeholder="Ej: Las Yungas"
                              onChange={(e) => {
                                const val = e.target.value;
                                updatePillarLocal(pillar.id, {
                                  neighborhood: val,
                                  slug: buildNeighborhoodPillarSlug(val) || pillar.slug,
                                  title: val ? `Casas en Venta en ${val}` : pillar.title,
                                });
                              }}
                              className="w-full bg-white border border-slate-200 rounded-2xl px-4 py-3 text-sm font-bold text-[#0F172A] outline-none focus:border-blue-500"
                            />
                          </div>

                          <div className="space-y-1.5">
                            <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest pl-1">
                              Ciudad
                            </label>
                            <input
                              type="text"
                              value={pillar.city}
                              placeholder="Ej: Yerba Buena"
                              onChange={(e) =>
                                updatePillarLocal(pillar.id, { city: e.target.value })
                              }
                              className="w-full bg-white border border-slate-200 rounded-2xl px-4 py-3 text-sm font-bold text-[#0F172A] outline-none focus:border-blue-500"
                            />
                          </div>

                          <div className="space-y-1.5">
                            <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest pl-1">
                              Slug Pilar (casas-en-venta-en-[barrio])
                            </label>
                            <input
                              type="text"
                              value={pillar.slug}
                              onChange={(e) =>
                                updatePillarLocal(pillar.id, {
                                  slug: sanitizeSeoSlug(e.target.value),
                                })
                              }
                              className="w-full bg-white border border-slate-200 rounded-2xl px-4 py-3 text-sm font-mono font-bold text-blue-600 outline-none focus:border-blue-500"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          <div className="space-y-1.5">
                            <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest pl-1">
                              H1 de la Página Pilar
                            </label>
                            <input
                              type="text"
                              value={pillar.title}
                              onChange={(e) =>
                                updatePillarLocal(pillar.id, { title: e.target.value })
                              }
                              className="w-full bg-white border border-slate-200 rounded-2xl px-4 py-3 text-sm font-bold text-[#0F172A] outline-none focus:border-blue-500"
                            />
                          </div>

                          <div className="space-y-1.5">
                            <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest pl-1">
                              Title Tag SEO
                            </label>
                            <input
                              type="text"
                              value={pillar.metaTitle}
                              onChange={(e) =>
                                updatePillarLocal(pillar.id, { metaTitle: e.target.value })
                              }
                              className="w-full bg-white border border-slate-200 rounded-2xl px-4 py-3 text-sm font-bold text-[#0F172A] outline-none focus:border-blue-500"
                            />
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest pl-1">
                            Guía Completa del Barrio (Seguridad, Colegios, Accesos, Estilo de Vida)
                          </label>
                          <textarea
                            rows={6}
                            value={pillar.guideText}
                            onChange={(e) =>
                              updatePillarLocal(pillar.id, { guideText: e.target.value })
                            }
                            placeholder="Redacta una guía atemporal del barrio que posicione todo el año y empuje autoridad hacia cada propiedad individual..."
                            className="w-full bg-white border border-slate-200 rounded-2xl px-5 py-4 text-sm font-medium text-slate-700 outline-none focus:border-blue-500 resize-y"
                          />
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between">
                              <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest pl-1">
                                Imagen de Portada (.webp &lt; 150 KB)
                              </label>
                              {webpMetaInfo[`pillar_${pillar.id}`] && (
                                <span className="text-[10px] font-bold text-emerald-700">
                                  {webpMetaInfo[`pillar_${pillar.id}`]}
                                </span>
                              )}
                            </div>
                            <div className="flex gap-2">
                              <input
                                type="text"
                                value={pillar.coverImage || ''}
                                onChange={(e) =>
                                  updatePillarLocal(pillar.id, { coverImage: e.target.value })
                                }
                                placeholder="https://..."
                                className="flex-1 bg-white border border-slate-200 rounded-xl px-4 py-2.5 text-xs font-bold text-blue-600 outline-none"
                              />
                              <label className="px-4 py-2.5 bg-[#0F172A] text-white rounded-xl text-[11px] font-black uppercase tracking-wider flex items-center gap-1.5 cursor-pointer shrink-0">
                                {uploadingPillarCoverId === pillar.id ? (
                                  <Loader2 size={14} className="animate-spin" />
                                ) : (
                                  <Upload size={14} />
                                )}
                                .webp
                                <input
                                  type="file"
                                  accept="image/*"
                                  className="hidden"
                                  onChange={(e) => {
                                    const file = e.target.files?.[0];
                                    if (file) handleUploadPillarCover(file, pillar);
                                  }}
                                />
                              </label>
                            </div>
                          </div>

                          <div className="space-y-1.5">
                            <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest pl-1">
                              Etiqueta ALT Portada + Meta Descripción
                            </label>
                            <input
                              type="text"
                              value={pillar.coverImageAlt || ''}
                              onChange={(e) =>
                                updatePillarLocal(pillar.id, { coverImageAlt: e.target.value })
                              }
                              placeholder="ALT: Vista panorámica de casas en [Barrio]"
                              className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2.5 text-xs font-semibold text-slate-700 outline-none mb-2"
                            />
                            <input
                              type="text"
                              value={pillar.metaDescription}
                              onChange={(e) =>
                                updatePillarLocal(pillar.id, { metaDescription: e.target.value })
                              }
                              placeholder="Meta descripción SEO (120–160 caracteres)"
                              className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2.5 text-xs font-medium text-slate-700 outline-none"
                            />
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* SECTION 3: SITEMAP XML & CHECKLIST TÉCNICO */}
      {sectionTab === 'checklist' && (
        <div className="space-y-6">
          <div className="bg-white rounded-[32px] border border-slate-200/80 p-8 space-y-6 shadow-sm">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-slate-100">
              <div className="space-y-1">
                <span className="text-[10px] font-black uppercase tracking-widest text-blue-600">
                  Google Search Console
                </span>
                <h3 className="text-2xl font-black text-[#0F172A] uppercase italic tracking-tight">
                  Sitemap XML Dinámico en Tiempo Real
                </h3>
                <p className="text-xs text-slate-500 font-medium">
                  Se actualiza automáticamente cada vez que guardas una landing de propiedad o una
                  página pilar de barrio.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => copyText(sitemapUrl, 'sitemap', 'URL de Sitemap XML copiada')}
                  className="px-5 py-3 bg-blue-50 hover:bg-blue-100 text-blue-600 rounded-2xl text-xs font-black uppercase tracking-wider flex items-center gap-2 cursor-pointer"
                >
                  {copiedId === 'sitemap' ? <Check size={15} /> : <Copy size={15} />}
                  Copiar Sitemap URL
                </button>
                <a
                  href="/sitemap.xml"
                  target="_blank"
                  rel="noreferrer"
                  className="px-5 py-3 bg-[#0F172A] hover:bg-blue-600 text-white rounded-2xl text-xs font-black uppercase tracking-wider flex items-center gap-2"
                >
                  <ExternalLink size={15} /> Ver XML en Vivo
                </a>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 font-mono text-xs text-blue-700 break-all">
              {sitemapUrl}
            </div>

            {/* Technical Checklist */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {[
                {
                  title: 'Pre-renderizado SSR HTML en Servidor',
                  desc: 'El servidor inyecta <title>, OpenGraph, Schema JSON-LD y el contenido semántico (H1, texto hiperlocal, entorno y FAQ) en el HTML inicial para bots de Google e IA.',
                },
                {
                  title: 'Datos Estructurados Schema JSON-LD',
                  desc: 'Inyección automática de SingleFamilyResidence + Offer (precio, moneda, stock/vendida, m², ambientes, GeoCoordinates), BreadcrumbList y FAQPage.',
                },
                {
                  title: 'Optimización WebP (< 150 KB) + ALT Descriptivos',
                  desc: 'Pipeline automático que convierte imágenes a .webp bajo 150 KB con nombres SEO reales y etiqueta alt descriptiva por foto.',
                },
                {
                  title: 'Estrategia Anti-404 & Páginas Pilar de Barrio',
                  desc: 'Las propiedades vendidas conservan la URL mostrando propiedades similares del barrio (o redirección 301 opcional) y enlazan a su página pilar fija.',
                },
              ].map((check) => (
                <div
                  key={check.title}
                  className="p-5 rounded-2xl bg-emerald-50/50 border border-emerald-200/80 flex items-start gap-3"
                >
                  <CheckCircle2 size={20} className="text-emerald-600 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <h4 className="text-xs font-black uppercase tracking-wider text-emerald-950">
                      {check.title}
                    </h4>
                    <p className="text-xs text-emerald-900/75 font-medium leading-relaxed">
                      {check.desc}
                    </p>
                  </div>
                </div>
              ))}
            </div>

            {/* Active URLs Preview */}
            <div className="space-y-3 pt-2">
              <h4 className="text-xs font-black uppercase tracking-widest text-slate-400">
                URLs Indexables Activas de {selectedClient?.name || 'este cliente'} (
                {items.filter((i) => i.seo?.indexingEnabled !== false).length + pillars.length})
              </h4>
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-2xl overflow-hidden">
                {items
                  .filter((i) => i.seo?.indexingEnabled !== false)
                  .map((i) => (
                    <div
                      key={i.id}
                      className="px-4 py-3 bg-white flex items-center justify-between gap-4 text-xs"
                    >
                      <span className="font-mono text-blue-600 truncate">
                        /propiedades/{sanitizeSeoSlug(i.slug || i.id)}
                      </span>
                      <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 shrink-0">
                        Propiedad ({i.seo?.commercialStatus || 'disponible'})
                      </span>
                    </div>
                  ))}
                {pillars.map((pl) => (
                  <div
                    key={pl.id}
                    className="px-4 py-3 bg-slate-50/70 flex items-center justify-between gap-4 text-xs"
                  >
                    <span className="font-mono text-emerald-700 truncate">/{pl.slug}</span>
                    <span className="text-[10px] font-black uppercase tracking-wider text-emerald-600 shrink-0">
                      Página Pilar Barrio
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Property Preview Modal */}
      <AnimatePresence>
        {previewProperty && (
          <PropertyShowcase
            property={previewProperty}
            clientId={previewProperty.clientId}
            quarter={activeQuarter}
            onClose={() => setPreviewProperty(null)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
