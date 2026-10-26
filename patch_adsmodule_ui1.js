const fs = require('fs');
let file = fs.readFileSync('src/components/AdsModule.tsx', 'utf8');

const funnelInjection = `
                {/* Nivel 3: Embudo de Conversión E-Commerce */}
                <div className="bg-[#F8FAFC] border border-slate-200 p-6 rounded-2xl">
                    <div className="flex items-center gap-2 mb-4">
                        <span className="bg-emerald-100 text-emerald-800 text-[9px] font-black uppercase px-2 py-0.5 rounded tracking-widest">Nivel 3</span>
                        <h4 className="text-xs font-black uppercase text-slate-700 tracking-widest">Embudo de Conversión E-Commerce</h4>
                    </div>
                    <div className="flex flex-col md:flex-row items-stretch gap-2 bg-white p-4 rounded-xl shadow-sm border border-slate-100 overflow-hidden">
                        
                        <div className="flex-1 flex flex-col items-center justify-center p-4 relative group">
                            <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider mb-2 text-center">Clics</span>
                            <div className="text-xl font-black text-blue-600">{clicks.toLocaleString()}</div>
                        </div>

                        <div className="hidden md:flex flex-col items-center justify-center text-slate-300"><Sparkles size={16} className="rotate-90 md:rotate-0" /></div>

                        <div className="flex-1 flex flex-col items-center justify-center p-4 relative group border-t md:border-t-0 md:border-l border-slate-100">
                            <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider mb-2 text-center">Visitas Web</span>
                            <div className="text-xl font-black text-[#0F172A]">{metrics.landingPageViews?.toLocaleString() || 0}</div>
                        </div>

                        <div className="hidden md:flex flex-col items-center justify-center text-slate-300"><ArrowUpDown size={16} className="rotate-90 md:rotate-[-90deg]" /></div>

                        <div className="flex-1 flex flex-col items-center justify-center p-4 relative group border-t md:border-t-0 md:border-l border-slate-100">
                            <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider mb-2 text-center">Agregados</span>
                            <div className="text-xl font-black text-[#0F172A]">{metrics.addsToCart?.toLocaleString() || 0}</div>
                        </div>

                        <div className="hidden md:flex flex-col items-center justify-center text-slate-300"><ArrowUpDown size={16} className="rotate-90 md:rotate-[-90deg]" /></div>

                        <div className="flex-1 flex flex-col items-center justify-center p-4 relative group border-t md:border-t-0 md:border-l border-slate-100">
                            <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider mb-2 text-center">Iniciados</span>
                            <div className="text-xl font-black text-[#0F172A]">{metrics.checkoutsInitiated?.toLocaleString() || 0}</div>
                        </div>

                        <div className="hidden md:flex flex-col items-center justify-center text-slate-300"><ArrowUpDown size={16} className="rotate-90 md:rotate-[-90deg]" /></div>

                        <div className="flex-1 flex flex-col items-center justify-center p-4 relative group border-t md:border-t-0 md:border-l border-slate-100 bg-emerald-50/50">
                            <span className="text-[10px] text-emerald-600 font-bold uppercase tracking-wider mb-2 text-center">Compras</span>
                            <div className="text-xl font-black text-emerald-600">{purchases.toLocaleString()}</div>
                        </div>

                    </div>
                </div>
`;

file = file.replace(/{vueltas}\/Nivel 3 y Nivel 4 en columnas\*\//, `${funnelInjection}\n                {/* Nivel 4 y Nivel 5 en columnas */}`);
// The regex above will fail because of \{vueltas\}, I'll use a string replacement

let pieces = file.split('{/* Nivel 3 y Nivel 4 en columnas */}');
if(pieces.length > 1) {
    file = pieces[0] + funnelInjection + "\n                {/* Nivel 4 y Nivel 5 en columnas */}" + pieces[1];
}

// Rename Nivel 3 to Nivel 4
file = file.replace(/Nivel 3: Métricas de Alcance/g, "Nivel 4: Métricas de Alcance");
file = file.replace(/"bg-amber-100 text-amber-800(.*?)>Nivel 3/g, `"bg-amber-100 text-amber-800$1>Nivel 4`);
file = file.replace(/"bg-amber-100 text-amber-800(.*?)>Nivel 4/, `"bg-purple-100 text-purple-800$1>Nivel 4`);

// Rename Nivel 4 to Nivel 5
file = file.replace(/Nivel 4: Enganche y Contenido Social/g, "Nivel 5: Enganche y Contenido Social");
file = file.replace(/"bg-amber-100 text-amber-800(.*?)>Nivel 4/g, `"bg-amber-100 text-amber-800$1>Nivel 5`);

fs.writeFileSync('src/components/AdsModule.tsx', file);
