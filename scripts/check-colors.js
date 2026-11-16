const fs = require('fs');
const path = require('path');

function scan(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (['node_modules', '.next', '.git', 'scripts'].includes(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) scan(full);
    else if (/\.(tsx|ts)$/.test(entry.name)) {
      const c = fs.readFileSync(full, 'utf8');
      if (c.includes('bg-white')) {
        console.log('bg-white found in:', full);
      }
    }
  }
}

scan('C:/Users/Utilizador/Desktop/PontoCar/app');
scan('C:/Users/Utilizador/Desktop/PontoCar/components');
console.log('bg-white check complete.');
