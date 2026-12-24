import { CalendarContent, CalendarSprint, Campaign, Client, Quarter, User } from '../types';
import { standardizeDate } from './dateUtils';

const normalizeClientText = (raw?: string | null): string => {
  if (!raw || typeof raw !== 'string') return '';
  return raw
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
};

export const normalizeQuarter = (raw?: string | null): Quarter | null => {
  if (!raw || typeof raw !== 'string') return null;
  const upper = raw.trim().toUpperCase();
  if (upper === 'Q1' || upper === 'Q2' || upper === 'Q3' || upper === 'Q4') {
    return upper as Quarter;
  }
  const match =
    upper.match(/(?:^|[^A-Z0-9])Q([1-4])(?:[^0-9]|$)/) ||
    upper.match(/Q([1-4])/) ||
    upper.match(/TRIMESTRE\s*([1-4])/) ||
    upper.match(/^([1-4])$/);
  if (match) {
    return `Q${match[1]}` as Quarter;
  }
  return null;
};

export const inferQuarterFromSprints = (sprints?: CalendarSprint[]): Quarter | null => {
  if (!Array.isArray(sprints) || sprints.length === 0) return null;
  const counts: Record<Quarter, number> = { Q1: 0, Q2: 0, Q3: 0, Q4: 0 };

  const addDate = (rawDate?: string) => {
    if (!rawDate || typeof rawDate !== 'string') return;
    let month: number | null = null;
    const iso = standardizeDate(rawDate);
    if (iso) {
      const parts = iso.split('-');
      if (parts.length >= 2) {
        const parsedMonth = parseInt(parts[1], 10);
        if (!isNaN(parsedMonth) && parsedMonth >= 1 && parsedMonth <= 12) {
          month = parsedMonth;
        }
      }
    } else {
      // Fallback for short DD/MM dates without year
      const shortMatch = rawDate.trim().match(/^(\d{1,2})[\/\-](\d{1,2})$/);
      if (shortMatch) {
        const parsedMonth = parseInt(shortMatch[2], 10);
        if (!isNaN(parsedMonth) && parsedMonth >= 1 && parsedMonth <= 12) {
          month = parsedMonth;
        }
      }
    }

    if (!month) return;
    if (month <= 3) counts.Q1 += 1;
    else if (month <= 6) counts.Q2 += 1;
    else if (month <= 9) counts.Q3 += 1;
    else counts.Q4 += 1;
  };

  sprints.forEach((sprint) => {
    addDate(sprint?.startDate);
    addDate(sprint?.endDate);
    (sprint?.weeks || []).forEach((week) => {
      (week?.contents || []).forEach((content) => {
        addDate(content?.publishDate);
        addDate(content?.deliveryDate);
      });
    });
  });

  let bestQuarter: Quarter | null = null;
  let bestCount = 0;
  (['Q1', 'Q2', 'Q3', 'Q4'] as Quarter[]).forEach((q) => {
    if (counts[q] > bestCount) {
      bestCount = counts[q];
      bestQuarter = q;
    }
  });
  return bestQuarter;
};

export const resolveCampaignQuarter = (camp?: Partial<Campaign> | null): Quarter | null => {
  if (!camp) return null;
  const fromField = normalizeQuarter(camp.quarter);
  if (fromField) return fromField;

  if (camp.id) {
    const idMatch = camp.id.match(/(?:^|[_\-\s])(Q[1-4])(?:$|[_\-\s])/i) || camp.id.match(/(Q[1-4])$/i);
    if (idMatch) return idMatch[1].toUpperCase() as Quarter;
  }

  if (camp.name) {
    const nameMatch = camp.name.match(/\b(Q[1-4])\b/i) || camp.name.match(/Q([1-4])/i);
    if (nameMatch) {
      const qNum = nameMatch[1].toUpperCase().startsWith('Q') ? nameMatch[1].toUpperCase() : `Q${nameMatch[1]}`;
      return qNum as Quarter;
    }
  }

  const fromDates = inferQuarterFromSprints(camp.sprints);
  if (fromDates) return fromDates;

  // Final fallback: check sprint titles/goals for explicit Q1-Q4 mention
  for (const sp of camp.sprints || []) {
    const text = `${sp?.name || ''} ${sp?.goal || ''}`;
    const spMatch = text.match(/\b(Q[1-4])\b/i);
    if (spMatch) return spMatch[1].toUpperCase() as Quarter;
  }

  return null;
};

export const matchesCampaignQuarter = (camp?: Partial<Campaign> | null, activeQuarter?: Quarter | string | null): boolean => {
  if (!activeQuarter) return true;
  if (!camp) return false;
  const normalizedActive = normalizeQuarter(activeQuarter) || activeQuarter;
  return resolveCampaignQuarter(camp) === normalizedActive;
};

const extractClientHintFromCampaignId = (campId?: string): string => {
  if (!campId) return '';
  if (campId.startsWith('campaign_')) {
    const withoutPrefix = campId.slice('campaign_'.length);
    return withoutPrefix.replace(/_Q[1-4]$/i, '').trim();
  }
  const qSuffixMatch = campId.match(/^(.+?)_Q[1-4]$/i);
  if (qSuffixMatch) return qSuffixMatch[1].trim();
  return '';
};

export const resolveClientForCampaign = (camp: Partial<Campaign> | undefined | null, clients: Client[]): Client | undefined => {
  if (!camp || !Array.isArray(clients) || clients.length === 0) return undefined;
  const candidates = [
    (camp.clientId || '').trim(),
    extractClientHintFromCampaignId(camp.id),
  ].filter(Boolean);

  // First pass: exact ID match takes top priority
  for (const raw of candidates) {
    const exactIdMatch = clients.find((c) => c.id === raw);
    if (exactIdMatch) return exactIdMatch;
  }

  // Second pass: normalized name / fantasyName match
  for (const raw of candidates) {
    const norm = normalizeClientText(raw);
    if (!norm) continue;
    const matched = clients.find(
      (c) =>
        normalizeClientText(c.name) === norm ||
        normalizeClientText(c.fantasyName) === norm
    );
    if (matched) return matched;
  }

  // Third pass: check if campaign name mentions a client name explicitly
  const normCampName = normalizeClientText(camp.name);
  if (normCampName) {
    const byCampName = clients.find((c) => {
      const n1 = normalizeClientText(c.name);
      const n2 = normalizeClientText(c.fantasyName);
      return (n1 && normCampName.includes(n1)) || (n2 && normCampName.includes(n2));
    });
    if (byCampName) return byCampName;
  }

  return undefined;
};

export const getCanonicalCampaignClientId = (camp: Partial<Campaign>, clients: Client[]): string => {
  const matched = resolveClientForCampaign(camp, clients);
  if (matched) return matched.id;
  return (camp.clientId || '').trim() || extractClientHintFromCampaignId(camp.id);
};

export const matchesCampaignClient = (
  camp: Partial<Campaign> | undefined | null,
  targetClientId: string | null | undefined,
  clients: Client[],
  targetClientObj?: Client | null
): boolean => {
  if (!camp) return false;
  if (!targetClientId || targetClientId === 'all') return true;

  const trimmedTarget = targetClientId.trim();
  const normTarget = normalizeClientText(trimmedTarget);

  if ((camp.clientId || '').trim() === trimmedTarget) return true;

  const resolvedTarget =
    targetClientObj ||
    clients.find(
      (c) =>
        c.id === trimmedTarget ||
        normalizeClientText(c.name) === normTarget ||
        normalizeClientText(c.fantasyName) === normTarget
    );

  const resolvedCampClient = resolveClientForCampaign(camp, clients);
  if (resolvedTarget && resolvedCampClient) {
    if (resolvedTarget.id === resolvedCampClient.id) return true;
    // Also match across duplicate client records sharing identical normalized name/fantasyName
    const targetNames = [normalizeClientText(resolvedTarget.name), normalizeClientText(resolvedTarget.fantasyName)].filter(Boolean);
    const campNames = [normalizeClientText(resolvedCampClient.name), normalizeClientText(resolvedCampClient.fantasyName)].filter(Boolean);
    if (targetNames.some((n) => campNames.includes(n))) return true;
  }

  const rawCampClient = (camp.clientId || '').trim();
  const normCampClient = normalizeClientText(rawCampClient);

  if (rawCampClient === trimmedTarget || (normCampClient && normCampClient === normTarget)) return true;
  if (resolvedTarget) {
    if (rawCampClient === resolvedTarget.id) return true;
    if (resolvedTarget.name && normCampClient === normalizeClientText(resolvedTarget.name)) return true;
    if (resolvedTarget.fantasyName && normCampClient === normalizeClientText(resolvedTarget.fantasyName)) return true;
  }

  const hint = extractClientHintFromCampaignId(camp.id);
  if (hint) {
    const normHint = normalizeClientText(hint);
    if (normHint === normTarget) return true;
    if (
      resolvedTarget &&
      (hint === resolvedTarget.id ||
        normHint === normalizeClientText(resolvedTarget.name) ||
        normHint === normalizeClientText(resolvedTarget.fantasyName))
    ) {
      return true;
    }
  }

  return false;
};

export const countSprintContents = (sprint?: CalendarSprint | null): number => {
  if (!sprint) return 0;
  return (sprint.weeks || []).reduce((acc, w) => acc + (w?.contents?.length || 0), 0);
};

export const countCampaignSprints = (camp?: Partial<Campaign> | null): number => {
  return camp?.sprints?.length || 0;
};

export const countCampaignContents = (camp?: Partial<Campaign> | null): number => {
  if (!camp?.sprints) return 0;
  return camp.sprints.reduce((acc, s) => acc + countSprintContents(s), 0);
};

const getLatestSprintActivityMs = (sprint?: CalendarSprint | null): number => {
  if (!sprint) return 0;
  let latest = 0;
  for (const w of sprint.weeks || []) {
    for (const c of w?.contents || []) {
      const history = c?.statusHistory;
      if (Array.isArray(history) && history.length > 0) {
        const last = history[history.length - 1];
        const ts = last?.timestamp ? Date.parse(last.timestamp) : NaN;
        if (!Number.isNaN(ts) && ts > latest) latest = ts;
      }
    }
  }
  return latest;
};

const isSprintBetterThan = (candidate: CalendarSprint, existing: CalendarSprint): boolean => {
  const countDiff = countSprintContents(candidate) - countSprintContents(existing);
  if (countDiff !== 0) return countDiff > 0;
  return getLatestSprintActivityMs(candidate) > getLatestSprintActivityMs(existing);
};

export const deduplicateSprintsList = (sprints: CalendarSprint[]): CalendarSprint[] => {
  const bestSprintById = new Map<string, CalendarSprint>();
  const order: string[] = [];

  for (const sprint of sprints) {
    if (!sprint || !sprint.id) continue;
    const existing = bestSprintById.get(sprint.id);
    if (!existing) {
      order.push(sprint.id);
      bestSprintById.set(sprint.id, sprint);
    } else if (isSprintBetterThan(sprint, existing)) {
      bestSprintById.set(sprint.id, sprint);
    }
  }

  const seenGlobalContentIds = new Set<string>();
  return order.map((id) => {
    const sprint = bestSprintById.get(id)!;
    return {
      ...sprint,
      weeks: (sprint.weeks || []).map((week) => ({
        ...week,
        contents: (week.contents || []).filter((content: CalendarContent) => {
          if (!content || !content.id) return false;
          if (seenGlobalContentIds.has(content.id)) return false;
          seenGlobalContentIds.add(content.id);
          return true;
        }),
      })),
    };
  });
};

export const mergeDuplicateCampaigns = (campaignsList: Campaign[], clients: Client[]): Campaign[] => {
  const grouped = new Map<string, Campaign[]>();

  campaignsList.forEach((camp) => {
    if (!camp) return;
    const canonicalClient = getCanonicalCampaignClientId(camp, clients);
    if (!canonicalClient && countCampaignSprints(camp) === 0) return;
    const clientBucketKey = canonicalClient ? canonicalClient.toLowerCase() : `__orphan_${camp.id}`;
    const resolvedQ = resolveCampaignQuarter(camp);
    const key = `${clientBucketKey}::${resolvedQ || camp.id}`;
    const bucket = grouped.get(key);
    if (bucket) {
      bucket.push(camp);
    } else {
      grouped.set(key, [camp]);
    }
  });

  const merged: Campaign[] = [];

  grouped.forEach((group) => {
    // Prefer richer campaigns (more contents, then more sprints), only using deterministic ID as tie-breaker
    const sorted = [...group].sort((a, b) => {
      const contentsDiff = countCampaignContents(b) - countCampaignContents(a);
      if (contentsDiff !== 0) return contentsDiff;
      const sprintsDiff = countCampaignSprints(b) - countCampaignSprints(a);
      if (sprintsDiff !== 0) return sprintsDiff;
      const aLatest = Math.max(0, ...(a.sprints || []).map(getLatestSprintActivityMs));
      const bLatest = Math.max(0, ...(b.sprints || []).map(getLatestSprintActivityMs));
      if (bLatest !== aLatest) return bLatest - aLatest;
      const aDet = a.id?.startsWith('campaign_') ? 1 : 0;
      const bDet = b.id?.startsWith('campaign_') ? 1 : 0;
      return bDet - aDet;
    });

    const primary = sorted[0];
    if (sorted.length === 1) {
      const canonicalClient = getCanonicalCampaignClientId(primary, clients);
      const resolvedQ = resolveCampaignQuarter(primary);
      merged.push({
        ...primary,
        clientId: canonicalClient || primary.clientId,
        quarter: resolvedQ || primary.quarter,
        sprints: deduplicateSprintsList(primary.sprints || []),
      });
      return;
    }

    // Merge sprints across docs without losing any sprints/contents from legacy docs
    const sprintMap = new Map<string, CalendarSprint>();
    let combinedDailyMetrics: Record<string, any> = {};

    // Iterate from lowest-priority to highest-priority for dailyMetrics so primary wins on conflict
    for (let i = sorted.length - 1; i >= 0; i--) {
      const docItem = sorted[i];
      if (docItem.dailyMetrics) {
        combinedDailyMetrics = { ...combinedDailyMetrics, ...docItem.dailyMetrics };
      }
    }

    sorted.forEach((docItem) => {
      (docItem.sprints || []).forEach((sp) => {
        if (!sp || !sp.id) return;
        const existingSp = sprintMap.get(sp.id);
        if (!existingSp || isSprintBetterThan(sp, existingSp)) {
          sprintMap.set(sp.id, sp);
        }
      });
    });

    const canonicalClient = getCanonicalCampaignClientId(primary, clients);
    const resolvedQ = resolveCampaignQuarter(primary);

    merged.push({
      ...primary,
      clientId: canonicalClient || primary.clientId,
      quarter: resolvedQ || primary.quarter,
      dailyMetrics: Object.keys(combinedDailyMetrics).length > 0 ? combinedDailyMetrics : primary.dailyMetrics,
      sprints: deduplicateSprintsList(Array.from(sprintMap.values())),
    });
  });

  return merged;
};

const CM_CONTENT_ROLES = ['cm', 'publicador', 'community manager', 'community_manager'];

export const getFilteredUsersForContent = (
  format: string | undefined,
  clientId: string | undefined,
  clients: Client[],
  users: User[],
  currentMemberId?: string
): User[] => {
  const clientObj = clients.find(
    c =>
      c.id === clientId ||
      c.name?.toLowerCase() === clientId?.toLowerCase() ||
      c.fantasyName?.toLowerCase() === clientId?.toLowerCase()
  );
  const assignedIds = clientObj?.assignedUsers || [];

  const fmt = (format || '').toLowerCase();
  const isVideo =
    fmt.includes('reel') ||
    fmt.includes('video') ||
    fmt.includes('youtube') ||
    fmt.includes('tiktok');
  const isStory = fmt.includes('historia');

  return users.filter(u => {
    if (currentMemberId && u.id === currentMemberId) return true;

    const role = (u.role || '').trim().toLowerCase();
    // Always include admin / director (Creative Director)
    if (['admin', 'director', 'director creativo'].includes(role)) return true;

    // If client has assigned users, user must be assigned to this client
    if (assignedIds.length > 0 && !assignedIds.includes(u.id)) {
      return false;
    }

    if (isVideo) {
      return ['editor', 'filmmaker', 'editor de video', ...CM_CONTENT_ROLES].includes(role);
    }
    if (isStory) {
      return CM_CONTENT_ROLES.includes(role);
    }
    // Design / Default (carrusel, foto, simple, etc.)
    return ['designer', 'diseno', 'diseño', 'diseñador', 'disenador', ...CM_CONTENT_ROLES].includes(role);
  });
};

export const getContentCardUrl = (contentId: string): string => {
  const encoded = encodeURIComponent(contentId);
  if (typeof window === 'undefined') return `/tarjeta/${encoded}`;
  return `${window.location.origin}/tarjeta/${encoded}`;
};

export const extractCardIdFromLocation = (
  loc?: { pathname?: string; search?: string }
): string | null => {
  if (typeof window === 'undefined' && !loc) return null;
  const pathname = loc?.pathname ?? window.location.pathname;
  const search = loc?.search ?? window.location.search;

  const pathMatch = pathname.match(/^\/tarjeta\/([^/?#]+)/i);
  if (pathMatch && pathMatch[1]) {
    try {
      const decoded = decodeURIComponent(pathMatch[1]).trim();
      if (decoded) return decoded;
    } catch {
      const raw = pathMatch[1].trim();
      if (raw) return raw;
    }
  }

  const params = new URLSearchParams(search || '');
  const paramId = params.get('card') || params.get('contentId') || params.get('tarjeta');
  return paramId ? paramId.trim() || null : null;
};

export const copyContentCardLink = async (contentId: string): Promise<boolean> => {
  const url = getContentCardUrl(contentId);
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(url);
      return true;
    }
  } catch {
    // Fallback below
  }

  if (typeof document === 'undefined') return false;
  try {
    const textarea = document.createElement('textarea');
    textarea.value = url;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
};

export const orderSprintsByCompletion = (sprints: CalendarSprint[]): CalendarSprint[] => {
  if (!Array.isArray(sprints) || sprints.length <= 1) return sprints;
  const pending: CalendarSprint[] = [];
  const completed: CalendarSprint[] = [];
  for (const sprint of sprints) {
    if (sprint?.status === 'Completado') {
      completed.push(sprint);
    } else {
      pending.push(sprint);
    }
  }
  return [...pending, ...completed];
};


