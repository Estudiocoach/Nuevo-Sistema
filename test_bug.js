const fs = require('fs');

const cleanAndParseFloat_CURRENT = (val) => {
    if (val === undefined || val === null) return 0;
    let str = String(val).trim();
    if (!str) return 0;
    
    str = str.replace(/[^\d.,\-+]/g, '');
    if (!str) return 0;

    if (str.includes('.') && str.includes(',')) {
        const dotIdx = str.indexOf('.');
        const commaIdx = str.indexOf(',');
        if (dotIdx < commaIdx) {
            str = str.replace(/\./g, '').replace(/,/g, '.');
        } else {
            str = str.replace(/,/g, '');
        }
    } else if (str.includes(',')) {
        const parts = str.split(',');
        const lastPart = parts[parts.length - 1];
        if (lastPart.length === 3) {
            str = str.replace(/,/g, '');
        } else {
            str = str.replace(/,/g, '.');
        }
    } else if (str.includes('.')) {
        const parts = str.split('.');
        const lastPart = parts[parts.length - 1];
        if (lastPart.length === 3) {
            str = str.replace(/\./g, '');
        }
    }
    const num = parseFloat(str);
    return isNaN(num) ? 0 : num;
};

// Let's test with sample values from Meta CSV:
console.log("0.183 parsed CURRENT:", cleanAndParseFloat_CURRENT("0.183"));
console.log("0.02033333 parsed CURRENT:", cleanAndParseFloat_CURRENT("0.02033333"));
console.log("0.07116667 parsed CURRENT:", cleanAndParseFloat_CURRENT("0.07116667"));
console.log("0.13216667 parsed CURRENT:", cleanAndParseFloat_CURRENT("0.13216667"));
console.log("0.14233333 parsed CURRENT:", cleanAndParseFloat_CURRENT("0.14233333"));
console.log("253.56 parsed CURRENT:", cleanAndParseFloat_CURRENT("253.56"));
