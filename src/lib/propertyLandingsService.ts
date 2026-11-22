import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  setDoc,
  where,
} from 'firebase/firestore';
import { auth, db } from '../services/firebase';
import { FS_TTL_OPERATIONAL, getDocsSmart, invalidateFsCache } from '../services/firestoreCache';
import {
  AgentLandingPage,
  NeighborhoodPillarPage,
  PropertyLandingPage,
  ShowcaseProperty,
} from '../types';
import {
  buildNeighborhoodPillarSlug,
  generatePropertySeoDefaults,
  sanitizeSeoSlug,
} from './seoUtils';

const COLLECTION_NAME = 'property_landings';
const PILLARS_COLLECTION = 'neighborhood_pillars';

enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

function handlePropertyFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

const normalizePropertyLanding = (
  raw: Partial<ShowcaseProperty> & { id: string },
  clientId: string,
  clientName?: string
): PropertyLandingPage => {
  const seoDefaults = generatePropertySeoDefaults(raw, clientName);
  const cleanSlug =
    sanitizeSeoSlug(raw.slug || seoDefaults.slug || raw.name || raw.id) || `propiedad-${raw.id}`;
  return {
    ...raw,
    id: raw.id,
    clientId: raw.clientId || clientId,
    slug: cleanSlug,
    isPublished: raw.isPublished ?? true,
    name: raw.name || 'Nueva Propiedad',
    location: raw.location || '',
    description: raw.description || '',
    mainVideoUrl: raw.mainVideoUrl || raw.horizontalVideoUrl || '',
    horizontalVideoUrl: raw.horizontalVideoUrl || raw.mainVideoUrl || '',
    thumbnail: raw.thumbnail || '',
    photos: Array.isArray(raw.photos) ? raw.photos : Array(10).fill(''),
    reels: Array.isArray(raw.reels) ? raw.reels : Array(10).fill(''),
    specs: {
      area: raw.specs?.area || '',
      rooms: raw.specs?.rooms || '',
      bathrooms: raw.specs?.bathrooms || '',
      extra: raw.specs?.extra || '',
    },
    directorComment: raw.directorComment || '',
    producerTestimony: raw.producerTestimony || '',
    producerName: raw.producerName || 'ESTUDIO COACH TEAM',
    year: raw.year || new Date().getFullYear().toString(),
    seo: {
      metaTitle: raw.seo?.metaTitle || seoDefaults.metaTitle,
      metaDescription: raw.seo?.metaDescription || seoDefaults.metaDescription,
      h1Title: raw.seo?.h1Title || seoDefaults.h1Title,
      city: raw.seo?.city ?? seoDefaults.city,
      neighborhood: raw.seo?.neighborhood ?? seoDefaults.neighborhood,
      keyDifferential: raw.seo?.keyDifferential || '',
      keywords: raw.seo?.keywords?.length ? raw.seo.keywords : seoDefaults.keywords,
      ogImageUrl: raw.seo?.ogImageUrl || raw.thumbnail || seoDefaults.ogImageUrl,
      canonicalUrl: raw.seo?.canonicalUrl || '',
      indexingEnabled: raw.seo?.indexingEnabled ?? true,
      propertyType: raw.seo?.propertyType || 'Casa',
      operationType: raw.seo?.operationType || 'Venta',
      price: raw.seo?.price || '',
      currency: raw.seo?.currency || 'USD',
      thumbnailAlt: raw.seo?.thumbnailAlt || '',
      photoAlts: Array.isArray(raw.seo?.photoAlts) ? raw.seo.photoAlts : Array(10).fill(''),
      hyperlocalEditorial: raw.seo?.hyperlocalEditorial || '',
      connectivitySummary: raw.seo?.connectivitySummary || '',
      pointsOfInterest: Array.isArray(raw.seo?.pointsOfInterest) ? raw.seo.pointsOfInterest : [],
      latitude: raw.seo?.latitude || '',
      longitude: raw.seo?.longitude || '',
      mapEmbedQuery: raw.seo?.mapEmbedQuery || '',
      faqs: Array.isArray(raw.seo?.faqs) ? raw.seo.faqs : [],
      commercialStatus: raw.seo?.commercialStatus || 'disponible',
      soldRedirectUrl: raw.seo?.soldRedirectUrl || '',
    },
  };
};

export async function fetchClientPropertyLandings(
  clientId: string,
  clientName?: string,
  options?: { forceRefresh?: boolean }
): Promise<PropertyLandingPage[]> {
  if (!clientId || clientId === 'all') return [];

  let standaloneDocs: PropertyLandingPage[] = [];
  try {
    const q = query(collection(db, COLLECTION_NAME), where('clientId', '==', clientId));
    standaloneDocs = await getDocsSmart<PropertyLandingPage>(
      q,
      `property_landings_${clientId}`,
      { ttlMs: FS_TTL_OPERATIONAL, forceRefresh: options?.forceRefresh }
    );
  } catch (error) {
    handlePropertyFirestoreError(error, OperationType.LIST, COLLECTION_NAME);
  }

  if (standaloneDocs.length > 0) {
    return standaloneDocs
      .map((d) => normalizePropertyLanding(d, clientId, clientName))
      .sort((a, b) =>
        (b.updatedAt || b.createdAt || '').localeCompare(a.updatedAt || a.createdAt || '')
      );
  }

  // Legacy migration: import any existing properties stored inside landings.propertyCatalog.properties
  try {
    const landingQ = query(collection(db, 'landings'), where('clientId', '==', clientId));
    const landingDocs = await getDocsSmart<AgentLandingPage>(
      landingQ,
      `landings_${clientId}`,
      { ttlMs: FS_TTL_OPERATIONAL }
    );
    const legacyProps = landingDocs[0]?.propertyCatalog?.properties || [];
    const realLegacy = legacyProps.filter(
      (p) => !(p.id === '1' && p.name === 'Residencia Los Olivos' && legacyProps.length === 1)
    );
    if (realLegacy.length === 0) return [];

    const now = new Date().toISOString();
    const migrated: PropertyLandingPage[] = [];
    for (const lp of realLegacy) {
      const propId =
        lp.id && lp.id !== '1'
          ? lp.id
          : `prop_${clientId}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const item = normalizePropertyLanding(
        {
          ...lp,
          id: propId,
          clientId,
          createdAt: now,
          updatedAt: now,
        },
        clientId,
        clientName
      );
      await setDoc(doc(db, COLLECTION_NAME, item.id), item);
      migrated.push(item);
    }
    invalidateFsCache(`property_landings_${clientId}`);
    return migrated;
  } catch (err) {
    console.warn('Error checking legacy property catalog migration:', err);
    return [];
  }
}

export async function savePropertyLanding(
  item: PropertyLandingPage
): Promise<{ saved: PropertyLandingPage; slugConflict: boolean }> {
  const cleanSlug = sanitizeSeoSlug(item.slug || item.name || item.id) || `propiedad-${item.id}`;
  try {
    const conflictSnap = await getDocs(
      query(collection(db, COLLECTION_NAME), where('slug', '==', cleanSlug))
    );
    const conflicting = conflictSnap.docs.find((d) => d.id !== item.id);
    if (conflicting) {
      return { saved: item, slugConflict: true };
    }

    const now = new Date().toISOString();
    const payload: PropertyLandingPage = {
      ...item,
      slug: cleanSlug,
      updatedAt: now,
      createdAt: item.createdAt || now,
    };

    await setDoc(doc(db, COLLECTION_NAME, payload.id), payload);
    invalidateFsCache([`property_landings_${payload.clientId}`, 'property_landings_public']);
    return { saved: payload, slugConflict: false };
  } catch (error) {
    handlePropertyFirestoreError(error, OperationType.WRITE, `${COLLECTION_NAME}/${item.id}`);
  }
}

export async function deletePropertyLanding(id: string, clientId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, COLLECTION_NAME, id));
    invalidateFsCache([`property_landings_${clientId}`, 'property_landings_public']);
  } catch (error) {
    handlePropertyFirestoreError(error, OperationType.DELETE, `${COLLECTION_NAME}/${id}`);
  }
}

export async function findPublicPropertyLanding(
  slugOrId: string,
  clientId?: string
): Promise<PropertyLandingPage | null> {
  const normalizedTarget = slugOrId.trim();
  if (!normalizedTarget) return null;

  try {
    const bySlugSnap = await getDocs(
      query(collection(db, COLLECTION_NAME), where('slug', '==', normalizedTarget), limit(1))
    );
    if (!bySlugSnap.empty) {
      const d = bySlugSnap.docs[0];
      const data = d.data() as PropertyLandingPage;
      return normalizePropertyLanding({ ...data, id: d.id }, data.clientId || clientId || '');
    }

    const byIdSnap = await getDocs(
      query(collection(db, COLLECTION_NAME), where('id', '==', normalizedTarget), limit(1))
    );
    if (!byIdSnap.empty) {
      const d = byIdSnap.docs[0];
      const data = d.data() as PropertyLandingPage;
      return normalizePropertyLanding({ ...data, id: d.id }, data.clientId || clientId || '');
    }

    if (clientId) {
      const clientSnap = await getDocs(
        query(collection(db, COLLECTION_NAME), where('clientId', '==', clientId))
      );
      const found = clientSnap.docs.find((d) => {
        const data = d.data() as PropertyLandingPage;
        return (
          d.id === normalizedTarget ||
          sanitizeSeoSlug(data.name || '') === sanitizeSeoSlug(normalizedTarget)
        );
      });
      if (found) {
        const data = found.data() as PropertyLandingPage;
        return normalizePropertyLanding({ ...data, id: found.id }, data.clientId || clientId);
      }
    }

    return null;
  } catch (error) {
    handlePropertyFirestoreError(error, OperationType.GET, COLLECTION_NAME);
  }
}

export async function fetchSimilarPropertiesInNeighborhood(
  current: ShowcaseProperty,
  limitCount = 3
): Promise<PropertyLandingPage[]> {
  if (!current.clientId) return [];
  try {
    const q = query(collection(db, COLLECTION_NAME), where('clientId', '==', current.clientId));
    const snap = await getDocs(q);
    const targetNeighborhood = sanitizeSeoSlug(current.seo?.neighborhood || '');

    const activePeers = snap.docs
      .map((d) =>
        normalizePropertyLanding({ ...(d.data() as any), id: d.id }, current.clientId || '')
      )
      .filter((p) => p.id !== current.id && p.seo?.commercialStatus !== 'vendida');

    const sameBarrio = targetNeighborhood
      ? activePeers.filter(
          (p) =>
            sanitizeSeoSlug(p.seo?.neighborhood || '') === targetNeighborhood ||
            sanitizeSeoSlug(p.location || '').includes(targetNeighborhood)
        )
      : [];

    const others = activePeers.filter((p) => !sameBarrio.some((sb) => sb.id === p.id));
    return [...sameBarrio, ...others].slice(0, limitCount);
  } catch (err) {
    console.warn('Error fetching similar neighborhood properties:', err);
    return [];
  }
}

// --- Neighborhood Pillar Pages (/casas-en-venta-en-[barrio]) ---

export async function fetchClientNeighborhoodPillars(
  clientId: string
): Promise<NeighborhoodPillarPage[]> {
  if (!clientId || clientId === 'all') return [];
  try {
    const q = query(collection(db, PILLARS_COLLECTION), where('clientId', '==', clientId));
    const docs = await getDocsSmart<NeighborhoodPillarPage>(q, `pillars_${clientId}`, {
      ttlMs: FS_TTL_OPERATIONAL,
    });
    return docs.sort((a, b) =>
      (b.updatedAt || b.createdAt || '').localeCompare(a.updatedAt || a.createdAt || '')
    );
  } catch (error) {
    handlePropertyFirestoreError(error, OperationType.LIST, PILLARS_COLLECTION);
  }
}

export async function saveNeighborhoodPillar(
  pillar: NeighborhoodPillarPage
): Promise<{ saved: NeighborhoodPillarPage; slugConflict: boolean }> {
  const cleanSlug =
    sanitizeSeoSlug(pillar.slug) || buildNeighborhoodPillarSlug(pillar.neighborhood);
  try {
    const conflictSnap = await getDocs(
      query(collection(db, PILLARS_COLLECTION), where('slug', '==', cleanSlug))
    );
    const conflicting = conflictSnap.docs.find((d) => d.id !== pillar.id);
    if (conflicting) {
      return { saved: pillar, slugConflict: true };
    }

    const now = new Date().toISOString();
    const payload: NeighborhoodPillarPage = {
      ...pillar,
      slug: cleanSlug,
      updatedAt: now,
      createdAt: pillar.createdAt || now,
    };
    await setDoc(doc(db, PILLARS_COLLECTION, payload.id), payload);
    invalidateFsCache(`pillars_${payload.clientId}`);
    return { saved: payload, slugConflict: false };
  } catch (error) {
    handlePropertyFirestoreError(error, OperationType.WRITE, `${PILLARS_COLLECTION}/${pillar.id}`);
  }
}

export async function deleteNeighborhoodPillar(id: string, clientId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, PILLARS_COLLECTION, id));
    invalidateFsCache(`pillars_${clientId}`);
  } catch (error) {
    handlePropertyFirestoreError(error, OperationType.DELETE, `${PILLARS_COLLECTION}/${id}`);
  }
}

export async function findPublicNeighborhoodPillar(
  slug: string
): Promise<{ pillar: NeighborhoodPillarPage; properties: PropertyLandingPage[] } | null> {
  const clean = sanitizeSeoSlug(slug);
  if (!clean) return null;

  try {
    const snap = await getDocs(
      query(collection(db, PILLARS_COLLECTION), where('slug', '==', clean), limit(1))
    );
    if (snap.empty) return null;

    const docData = snap.docs[0];
    const pillar = { ...(docData.data() as NeighborhoodPillarPage), id: docData.id };
    const targetBarrio = sanitizeSeoSlug(pillar.neighborhood || '');

    const propsSnap = await getDocs(
      query(collection(db, COLLECTION_NAME), where('clientId', '==', pillar.clientId))
    );
    const properties = propsSnap.docs
      .map((d) => normalizePropertyLanding({ ...(d.data() as any), id: d.id }, pillar.clientId))
      .filter((p) => {
        if (p.seo?.commercialStatus === 'vendida') return false;
        const pBarrio = sanitizeSeoSlug(p.seo?.neighborhood || '');
        const pLoc = sanitizeSeoSlug(p.location || '');
        return !targetBarrio || pBarrio === targetBarrio || pLoc.includes(targetBarrio);
      });

    return { pillar, properties };
  } catch (error) {
    handlePropertyFirestoreError(error, OperationType.GET, PILLARS_COLLECTION);
  }
}
