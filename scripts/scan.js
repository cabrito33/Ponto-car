const fs = require('fs');
const path = require('path');

const forbiddenPatterns = [
  { name: 'ink (class/token)', regex: /\b(bg-ink|text-ink|border-ink|ink-2)\b/ },
  { name: 'paper (class/token)', regex: /\b(bg-paper|text-paper|border-paper|paper-2)\b/ },
  { name: 'primary (class/token)', regex: /\b(bg-primary|text-primary|border-primary)\b/ },
  { name: 'dark-* class', regex: /\b(bg-dark-|text-dark-|border-dark-|dark:bg-dark-)/ },
  { name: 'warm-* class', regex: /\b(bg-warm-|text-warm-|border-warm-)/ },
  { name: '#000 (pure black)', regex: /#000000|#000\b/ },
  { name: '#0E0E10 (old ink)', regex: /#0E0E10/i },
  { name: '#1A1A1E (old ink-2)', regex: /#1A1A1E/i },
  { name: '#F6F5F3 (old warm)', regex: /#F6F5F3/i },
  { name: '#E30613 (old brand)', regex: /#E30613/i },
  { name: 'bg-black', regex: /\bbg-black\b/ },
  { name: 'text-black', regex: /\btext-black\b/ },
  { name: 'bg-surface (old porcelain)', regex: /\bbg-surface\b/ },
  { name: 'bg-bg-alt (old porcelain)', regex: /\bbg-bg-alt\b/ },
  { name: 'bg-bg without -0/1/2/3', regex: /\bbg-bg\b(?!\s*-[0-3])/ },
  { name: 'disallowed colors (blue/orange/yellow)', regex: /\b(text|bg|border)-(blue|orange|yellow|amber|indigo|violet|purple|cyan|sky)-\d+\b/ },
  { name: 'emoji', regex: /[\u{1F300}-\u{1F9FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/u }
];

function scanDir(dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    if (['node_modules', '.next', '.git', 'scripts'].includes(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) scanDir(full);
    else if (/\.(ts|tsx|js|jsx|css)$/.test(entry.name)) {
      const content = fs.readFileSync(full, 'utf8');
      const matches = [];
      for (const p of forbiddenPatterns) {
        if (p.regex.test(content)) {
          matches.push(p.name);
        }
      }
      if (matches.length > 0) {
        console.log(path.relative('C:/Users/Utilizador/Desktop/PontoCar', full), '->', matches.join(', '));
      }
    }
  }
}

scanDir('C:/Users/Utilizador/Desktop/PontoCar');
console.log('Scan completed.');
