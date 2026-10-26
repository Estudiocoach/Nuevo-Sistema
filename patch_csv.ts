import fs from 'fs';

let content = fs.readFileSync('src/components/AdsModule.tsx', 'utf-8');

// The keys
const oldKeys = `                const reachKeys = ['alcance', 'reach'];
                const spendKeys = ['importe gastado (ars)', 'importe gastado', 'amount spent (ars)', 'amount spent', 'inversión', 'inversion', 'gastado', 'spend'];
                const leadsKeys = ['resultados', 'results', 'clientes potenciales', 'leads', 'clientes potenciales (clientes potenciales de formulario de comentarios)', 'clientes potenciales en el sitio web', 'leads de formulario'];
                const clicksAllKeys = ['clics (todos)', 'clicks (all)', 'clics totales', 'clics', 'clicks'];`;

const newKeys = `                const reachKeys = ['alcance', 'reach'];
                const spendKeys = ['importe gastado (ars)', 'importe gastado', 'amount spent (ars)', 'amount spent', 'inversión', 'inversion', 'gastado', 'spend'];
                const costPerResultKeys = ['costo por resultado', 'cost per result', 'cpr', 'cpl'];
                const leadsKeys = ['resultados', 'results', 'clientes potenciales', 'leads', 'clientes potenciales (clientes potenciales de formulario de comentarios)', 'clientes potenciales en el sitio web', 'leads de formulario'];
                const clicksAllKeys = ['clics (todos)', 'clicks (all)', 'clics totales', 'clics', 'clicks'];`;

content = content.replace(oldKeys, newKeys);

// The getVal usage for spend and leads
const oldRowVals = `                    const reach = parseNumber(getVal(row, reachKeys));
                    const spend = parseNumber(getVal(row, spendKeys));
                    const leads = parseNumber(getVal(row, leadsKeys));
                    const clicks = parseNumber(getVal(row, linkClicksKeys));`;

const newRowVals = `                    const reach = parseNumber(getVal(row, reachKeys));
                    // We extract it unformatted directly
                    const spendRaw = getVal(row, spendKeys);
                    const spend = spendRaw ? parseFloat(spendRaw) : 0;
                    
                    const leadsRaw = getVal(row, leadsKeys);
                    const leads = leadsRaw ? parseFloat(leadsRaw) : 0;
                    
                    const cplRaw = getVal(row, costPerResultKeys);
                    const cpl = cplRaw ? parseFloat(cplRaw) : 0;
                    
                    const clicks = parseNumber(getVal(row, linkClicksKeys));`;

content = content.replace(oldRowVals, newRowVals);

// The exact calculation for Costo por resultado
const oldCalc = `                    leads: totalLeads,
                    cpl: totalLeads ? (totalSpend / totalLeads) : 0,
                    spend: totalSpend,`;

const newCalc = `                    leads: totalLeads,
                    cpl: totalLeads > 0 ? (totalSpend / totalLeads) : 0,
                    spend: totalSpend,`;

content = content.replace(oldCalc, newCalc);

fs.writeFileSync('src/components/AdsModule.tsx', content, 'utf-8');
