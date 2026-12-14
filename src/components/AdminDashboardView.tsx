import React from 'react';
import { motion } from 'motion/react';
import { Shield, Trash2, Home, CheckCircle, AlertCircle, Clock } from 'lucide-react';
import { doc, setDoc, writeBatch } from 'firebase/firestore';
import { toast } from 'sonner';
import { db } from '../services/firebase';
import { invalidateFsCache } from '../services/firestoreCache';
import { Campaign, Client, Property, Quarter, QuarterSettings, User } from '../types';
import { StatCard } from './CalendarPrimitives';
import { DataMigrationModule } from './DataMigrationModule';
import { ActivityLogsReport } from './ActivityLogsReport';
import { CampaignAuditRecoveryPanel } from './CampaignAuditRecoveryPanel';

interface AdminDashboardViewProps {
  isAdmin: boolean;
  currentUser: User;
  clients: Client[];
  allClients: Client[];
  allCampaigns: Campaign[];
  allProperties: Property[];
  properties: Property[];
  activeClientId: string | null;
  setActiveClientId: (id: string | null) => void;
  activeQuarter: Quarter;
  setActiveQuarter: (q: Quarter) => void;
  quarterSettings: QuarterSettings;
  setQuarterSettings: (qs: QuarterSettings) => void;
  onResetAllTeamsLocal: () => void;
  onSelectProperty: (p: Property) => void;
  onCampaignsReloaded?: (rawCampaigns: Campaign[]) => void;
}

export const AdminDashboardView: React.FC<AdminDashboardViewProps> = ({
  isAdmin,
  currentUser,
  clients,
  allClients,
  allCampaigns,
  allProperties,
  properties,
  activeClientId,
  setActiveClientId,
  activeQuarter,
  setActiveQuarter,
  quarterSettings,
  setQuarterSettings,
  onResetAllTeamsLocal,
  onSelectProperty,
  onCampaignsReloaded,
}) => {
  const activeScopedProps = properties.filter(
    (p) => !p.isDecommissioned && (!activeClientId || activeClientId === 'all' || p.clientId === activeClientId)
  );
  const producedProps = activeScopedProps.filter((p) =>
    ['Producido', 'Reservado', 'Vendido'].includes(p.status)
  );
  const fullChecklistProps = activeScopedProps.filter((p) => Object.values(p.checklist).every((v) => v));
  const readyPropsCount = activeScopedProps.filter(
    (p) =>
      ['Producido', 'Reservado', 'Vendido'].includes(p.status) &&
      Object.values(p.checklist).every((v) => v)
  ).length;
  const criticalPendingCount = activeScopedProps.filter(
    (p) =>
      !['Producido', 'Reservado', 'Vendido'].includes(p.status) ||
      !Object.values(p.checklist).every((v) => v)
  ).length;

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-12 pb-20">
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
              Configuración y Auditoría Técnica
            </p>
          </div>
        </div>

        {isAdmin && (
          <button
            onClick={async () => {
              if (
                confirm(
                  '¿Estás seguro de que quieres restablecer TODOS los equipos de TODOS los clientes? Esta acción no se puede deshacer.'
                )
              ) {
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
                } catch (error) {
                  console.error('Error resetting teams:', error);
                  toast.error('Error al restablecer los equipos.');
                }
              }
            }}
            className="w-full md:w-auto justify-center px-4 py-2.5 bg-red-50 text-red-600 border border-red-100 rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-red-100 transition-all flex items-center gap-2 shrink-0"
          >
            <Trash2 size={14} />
            Restablecer Equipos
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <StatCard
          label="DISPONIBILIDAD TOTAL"
          value={`${producedProps.length}/${activeScopedProps.length}`}
          detail="Unidades con Producción Completa"
          progress={(producedProps.length / Math.max(1, activeScopedProps.length)) * 100}
          color="#2563EB"
        />
        <StatCard
          label="PROCESO DE CARGA"
          value={`${fullChecklistProps.length}/${activeScopedProps.length}`}
          detail="Listas para Comercialización"
          progress={(fullChecklistProps.length / Math.max(1, activeScopedProps.length)) * 100}
          color="#10B981"
        />

        <div className="bg-white p-6 rounded-[32px] border border-[#E2E8F0] shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-2">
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
          <div className="mt-4">
            <div className="grid grid-cols-4 gap-1 p-1 bg-slate-100 rounded-[18px] border border-slate-200">
              {(['Q1', 'Q2', 'Q3', 'Q4'] as const).map((q) => {
                const isDefault = (quarterSettings.defaultQuarter || 'Q2') === q;
                return (
                  <button
                    key={q}
                    type="button"
                    onClick={async () => {
                      if (!isAdmin) {
                        toast.error('Acceso restringido a administradores');
                        return;
                      }
                      try {
                        const updatedSettings = {
                          ...quarterSettings,
                          defaultQuarter: q,
                        };
                        await setDoc(doc(db, 'settings', 'quarters'), updatedSettings, { merge: true });
                        invalidateFsCache('settings_quarters');
                        setQuarterSettings(updatedSettings);
                        setActiveQuarter(q);
                        toast.success(`Trimestre predeterminado global configurado en ${q}`);
                      } catch (error) {
                        console.error('Error actualizando Q predeterminado:', error);
                        toast.error('Error al guardar configuración');
                      }
                    }}
                    className={`py-2 rounded-[12px] text-[10px] font-black transition-all ${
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
      </div>

      {isAdmin && (
        <div className="pt-4">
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

      <div className="pt-8">
        <DataMigrationModule
          clients={allClients}
          allCampaigns={allCampaigns}
          allProperties={allProperties}
          activeQuarter={activeQuarter}
          isAdmin={isAdmin}
          currentUser={currentUser}
        />
      </div>

      <div className="pt-8">
        <h3 className="font-bold text-[#0F172A] flex items-center gap-2 mb-6 text-xl tracking-tight italic uppercase">
          <Home size={20} className="text-[#2563EB]" />
          Auditoría Operativa de Propiedades
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
          <div className="bg-emerald-50 border border-emerald-100 p-6 rounded-2xl">
            <div className="flex items-center gap-3 mb-2">
              <CheckCircle className="text-emerald-600" size={20} />
              <h4 className="font-black text-sm text-emerald-900 uppercase">Propiedades Listas</h4>
            </div>
            <p className="text-4xl font-black text-emerald-600 italic tracking-tighter">{readyPropsCount}</p>
            <p className="text-xs text-emerald-700 font-medium">Contenido producido y entregado al 100%.</p>
          </div>
          <div className="bg-amber-50 border border-amber-100 p-6 rounded-2xl">
            <div className="flex items-center gap-3 mb-2">
              <AlertCircle className="text-amber-600" size={20} />
              <h4 className="font-black text-sm text-amber-900 uppercase">Pendientes Críticos</h4>
            </div>
            <p className="text-4xl font-black text-amber-600 italic tracking-tighter">{criticalPendingCount}</p>
            <p className="text-xs text-amber-700 font-medium">Expedientes en Prelisting o con activos faltantes.</p>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-[#E2E8F0] table-shadow overflow-hidden overflow-x-auto">
          <div className="px-4 sm:px-6 py-4 border-b border-[#E2E8F0] bg-[#F8FAFC] flex flex-wrap gap-3 justify-between items-center">
            <h4 className="font-bold text-xs uppercase text-[#64748B]">Auditoría de Actividad</h4>
          </div>
          <div className="p-3 sm:p-6">
            <ActivityLogsReport 
              activeQuarter={activeQuarter}
              activeClientId={activeClientId}
              clients={clients}
            />
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-[#E2E8F0] table-shadow overflow-hidden overflow-x-auto">
          <div className="px-4 sm:px-6 py-4 border-b border-[#E2E8F0] bg-[#F8FAFC] flex flex-wrap gap-3 justify-between items-center">
            <h4 className="font-bold text-xs uppercase text-[#64748B]">Estado de Propiedades (Anual)</h4>
            <div className="flex flex-wrap gap-2 items-center">
              <span className="text-[10px] text-[#94A3B8]">Filtrar por Cliente:</span>
              <select
                value={activeClientId || ''}
                onChange={(e) => setActiveClientId(e.target.value || null)}
                className="text-[10px] bg-white border border-[#E2E8F0] rounded px-2 py-1 outline-none max-w-full"
              >
                <option value="">Todos los Clientes</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="overflow-x-auto">
          <table className="w-full border-collapse min-w-[640px]">
            <thead>
              <tr className="bg-[#F8FAFC]">
                <th className="px-6 py-4 text-left text-xs font-semibold text-[#64748B] uppercase tracking-wider border-b border-[#E2E8F0]">
                  Propiedad / Cliente
                </th>
                <th className="px-6 py-4 text-center text-xs font-semibold text-[#64748B] uppercase tracking-wider border-b border-[#E2E8F0]">
                  Producción
                </th>
                <th className="px-6 py-4 text-center text-xs font-semibold text-[#64748B] uppercase tracking-wider border-b border-[#E2E8F0]">
                  Material Entregado
                </th>
                <th className="px-6 py-4 text-left text-xs font-semibold text-[#64748B] uppercase tracking-wider border-b border-[#E2E8F0]">
                  Piezas Faltantes
                </th>
                <th className="px-6 py-4 text-right text-xs font-semibold text-[#64748B] uppercase tracking-wider border-b border-[#E2E8F0]">
                  Acción
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9]">
              {activeScopedProps.map((p) => {
                const isProduced = ['Producido', 'Reservado', 'Vendido'].includes(p.status);
                const totalChecklist = Object.values(p.checklist).length;
                const completedChecklist = Object.values(p.checklist).filter(Boolean).length;
                const missing = Object.entries(p.checklist)
                  .filter(([_, v]) => !v)
                  .map(([k]) => k);
                const client = allClients.find((c) => c.id === p.clientId);

                return (
                  <tr key={p.id} className="hover:bg-slate-50 transition-colors">
                    <td className="px-6 py-5">
                      <div className="font-bold text-[#1E293B]">{p.name}</div>
                      <div className="text-[10px] text-[#94A3B8] font-medium">{client?.name || '---'}</div>
                      <div
                        className={`text-[9px] font-black uppercase tracking-widest mt-1 ${
                          isProduced ? 'text-emerald-600' : 'text-amber-600'
                        }`}
                      >
                        {p.status}
                      </div>
                    </td>
                    <td className="px-6 py-5 text-center">
                      {isProduced ? (
                        <span className="inline-flex items-center gap-1 bg-emerald-50 text-emerald-600 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-[0.1em]">
                          <CheckCircle size={12} /> OK
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 bg-amber-50 text-amber-600 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-[0.1em]">
                          <Clock size={12} /> Pend.
                        </span>
                      )}
                    </td>
                    <td className="px-6 py-5 text-center">
                      <div className="flex flex-col items-center">
                        <div className="w-24 bg-[#F1F5F9] rounded-full h-1.5 mb-1">
                          <div
                            className="bg-blue-600 h-1.5 rounded-full"
                            style={{ width: `${(completedChecklist / totalChecklist) * 100}%` }}
                          />
                        </div>
                        <span className="text-[10px] font-bold text-[#64748B]">
                          {completedChecklist}/{totalChecklist}
                        </span>
                      </div>
                    </td>
                    <td className="px-6 py-5">
                      <div className="flex flex-wrap gap-1 max-w-[250px]">
                        {missing.length === 0 ? (
                          <span className="text-[9px] font-bold text-emerald-600 italic">Auditoría completa</span>
                        ) : (
                          missing.slice(0, 4).map((m) => (
                            <span
                              key={m}
                              className="text-[8px] bg-red-50 text-red-500 border border-red-100 px-2 py-0.5 rounded uppercase font-black"
                            >
                              {m}
                            </span>
                          ))
                        )}
                        {missing.length > 4 && (
                          <span className="text-[8px] text-[#94A3B8] font-bold">+{missing.length - 4}</span>
                        )}
                      </div>
                    </td>
                    <td className="px-6 py-5 text-right">
                      <button
                        onClick={() => onSelectProperty(p)}
                        className="text-[10px] font-black uppercase text-blue-600 hover:underline"
                      >
                        Ver Detalles
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          </div>
        </div>
      </div>
    </motion.div>
  );
};
