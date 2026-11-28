import { CalendarContent, CalendarSprint, Campaign, Client, Quarter } from '../types';
import { standardizeDate } from './dateUtils';

export const normalizeQuarter = (raw?: string | null): Quarter | null => {
  if (!raw || typeof raw !== 'string') return null;
  const upper = raw.trim().toUpperCase();
  if (upper === 'Q1' || upper === 'Q2' || upper === 'Q3' || upper === 'Q4') {
    return upper as Quarter;
  }
  const match = upper.match(/(?:^|[^A-Z0-9])Q([1-4])(?:[^0-9]|$)/) || upper.match(/Q([1-4])/);
  if (match) {
    return `Q${match[1]}` as Quarter;
  }
  return null;
};

export const inferQuarterFromSprints = (sprints?: CalendarSprint[]): Quarter | null => {
  if (!Array.isArray(sprints) || sprints.length === 0) return null;
  const counts: Record<Quarter, number> = { Q1: 0, Q2: 0, Q3: 0, Q4: 0 };

  const addDate = (rawDate?: string) => {
    if (!rawDate) return;
    const iso = standardizeDate(rawDate);
    if (!iso) return;
    const parts = iso.split('-');
    if (parts.length < 2) return;
    const month = parseInt(parts[1], 10);
    if (isNaN(month) || month < 1 || month > 12) return;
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
        addDate(content?.sampleDate);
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

  return inferQuarterFromSprints(camp.sprints);
};

export const matchesCampaignQuarter = (camp?: Partial<Campaign> | null, activeQuarter?: Quarter | string | null): boolean => {
  if (!activeQuarter) return true;
  if (!camp) return false;
  const normalizedActive = normalizeQuarter(activeQuarter) || activeQuarter;
  return resolveCampaignQuarter(camp) === normalizedActive;
};

const extractClientHintFromCampaignId = (campId?: string): string => {
  if (!campId || !campId.startsWith('campaign_')) return '';
  const withoutPrefix = campId.slice('campaign_'.length);
  return withoutPrefix.replace(/_Q[1-4]$/i, '').trim();
};

export const resolveClientForCampaign = (camp: Partial<Campaign> | undefined | null, clients: Client[]): Client | undefined => {
  if (!camp || !Array.isArray(clients) || clients.length === 0) return undefined;
  const candidates = [
    (camp.clientId || '').trim(),
    extractClientHintFromCampaignId(camp.id),
  ].filter(Boolean);

  for (const raw of candidates) {
    const lower = raw.toLowerCase();
    const matched = clients.find(
      (c) =>
        c.id === raw ||
        (c.name && c.name.trim().toLowerCase() === lower) ||
        (c.fantasyName && c.fantasyName.trim().toLowerCase() === lower)
    );
    if (matched) return matched;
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
  const lowerTarget = trimmedTarget.toLowerCase();

  const resolvedTarget =
    targetClientObj ||
    clients.find(
      (c) =>
        c.id === trimmedTarget ||
        (c.name && c.name.trim().toLowerCase() === lowerTarget) ||
        (c.fantasyName && c.fantasyName.trim().toLowerCase() === lowerTarget)
    );

  const resolvedCampClient = resolveClientForCampaign(camp, clients);
  if (resolvedTarget && resolvedCampClient) {
    return resolvedTarget.id === resolvedCampClient.id;
  }

  const rawCampClient = (camp.clientId || '').trim();
  const lowerCampClient = rawCampClient.toLowerCase();

  if (rawCampClient === trimmedTarget || lowerCampClient === lowerTarget) return true;
  if (resolvedTarget) {
    if (rawCampClient === resolvedTarget.id) return true;
    if (resolvedTarget.name && lowerCampClient === resolvedTarget.name.trim().toLowerCase()) return true;
    if (resolvedTarget.fantasyName && lowerCampClient === resolvedTarget.fantasyName.trim().toLowerCase()) return true;
  }

  const hint = extractClientHintFromCampaignId(camp.id);
  if (hint) {
    const lowerHint = hint.toLowerCase();
    if (lowerHint === lowerTarget) return true;
    if (resolvedTarget && (hint === resolvedTarget.id || lowerHint === resolvedTarget.name?.trim().toLowerCase() || lowerHint === resolvedTarget.fantasyName?.trim().toLowerCase())) {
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

export const deduplicateSprintsList = (sprints: CalendarSprint[]): CalendarSprint[] => {
  const seenSprintIds = new Set<string>();
  const seenGlobalContentIds = new Set<string>();
  const result: CalendarSprint[] = [];

  for (const sprint of sprints) {
    if (!sprint || !sprint.id) continue;
    if (seenSprintIds.has(sprint.id)) continue;
    seenSprintIds.add(sprint.id);

    result.push({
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
    });
  }

  return result;
};

export const mergeDuplicateCampaigns = (campaignsList: Campaign[], clients: Client[]): Campaign[] => {
  const grouped = new Map<string, Campaign[]>();

  campaignsList.forEach((camp) => {
    if (!camp) return;
    const canonicalClient = getCanonicalCampaignClientId(camp, clients);
    if (!canonicalClient) return;
    const resolvedQ = resolveCampaignQuarter(camp);
    const key = `${canonicalClient.toLowerCase()}::${resolvedQ || camp.id}`;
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
        if (!existingSp || countSprintContents(sp) > countSprintContents(existingSp)) {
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
