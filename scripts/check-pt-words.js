const fs = require('fs');
const path = require('path');

const words = [
  'equipe', 'tela', 'arquivo', 'celular', 'acessar', 'baixar', 'salvar', 'gerenciar', 'cadastrar', 'conosco'
];

function searchWords(dir) {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (['node_modules', '.next', '.git', 'scripts'].includes(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) searchWords(full);
    else if (/\.(tsx|ts|js|jsx|json|md)$/.test(entry.name)) {
      const content = fs.readFileSync(full, 'utf8');
      const lines = content.split('\n');
      lines.forEach((line, idx) => {
        for (const w of words) {
          const reg = new RegExp(`\\b${w}\\b`, 'i');
          if (reg.test(line)) {
            // Check if it's code/imports
            if (!line.includes('import ') && !line.includes('from ') && !line.includes('file:')) {
              console.log(`${path.relative('C:/Users/Utilizador/Desktop/PontoCar', full)}:${idx + 1} [${w}] -> ${line.trim()}`);
            }
          }
        }
      });
    }
  }
}

searchWords('C:/Users/Utilizador/Desktop/PontoCar/app');
searchWords('C:/Users/Utilizador/Desktop/PontoCar/components');
searchWords('C:/Users/Utilizador/Desktop/PontoCar/src');
