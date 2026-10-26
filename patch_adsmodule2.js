const fs = require('fs');
let file = fs.readFileSync('src/components/AdsModule.tsx', 'utf8');

// 1. Accumulate values
const sumInjection = `
                    totalLandingPageViews += landingPageViewsVal;
                    totalAddsToCart += addsToCartVal;
                    totalCheckoutsInitiated += checkoutsInitiatedVal;
                    totalVideoPlays3s += videoPlays3sVal;
                    totalThruPlays += thruPlaysVal;
`;
file = file.replace(/totalVideo25 \+= v25;/, `${sumInjection}                    totalVideo25 += v25;`);

// 2. Set individual ad values in adMap
const adMapInjection = `
                                landingPageViews: landingPageViewsVal,
                                addsToCart: addsToCartVal,
                                checkoutsInitiated: checkoutsInitiatedVal,
                                videoPlays3s: videoPlays3sVal,
                                thruPlays: thruPlaysVal,
                                hookRate: impressions > 0 ? (videoPlays3sVal / impressions) * 100 : 0,
                                qualityRanking: qualityRankingVal,
                                engagementRanking: engagementRankingVal,
                                conversionRanking: conversionRankingVal,
`;
file = file.replace(/video25: v25,/, `${adMapInjection}                                video25: v25,`);

// 3. Update adMap accumulator if it already exists
const adMapSumInjection = `
                            adMap[adName].landingPageViews = (adMap[adName].landingPageViews || 0) + landingPageViewsVal;
                            adMap[adName].addsToCart = (adMap[adName].addsToCart || 0) + addsToCartVal;
                            adMap[adName].checkoutsInitiated = (adMap[adName].checkoutsInitiated || 0) + checkoutsInitiatedVal;
                            adMap[adName].videoPlays3s = (adMap[adName].videoPlays3s || 0) + videoPlays3sVal;
                            adMap[adName].thruPlays = (adMap[adName].thruPlays || 0) + thruPlaysVal;
                            adMap[adName].hookRate = (adMap[adName].impressions || 0) > 0 ? ((adMap[adName].videoPlays3s || 0) / (adMap[adName].impressions || 1)) * 100 : 0;
                            // Keep rankings as the last observed or override
                            adMap[adName].qualityRanking = qualityRankingVal || adMap[adName].qualityRanking;
                            adMap[adName].engagementRanking = engagementRankingVal || adMap[adName].engagementRanking;
                            adMap[adName].conversionRanking = conversionRankingVal || adMap[adName].conversionRanking;
`;
file = file.replace(/adMap\[adName\]\.video25 = \(adMap\[adName\]\.video25 \|\| 0\) \+ v25;/, `${adMapSumInjection}                            adMap[adName].video25 = (adMap[adName].video25 || 0) + v25;`);


// 4. Finally inject into setParsedData
const finalInjection = `
                        landingPageViews: totalLandingPageViews,
                        addsToCart: totalAddsToCart,
                        checkoutsInitiated: totalCheckoutsInitiated,
                        videoPlays3s: totalVideoPlays3s,
                        thruPlays: totalThruPlays,
                        hookRate: totalImpressions > 0 ? (totalVideoPlays3s / totalImpressions) * 100 : 0,
                        qualityRanking: 'Promedio', // aggregated not very useful, we will show per ad
                        engagementRanking: 'Promedio',
                        conversionRanking: 'Promedio',
`;
file = file.replace(/video25: totalVideo25,/, `${finalInjection}                        video25: totalVideo25,`);

fs.writeFileSync('src/components/AdsModule.tsx', file);
