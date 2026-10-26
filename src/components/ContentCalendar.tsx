import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Calendar as CalendarIcon, PlayCircle, Layers, Image as ImageIcon, FileText, ArrowRight, Rocket } from 'lucide-react';
import { CalendarContent, CalendarSprint, CampaignStatus } from '../types';
import { getStatusColor } from '../lib/statusStyles';

interface ContentCalendarProps {
  sprints: CalendarSprint[];
  onOpenContent: (content: CalendarContent) => void;
  onUpdateContentDate: (contentId: string, newDate: string) => void;
  view?: 'calendar' | 'publicador';
}

const formatDate = (dateString: string | undefined) => {
  if (!dateString) return null;
  const date = new Date(dateString + 'T12:00:00');
  if (isNaN(date.getTime())) return null;
  return `${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(2, '0')}`;
};

export const ContentCalendar: React.FC<ContentCalendarProps> = ({ sprints = [], onOpenContent, onUpdateContentDate, view = 'calendar' }) => {
  const [searchTerm, setSearchTerm] = useState('');

  // Flatten all contents from sprints/weeks
  const allContents = (sprints || []).flatMap(sprint => 
    (sprint?.weeks || []).flatMap(week => week?.contents || [])
  );

  const filteredContents = allContents.filter(c => 
    c.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
    c.format.toLowerCase().includes(searchTerm.toLowerCase()) ||
    c.status.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="space-y-8 pb-12">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-3xl font-black text-[#1E293B] uppercase tracking-tight italic">
            {view === 'calendar' ? 'Calendario de Contenidos' : 'Publicación de Contenidos'}
          </h2>
          <p className="text-sm text-[#64748B] mt-1">
            {view === 'calendar' ? 'Vista general de piezas calendarizadas con diseño de campaña' : 'Panel de control y monitoreo de publicaciones'}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <input 
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Buscar por título, formato..."
            className="bg-white border-2 border-[#E2E8F0] rounded-2xl px-5 py-3 text-xs font-bold text-[#1E293B] outline-none focus:border-blue-600 shadow-sm"
          />
        </div>
      </div>

      <div className="space-y-6">
        {filteredContents.map(content => {
          const formattedPublish = formatDate(content.publishDate);
          const formattedDelivery = formatDate(content.deliveryDate);

          return (
            <div 
              key={content.id}
              onClick={() => onOpenContent(content)}
              className={`p-6 rounded-3xl border-2 transition-all cursor-pointer relative overflow-hidden group shadow-sm hover:shadow-xl bg-white ${
                content.status === 'Aprobado' ? 'border-[#DCFCE7] hover:border-emerald-500' :
                (content.status === 'Review' || content.status === 'Revisar') ? 'border-[#2563EB] hover:bg-blue-50/20' :
                content.status === 'Modificando' ? 'border-amber-300 hover:bg-amber-50/20' :
                'border-[#F1F5F9] hover:border-[#E2E8F0]'
              }`}
            >
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-5 min-w-0">
                  <div className={`w-14 h-14 rounded-2xl flex items-center justify-center font-black text-white shadow-inner transform -rotate-3 transition-transform group-hover:rotate-0 shrink-0 ${
                    content.format === 'Reel' ? 'bg-purple-600' : 
                    content.format === 'Carrusel' ? 'bg-blue-600' : 'bg-[#1E293B]'
                  }`}>
                    {content.format[0]}
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#64748B] uppercase tracking-wide mb-1">{content.format}</p>
                    <h5 className="font-black text-[#1E293B] leading-tight text-lg uppercase italic tracking-tight truncate">{content.title}</h5>
                    <div className="flex items-center gap-3 mt-1.5">
                      {formattedPublish && (
                        <span className="text-[10px] font-black uppercase tracking-widest text-purple-600 bg-purple-50 px-2 py-0.5 rounded-md border border-purple-100">
                          🚀 Pub: {formattedPublish}
                        </span>
                      )}
                      {view === 'calendar' && formattedDelivery && (
                        <span className="text-[10px] font-black uppercase tracking-widest text-blue-600 bg-blue-50 px-2 py-0.5 rounded-md border border-blue-100">
                          📅 Entrega: {formattedDelivery}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                <div className="flex flex-col items-end gap-2 shrink-0">
                  <div className={`px-4 py-1.5 rounded-full text-[10px] font-black uppercase tracking-widest shadow-md ${getStatusColor(content.status)}`}>
                    {content.status === 'Review' ? 'Revisar' : content.status}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
        {filteredContents.length === 0 && (
          <div className="bg-slate-50 border-2 border-dashed border-slate-200 rounded-3xl p-16 text-center">
            <CalendarIcon className="mx-auto text-slate-300 mb-4" size={48} />
            <h3 className="text-lg font-bold text-slate-700 mb-2">No hay contenidos en esta sección</h3>
            <p className="text-sm text-slate-500">Las piezas de contenido aparecerán aquí con el diseño exacto de tus sprints.</p>
          </div>
        )}
      </div>
    </div>
  );
};
