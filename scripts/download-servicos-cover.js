const https = require('https');
const fs = require('fs');
const path = require('path');

const targetPath = path.join(__dirname, '..', 'public', 'covers', 'servicos.webp');

// High-end dark automotive detail: sleek modern LED headlight & contour in dark environment, no logos, no plates, no people
// Photo by Adrian N (@adrian_n) on Unsplash - Dark automotive front lighting detail
const url = 'https://images.unsplash.com/photo-1617788138017-80ad40651399?auto=format&fit=crop&w=2000&q=55&fm=webp';

function fetchUrl(u) {
  https.get(u, (res) => {
    if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
      fetchUrl(res.headers.location);
      return;
    }
    if (res.statusCode !== 200) {
      console.error('HTTP Error:', res.statusCode);
      return;
    }
    const file = fs.createWriteStream(targetPath);
    res.pipe(file);
    file.on('finish', () => {
      file.close();
      const stats = fs.statSync(targetPath);
      console.log('Downloaded servicos.webp, size:', stats.size, 'bytes (', Math.round(stats.size / 1024), 'KB)');
    });
  }).on('error', (err) => {
    console.error('Error:', err.message);
  });
}

fetchUrl(url);
