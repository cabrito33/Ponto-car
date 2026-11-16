const fs = require('fs');
const path = require('path');

function search(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (['node_modules', '.next', '.git', 'scripts'].includes(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) search(full);
    else if (/\.(tsx|ts)$/.test(entry.name)) {
      const content = fs.readFileSync(full, 'utf8');
      if (content.toLowerCase().includes('dúvidas') || content.toLowerCase().includes('duvidas')) {
        console.log('Found in:', full);
      }
    }
  }
}

search('C:/Users/Utilizador/Desktop/PontoCar');
