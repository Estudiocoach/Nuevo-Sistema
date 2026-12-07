import React, { lazy } from 'react';
import { doc, updateDoc } from 'firebase/firestore';
import { toast } from 'sonner';
import { db } from '../services/firebase';
import { invalidateFsCache } from '../services/firestoreCache';
import { matchesCampaignClient } from '../lib/campaignUtils';
import {
  CalendarContent,
  CalendarSprint,
  CalendarWeek,
  Campaign,
  Client,
  ContentMetrics,
  Quarter,
  StoryItem,
} from '../types';

const ContentRankingModal = lazy(() =>
  import('./ContentRankingModal').then((m) => ({ default: m.ContentRankingModal }))
);
const PerformanceModal = lazy(() =>
  import('./PerformanceModal').then((m) => ({ default: m.PerformanceModal }))
);
const StoriesPerformanceModal = lazy(() =>
  import('./StoriesPerformanceModal').then((m) => ({ default: m.StoriesPerformanceModal }))
);
const StoriesRankingModal = lazy(() =>
  import('./StoriesRankingModal').then((m) => ({ default: m.StoriesRankingModal }))
);
const StoriesImportModal = lazy(() =>
  import('./StoriesImportModal').then((m) => ({ default: m.StoriesImportModal }))
);
const PerformanceImportModal = lazy(() =>
  import('./PerformanceImportModal').then((m) => ({ default: m.PerformanceImportModal }))
);

interface StatsPerformanceModalsProps {
  allClientSprints: CalendarSprint[];
  visibleSprints: CalendarSprint[];
  campaigns: Campaign[];
  allCampaigns: Campaign[];
  allClients: Client[];
  selectedClientObj: Client | null;
  activeClientId: string | null;
  activeQuarter: Quarter;
  isRankingModalOpen: boolean;
  onCloseRankingModal: () => void;
  isPerformanceModalOpen: boolean;
  onClosePerformanceModal: () => void;
  isStoriesRankingModalOpen: boolean;
  onCloseStoriesRankingModal: () => void;
  isStoriesPerformanceModalOpen: boolean;
  onCloseStoriesPerformanceModal: () => void;
  isStoriesImportModalOpen: boolean;
  onCloseStoriesImportModal: () => void;
  onOpenStoriesImportModal: () => void;
  onOpenStoriesPerformanceModal: () => void;
  isImportModalOpen: boolean;
  onCloseImportModal: () => void;
  onOpenImportModal: () => void;
  onOpenPerformanceModal: () => void;
  onSelectContent: (content: CalendarContent) => void;
  onSetImporting: (importing: boolean) => void;
  onCampaignsUpdated: (updates: Record<string, { sprints: CalendarSprint[]; dailyMetrics: Record<string, ContentMetrics> }>) => void;
}

export const StatsPerformanceModals: React.FC<StatsPerformanceModalsProps> = ({
  allClientSprints,
  visibleSprints,
  campaigns,
  allCampaigns,
  allClients,
  selectedClientObj,
  activeClientId,
  activeQuarter,
  isRankingModalOpen,
  onCloseRankingModal,
  isPerformanceModalOpen,
  onClosePerformanceModal,
  isStoriesRankingModalOpen,
  onCloseStoriesRankingModal,
  isStoriesPerformanceModalOpen,
  onCloseStoriesPerformanceModal,
  isStoriesImportModalOpen,
  onCloseStoriesImportModal,
  onOpenStoriesImportModal,
  onOpenStoriesPerformanceModal,
  isImportModalOpen,
  onCloseImportModal,
  onOpenImportModal,
  onOpenPerformanceModal,
  onSelectContent,
  onSetImporting,
  onCampaignsUpdated,
}) => {
  return (
    <>
      {isRankingModalOpen && (
        <ContentRankingModal
          isOpen={isRankingModalOpen}
          onClose={onCloseRankingModal}
          contents={(allClientSprints || [])
            .flatMap((s) => (s?.weeks || []).flatMap((w) => w?.contents || []))
            .filter((c) => c.status === 'Publicado' || !!c.metrics)}
          onSelectContent={onSelectContent}
        />
      )}

      {isPerformanceModalOpen && (
        <PerformanceModal
          isOpen={isPerformanceModalOpen}
          onClose={onClosePerformanceModal}
          sprints={allClientSprints}
          contents={(allClientSprints || []).flatMap((s) => (s?.weeks || []).flatMap((w) => w?.contents || []))}
          activeQuarter={activeQuarter}
          onOpenImport={onOpenImportModal}
        />
      )}

      {isStoriesRankingModalOpen && (
        <StoriesRankingModal
          isOpen={isStoriesRankingModalOpen}
          onClose={onCloseStoriesRankingModal}
          stories={(allClientSprints || [])
            .flatMap((s) => (s?.weeks || []).flatMap((w) => w?.storyProposals || []))
            .filter((s) => !!s.metrics)}
        />
      )}

      {isStoriesPerformanceModalOpen && (
        <StoriesPerformanceModal
          isOpen={isStoriesPerformanceModalOpen}
          onClose={onCloseStoriesPerformanceModal}
          sprints={allClientSprints}
          onOpenImport={onOpenStoriesImportModal}
          activeQuarter={activeQuarter}
        />
      )}

      {isStoriesImportModalOpen && (
        <StoriesImportModal
          isOpen={isStoriesImportModalOpen}
          onClose={onCloseStoriesImportModal}
          sprints={visibleSprints}
          activeQuarter={activeQuarter}
          onImport={async (importedData, dailyAggregates) => {
            onSetImporting(true);
            try {
              const updatesByCampaign: Record<string, { sprints: CalendarSprint[]; dailyMetrics: Record<string, ContentMetrics> }> = {};

              const mainCampaign =
                activeClientId === 'all' || !activeClientId
                  ? campaigns.find(() => true)
                  : campaigns.find((c) => matchesCampaignClient(c, activeClientId, allClients, selectedClientObj));

              if (mainCampaign) {
                const processedDailyMetrics = { ...(mainCampaign.dailyMetrics || {}) };
                Object.entries(dailyAggregates).forEach(([date, m]: [string, any]) => {
                  const existing = processedDailyMetrics[date] || {};
                  const oldStoriesViews = existing.storiesViews || 0;
                  const oldStoriesReach = existing.storiesReach || 0;
                  const oldStoriesLikes = existing.storiesLikes || 0;
                  const oldStoriesShares = existing.storiesShares || 0;
                  const oldStoriesReplies = existing.storiesReplies || 0;
                  const oldStoriesFollows = existing.storiesFollows || 0;
                  const oldStoriesSaves = existing.storiesSaves || 0;
                  const oldStoriesClicks = existing.storiesClicks || 0;

                  processedDailyMetrics[date] = {
                    ...existing,
                    views: (existing.views || 0) - oldStoriesViews + m.views,
                    reach: (existing.reach || 0) - oldStoriesReach + m.reach,
                    likes: (existing.likes || 0) - oldStoriesLikes + m.likes,
                    shares: (existing.shares || 0) - oldStoriesShares + m.shares,
                    comments: (existing.comments || 0) - oldStoriesReplies + (m.replies || 0),
                    follows: (existing.follows || 0) - oldStoriesFollows + m.follows,
                    saves: (existing.saves || 0) - oldStoriesSaves + m.saves,
                    clicks: (existing.clicks || 0) - oldStoriesClicks + m.linkClicks,
                    storiesViews: m.views,
                    storiesReach: m.reach,
                    storiesLikes: m.likes,
                    storiesShares: m.shares,
                    storiesReplies: m.replies || 0,
                    storiesFollows: m.follows,
                    storiesSaves: m.saves,
                    storiesClicks: m.linkClicks || 0,
                    interactions:
                      (existing.interactions || 0) -
                      (oldStoriesViews + oldStoriesLikes + oldStoriesShares + oldStoriesReplies + oldStoriesSaves) +
                      (m.views + m.likes + m.shares + (m.replies || 0) + m.saves),
                  };
                });

                updatesByCampaign[mainCampaign.id] = {
                  sprints: JSON.parse(JSON.stringify(mainCampaign.sprints)),
                  dailyMetrics: processedDailyMetrics,
                };
              }

              for (const item of importedData) {
                const { metrics, weekId, sprintId } = item;
                const campaign = allCampaigns.find((c) => c.sprints.some((s) => s.id === sprintId));

                if (campaign) {
                  if (!updatesByCampaign[campaign.id]) {
                    updatesByCampaign[campaign.id] = {
                      sprints: JSON.parse(JSON.stringify(campaign.sprints)),
                      dailyMetrics: campaign.dailyMetrics || {},
                    };
                  }

                  updatesByCampaign[campaign.id].sprints = updatesByCampaign[campaign.id].sprints.map((s: CalendarSprint) => {
                    if (s.id !== sprintId) return s;

                    return {
                      ...s,
                      weeks: s.weeks.map((w: CalendarWeek) => {
                        const fullWeekId = `${s.id}-${w.weekNumber}`;
                        if (fullWeekId !== weekId) return w;

                        const existingProposals = w.storyProposals || [];
                        const existingIndex = existingProposals.findIndex((sp: StoryItem) => sp.publishDate === metrics.date);

                        if (existingIndex >= 0) {
                          const existing = existingProposals[existingIndex];
                          existingProposals[existingIndex] = {
                            ...existing,
                            status: 'Publicado',
                            publishDate: metrics.date,
                            metrics: {
                              ...existing.metrics,
                              views: metrics.views,
                              reach: metrics.reach,
                              likes: metrics.likes,
                              shares: metrics.shares,
                              comments: metrics.replies,
                              profileVisits: metrics.profileVisits,
                              navigation: metrics.navigation,
                              clicks: metrics.linkClicks,
                              stickerTaps: metrics.stickerTaps,
                              follows: metrics.follows,
                              interactions:
                                (metrics.replies || 0) + (metrics.likes || 0) + (metrics.shares || 0) + (metrics.linkClicks || 0),
                            },
                          };
                        } else {
                          existingProposals.push({
                            id: `story-imported-${Date.now()}-${Math.random()}`,
                            title: `Story Importada ${metrics.date}`,
                            copy: metrics.description || 'Contenido importado de Meta',
                            status: 'Publicado',
                            publishDate: metrics.date,
                            metrics: {
                              views: metrics.views,
                              reach: metrics.reach,
                              likes: metrics.likes,
                              shares: metrics.shares,
                              comments: metrics.replies,
                              profileVisits: metrics.profileVisits,
                              navigation: metrics.navigation,
                              clicks: metrics.linkClicks,
                              stickerTaps: metrics.stickerTaps,
                              follows: metrics.follows,
                              interactions:
                                (metrics.replies || 0) + (metrics.likes || 0) + (metrics.shares || 0) + (metrics.linkClicks || 0),
                            },
                          });
                        }

                        return { ...w, storyProposals: existingProposals };
                      }),
                    };
                  });
                }
              }

              const updatePromises = Object.entries(updatesByCampaign).map(([campaignId, data]) =>
                updateDoc(doc(db, 'campaigns', campaignId), {
                  sprints: data.sprints,
                  dailyMetrics: data.dailyMetrics,
                })
              );
              await Promise.all(updatePromises);
              invalidateFsCache('campaigns');
              onCampaignsUpdated(updatesByCampaign);
              toast.success('Métricas de historias sincronizadas por semana');
              onCloseStoriesImportModal();
              onOpenStoriesPerformanceModal();
            } catch (error) {
              console.error('Error importing story metrics:', error);
              toast.error('Error al sincronizar historias');
            } finally {
              onSetImporting(false);
            }
          }}
        />
      )}

      {isImportModalOpen && (
        <PerformanceImportModal
          isOpen={isImportModalOpen}
          onClose={onCloseImportModal}
          posts={(visibleSprints || []).flatMap((s) => (s?.weeks || []).flatMap((w) => w?.contents || []))}
          activeQuarter={activeQuarter}
          onImport={async (importedData, dailyAggregates) => {
            onSetImporting(true);
            try {
              const updatesByCampaign: Record<string, { sprints: CalendarSprint[]; dailyMetrics: Record<string, ContentMetrics> }> = {};

              const mainCampaign =
                activeClientId === 'all' || !activeClientId
                  ? campaigns.find(() => true)
                  : campaigns.find((c) => matchesCampaignClient(c, activeClientId, allClients, selectedClientObj));

              if (mainCampaign) {
                const processedDailyMetrics = { ...(mainCampaign.dailyMetrics || {}) };
                Object.entries(dailyAggregates).forEach(([date, m]: [string, any]) => {
                  const existing = processedDailyMetrics[date] || {};
                  processedDailyMetrics[date] = {
                    ...existing,
                    views: (existing.views || 0) - (existing.feedViews || existing.views || 0) + m.views,
                    reach: (existing.reach || 0) - (existing.feedReach || existing.reach || 0) + m.reach,
                    feedViews: m.views,
                    feedReach: m.reach,
                    feedLikes: m.likes,
                    feedShares: m.shares,
                    feedComments: m.comments || 0,
                    feedFollows: m.follows,
                    feedSaves: m.saves,
                    feedClicks: m.clicks || 0,
                    likes: (existing.likes || 0) - (existing.feedLikes || existing.likes || 0) + m.likes,
                    shares: (existing.shares || 0) - (existing.feedShares || existing.shares || 0) + m.shares,
                    comments: (existing.comments || 0) - (existing.feedComments || existing.comments || 0) + (m.comments || 0),
                    follows: (existing.follows || 0) - (existing.feedFollows || existing.follows || 0) + m.follows,
                    saves: (existing.saves || 0) - (existing.feedSaves || existing.saves || 0) + (m.saves || 0),
                    clicks: (existing.clicks || 0) - (existing.feedClicks || existing.clicks || 0) + (m.clicks || 0),
                    interactions:
                      (existing.interactions || 0) -
                      ((existing.feedViews || existing.views || 0) +
                        (existing.feedLikes || existing.likes || 0) +
                        (existing.feedShares || existing.shares || 0) +
                        (existing.feedComments || existing.comments || 0) +
                        (existing.feedSaves || existing.saves || 0)) +
                      ((m.views || 0) + (m.likes || 0) + (m.shares || 0) + (m.comments || 0) + (m.saves || 0)),
                  };
                });

                updatesByCampaign[mainCampaign.id] = {
                  sprints: JSON.parse(JSON.stringify(mainCampaign.sprints)),
                  dailyMetrics: processedDailyMetrics,
                };
              }

              for (const item of importedData) {
                const { metrics, postId } = item;
                const campaign = allCampaigns.find((c) =>
                  c.sprints.some((s) => s.weeks.some((w) => w.contents.some((cp) => cp.id === postId)))
                );

                if (campaign) {
                  if (!updatesByCampaign[campaign.id]) {
                    updatesByCampaign[campaign.id] = {
                      sprints: JSON.parse(JSON.stringify(campaign.sprints)),
                      dailyMetrics: campaign.dailyMetrics || {},
                    };
                  }

                  updatesByCampaign[campaign.id].sprints = updatesByCampaign[campaign.id].sprints.map((s: CalendarSprint) => ({
                    ...s,
                    weeks: s.weeks.map((w: CalendarWeek) => ({
                      ...w,
                      contents: w.contents.map((cp: CalendarContent) => {
                        if (cp.id === postId) {
                          return {
                            ...cp,
                            publishDate: metrics.date,
                            metrics: {
                              ...cp.metrics,
                              views: metrics.views,
                              reach: metrics.reach,
                              likes: metrics.likes,
                              comments: metrics.comments,
                              interactions: metrics.comments + metrics.likes + metrics.shares + (metrics.saves || 0),
                              shares: metrics.shares,
                              follows: metrics.follows,
                              saves: metrics.saves,
                              clicks: cp.metrics?.clicks ?? 0,
                            },
                          };
                        }
                        return cp;
                      }),
                    })),
                  }));
                }
              }

              const updatePromises = Object.entries(updatesByCampaign).map(([campaignId, data]) =>
                updateDoc(doc(db, 'campaigns', campaignId), {
                  sprints: data.sprints,
                  dailyMetrics: data.dailyMetrics,
                })
              );

              await Promise.all(updatePromises);
              invalidateFsCache('campaigns');
              onCampaignsUpdated(updatesByCampaign);

              toast.success('Métricas importadas correctamente');
              onCloseImportModal();
              onOpenPerformanceModal();
            } catch (error) {
              console.error('Error importing metrics:', error);
              toast.error('Error al importar métricas');
            } finally {
              onSetImporting(false);
            }
          }}
        />
      )}
    </>
  );
};
