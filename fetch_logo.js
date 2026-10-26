const https = require('https');
const fs = require('fs');

https.get("https://i.ibb.co/ns0BghnP/Group-135-Photoroom.png", (res) => {
  const data = [];
  res.on('data', (chunk) => {
    data.push(chunk);
  });
  res.on('end', () => {
    const buffer = Buffer.concat(data);
    const base64 = buffer.toString('base64');
    fs.writeFileSync('logo_base64.txt', base64);
  });
});
