import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  BarChart3,
  Calendar,
  History,
  Loader2,
  Sparkles,
  TrendingUp,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { AnnualArchiveAudienceMonthBreakdown, AnnualArchiveManifest, Follower, OrganicFollow } from '../types';
import { loadPreviousYearAudienceOnly } from '../lib/annualArchiveService';

interface PreviousYearAudienceModalProps {
  isOpen: boolean;
  onClose: () => void;
  previousYear: number;
  activeClientId?: string;
  activeClientName?: string;
}

const MONTH_LABELS = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

export const PreviousYearAudienceModal: React.FC<PreviousYearAudienceModalProps> = ({
  isOpen,
  onClose,
  previousYear,
  activeClientId,
  activeClientName,
}) => {
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [manifest, setManifest] = useState<AnnualArchiveManifest | null>(null);
  const [followers, setFollowers] = useState<Follower[]>([]);
  const [organicFollows, setOrganicFollows] = useState<OrganicFollow[]>([]);
  const [viewMode, setViewMode] = useState<'general' | 'monthly'>('general');
  const [selectedMonthIdx, setSelectedMonthIdx] = useState<number | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    setLoading(true);
    setErrorMsg(null);
    loadPreviousYearAudienceOnly(previousYear)
      .then((res) => {
        if (cancelled) return;
        setManifest(res.manifest);
        setFollowers(res.followers);
        setOrganicFollows(res.organicFollows);
      })
      .catch((err) => {
        if (cancelled) return;
        setErrorMsg(err instanceof Error ? err.message : 'No se pudo cargar el histórico del año anterior.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, previousYear]);

  const scopedClientId = activeClientId && activeClientId !== 'all' ? activeClientId : null;

  const summary = useMemo(() => {
    if (!manifest?.audienceMonthlySummary) return null;
    if (scopedClientId && manifest.audienceMonthlySummary.byClient?.[scopedClientId]) {
      return manifest.audienceMonthlySummary.byClient[scopedClientId];
    }
    if (scopedClientId) {
      return {
        clientId: scopedClientId,
        clientName: activeClientName || scopedClientId,
        totalFollowers: 0,
        totalInteractions: 0,
        totalPoints: 0,
        totalOrganicFollows: 0,
        totalOrganicConverted: 0,
        byMonth: MONTH_LABELS.map((label, idx) => ({
          monthIndex: idx + 1,
          monthKey: `${previousYear}-${String(idx + 1).padStart(2, '0')}`,
          monthLabel: label,
          interactionsCount: 0,
          uniqueFollowersCount: 0,
          totalPoints: 0,
          organicFollowsCount: 0,
          organicConvertedCount: 0,
          topActions: {},
        })),
      };
    }
    return manifest.audienceMonthlySummary;
  }, [manifest, scopedClientId, activeClientName, previousYear]);

  const scopedFollowers = useMemo(() => {
    const base = scopedClientId ? followers.filter((f) => f.clientId === scopedClientId) : followers;
    return [...base].sort((a, b) => (b.totalScore || 0) - (a.totalScore || 0));
  }, [followers, scopedClientId]);

  const topFollowersForSelectedMonth = useMemo(() => {
    if (selectedMonthIdx === null) return scopedFollowers.slice(0, 12);
    const targetPrefix = `${previousYear}-${String(selectedMonthIdx).padStart(2, '0')}`;
    return scopedFollowers
      .map((f) => {
        const monthHistory = (f.history || []).filter((h) => (h.timestamp || '').startsWith(targetPrefix));
        const monthPoints = monthHistory.reduce((acc, h) => acc + (h.score || 0), 0);
        return {
          ...f,
          monthPoints,
          monthCount: monthHistory.length,
        };
      })
      .filter((f) => f.monthCount > 0 || f.monthPoints > 0)
      .sort((a, b) => b.monthPoints - a.monthPoints)
      .slice(0, 12);
  }, [scopedFollowers, selectedMonthIdx, previousYear]);

  const scopedOrganicCount = useMemo(() => {
    const base = scopedClientId
      ? organicFollows.filter((o) => !o.isTrash && o.clientId === scopedClientId)
      : organicFollows.filter((o) => !o.isTrash);
    return base.length;
  }, [organicFollows, scopedClientId]);

  if (!isOpen) return null;

  const conversionRate =
    summary && summary.totalOrganicFollows > 0
      ? Math.round((summary.totalOrganicConverted / summary.totalOrganicFollows) * 100)
      : 0;

  return (
    <div className="fixed inset-0 z-[120] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6">
      <div className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/70">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#0F172A] text-white flex items-center justify-center shrink-0">
              <History size={18} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base sm:text-lg font-black text-[#0F172A]">
                  Audiencia & Orgánico {previousYear}
                </h2>
                <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-slate-200/80 text-slate-700 whitespace-nowrap">
                  Solo lectura · {scopedClientId ? activeClientName || 'Cuenta seleccionada' : 'Todas las cuentas'}
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Consulta bajo demanda sin consumo diario de lecturas.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="inline-flex p-1 bg-slate-200/70 rounded-xl">
              <button
                type="button"
                onClick={() => setViewMode('general')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                  viewMode === 'general' ? 'bg-white text-[#0F172A] shadow-xs' : 'text-slate-600 hover:text-[#0F172A]'
                }`}
              >
                General {previousYear}
              </button>
              <button
                type="button"
                onClick={() => setViewMode('monthly')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                  viewMode === 'monthly' ? 'bg-white text-[#0F172A] shadow-xs' : 'text-slate-600 hover:text-[#0F172A]'
                }`}
              >
                Por Mes
              </button>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 cursor-pointer"
              aria-label="Cerrar"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {loading && (
            <div className="py-16 flex flex-col items-center justify-center gap-3 text-slate-500">
              <Loader2 size={24} className="animate-spin text-blue-600" />
              <span className="text-xs font-semibold">Cargando archivo histórico de audiencia {previousYear}...</span>
            </div>
          )}

          {!loading && errorMsg && (
            <div className="p-6 rounded-xl border border-rose-200 bg-rose-50 text-rose-800 text-sm text-center">
              {errorMsg}
            </div>
          )}

          {!loading && !errorMsg && !manifest && (
            <div className="py-14 text-center space-y-3">
              <div className="w-12 h-12 rounded-xl bg-slate-100 text-slate-500 mx-auto flex items-center justify-center">
                <Calendar size={22} />
              </div>
              <h3 className="text-base font-bold text-[#0F172A]">
                Aún no hay un cierre archivado para {previousYear}
              </h3>
              <p className="text-xs sm:text-sm text-slate-500 max-w-md mx-auto">
                Cuando ejecutes el asistente de <strong>Cierre de Año</strong> para {previousYear}, aquí podrás consultar el acumulado general y mes a mes sin cargar lecturas diarias.
              </p>
            </div>
          )}

          {!loading && !errorMsg && manifest && summary && (
            <>
              {/* KPI Strip */}
              <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
                {[
                  {
                    label: 'Audiencia Registrada',
                    value: summary.totalFollowers,
                    icon: <Users size={16} className="text-blue-600" />,
                  },
                  {
                    label: 'Interacciones',
                    value: summary.totalInteractions,
                    icon: <Sparkles size={16} className="text-indigo-600" />,
                  },
                  {
                    label: 'Puntos Acumulados',
                    value: summary.totalPoints,
                    icon: <Award size={16} className="text-amber-600" />,
                  },
                  {
                    label: 'Seg. Orgánicos',
                    value: summary.totalOrganicFollows || scopedOrganicCount,
                    icon: <UserCheck size={16} className="text-teal-600" />,
                  },
                  {
                    label: 'Convertidos Org.',
                    value: `${summary.totalOrganicConverted} (${conversionRate}%)`,
                    icon: <TrendingUp size={16} className="text-emerald-600" />,
                  },
                ].map((kpi) => (
                  <div key={kpi.label} className="p-4 rounded-xl border border-slate-200 bg-white space-y-1.5">
                    <div className="flex items-center justify-between text-xs text-slate-500 font-semibold">
                      <span>{kpi.label}</span>
                      {kpi.icon}
                    </div>
                    <div className="text-xl font-black text-[#0F172A] tabular-nums">{kpi.value}</div>
                  </div>
                ))}
              </div>

              {viewMode === 'general' ? (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                  {/* Top Followers */}
                  <div className="lg:col-span-7 border border-slate-200 rounded-xl overflow-hidden">
                    <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                      <h3 className="text-xs font-black uppercase tracking-wider text-[#0F172A]">
                        Top Cercanía {previousYear}
                      </h3>
                      <span className="text-[11px] text-slate-500 tabular-nums">
                        Mostrando {Math.min(12, scopedFollowers.length)} de {scopedFollowers.length}
                      </span>
                    </div>
                    {scopedFollowers.length === 0 ? (
                      <div className="p-8 text-center text-xs text-slate-500">
                        Sin seguidores archivados en este alcance.
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-100">
                        {scopedFollowers.slice(0, 12).map((f, idx) => (
                          <div key={f.id} className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs">
                            <div className="flex items-center gap-3 min-w-0">
                              <span className="w-6 text-slate-400 font-bold tabular-nums">#{idx + 1}</span>
                              <span className="font-bold text-[#0F172A] truncate">@{f.username}</span>
                            </div>
                            <div className="flex items-center gap-4 shrink-0 tabular-nums">
                              <span className="text-slate-500">{f.history?.length || 0} acc.</span>
                              <span className="font-black text-blue-700">{f.totalScore} pts</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Quarterly Mini Summary */}
                  <div className="lg:col-span-5 border border-slate-200 rounded-xl p-4 space-y-3">
                    <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-[#0F172A]">
                      <BarChart3 size={15} className="text-blue-600" />
                      <span>Evolución Trimestral {previousYear}</span>
                    </div>
                    <div className="space-y-2.5">
                      {[
                        { q: 'Q1 (Ene–Mar)', idxs: [1, 2, 3] },
                        { q: 'Q2 (Abr–Jun)', idxs: [4, 5, 6] },
                        { q: 'Q3 (Jul–Sep)', idxs: [7, 8, 9] },
                        { q: 'Q4 (Oct–Dic)', idxs: [10, 11, 12] },
                      ].map((row) => {
                        const months = summary.byMonth.filter((m) => row.idxs.includes(m.monthIndex));
                        const pts = months.reduce((a, m) => a + m.totalPoints, 0);
                        const inter = months.reduce((a, m) => a + m.interactionsCount, 0);
                        const org = months.reduce((a, m) => a + m.organicFollowsCount, 0);
                        return (
                          <div
                            key={row.q}
                            className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center justify-between text-xs"
                          >
                            <div>
                              <div className="font-bold text-[#0F172A]">{row.q}</div>
                              <div className="text-[11px] text-slate-500 tabular-nums">
                                {inter} interacciones · {org} orgánicos
                              </div>
                            </div>
                            <span className="font-black text-[#0F172A] tabular-nums">{pts} pts</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-5">
                  {/* Monthly Table */}
                  <div className="border border-slate-200 rounded-xl overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase text-[11px]">
                        <tr>
                          <th className="py-3 px-4 font-bold">Mes</th>
                          <th className="py-3 px-3 font-bold text-right">Cuentas Activas</th>
                          <th className="py-3 px-3 font-bold text-right">Interacciones</th>
                          <th className="py-3 px-3 font-bold text-right">Puntos</th>
                          <th className="py-3 px-3 font-bold text-right">Seg. Orgánico</th>
                          <th className="py-3 px-3 font-bold text-right">Convertidos</th>
                          <th className="py-3 px-4 font-bold text-right">Detalle</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {summary.byMonth.map((m: AnnualArchiveAudienceMonthBreakdown) => {
                          const isSelected = selectedMonthIdx === m.monthIndex;
                          return (
                            <tr
                              key={m.monthKey}
                              className={`transition-colors ${
                                isSelected ? 'bg-blue-50/60' : 'hover:bg-slate-50/70'
                              }`}
                            >
                              <td className="py-2.5 px-4 font-bold text-[#0F172A]">
                                {m.monthLabel} {previousYear}
                              </td>
                              <td className="py-2.5 px-3 text-right tabular-nums text-slate-700">
                                {m.uniqueFollowersCount}
                              </td>
                              <td className="py-2.5 px-3 text-right tabular-nums text-slate-700">
                                {m.interactionsCount}
                              </td>
                              <td className="py-2.5 px-3 text-right tabular-nums font-bold text-blue-700">
                                {m.totalPoints}
                              </td>
                              <td className="py-2.5 px-3 text-right tabular-nums text-slate-700">
                                {m.organicFollowsCount}
                              </td>
                              <td className="py-2.5 px-3 text-right tabular-nums font-semibold text-emerald-700">
                                {m.organicConvertedCount}
                              </td>
                              <td className="py-2.5 px-4 text-right">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setSelectedMonthIdx(isSelected ? null : m.monthIndex)
                                  }
                                  className="text-[11px] font-bold text-blue-600 hover:underline cursor-pointer"
                                >
                                  {isSelected ? 'Ocultar' : 'Ver cuentas'}
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {/* Selected Month Detail */}
                  {selectedMonthIdx !== null && (
                    <div className="border border-blue-200 bg-blue-50/30 rounded-xl p-4 space-y-3">
                      <div className="flex items-center justify-between">
                        <h4 className="text-xs font-black uppercase tracking-wider text-[#0F172A]">
                          Top Interacciones — {MONTH_LABELS[selectedMonthIdx - 1]} {previousYear}
                        </h4>
                        <button
                          type="button"
                          onClick={() => setSelectedMonthIdx(null)}
                          className="text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
                        >
                          Cerrar detalle
                        </button>
                      </div>
                      {topFollowersForSelectedMonth.length === 0 ? (
                        <p className="text-xs text-slate-500">Sin interacciones registradas en ese mes.</p>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                          {topFollowersForSelectedMonth.map((f: any) => (
                            <div
                              key={f.id}
                              className="px-3 py-2 rounded-lg bg-white border border-slate-200 flex items-center justify-between text-xs"
                            >
                              <span className="font-bold text-[#0F172A] truncate">@{f.username}</span>
                              <span className="tabular-nums font-bold text-blue-700 shrink-0">
                                {f.monthPoints ?? f.totalScore} pts
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
