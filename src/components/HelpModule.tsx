import React from 'react';
import { motion } from 'motion/react';
import { ChevronRight, BookOpen, Info, CheckCircle2, Star } from 'lucide-react';
import { appDocumentation } from '../documentation';

export function HelpModule() {
  return (
    <div className="max-w-4xl mx-auto pb-24">
      <div className="flex items-center gap-6 mb-12">
        <div className="w-16 h-16 bg-[#0F172A] rounded-[24px] flex items-center justify-center shadow-xl shadow-slate-200">
          <BookOpen className="text-white" size={32} />
        </div>
        <div>
          <h2 className="text-3xl font-black text-[#0F172A] italic uppercase tracking-tighter leading-none">Manual del <span className="text-blue-600">Portal</span></h2>
          <p className="text-[10px] font-black text-slate-400 uppercase tracking-[0.25em] mt-2 italic flex items-center gap-2">
            <span>Guía de Operaciones v{appDocumentation.version}</span>
          </p>
        </div>
      </div>

      <div className="space-y-6">
        {appDocumentation.sections.map((section, idx) => (
          <motion.div
            key={section.id}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: idx * 0.05 }}
            className="bg-white rounded-[32px] border border-slate-100 shadow-sm overflow-hidden group"
          >
            <div className="p-8 md:p-10">
              <div className="flex flex-col md:flex-row gap-8">
                <div className="w-14 h-14 md:w-16 md:h-16 rounded-[20px] bg-slate-50 flex items-center justify-center shrink-0 border border-slate-100 transition-transform group-hover:scale-110 group-hover:rotate-3">
                   <Info className="text-[#0F172A]" size={24} />
                </div>
                <div className="flex-1">
                  <h3 className="text-2xl font-black text-[#0F172A] uppercase italic tracking-tighter mb-2">
                    {section.title}
                  </h3>
                  <p className="text-slate-500 font-medium leading-relaxed mb-6">
                    {section.description}
                  </p>
                  
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {section.features.map((feature, fIdx) => (
                      <div key={fIdx} className="flex items-start gap-3 p-4 rounded-2xl bg-slate-50/50 border border-slate-100">
                        <CheckCircle2 size={16} className="text-blue-500 shrink-0 mt-0.5" />
                        <span className="text-xs font-bold text-slate-600 leading-tight italic">{feature}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        ))}
      </div>

      <div className="mt-12 bg-blue-600 rounded-[40px] p-10 text-white relative overflow-hidden">
        <div className="absolute top-0 right-0 p-10 opacity-10 rotate-12">
            <Star size={120} fill="currentColor" />
        </div>
        <div className="relative z-10 text-center md:text-left">
            <h3 className="text-3xl font-black uppercase italic tracking-tighter mb-2">Soporte Estratégico</h3>
            <p className="text-blue-100 font-medium mb-8 max-w-md">Si tienes dudas sobre el proceso o necesitas ayuda con un módulo específico, contacta con administración.</p>
            <button className="bg-white text-blue-600 px-8 py-4 rounded-2xl font-black uppercase tracking-widest text-[10px] italic hover:scale-105 transition-all shadow-xl shadow-blue-900/20 active:scale-95">
                Enviar Ticket de Ayuda
            </button>
        </div>
      </div>
    </div>
  );
}
