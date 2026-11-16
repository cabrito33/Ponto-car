const https = require('https');
const fs = require('fs');
const path = require('path');

const targetPath = path.join(__dirname, '..', 'public', 'covers', 'stock-cover.webp');
// Test quality to ensure <= 250KB while retaining 2400px width
const url = 'https://images.unsplash.com/photo-1503376780353-7e6692767b70?auto=format&fit=crop&w=2400&q=52&fm=webp';

function fetchUrl(u) {
  https.get(u, (res) => {
    if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
      fetchUrl(res.headers.location);
      return;
    }
    const file = fs.createWriteStream(targetPath);
    res.pipe(file);
    file.on('finish', () => {
      file.close();
      const stats = fs.statSync(targetPath);
      console.log('Resulting size:', stats.size, 'bytes (', Math.round(stats.size / 1024), 'KB)');
    });
  });
}

fetchUrl(url);
