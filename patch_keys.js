const fs = require('fs');
let file = fs.readFileSync('src/components/AdsModule.tsx', 'utf8');

file = file.replace(/const videoPlays3sKeys = \['reproducciones de video de 3 segundos', '3-second video plays', '3-second video views'\];/, "const videoPlays3sKeys = ['reproducciones de video de 3 segundos', '3-second video plays', '3-second video views', 'reproducciones de 3 segundos', 'reproducciones continuas de videos de 3 segundos'];");

file = file.replace(/const qualityRankingKeys = \['clasificación de calidad', 'quality ranking', 'clasificacion de calidad'\];/, "const qualityRankingKeys = ['clasificación de calidad', 'quality ranking', 'clasificacion de calidad', 'clasificación de la calidad'];");

fs.writeFileSync('src/components/AdsModule.tsx', file);
