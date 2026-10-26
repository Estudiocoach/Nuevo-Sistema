const fs = require('fs');
const Papa = require('papaparse');

// Let's create the prompt csv string with all rows from system prompt
const csvText = `﻿"Nombre del conjunto de anuncios",Día,Edad,Sexo,"Nombre del anuncio","Estado de la entrega","Nivel de la entrega",Alcance,Impresiones,Frecuencia,"Configuración de atribución","Tipo de resultado",Resultados,"Importe gastado (USD)","Costo por resultado",Inicio,Finalización,"Clics en el enlace","Clics (todos)","Tiempo promedio de reproducción del video","Reproducciones de video hasta el 50%","Reproducciones de video hasta el 75%","Reproducciones de video hasta el 95%","Reproducciones de video hasta el 25%","Reproducciones de video hasta el 100%","Clics únicos (todos)","Inicio del informe","Fin del informe"
"Reel Programa Nuevo - Copia",2026-09-11,45-54,male,"Reel Programa Nuevo",active,ad,33,36,1.09090909,"7 días tras clic o 1 día tras visualización",,,0.183,,2026-08-20,2026-09-13,,1,2,,,,1,,1,2026-09-11,2026-09-11
"Reel Dueño Bombero",2026-09-11,45-54,male,"Reel Dueño Bombero",active,ad,46,54,1.17391304,"7 días tras clic o 1 día tras visualización","Conversaciones con mensajes iniciadas",1,0.21,0.21,2026-08-17,2026-09-13,1,1,4,1,1,1,3,,1,2026-09-11,2026-09-11
"Reel Dueño Bombero",2026-09-11,35-44,unknown,"Reel Dueño Bombero",active,ad,2,2,1,"7 días tras clic o 1 día tras visualización",,,0,,2026-08-17,2026-09-13,,0,5,,,,,,0,2026-09-11,2026-09-11
"Reel Dueño Bombero",2026-09-11,65+,female,"Reel Dueño Bombero",active,ad,6,6,1,"7 días tras clic o 1 día tras visualización",,,0.09,,2026-08-17,2026-09-13,,0,3,,,,,,0,2026-09-11,2026-09-11
"Reel Dueño Bombero",2026-09-11,55-64,male,"Reel Dueño Bombero",active,ad,17,18,1.05882353,"7 días tras clic o 1 día tras visualización",,,0.19,,2026-08-17,2026-09-13,,1,8,2,1,1,2,1,1,2026-09-11,2026-09-11
"Reel Dueño Bombero",2026-09-11,65+,male,"Reel Dueño Bombero",active,ad,6,6,1,"7 días tras clic o 1 día tras visualización",,,0,,2026-08-17,2026-09-13,,0,6,,,,1,,0,2026-09-11,2026-09-11
"Reel Dueño Bombero",2026-09-11,45-54,female,"Reel Dueño Bombero",active,ad,31,32,1.03225806,"7 días tras clic o 1 día tras visualización",,,0.11,,2026-08-17,2026-09-13,,1,6,3,1,1,4,1,1,2026-09-11,2026-09-11
"Reel Dueño Bombero",2026-09-11,35-44,female,"Reel Dueño Bombero",active,ad,22,23,1.04545455,"7 días tras clic o 1 día tras visualización",,,0.14,,2026-08-17,2026-09-13,,0,4,1,1,,1,,0,2026-09-11,2026-09-11
"Reel Dueño Bombero",2026-09-11,35-44,male,"Reel Dueño Bombero",active,ad,36,38,1.05555556,"7 días tras clic o 1 día tras visualización",,,0.16,,2026-08-17,2026-09-13,,0,3,,,,1,,0,2026-09-11,2026-09-11
"Reel Dueño Bombero",2026-09-11,25-34,male,"Reel Dueño Bombero",active,ad,27,27,1,"7 días tras clic o 1 día tras visualización",,,0.04,,2026-08-17,2026-09-13,,0,3,,,,1,,0,2026-09-11,2026-09-11
"Reel Dueño Bombero",2026-09-11,55-64,female,"Reel Dueño Bombero",active,ad,24,25,1.04166667,"7 días tras clic o 1 día tras visualización",,,0.19,,2026-08-17,2026-09-13,1,1,6,2,1,,3,,1,2026-09-11,2026-09-11
"Reel Dueño Bombero",2026-09-11,25-34,female,"Reel Dueño Bombero",active,ad,14,15,1.07142857,"7 días tras clic o 1 día tras visualización",,,0.09,,2026-08-17,2026-09-13,,0,2,,,,,,0,2026-09-11,2026-09-11
"Reel Programa Nuevo - Copia",2026-09-11,65+,male,"Reel Programa Nuevo",active,ad,9,9,1,"7 días tras clic o 1 día tras visualización",,,0.02033333,,2026-08-20,2026-09-13,,1,4,,,,1,,1,2026-09-11,2026-09-11
"Reel Programa Nuevo - Copia",2026-09-11,65+,female,"Reel Programa Nuevo",active,ad,9,9,1,"7 días tras clic o 1 día tras visualización",,,0.07116667,,2026-08-20,2026-09-13,,1,5,,,,1,,1,2026-09-11,2026-09-11
"Reel Programa Nuevo - Copia",2026-09-11,35-44,female,"Reel Programa Nuevo",active,ad,24,26,1.08333333,"7 días tras clic o 1 día tras visualización",,,0.13216667,,2026-08-20,2026-09-13,,0,6,2,1,1,3,1,0,2026-09-11,2026-09-11
"Reel Programa Nuevo - Copia",2026-09-11,45-54,female,"Reel Programa Nuevo",active,ad,29,32,1.10344828,"7 días tras clic o 1 día tras visualización",,,0.14233333,,2026-08-20,2026-09-13,,1,4,1,1,1,1,,1,2026-09-11,2026-09-11
"Reel Programa Nuevo - Copia",2026-09-11,55-64,female,"Reel Programa Nuevo",active,ad,31,34,1.09677419,"7 días tras clic o 1 día tras visualización",,,0.183,,2026-08-20,2026-09-13,,0,5,1,1,1,2,1,0,2026-09-11,2026-09-11
"Reel Programa Nuevo - Copia",2026-09-11,35-44,male,"Reel Programa Nuevo",active,ad,16,17,1.0625,"7 días tras clic o 1 día tras visualización",,,0.08133333,,2026-08-20,2026-09-13,,0,2,,,,,,0,2026-09-11,2026-09-11
"Reel Programa Nuevo - Copia",2026-09-11,25-34,male,"Reel Programa Nuevo",active,ad,14,14,1,"7 días tras clic o 1 día tras visualización",,,0.122,,2026-08-20,2026-09-13,,1,8,1,1,1,1,1,1,2026-09-11,2026-09-11
"Reel Programa Nuevo - Copia",2026-09-11,55-64,male,"Reel Programa Nuevo",active,ad,21,25,1.19047619,"7 días tras clic o 1 día tras visualización",,,0.23383333,,2026-08-20,2026-09-13,,3,7,1,1,1,4,,2,2026-09-11,2026-09-11
"Reel Programa Nuevo - Copia",2026-09-11,25-34,female,"Reel Programa Nuevo",active,ad,4,4,1,"7 días tras clic o 1 día tras visualización",,,0.061,,2026-08-20,2026-09-13,,0,14,1,1,,1,,0,2026-09-11,2026-09-11`;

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

const cleanAndParseFloat_FIXED = (val) => {
    if (val === undefined || val === null) return 0;
    let str = String(val).trim();
    if (!str) return 0;
    
    str = str.replace(/[^\d.,\-+]/g, '');
    if (!str) return 0;

    const hasDot = str.includes('.');
    const hasComma = str.includes(',');

    if (hasDot && hasComma) {
        const dotIdx = str.indexOf('.');
        const commaIdx = str.indexOf(',');
        if (dotIdx < commaIdx) {
            str = str.replace(/\./g, '').replace(/,/g, '.');
        } else {
            str = str.replace(/,/g, '');
        }
    } else if (hasComma) {
        const commaCount = (str.match(/,/g) || []).length;
        if (commaCount > 1) {
            str = str.replace(/,/g, '');
        } else {
            str = str.replace(/,/g, '.');
        }
    } else if (hasDot) {
        const dotCount = (str.match(/\./g) || []).length;
        if (dotCount > 1) {
            str = str.replace(/\./g, '');
        }
    }

    const num = parseFloat(str);
    return isNaN(num) ? 0 : num;
};

const parsed = Papa.parse(csvText, { header: true, skipEmptyLines: true });

let currentTotalSpend = 0;
let fixedTotalSpend = 0;

parsed.data.forEach(row => {
    const keys = Object.keys(row);
    const spendKey = keys.find(k => k.toLowerCase().includes('importe gastado') || k.toLowerCase().includes('amount spent'));
    if (spendKey) {
        const raw = row[spendKey];
        currentTotalSpend += cleanAndParseFloat_CURRENT(raw);
        fixedTotalSpend += cleanAndParseFloat_FIXED(raw);
    }
});

console.log("Current total spend:", currentTotalSpend);
console.log("Fixed total spend:", fixedTotalSpend);

