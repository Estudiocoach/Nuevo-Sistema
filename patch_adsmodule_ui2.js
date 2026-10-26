const fs = require('fs');
let file = fs.readFileSync('src/components/AdsModule.tsx', 'utf8');

const engagementInjection = `
                        <div className="grid grid-cols-4 gap-2 mt-2">
                            <div className="bg-white border border-slate-100 p-2.5 rounded-xl shadow-sm text-center col-span-2">
                                <span className="text-[8px] text-slate-400 font-black uppercase tracking-wider block mb-0.5" title="Porcentaje de personas que se quedaron al menos 3 segundos de impresión">Tasa de Enganche (Hook Rate)</span>
                                <div className="text-sm font-black text-[#0F172A]">{(metrics.hookRate || 0).toFixed(2)}%</div>
                            </div>
                            <div className="bg-white border border-slate-100 p-2.5 rounded-xl shadow-sm text-center">
                                <span className="text-[8px] text-slate-400 font-black uppercase tracking-wider block mb-0.5">Repr. 3s</span>
                                <div className="text-sm font-black text-slate-800">{metrics.videoPlays3s?.toLocaleString() || 0}</div>
                            </div>
                            <div className="bg-white border border-slate-100 p-2.5 rounded-xl shadow-sm text-center">
                                <span className="text-[8px] text-slate-400 font-black uppercase tracking-wider block mb-0.5">ThruPlays (15s)</span>
                                <div className="text-sm font-black text-slate-800">{metrics.thruPlays?.toLocaleString() || 0}</div>
                            </div>
                        </div>
`;

let pieces = file.split('{comments.toLocaleString()}</div>\n                            </div>\n                        </div>');
if(pieces.length > 1) {
    file = pieces[0] + '{comments.toLocaleString()}</div>\n                            </div>\n                        </div>' + engagementInjection + pieces[1];
}

fs.writeFileSync('src/components/AdsModule.tsx', file);
