import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { Shield, Trash2, Loader2, Calendar as CalendarIcon } from 'lucide-react';
import { doc, writeBatch } from 'firebase/firestore';
import { toast } from 'sonner';
import { db } from '../services/firebase';
import { invalidateFsCache } from '../services/firestoreCache';
import { Campaign, Client, Quarter, QuarterSettings } from '../types';
import { CampaignAuditRecoveryPanel } from './CampaignAuditRecoveryPanel';

interface AdminDashboardViewProps {
  isAdmin: boolean;
  clients?: Client[];
  allClients: Client[];
  allCampaigns: Campaign[];
  activeClientId: string | null;
  activeQuarter: Quarter;
  setActiveQuarter: (q: Quarter) => void;
  quarterSettings: QuarterSettings;
  setQuarterSettings: (qs: QuarterSettings) => Promise<void> | void;
  onResetAllTeamsLocal: () => void;
  onCampaignsReloaded?: (rawCampaigns: Campaign[]) => void;
}

export const AdminDashboardView: React.FC<AdminDashboardViewProps> = ({
  isAdmin,
  allClients,
  allCampaigns,
  activeClientId,
  activeQuarter,
  setActiveQuarter,
  quarterSettings,
  setQuarterSettings,
  onResetAllTeamsLocal,
  onCampaignsReloaded,
}) => {
  const [confirmResetTeams, setConfirmResetTeams] = useState(false);
  const [isResettingTeams, setIsResettingTeams] = useState(false);
  const [savingDefaultQuarter, setSavingDefaultQuarter] = useState(false);
  const [savingQuarterDates, setSavingQuarterDates] = useState(false);
  const [quarterDates, setQuarterDates] = useState<Pick<QuarterSettings, 'Q1' | 'Q2' | 'Q3' | 'Q4'>>({
    Q1: { start: quarterSettings.Q1?.start || '', end: quarterSettings.Q1?.end || '' },
    Q2: { start: quarterSettings.Q2?.start || '', end: quarterSettings.Q2?.end || '' },
    Q3: { start: quarterSettings.Q3?.start || '', end: quarterSettings.Q3?.end || '' },
    Q4: { start: quarterSettings.Q4?.start || '', end: quarterSettings.Q4?.end || '' },
  });

  useEffect(() => {
    setQuarterDates({
      Q1: { start: quarterSettings.Q1?.start || '', end: quarterSettings.Q1?.end || '' },
      Q2: { start: quarterSettings.Q2?.start || '', end: quarterSettings.Q2?.end || '' },
      Q3: { start: quarterSettings.Q3?.start || '', end: quarterSettings.Q3?.end || '' },
      Q4: { start: quarterSettings.Q4?.start || '', end: quarterSettings.Q4?.end || '' },
    });
  }, [quarterSettings]);

  const handleResetAllTeams = async () => {
    if (!isAdmin || isResettingTeams) return;
    setIsResettingTeams(true);
    try {
      for (let i = 0; i < allClients.length; i += 400) {
        const batch = writeBatch(db);
        allClients.slice(i, i + 400).forEach((client) => {
          batch.update(doc(db, 'clients', client.id), { assignedUsers: [] });
        });
        await batch.commit();
      }
      invalidateFsCache('clients');
      onResetAllTeamsLocal();
      toast.success('Todos los equipos han sido restablecidos a 0.');
      setConfirmResetTeams(false);
    } catch (error) {
      console.error('Error resetting teams:', error);
      toast.error('Error al restablecer los equipos.');
    } finally {
      setIsResettingTeams(false);
    }
  };

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-10 pb-20">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 sm:gap-6 text-[#0F172A]">
        <div className="flex items-center gap-4 sm:gap-6 min-w-0">
          <div className="w-14 h-14 sm:w-16 sm:h-16 bg-[#0F172A] rounded-2xl sm:rounded-[24px] flex items-center justify-center shadow-xl shadow-slate-900/10 shrink-0">
            <Shield className="text-white" size={28} />
          </div>
          <div className="min-w-0">
            <h2 className="text-2xl sm:text-3xl font-black text-[#0F172A] italic uppercase tracking-tighter leading-none">
              Control <span className="text-blue-600">Operativo</span>
            </h2>
            <p className="text-[10px] font-black text-slate-400 uppercase tracking-[0.25em] mt-2 italic">
              Configuración y Recuperación Operativa
            </p>
          </div>
        </div>

        {isAdmin && (
          confirmResetTeams ? (
            <div className="flex flex-wrap items-center gap-2 bg-red-50 border border-red-200 px-4 py-2.5 rounded-2xl">
              <span className="text-[10px] font-black text-red-700 uppercase tracking-wider">
                ¿Restablecer equipos de todos los clientes?
              </span>
              <button
                type="button"
                disabled={isResettingTeams}
                onClick={handleResetAllTeams}
                className="px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white rounded-xl text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {isResettingTeams && <Loader2 size={12} className="animate-spin" />}
                Confirmar
              </button>
              <button
                type="button"
                disabled={isResettingTeams}
                onClick={() => setConfirmResetTeams(false)}
                className="px-3 py-1.5 bg-white border border-slate-200 text-slate-700 rounded-xl text-[10px] font-bold uppercase cursor-pointer"
              >
                Cancelar
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmResetTeams(true)}
              className="w-full md:w-auto justify-center px-4 py-2.5 bg-red-50 text-red-600 border border-red-100 rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-red-100 transition-all flex items-center gap-2 shrink-0 cursor-pointer"
            >
              <Trash2 size={14} />
              Restablecer Equipos
            </button>
          )
        )}
      </div>

      {/* Trimestre Predeterminado Card */}
      <div className="bg-white p-6 rounded-[32px] border border-[#E2E8F0] shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
          <div className="flex items-center gap-2 mb-2">
            <p className="text-[10px] font-black text-[#64748B] uppercase tracking-[0.2em]">
              Trimestre Predeterminado
            </p>
            <span className="text-[9px] font-bold text-blue-600 bg-blue-50 px-2 py-0.5 rounded-full uppercase tracking-wider">
              Admin
            </span>
          </div>
          <h3 className="text-xl font-black text-[#0F172A] uppercase italic tracking-tight">Q de Entrada App</h3>
          <p className="text-[10px] text-slate-400 mt-1 uppercase tracking-wider font-bold">
            Q actual para nuevos ingresos:{' '}
            <span className="text-blue-600 font-extrabold">{quarterSettings.defaultQuarter || 'Q2'}</span>
          </p>
        </div>
        <div className="w-full md:w-80">
          <div className="grid grid-cols-4 gap-1 p-1 bg-slate-100 rounded-[18px] border border-slate-200">
            {(['Q1', 'Q2', 'Q3', 'Q4'] as const).map((q) => {
              const isDefault = (quarterSettings.defaultQuarter || 'Q2') === q;
              return (
                <button
                  key={q}
                  type="button"
                  disabled={savingDefaultQuarter}
                  onClick={async () => {
                    if (!isAdmin) {
                      toast.error('Acceso restringido a administradores');
                      return;
                    }
                    setSavingDefaultQuarter(true);
                    try {
                      const updatedSettings = {
                        ...quarterSettings,
                        defaultQuarter: q,
                      };
                      await setQuarterSettings(updatedSettings);
                      invalidateFsCache('settings');
                      setActiveQuarter(q);
                      toast.success(`Trimestre predeterminado global configurado en ${q}`);
                    } catch (error) {
                      console.error('Error actualizando Q predeterminado:', error);
                      toast.error('Error al guardar configuración');
                    } finally {
                      setSavingDefaultQuarter(false);
                    }
                  }}
                  className={`py-2.5 rounded-[12px] text-[10px] font-black transition-all cursor-pointer disabled:opacity-60 ${
                    isDefault
                      ? 'bg-[#0F172A] text-white shadow-sm ring-1 ring-[#0F172A]/50'
                      : 'text-slate-400 hover:text-[#0F172A] hover:bg-white/40'
                  }`}
                >
                  {q}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Cronograma Maestro Card (below Q de Entrada App) */}
      <div className="bg-white p-6 sm:p-8 rounded-[32px] border border-[#E2E8F0] shadow-sm space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-5">
          <div className="flex items-center gap-4 min-w-0">
            <div className="w-12 h-12 bg-amber-400 rounded-2xl flex items-center justify-center shadow-md shadow-amber-400/20 shrink-0">
              <CalendarIcon className="text-[#0F172A]" size={22} />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-xl font-black text-[#0F172A] uppercase italic tracking-tight">
                  Cronograma Maestro
                </h3>
                <span className="text-[11px] font-black px-2.5 py-0.5 rounded-lg bg-slate-100 text-[#0F172A] border border-slate-200 tabular-nums">
                  Año Activo {quarterSettings.activeYear || 2026}
                </span>
              </div>
              <p className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] mt-1">
                Hitos Temporales Q1-Q4 · Configuración de Fechas
              </p>
            </div>
          </div>
        </div>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!isAdmin) {
              toast.error('Acceso restringido a administradores');
              return;
            }
            setSavingQuarterDates(true);
            try {
              await setQuarterSettings({
                ...quarterSettings,
                Q1: quarterDates.Q1,
                Q2: quarterDates.Q2,
                Q3: quarterDates.Q3,
                Q4: quarterDates.Q4,
              });
              invalidateFsCache('settings');
              toast.success('Configuración de trimestres guardada correctamente.');
            } catch (error) {
              console.error('Error guardando Cronograma Maestro:', error);
              toast.error('Error al guardar el cronograma maestro');
            } finally {
              setSavingQuarterDates(false);
            }
          }}
          className="space-y-6"
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
            {(['Q1', 'Q2', 'Q3', 'Q4'] as const).map((q) => (
              <div key={q} className="p-4 sm:p-5 bg-[#F8FAFC] rounded-2xl border border-[#F1F5F9]">
                <h4 className="text-sm font-black text-[#0F172A] uppercase italic mb-3">{q}</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="space-y-1.5">
                    <label className="block text-[10px] font-black text-[#0F172A] uppercase tracking-widest">
                      Fecha Inicio
                    </label>
                    <input
                      type="date"
                      required
                      value={quarterDates[q]?.start || ''}
                      onChange={(e) =>
                        setQuarterDates((prev) => ({
                          ...prev,
                          [q]: { ...prev[q], start: e.target.value },
                        }))
                      }
                      onClick={(e) => (e.target as any).showPicker?.()}
                      className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 outline-none font-bold text-sm text-[#0F172A] [color-scheme:light] focus:border-blue-400 transition-all cursor-pointer tabular-nums"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="block text-[10px] font-black text-[#0F172A] uppercase tracking-widest">
                      Fecha Fin
                    </label>
                    <input
                      type="date"
                      required
                      value={quarterDates[q]?.end || ''}
                      onChange={(e) =>
                        setQuarterDates((prev) => ({
                          ...prev,
                          [q]: { ...prev[q], end: e.target.value },
                        }))
                      }
                      onClick={(e) => (e.target as any).showPicker?.()}
                      className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 outline-none font-bold text-sm text-[#0F172A] [color-scheme:light] focus:border-blue-400 transition-all cursor-pointer tabular-nums"
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="flex justify-end pt-4 border-t border-slate-100">
            <button
              type="submit"
              disabled={savingQuarterDates}
              className="w-full sm:w-auto px-7 py-3.5 bg-[#0F172A] text-white rounded-2xl font-black uppercase tracking-widest text-[10px] hover:bg-blue-600 transition-all shadow-md active:scale-95 italic inline-flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
            >
              {savingQuarterDates && <Loader2 size={14} className="animate-spin" />}
              Guardar Fechas
            </button>
          </div>
        </form>
      </div>

      {isAdmin && (
        <div className="pt-2">
          <CampaignAuditRecoveryPanel
            isAdmin={isAdmin}
            clients={allClients}
            allCampaigns={allCampaigns}
            activeClientId={activeClientId}
            activeQuarter={activeQuarter}
            onCampaignsReloaded={onCampaignsReloaded}
          />
        </div>
      )}
    </motion.div>
  );
};
