const fs = require('fs');
const path = require('path');

function search(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (['node_modules', '.next', '.git', 'scripts'].includes(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) search(full);
    else if (/\.(tsx|ts)$/.test(entry.name)) {
      const content = fs.readFileSync(full, 'utf8');
      const lines = content.split('\n');
      lines.forEach((line, i) => {
        if (line.includes('bg-brand') || line.includes('bg-brand-dark') || line.includes('bg-brand-hot')) {
          console.log(`${path.relative('C:/Users/Utilizador/Desktop/PontoCar', full)}:${i + 1} -> ${line.trim()}`);
        }
      });
    }
  }
}

search('C:/Users/Utilizador/Desktop/PontoCar');
