
function cleanAndParseFloat_FIXED(val) {
    if (val === undefined || val === null) return 0;
    let str = String(val).trim();
    if (!str) return 0;
    
    // Remove currency symbols, spaces, quotes, etc. Keep digits, dots, commas, signs
    str = str.replace(/[^\d.,\-+]/g, '');
    if (!str) return 0;

    const hasDot = str.includes('.');
    const hasComma = str.includes(',');

    if (hasDot && hasComma) {
        const dotIdx = str.indexOf('.');
        const commaIdx = str.indexOf(',');
        if (dotIdx < commaIdx) {
            // e.g. 1.234,56 (European/Spanish)
            str = str.replace(/\./g, '').replace(',', '.');
        } else {
            // e.g. 1,234.56 (US/Standard)
            str = str.replace(/,/g, '');
        }
    } else if (hasComma) {
        // Only commas present
        const commaCount = (str.match(/,/g) || []).length;
        if (commaCount > 1) {
            // Multiple commas: 1,234,567
            str = str.replace(/,/g, '');
        } else {
            // Single comma: e.g. 253,56 or 0,183 or 1,234
            str = str.replace(',', '.');
        }
    } else if (hasDot) {
        // Only dots present
        const dotCount = (str.match(/\./g) || []).length;
        if (dotCount > 1) {
            // Multiple dots: 1.234.567
            str = str.replace(/\./g, '');
        } else {
            // Single dot: e.g. 0.183 or 253.56 or 1234.56 -> keep dot as decimal
            // Do nothing, standard parseFloat handles it!
        }
    }

    const num = parseFloat(str);
    return isNaN(num) ? 0 : num;
}

const testCases = [
    "0.183",
    "0.21",
    "253.56",
    "253,56",
    "0.02033333",
    "1,234.56",
    "1.234,56",
    "$ 801,82",
    "801.82",
    "0.500",
    "1.000",
    "1000",
    "1.000,50"
];

testCases.forEach(tc => {
    console.log(`${tc} -> ${cleanAndParseFloat_FIXED(tc)}`);
});

