const fs = require('fs');
const Papa = require('papaparse');

const csvText = fs.readFileSync('prompt_sample.csv', 'utf8');
const results = Papa.parse(csvText, { header: true, skipEmptyLines: true });

let totalSpend = 0;
results.data.forEach(row => {
  const keys = Object.keys(row);
  const spendKey = keys.find(k => k.toLowerCase().includes('importe gastado') || k.toLowerCase().includes('amount spent'));
  if (spendKey && row[spendKey]) {
    const val = parseFloat(row[spendKey].toString().replace(',', '.'));
    if (!isNaN(val)) totalSpend += val;
  }
});

console.log("Rows parsed:", results.data.length);
console.log("Total Spend for sample:", totalSpend);

