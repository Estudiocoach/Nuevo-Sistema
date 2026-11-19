import React, { useState } from 'react';
import { motion } from 'motion/react';
import { 
  Target, 
  Search, 
  User, 
  Mail, 
  Phone, 
  ChevronRight,
  Clock,
  CheckCircle2,
  XCircle,
  Trash2,
  Home
} from 'lucide-react';
import { LandingLead, Client, Quarter } from '../types';

interface LeadsModuleProps {
  clients: Client[];
  leads: LandingLead[];
  activeQuarter: Quarter;
  onPassToCRM: (lead: LandingLead) => void;
  onUpdateLeadStatus?: (leadId: string, status: LandingLead['status']) => void;
  onDeleteLead?: (leadId: string) => void;
}

export default function LeadsModule({ leads, activeQuarter, onPassToCRM, onUpdateLeadStatus, onDeleteLead }: LeadsModuleProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | LandingLead['status']>('all');

  const filteredLeads = leads.filter(lead => {
    const matchesStatus = statusFilter === 'all' || lead.status === statusFilter;
    const term = searchTerm.toLowerCase().trim();
    if (!term) return matchesStatus;
    const propName = (lead.additionalData?.propertyName || '').toLowerCase();
    return matchesStatus && (
      (lead.name || '').toLowerCase().includes(term) ||
      (lead.email || '').toLowerCase().includes(term) ||
      (lead.phone || '').toLowerCase().includes(term) ||
      propName.includes(term)
    );
  });

  const counts = {
    all: leads.length,
    nuevo: leads.filter(l => l.status === 'nuevo').length,
    contactado: leads.filter(l => l.status === 'contactado').length,
    descartado: leads.filter(l => l.status === 'descartado').length,
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {/* Header & Filters */}
      <div className="bg-white rounded-[32px] border border-slate-100 p-6 md:p-8 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
          <div className="flex items-center gap-3">
            <h3 className="text-2xl md:text-3xl font-black text-[#0F172A] uppercase italic tracking-tighter">Leads Generados</h3>
            <span className="bg-blue-100 text-blue-700 px-3 py-0.5 rounded-full text-[10px] font-black uppercase tracking-widest">
              {activeQuarter}
            </span>
          </div>
          <p className="text-slate-500 font-medium text-sm mt-1">
            Contactos capturados desde la Landing Page y propiedades en exclusiva. Haz clic en un lead para pasarlo al CRM.
          </p>
        </div>

        <div className="relative">
          <Search size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
          <input 
            type="text" 
            placeholder="Buscar por nombre, email o teléfono..." 
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-12 pr-6 py-3 bg-slate-50 border border-slate-200 rounded-2xl text-sm font-bold text-[#0F172A] focus:outline-none focus:bg-white focus:border-blue-500 w-full md:w-80 transition-all"
          />
        </div>
      </div>

      {/* Status Filter Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        {[
          { id: 'all', label: `Todos (${counts.all})` },
          { id: 'nuevo', label: `Nuevos (${counts.nuevo})` },
          { id: 'contactado', label: `Contactados (${counts.contactado})` },
          { id: 'descartado', label: `Descartados (${counts.descartado})` },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setStatusFilter(tab.id as any)}
            className={`px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all cursor-pointer ${
              statusFilter === tab.id
                ? 'bg-[#0F172A] text-white shadow-md'
                : 'bg-white text-slate-500 border border-slate-200 hover:bg-slate-50'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Leads List */}
      <div className="space-y-4">
        {filteredLeads.length === 0 ? (
          <div className="py-20 bg-white rounded-[40px] border-2 border-dashed border-slate-200 flex flex-col items-center justify-center text-center">
            <Target size={48} className="text-slate-200 mb-4" />
            <p className="text-slate-400 font-black uppercase italic tracking-tight">No se encontraron leads para este período</p>
          </div>
        ) : (
          filteredLeads.map(lead => {
            const extraEntries = Object.entries(lead.additionalData || {}).filter(
              ([k, v]) => v && k !== 'propertyId' && k !== 'propertyName'
            );
            return (
              <motion.div 
                key={lead.id}
                onClick={() => onPassToCRM(lead)}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="p-6 bg-white rounded-[32px] border border-slate-100 hover:border-blue-500 hover:shadow-xl hover:shadow-blue-500/5 transition-all cursor-pointer group shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-6"
              >
                <div className="flex items-start gap-4 min-w-0">
                  <div className={`w-14 h-14 rounded-2xl flex items-center justify-center shrink-0 border-4 border-white shadow-sm ${
                    lead.status === 'nuevo' ? 'bg-blue-100 text-blue-600' :
                    lead.status === 'contactado' ? 'bg-emerald-100 text-emerald-600' : 'bg-slate-100 text-slate-400'
                  }`}>
                    <User size={24} />
                  </div>
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="text-lg font-black text-[#0F172A] uppercase italic tracking-wider leading-tight group-hover:text-blue-600 transition-colors">
                        {lead.name || 'Sin nombre'}
                      </h4>
                      {lead.additionalData?.propertyName && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-indigo-50 text-indigo-700 text-[10px] font-black uppercase tracking-wider">
                          <Home size={10} />
                          {lead.additionalData.propertyName}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                      {lead.email && (
                        <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-500">
                          <Mail size={12} className="text-slate-300" />
                          <span>{lead.email}</span>
                        </div>
                      )}
                      {lead.phone && (
                        <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-500">
                          <Phone size={12} className="text-slate-300" />
                          <span>{lead.phone}</span>
                        </div>
                      )}
                      <div className="flex items-center gap-1.5 text-[10px] font-bold text-blue-500 uppercase tracking-wider italic">
                        <Clock size={12} className="text-blue-300" />
                        <span>{lead.date}</span>
                      </div>
                    </div>
                    {extraEntries.length > 0 && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        {extraEntries.slice(0, 4).map(([key, val]) => (
                          <span key={key} className="text-[10px] bg-slate-50 border border-slate-100 text-slate-600 px-2.5 py-1 rounded-lg font-medium">
                            <strong className="font-bold text-slate-400 uppercase text-[9px] mr-1">{key}:</strong>
                            {val}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
                <div className="flex items-center justify-between md:justify-end gap-3 shrink-0 w-full md:w-auto">
                  <span className={`px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest italic flex items-center gap-1.5 ${
                    lead.status === 'nuevo' ? 'bg-blue-600 text-white' :
                    lead.status === 'contactado' ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-600'
                  }`}>
                    {lead.status === 'nuevo' ? <Target size={12} /> : lead.status === 'contactado' ? <CheckCircle2 size={12} /> : <XCircle size={12} />}
                    {lead.status}
                  </span>
                  {onUpdateLeadStatus && lead.status !== 'descartado' && (
                    <button
                      type="button"
                      title="Descartar lead"
                      onClick={(e) => {
                        e.stopPropagation();
                        onUpdateLeadStatus(lead.id, 'descartado');
                      }}
                      className="p-2.5 rounded-xl bg-slate-50 text-slate-400 hover:bg-amber-50 hover:text-amber-600 transition-colors cursor-pointer"
                    >
                      <XCircle size={16} />
                    </button>
                  )}
                  {onDeleteLead && (
                    <button
                      type="button"
                      title="Eliminar lead"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteLead(lead.id);
                      }}
                      className="p-2.5 rounded-xl bg-slate-50 text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition-colors cursor-pointer"
                    >
                      <Trash2 size={16} />
                    </button>
                  )}
                  <div className="w-10 h-10 rounded-xl bg-slate-50 text-slate-400 flex items-center justify-center group-hover:bg-blue-600 group-hover:text-white transition-all" title="Pasar a CRM">
                    <ChevronRight size={18} />
                  </div>
                </div>
              </motion.div>
            );
          })
        )}
      </div>
    </div>
  );
}

