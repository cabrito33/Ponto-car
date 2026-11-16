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
      lines.forEach((l, i) => {
        if (/className=.*(bg-brand\b)/.test(l) && (l.includes('<section') || l.includes('<div') || l.includes('rounded-'))) {
          // Check if it's a container (not w-1.5, not w-2, not rounded-full dot)
          if (!l.includes('w-1.5') && !l.includes('w-2') && !l.includes('w-6') && !l.includes('w-10') && !l.includes('w-14') && !l.includes('w-12') && !l.includes('w-8')) {
            console.log(`${path.relative('C:/Users/Utilizador/Desktop/PontoCar', full)}:${i+1} -> ${l.trim()}`);
          }
        }
      });
    }
  }
}

search('C:/Users/Utilizador/Desktop/PontoCar');
