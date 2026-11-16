const fs = require('fs');
const path = require('path');

const ptBrPatterns = [
  { name: 'você / para você', regex: /\b(você|voce|para você|com você|de você)\b/i },
  { name: 'equipe', regex: /\bequipe\b/i },
  { name: 'tela / telas', regex: /\b(tela|telas)\b/i },
  { name: 'arquivo / arquivos', regex: /\b(arquivo|arquivos)\b/i },
  { name: 'celular / celulares', regex: /\b(celular|celulares)\b/i },
  { name: 'acessar / acesse', regex: /\b(acessar|acesse|acessando)\b/i },
  { name: 'baixar / baixe', regex: /\b(baixar|baixe|baixando)\b/i },
  { name: 'salvar / salve', regex: /\b(salvar|salve|salvando)\b/i },
  { name: 'gerenciar / gerencie', regex: /\b(gerenciar|gerencie|gerenciamento)\b/i },
  { name: 'cadastrar / cadastre', regex: /\b(cadastrar|cadastre|cadastro)\b/i }
];

function scan(dir) {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (['node_modules', '.next', '.git', 'scripts'].includes(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) scan(full);
    else if (/\.(tsx|ts|js|jsx|json)$/.test(entry.name)) {
      const content = fs.readFileSync(full, 'utf8');
      const lines = content.split('\n');
      lines.forEach((line, idx) => {
        for (const p of ptBrPatterns) {
          if (p.regex.test(line)) {
            // Ignore imports or filenames
            if (!line.includes('import ') && !line.includes('from ') && !line.includes('require(')) {
              console.log(`${path.relative('C:/Users/Utilizador/Desktop/PontoCar', full)}:${idx + 1} [${p.name}] -> ${line.trim()}`);
            }
          }
        }
      });
    }
  }
}

scan('C:/Users/Utilizador/Desktop/PontoCar/app');
scan('C:/Users/Utilizador/Desktop/PontoCar/components');
scan('C:/Users/Utilizador/Desktop/PontoCar/src');
console.log('PT-PT Audit completed.');
