const fs = require('fs');
let file = fs.readFileSync('src/components/AdsModule.tsx', 'utf8');

// 1. Add column keys mapping
const columnKeysInjection = `
                const landingPageViewsKeys = ['visitas a la página de destino', 'landing page views', 'visitas a la pagina de destino'];
                const addsToCartKeys = ['artículos agregados al carrito', 'adds to cart', 'adds_to_cart', 'articulos agregados al carrito'];
                const checkoutsInitiatedKeys = ['pagos iniciados', 'checkouts initiated', 'checkouts_initiated'];
                const videoPlays3sKeys = ['reproducciones de video de 3 segundos', '3-second video plays', '3-second video views'];
                const thruPlaysKeys = ['thruplays'];
                const qualityRankingKeys = ['clasificación de calidad', 'quality ranking', 'clasificacion de calidad'];
                const engagementRankingKeys = ['clasificación de porcentaje de interacción', 'engagement rate ranking', 'clasificacion de porcentaje de interaccion', 'clasificación de interacción'];
                const conversionRankingKeys = ['clasificación de porcentaje de conversión', 'conversion rate ranking', 'clasificacion de porcentaje de conversion', 'clasificación de conversión'];
`;

file = file.replace(/const frequencyKeys = \['frecuencia', 'frequency'\];/, `const frequencyKeys = ['frecuencia', 'frequency'];${columnKeysInjection}`);

// 2. Add accumulator variables
const accumulatorInjection = `
                let totalLandingPageViews = 0;
                let totalAddsToCart = 0;
                let totalCheckoutsInitiated = 0;
                let totalVideoPlays3s = 0;
                let totalThruPlays = 0;
`;
file = file.replace(/let totalVideo25 = 0;/, `${accumulatorInjection}                let totalVideo25 = 0;`);

// 3. Extract in row loop
const rowExtractionInjection = `
                    const landingPageViewsVal = cleanAndParseFloat(getVal(row, landingPageViewsKeys));
                    const addsToCartVal = cleanAndParseFloat(getVal(row, addsToCartKeys));
                    const checkoutsInitiatedVal = cleanAndParseFloat(getVal(row, checkoutsInitiatedKeys));
                    const videoPlays3sVal = cleanAndParseFloat(getVal(row, videoPlays3sKeys));
                    const thruPlaysVal = cleanAndParseFloat(getVal(row, thruPlaysKeys));
                    const qualityRankingVal = getVal(row, qualityRankingKeys) || 'Promedio';
                    const engagementRankingVal = getVal(row, engagementRankingKeys) || 'Promedio';
                    const conversionRankingVal = getVal(row, conversionRankingKeys) || 'Promedio';
`;
file = file.replace(/const v25 = cleanAndParseFloat\(getVal\(row, video25Keys\)\);/, `${rowExtractionInjection}                    const v25 = cleanAndParseFloat(getVal(row, video25Keys));`);

fs.writeFileSync('src/components/AdsModule.tsx', file);
