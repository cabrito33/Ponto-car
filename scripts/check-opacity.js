const fs = require('fs');
const path = require('path');

const regex = /\b(bg|text|border)-(bg-[0-3]|brand|line|silver|text)\/\d+/g;
const found = [];

function check(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (['node_modules', '.next', '.git'].includes(entry.name)) continue;
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) check(p);
    else if (/\.(tsx|ts|css)$/.test(entry.name)) {
      const content = fs.readFileSync(p, 'utf8');
      let m;
      while ((m = regex.exec(content)) !== null) {
        found.push({ file: p, match: m[0] });
      }
    }
  }
}

check('C:/Users/Utilizador/Desktop/PontoCar/app');
check('C:/Users/Utilizador/Desktop/PontoCar/components');
console.log('Matches:', found.length);
found.slice(0, 30).forEach(f => console.log(path.basename(f.file), f.match));
