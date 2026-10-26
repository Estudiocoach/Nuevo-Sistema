const fs = require('fs');
let file = fs.readFileSync('src/components/AdsModule.tsx', 'utf8');

if(!file.includes('const getRankingColor')) {
const helperInjection = `
const getRankingColor = (rankingStr: string | undefined): string => {
    if (!rankingStr) return 'bg-slate-200';
    const lower = rankingStr.toLowerCase();
    if (lower.includes('encima') || lower.includes('above')) return 'bg-emerald-500 shadow-emerald-500/20';
    if (lower.includes('debajo') || lower.includes('below')) return 'bg-red-500 shadow-red-500/20';
    if (lower.includes('promedio') || lower.includes('average')) return 'bg-amber-400 shadow-amber-400/20';
    return 'bg-slate-200';
};
`;
file = file.replace(/const FunnelTab: React\.FC/, helperInjection + '\nconst FunnelTab: React.FC');
}

if(!file.includes('Salud Algoritmo')) {
const theadSearch = `                                        <th className="py-2.5 px-3 cursor-pointer select-none hover:text-slate-700" onClick={() => toggleSort('cpr')}>
                                            CPR {creativeSortField === 'cpr' && (creativeSortOrder === 'asc' ? '↑' : '↓')}
                                        </th>`;
const theadReplace = `                                        <th className="py-2.5 px-3 cursor-pointer select-none hover:text-slate-700" onClick={() => toggleSort('cpr')}>
                                            CPR {creativeSortField === 'cpr' && (creativeSortOrder === 'asc' ? '↑' : '↓')}
                                        </th>
                                        <th className="py-2.5 px-3" title="Clasificación de Meta: Calidad | Interacción | Conversión">
                                            Salud Algoritmo
                                        </th>`;
file = file.replace(theadSearch, theadReplace);
}

if(!file.includes('getRankingColor(ad.qualityRanking)')) {
const rowSearch = `                                            <td className="py-2 px-3 text-slate-900">{ad.results.toLocaleString()}</td>
                                            <td className="py-2 px-3 text-emerald-700">{formatCurrency(ad.cpr)}</td>`;
const rowReplace = `                                            <td className="py-2 px-3 text-slate-900">{ad.results.toLocaleString()}</td>
                                            <td className="py-2 px-3 text-emerald-700">{formatCurrency(ad.cpr)}</td>
                                            <td className="py-2 px-3">
                                                <div className="flex items-center gap-1.5" title={\`Calidad: \${ad.qualityRanking || 'N/A'}\\nInteracción: \${ad.engagementRanking || 'N/A'}\\nConversión: \${ad.conversionRanking || 'N/A'}\`}>
                                                    <div className={\`w-2 h-2 rounded-full shadow-sm \${getRankingColor(ad.qualityRanking)}\`} />
                                                    <div className={\`w-2 h-2 rounded-full shadow-sm \${getRankingColor(ad.engagementRanking)}\`} />
                                                    <div className={\`w-2 h-2 rounded-full shadow-sm \${getRankingColor(ad.conversionRanking)}\`} />
                                                </div>
                                            </td>`;
file = file.replace(rowSearch, rowReplace);
}

fs.writeFileSync('src/components/AdsModule.tsx', file);
