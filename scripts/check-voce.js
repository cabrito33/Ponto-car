const fs = require('fs');
const path = require('path');

function searchAll(dir) {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (['node_modules', '.next', '.git', 'scripts'].includes(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) searchAll(full);
    else if (/\.(tsx|ts|js|jsx|json|md)$/.test(entry.name)) {
      const content = fs.readFileSync(full, 'utf8');
      const lines = content.split('\n');
      lines.forEach((line, idx) => {
        if (/voc[eê]/i.test(line)) {
          console.log(`${path.relative('C:/Users/Utilizador/Desktop/PontoCar', full)}:${idx + 1} -> ${line.trim()}`);
        }
      });
    }
  }
}

searchAll('C:/Users/Utilizador/Desktop/PontoCar/app');
searchAll('C:/Users/Utilizador/Desktop/PontoCar/components');
searchAll('C:/Users/Utilizador/Desktop/PontoCar/src');
