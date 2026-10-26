import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Target, 
  Search, 
  Filter, 
  Calendar, 
  User, 
  Mail, 
  Phone, 
  MoreHorizontal,
  ChevronRight,
  Clock,
  CheckCircle2,
  XCircle,
  ExternalLink,
  MessageSquare,
  Trash2,
  Handshake
} from 'lucide-react';
import { LandingLead, Client, Quarter } from '../types';

interface LeadsModuleProps {
  clients: Client[];
  leads: LandingLead[];
  activeQuarter: Quarter;
  onPassToCRM: (lead: LandingLead) => void;
}

export default function LeadsModule({ clients, leads, activeQuarter, onPassToCRM }: LeadsModuleProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(null);

  const filteredLeads = leads.filter(lead => 
    lead.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    lead.email.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="max-w-4xl mx-auto space-y-8">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
          <h2 className="text-4xl font-black text-[#0F172A] uppercase italic tracking-tighter">Leads Capturados</h2>
          <div className="flex items-center gap-2 mt-1">
            <p className="text-slate-500 font-medium text-sm">Gestión de contactos provenientes de tus Landing Pages.</p>
            <div className="w-1 h-1 bg-slate-300 rounded-full mx-2" />
            <span className="bg-blue-100 text-blue-700 px-3 py-0.5 rounded-full text-[10px] font-black uppercase tracking-widest leading-none flex items-center h-5">
              {activeQuarter}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-4">
          <div className="relative">
            <Search size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
            <input 
              type="text" 
              placeholder="Buscar por nombre o email..." 
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-12 pr-6 py-3.5 bg-white border border-slate-200 rounded-2xl text-sm font-bold text-[#0F172A] focus:outline-none focus:border-blue-500 w-64 md:w-80 shadow-sm transition-all"
            />
          </div>
          <button className="p-3.5 bg-white border border-slate-200 rounded-2xl text-slate-400 hover:bg-slate-50 transition-colors">
            <Filter size={18} />
          </button>
        </div>
      </div>

      {/* Leads List - Full Width Centered */}
      <div className="space-y-4">
        {filteredLeads.length === 0 ? (
          <div className="py-20 bg-slate-50 rounded-[48px] border-2 border-dashed border-slate-200 flex flex-col items-center justify-center text-center">
            <Target size={48} className="text-slate-200 mb-4" />
            <p className="text-slate-400 font-black uppercase italic tracking-tight">No se encontraron leads para este período</p>
          </div>
        ) : (
          filteredLeads.map(lead => (
            <motion.div 
              key={lead.id}
              layoutId={lead.id}
              onClick={() => onPassToCRM(lead)}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="p-6 bg-white rounded-[32px] border border-slate-100 hover:border-blue-500 hover:shadow-xl hover:shadow-blue-500/5 transition-all cursor-pointer group shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-6"
            >
              <div className="flex items-center gap-4">
                <div className={`w-14 h-14 rounded-2xl flex items-center justify-center shrink-0 border-4 border-white shadow-sm ${
                  lead.status === 'nuevo' ? 'bg-blue-100 text-blue-600' :
                  lead.status === 'contactado' ? 'bg-emerald-100 text-emerald-600' : 'bg-slate-100 text-slate-400'
                }`}>
                  <User size={24} />
                </div>
                <div>
                  <h4 className="text-lg font-black text-[#0F172A] uppercase italic tracking-wider leading-tight group-hover:text-blue-600 transition-colors uppercase">{lead.name}</h4>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-1">
                    <div className="flex items-center gap-2 text-[10px] font-bold text-slate-500 uppercase tracking-widest whitespace-nowrap">
                      <Mail size={12} className="text-slate-300" />
                      <span>{lead.email}</span>
                    </div>
                    <div className="flex items-center gap-2 text-[10px] font-bold text-slate-500 uppercase tracking-widest whitespace-nowrap">
                      <Phone size={12} className="text-slate-300" />
                      <span>{lead.phone}</span>
                    </div>
                    <div className="flex items-center gap-2 text-[10px] font-bold text-blue-400 uppercase tracking-widest whitespace-nowrap italic">
                      <Clock size={12} className="text-blue-200" />
                      <span>{lead.date}</span>
                    </div>
                  </div>
                </div>
              </div>
              <div className="flex items-center justify-between md:justify-end gap-4 w-full md:w-auto">
                <span className={`px-5 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest italic flex items-center gap-2 ${
                  lead.status === 'nuevo' ? 'bg-blue-600 text-white' :
                  lead.status === 'contactado' ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-500'
                }`}>
                  {lead.status === 'nuevo' ? <Target size={12} /> : lead.status === 'contactado' ? <CheckCircle2 size={12} /> : null}
                  {lead.status}
                </span>
                <div className="w-10 h-10 rounded-xl bg-slate-50 text-slate-300 flex items-center justify-center group-hover:bg-blue-50 group-hover:text-blue-500 transition-all">
                  <ChevronRight size={20} />
                </div>
              </div>
            </motion.div>
          ))
        )}
      </div>
    </div>
  );
}
