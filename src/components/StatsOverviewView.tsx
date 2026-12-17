import React, { useMemo } from 'react';
import { motion } from 'motion/react';
import { Eye, Activity, Star, Share2, CheckCircle2, Users, TrendingUp, MousePointerClick } from 'lucide-react';
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip } from 'recharts';
import { CalendarContent, CalendarSprint, Campaign, ContentMetrics, Quarter } from '../types';
import { getDaysInQuarter, standardizeDate } from '../lib/dateUtils';
import { FeedPerformanceSection } from './FeedPerformanceSection';
import { StoriesPerformanceSection } from './StoriesPerformanceSection';
import { matchesCampaignClient, matchesCampaignQuarter, mergeDuplicateCampaigns } from '../lib/campaignUtils';

interface StatsOverviewViewProps {
  allCampaigns: Campaign[];
  allClientSprints: CalendarSprint[];
  activeClientId: string | null;
  activeQuarter: Quarter;
  onSelectContent: (content: CalendarContent) => void;
  onOpenImport: () => void;
  onOpenStoriesImport: () => void;
  onOpenRankingModal: () => void;
  onOpenStoriesRankingModal: () => void;
}

export const StatsOverviewView: React.FC<StatsOverviewViewProps> = ({
  allCampaigns,
  allClientSprints,
  activeClientId,
  activeQuarter,
  onSelectContent,
  onOpenImport,
  onOpenStoriesImport,
  onOpenRankingModal,
  onOpenStoriesRankingModal,
}) => {
  const dailyPerformanceData = useMemo(() => {
    const dailyData: Record<string, any> = {};
    const quarterDays = getDaysInQuarter(activeQuarter);

    quarterDays.forEach((date) => {
      const [y, m, d] = date.split('-').map(Number);
      dailyData[date] = {
        date,
        sortDate: new Date(y, m - 1, d),
        views: 0,
        reach: 0,
        feedViews: 0,
        feedReach: 0,
        feedLikes: 0,
        feedShares: 0,
        feedSaves: 0,
        feedComments: 0,
        feedFollows: 0,
        feedClicks: 0,
        storiesViews: 0,
        storiesReach: 0,
        storiesLikes: 0,
        storiesShares: 0,
        storiesSaves: 0,
        storiesReplies: 0,
        storiesFollows: 0,
        storiesClicks: 0,
        likes: 0,
        shares: 0,
        saves: 0,
        follows: 0,
        comments: 0,
        clicks: 0,
        profileVisits: 0,
        navigation: 0,
        stickerTaps: 0,
        replies: 0,
      };
    });

    const campaignsToProcess =
      activeClientId === 'all' || !activeClientId
        ? allCampaigns.filter((c) => matchesCampaignQuarter(c, activeQuarter))
        : allCampaigns.filter((c) => matchesCampaignClient(c, activeClientId, []) && matchesCampaignQuarter(c, activeQuarter));

    const relevantCampaigns = mergeDuplicateCampaigns(campaignsToProcess, []);

    relevantCampaigns.forEach((campaign) => {
      if (campaign.dailyMetrics) {
        Object.entries(campaign.dailyMetrics as Record<string, ContentMetrics>).forEach(([date, metrics]) => {
          if (dailyData[date]) {
            dailyData[date].views += metrics.views || 0;
            dailyData[date].reach += metrics.reach || 0;
            dailyData[date].feedViews += metrics.feedViews || metrics.views || 0;
            dailyData[date].feedReach += metrics.feedReach || metrics.reach || 0;
            dailyData[date].storiesViews += metrics.storiesViews || 0;
            dailyData[date].storiesReach += metrics.storiesReach || 0;

            dailyData[date].likes += metrics.likes || 0;
            dailyData[date].shares += metrics.shares || 0;
            dailyData[date].saves += metrics.saves || 0;
            dailyData[date].follows += metrics.follows || 0;
            dailyData[date].comments += metrics.comments || 0;
            dailyData[date].clicks += metrics.clicks || 0;

            dailyData[date].feedLikes += metrics.feedLikes || 0;
            dailyData[date].feedShares += metrics.feedShares || 0;
            dailyData[date].feedSaves += metrics.feedSaves || 0;
            dailyData[date].feedComments += metrics.feedComments || 0;
            dailyData[date].feedFollows += metrics.feedFollows || 0;
            dailyData[date].feedClicks += metrics.feedClicks || 0;

            dailyData[date].storiesLikes += metrics.storiesLikes || 0;
            dailyData[date].storiesShares += metrics.storiesShares || 0;
            dailyData[date].storiesSaves += metrics.storiesSaves || 0;
            dailyData[date].storiesReplies += metrics.storiesReplies || 0;
            dailyData[date].storiesFollows += metrics.storiesFollows || 0;
            dailyData[date].storiesClicks += metrics.storiesClicks || 0;

            dailyData[date].profileVisits += metrics.profileVisits || 0;
            dailyData[date].navigation += metrics.navigation || 0;
            dailyData[date].stickerTaps += metrics.stickerTaps || 0;
            dailyData[date].replies += metrics.storiesReplies || metrics.comments || 0;
          }
        });
      }

      const daysWithGlobalMetrics = new Set(Object.keys(campaign.dailyMetrics || {}));

      (campaign.sprints || []).forEach((s) => {
        s.weeks.forEach((w) => {
          w.contents.forEach((content) => {
            if (!content.publishDate) return;
            const date = standardizeDate(content.publishDate, activeQuarter);
            if (date && dailyData[date] && !daysWithGlobalMetrics.has(date)) {
              const m = content.metrics;
              dailyData[date].views += m?.views || 0;
              dailyData[date].reach += m?.reach || 0;
              dailyData[date].feedViews += m?.views || 0;
              dailyData[date].feedReach += m?.reach || 0;

              dailyData[date].likes += m?.likes || 0;
              dailyData[date].feedLikes += m?.likes || 0;

              dailyData[date].shares += m?.shares || 0;
              dailyData[date].feedShares += m?.shares || 0;

              dailyData[date].saves += m?.saves || 0;
              dailyData[date].feedSaves += m?.saves || 0;

              dailyData[date].follows += m?.follows || 0;
              dailyData[date].feedFollows += m?.follows || 0;

              dailyData[date].comments += m?.comments || 0;
              dailyData[date].feedComments += m?.comments || 0;

              dailyData[date].clicks += m?.clicks || 0;
              dailyData[date].feedClicks += m?.clicks || 0;
            }
          });

          const stories = w.storyProposals || [];
          stories.forEach((story) => {
            if (!story.publishDate) return;
            const date = standardizeDate(story.publishDate, activeQuarter);
            if (date && dailyData[date] && !daysWithGlobalMetrics.has(date)) {
              const m = story.metrics;
              dailyData[date].views += m?.views || 0;
              dailyData[date].reach += m?.reach || 0;
              dailyData[date].storiesViews += m?.views || 0;
              dailyData[date].storiesReach += m?.reach || 0;

              dailyData[date].likes += m?.likes || 0;
              dailyData[date].storiesLikes += m?.likes || 0;

              dailyData[date].shares += m?.shares || 0;
              dailyData[date].storiesShares += m?.shares || 0;

              dailyData[date].saves += m?.saves || 0;
              dailyData[date].storiesSaves += m?.saves || 0;

              dailyData[date].follows += m?.follows || 0;
              dailyData[date].storiesFollows += m?.follows || 0;

              dailyData[date].comments += m?.comments || 0;
              dailyData[date].storiesReplies += m?.comments || 0;

              dailyData[date].replies += m?.comments || 0;
              dailyData[date].profileVisits += m?.profileVisits || 0;
              dailyData[date].navigation += m?.navigation || 0;
              dailyData[date].stickerTaps += m?.stickerTaps || 0;

              dailyData[date].clicks += m?.clicks || 0;
              dailyData[date].storiesClicks += m?.clicks || 0;
            }
          });
        });
      });
    });

    return Object.values(dailyData)
      .sort((a, b) => a.sortDate.getTime() - b.sortDate.getTime())
      .map((d) => {
        const [, m, day] = d.date.split('-');
        return {
          name: `${day}/${m}`,
          views: d.views,
          reach: d.reach,
          feedViews: d.feedViews,
          feedReach: d.feedReach,
          feedLikes: d.feedLikes,
          feedShares: d.feedShares,
          feedSaves: d.feedSaves,
          feedComments: d.feedComments,
          feedFollows: d.feedFollows,
          feedClicks: d.feedClicks,
          storiesViews: d.storiesViews,
          storiesReach: d.storiesReach,
          storiesLikes: d.storiesLikes,
          storiesShares: d.storiesShares,
          storiesSaves: d.storiesSaves,
          storiesReplies: d.storiesReplies,
          storiesFollows: d.storiesFollows,
          storiesClicks: d.storiesClicks,
          likes: d.likes,
          shares: d.shares,
          saves: d.saves,
          follows: d.follows,
          comments: d.comments,
          clicks: d.clicks,
          profileVisits: d.profileVisits,
          navigation: d.navigation,
          stickerTaps: d.stickerTaps,
          replies: d.replies,
          fullDate: d.date,
        };
      });
  }, [allCampaigns, activeClientId, activeQuarter]);

  const totals = useMemo(
    () =>
      dailyPerformanceData.reduce(
        (acc, d) => ({
          views: acc.views + (d.views || 0),
          reach: acc.reach + (d.reach || 0),
          feedViews: acc.feedViews + (d.feedViews || 0),
          feedReach: acc.feedReach + (d.feedReach || 0),
          storiesViews: acc.storiesViews + (d.storiesViews || 0),
          storiesReach: acc.storiesReach + (d.storiesReach || 0),
          likes: acc.likes + (d.likes || 0),
          shares: acc.shares + (d.shares || 0),
          saves: acc.saves + (d.saves || 0),
          follows: acc.follows + (d.follows || 0),
        }),
        {
          views: 0,
          reach: 0,
          feedViews: 0,
          feedReach: 0,
          storiesViews: 0,
          storiesReach: 0,
          likes: 0,
          shares: 0,
          saves: 0,
          follows: 0,
        }
      ),
    [dailyPerformanceData]
  );

  const rankedFeedContents = useMemo(
    () =>
      (allClientSprints || [])
        .flatMap((s) => (s?.weeks || []).flatMap((w) => w?.contents || []))
        .filter((c) => c.status === 'Publicado' || !!c.metrics)
        .sort((a, b) => (b.metrics?.views || 0) - (a.metrics?.views || 0)),
    [allClientSprints]
  );

  const rankedStories = useMemo(
    () =>
      (allClientSprints || [])
        .flatMap((s) => (s?.weeks || []).flatMap((w) => w?.storyProposals || []))
        .filter((s) => !!s.metrics)
        .sort((a, b) => (b.metrics?.views || 0) - (a.metrics?.views || 0)),
    [allClientSprints]
  );

  const avgEr =
    totals.views > 0
      ? (((totals.likes + totals.shares + totals.saves) / totals.views) * 100).toFixed(1)
      : '0';

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-6 sm:space-y-8 pb-10">
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
        <div className="bg-white p-5 sm:p-6 rounded-3xl sm:rounded-[32px] border border-[#E2E8F0] shadow-sm relative overflow-hidden group">
          <div className="absolute top-0 right-0 w-24 h-24 bg-blue-50/50 rounded-bl-full -mr-4 -mt-4 transition-transform group-hover:scale-110" />
          <div className="relative z-10">
            <Eye size={20} className="text-blue-600 mb-4" />
            <div className="flex justify-between items-end">
              <div>
                <p className="text-[10px] font-bold text-[#64748B] uppercase tracking-widest mb-1">Views Feed</p>
                <h4 className="text-2xl font-black text-[#0F172A] italic tracking-tighter">
                  {totals.feedViews.toLocaleString()}
                </h4>
              </div>
              <div className="text-right">
                <p className="text-[10px] font-bold text-[#64748B] uppercase tracking-widest mb-1">Stories</p>
                <h4 className="text-2xl font-black text-sky-500 italic tracking-tighter">
                  {totals.storiesViews.toLocaleString()}
                </h4>
              </div>
            </div>
          </div>
        </div>
        <div className="bg-white p-6 rounded-[32px] border border-[#E2E8F0] shadow-sm relative overflow-hidden group">
          <div className="absolute top-0 right-0 w-24 h-24 bg-slate-50/50 rounded-bl-full -mr-4 -mt-4 transition-transform group-hover:scale-110" />
          <div className="relative z-10">
            <Activity size={20} className="text-slate-600 mb-4" />
            <div className="flex justify-between items-end">
              <div>
                <p className="text-[10px] font-bold text-[#64748B] uppercase tracking-widest mb-1">Alcance Feed</p>
                <h4 className="text-2xl font-black text-[#0F172A] italic tracking-tighter">
                  {totals.feedReach.toLocaleString()}
                </h4>
              </div>
              <div className="text-right">
                <p className="text-[10px] font-bold text-[#64748B] uppercase tracking-widest mb-1">Stories</p>
                <h4 className="text-2xl font-black text-cyan-500 italic tracking-tighter">
                  {totals.storiesReach.toLocaleString()}
                </h4>
              </div>
            </div>
          </div>
        </div>
        <div className="bg-white p-6 rounded-[32px] border border-[#E2E8F0] shadow-sm relative overflow-hidden group">
          <div className="absolute top-0 right-0 w-24 h-24 bg-pink-50/50 rounded-bl-full -mr-4 -mt-4 transition-transform group-hover:scale-110" />
          <div className="relative z-10">
            <Star size={20} className="text-pink-600 mb-4" />
            <p className="text-[10px] font-bold text-[#64748B] uppercase tracking-widest mb-1">Likes Acumulados</p>
            <h4 className="text-3xl font-black text-[#0F172A] italic tracking-tighter">
              {totals.likes.toLocaleString()}
            </h4>
          </div>
        </div>
        <div className="bg-white p-6 rounded-[32px] border border-[#E2E8F0] shadow-sm relative overflow-hidden group">
          <div className="absolute top-0 right-0 w-24 h-24 bg-purple-50/50 rounded-bl-full -mr-4 -mt-4 transition-transform group-hover:scale-110" />
          <div className="relative z-10">
            <Share2 size={20} className="text-purple-600 mb-4" />
            <p className="text-[10px] font-bold text-[#64748B] uppercase tracking-widest mb-1">Compartidas</p>
            <h4 className="text-3xl font-black text-[#0F172A] italic tracking-tighter">
              {totals.shares.toLocaleString()}
            </h4>
          </div>
        </div>
        <div className="bg-white p-6 rounded-[32px] border border-[#E2E8F0] shadow-sm relative overflow-hidden group">
          <div className="absolute top-0 right-0 w-24 h-24 bg-amber-50/50 rounded-bl-full -mr-4 -mt-4 transition-transform group-hover:scale-110" />
          <div className="relative z-10">
            <CheckCircle2 size={20} className="text-amber-600 mb-4" />
            <p className="text-[10px] font-bold text-[#64748B] uppercase tracking-widest mb-1">Guardados</p>
            <h4 className="text-3xl font-black text-[#0F172A] italic tracking-tighter">
              {totals.saves.toLocaleString()}
            </h4>
          </div>
        </div>
        <div className="bg-white p-6 rounded-[32px] border border-[#E2E8F0] shadow-sm relative overflow-hidden group">
          <div className="absolute top-0 right-0 w-24 h-24 bg-teal-50/50 rounded-bl-full -mr-4 -mt-4 transition-transform group-hover:scale-110" />
          <div className="relative z-10">
            <Users size={20} className="text-teal-600 mb-4" />
            <p className="text-[10px] font-bold text-[#64748B] uppercase tracking-widest mb-1">Seguimientos</p>
            <h4 className="text-3xl font-black text-[#0F172A] italic tracking-tighter">
              {totals.follows.toLocaleString()}
            </h4>
          </div>
        </div>
        <div className="bg-white p-6 rounded-[32px] border border-[#E2E8F0] shadow-sm relative overflow-hidden group">
          <div className="absolute top-0 right-0 w-24 h-24 bg-emerald-50/50 rounded-bl-full -mr-4 -mt-4 transition-transform group-hover:scale-110" />
          <div className="relative z-10">
            <TrendingUp size={20} className="text-emerald-600 mb-4" />
            <p className="text-[10px] font-bold text-[#64748B] uppercase tracking-widest mb-1">Tasa de Engagement</p>
            <h4 className="text-3xl font-black text-[#0F172A] italic tracking-tighter">{avgEr}%</h4>
          </div>
        </div>
      </div>

      <FeedPerformanceSection data={dailyPerformanceData} posts={rankedFeedContents} onOpenImport={onOpenImport} />

      <StoriesPerformanceSection
        data={dailyPerformanceData}
        stories={rankedStories}
        onOpenImport={onOpenStoriesImport}
      />

      <div className="bg-white p-4 sm:p-6 md:p-8 rounded-3xl sm:rounded-[40px] border border-[#E2E8F0] shadow-sm overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-6 sm:mb-10">
          <div>
            <h4 className="text-lg sm:text-xl font-black text-[#0F172A] uppercase italic tracking-tighter">
              Engagement por Likes
            </h4>
            <p className="text-sm text-[#64748B] font-medium">
              Crecimiento diario de reacciones positivas en el contenido.
            </p>
          </div>
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 rounded-full bg-pink-500" />
              <span className="text-[10px] font-bold text-[#64748B] uppercase">Likes Acumulados</span>
            </div>
          </div>
        </div>

        <div className="h-[300px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={dailyPerformanceData} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="colorLikesGraph" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#EC4899" stopOpacity={0.1} />
                  <stop offset="95%" stopColor="#EC4899" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#F1F5F9" />
              <XAxis
                dataKey="name"
                axisLine={false}
                tickLine={false}
                tick={{ fontSize: 10, fontWeight: 700, fill: '#64748B' }}
                dy={10}
              />
              <YAxis hide />
              <Tooltip
                contentStyle={{
                  borderRadius: '16px',
                  border: 'none',
                  boxShadow: '0 10px 15px -3px rgba(0,0,0,0.1)',
                }}
                labelStyle={{ fontWeight: 800, color: '#1E293B', marginBottom: '4px' }}
              />
              <Area
                type="monotone"
                dataKey="likes"
                name="Likes"
                stroke="#EC4899"
                strokeWidth={3}
                fillOpacity={1}
                fill="url(#colorLikesGraph)"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="bg-white rounded-3xl sm:rounded-[40px] border border-[#E2E8F0] shadow-sm overflow-hidden">
        <div className="p-4 sm:p-6 md:p-8 border-b border-[#F1F5F9] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h4 className="text-lg sm:text-xl font-black text-[#0F172A] uppercase italic tracking-tighter">
              Ranking de Contenido
            </h4>
            <p className="text-xs sm:text-sm text-[#64748B] font-medium">
              Métricas individuales filtradas por mejor rendimiento.
            </p>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[600px] border-collapse">
            <thead>
              <tr className="bg-[#F8FAFC]">
                <th className="px-4 sm:px-8 py-4 text-left text-[10px] font-black text-[#64748B] uppercase tracking-[0.2em]">
                  Contenido
                </th>
                <th className="px-4 py-4 text-center text-[10px] font-black text-[#64748B] uppercase tracking-[0.2em]">
                  Formato
                </th>
                <th className="px-4 py-4 text-right text-[10px] font-black text-[#64748B] uppercase tracking-[0.2em]">
                  Views
                </th>
                <th className="px-4 py-4 text-right text-[10px] font-black text-[#64748B] uppercase tracking-[0.2em]">
                  Likes
                </th>
                <th className="px-4 py-4 text-right text-[10px] font-black text-[#64748B] uppercase tracking-[0.2em]">
                  Engagement
                </th>
                <th className="px-4 py-4 text-right text-[10px] font-black text-[#64748B] uppercase tracking-[0.2em]">
                  Clicks
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9]">
              {rankedFeedContents.slice(0, 5).map((content, idx) => (
                <tr
                  key={`${content.id}-${idx}`}
                  className="hover:bg-slate-50 transition-colors group cursor-pointer"
                  onClick={() => onSelectContent(content)}
                >
                  <td className="px-4 sm:px-8 py-4 sm:py-5">
                    <div className="flex items-center gap-3">
                      <div
                        className={`w-8 h-8 rounded-lg flex items-center justify-center text-white font-black text-[10px] shadow-sm transform group-hover:scale-110 transition-transform ${
                          content.format === 'Reel'
                            ? 'bg-purple-600'
                            : content.format === 'Carrusel'
                              ? 'bg-blue-600'
                              : 'bg-[#1E293B]'
                        }`}
                      >
                        {content.format[0]}
                      </div>
                      <span className="text-sm font-black text-[#0F172A] uppercase tracking-tight">
                        {content.title}
                      </span>
                    </div>
                  </td>
                  <td className="px-4 py-5 text-center">
                    <span className="text-[10px] font-bold text-[#64748B] bg-[#F1F5F9] px-2 py-1 rounded-md uppercase">
                      {content.format}
                    </span>
                  </td>
                  <td className="px-4 py-5 text-right font-black text-sm text-[#0F172A] italic">
                    {(content.metrics?.views || 0).toLocaleString()}
                  </td>
                  <td className="px-4 py-5 text-right font-bold text-sm text-[#64748B]">
                    {(content.metrics?.likes || 0).toLocaleString()}
                  </td>
                  <td className="px-4 py-5 text-right">
                    <div className="flex flex-col items-end">
                      <span className="font-black text-emerald-600 text-sm italic">
                        {(
                          (((content.metrics?.likes || 0) + (content.metrics?.shares || 0)) /
                            Math.max(1, content.metrics?.views || 0)) *
                          100
                        ).toFixed(1)}
                        %
                      </span>
                      <span className="text-[9px] font-bold text-[#94A3B8] uppercase">Engagement</span>
                    </div>
                  </td>
                  <td className="px-4 py-5 text-right">
                    <div className="flex items-center justify-end gap-1 font-bold text-[#2563EB] text-sm">
                      {content.metrics?.clicks || 0} <MousePointerClick size={12} className="opacity-40" />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {rankedFeedContents.length > 5 && (
          <div className="p-4 bg-[#F8FAFC] border-t border-[#F1F5F9] text-center">
            <button
              onClick={onOpenRankingModal}
              className="text-xs font-bold text-[#2563EB] uppercase tracking-widest hover:underline"
            >
              Ver Todo el Contenido
            </button>
          </div>
        )}
      </div>

      <div className="bg-white rounded-3xl sm:rounded-[40px] border border-[#E2E8F0] shadow-sm overflow-hidden">
        <div className="p-4 sm:p-6 md:p-8 border-b border-[#F1F5F9] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h4 className="text-lg sm:text-xl font-black text-[#0F172A] uppercase italic tracking-tighter">
              Ranking de Historias
            </h4>
            <p className="text-xs sm:text-sm text-[#64748B] font-medium">Análisis de alcance y engagement en Stories.</p>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] border-collapse">
            <thead>
              <tr className="bg-[#F8FAFC]">
                <th className="px-4 sm:px-8 py-4 text-left text-[10px] font-black text-[#64748B] uppercase tracking-[0.2em]">
                  Historia
                </th>
                <th className="px-4 py-4 text-right text-[10px] font-black text-[#64748B] uppercase tracking-[0.2em]">
                  Views
                </th>
                <th className="px-4 py-4 text-right text-[10px] font-black text-[#64748B] uppercase tracking-[0.2em]">
                  Alcance
                </th>
                <th className="px-4 py-4 text-right text-[10px] font-black text-[#64748B] uppercase tracking-[0.2em]">
                  Respuestas
                </th>
                <th className="px-4 py-4 text-right text-[10px] font-black text-[#64748B] uppercase tracking-[0.2em]">
                  S. Taps
                </th>
                <th className="px-4 py-4 text-right text-[10px] font-black text-[#64748B] uppercase tracking-[0.2em]">
                  ER%
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9]">
              {rankedStories.slice(0, 5).map((story, i) => (
                <tr key={story.id || i} className="hover:bg-slate-50 transition-colors group">
                  <td className="px-4 sm:px-8 py-4 sm:py-5">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-lg bg-sky-600 flex items-center justify-center text-white font-black text-[10px] shadow-sm transform group-hover:scale-110 transition-transform">
                        S
                      </div>
                      <div className="flex flex-col">
                        <span className="text-sm font-black text-[#0F172A] uppercase tracking-tight line-clamp-1">
                          {story.title || 'Historia'}
                        </span>
                        <span className="text-[8px] font-bold text-slate-400">{story.publishDate}</span>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-5 text-right font-black text-sm text-[#0F172A] italic">
                    {(story.metrics?.views || 0).toLocaleString()}
                  </td>
                  <td className="px-4 py-5 text-right font-bold text-sm text-[#64748B]">
                    {(story.metrics?.reach || 0).toLocaleString()}
                  </td>
                  <td className="px-4 py-5 text-right font-bold text-sm text-[#64748B]">
                    {(story.metrics?.comments || 0).toLocaleString()}
                  </td>
                  <td className="px-4 py-5 text-right font-bold text-sm text-[#64748B]">
                    {(story.metrics?.stickerTaps || 0).toLocaleString()}
                  </td>
                  <td className="px-4 py-5 text-right">
                    <span className="font-black text-sky-600 text-sm italic">
                      {(
                        (((story.metrics?.likes || 0) +
                          (story.metrics?.comments || 0) +
                          (story.metrics?.shares || 0) +
                          (story.metrics?.clicks || 0)) /
                          Math.max(1, story.metrics?.views || 0)) *
                        100
                      ).toFixed(1)}
                      %
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {rankedStories.length > 5 && (
          <div className="p-4 bg-[#F8FAFC] border-t border-[#F1F5F9] text-center">
            <button
              onClick={onOpenStoriesRankingModal}
              className="text-xs font-bold text-sky-600 uppercase tracking-widest hover:underline"
            >
              Ver Ranking de Historias Todo
            </button>
          </div>
        )}
      </div>
    </motion.div>
  );
};
