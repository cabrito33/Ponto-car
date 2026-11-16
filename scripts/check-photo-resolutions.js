const fs = require('fs');
const path = require('path');

// Read image dimensions without external libraries (PNG/JPEG header parser)
function getImageDimensions(filePath) {
  const buffer = fs.readFileSync(filePath);
  // PNG
  if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4E && buffer[3] === 0x47) {
    return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20), type: 'png' };
  }
  // JPEG
  if (buffer[0] === 0xFF && buffer[1] === 0xD8) {
    let offset = 2;
    while (offset < buffer.length) {
      if (buffer[offset] !== 0xFF) break;
      const marker = buffer[offset + 1];
      if (marker === 0xC0 || marker === 0xC2) {
        return {
          height: buffer.readUInt16BE(offset + 5),
          width: buffer.readUInt16BE(offset + 7),
          type: 'jpg'
        };
      }
      offset += 2 + buffer.readUInt16BE(offset + 2);
    }
  }
  // WEBP
  if (buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP') {
    const type = buffer.toString('ascii', 12, 16);
    if (type === 'VP8X') {
      const width = 1 + buffer.readUInt32LE(24) & 0xFFFFFF;
      const height = 1 + buffer.readUInt32LE(27) & 0xFFFFFF;
      return { width, height, type: 'webp' };
    }
  }
  return null;
}

const under1200 = [];
const allPhotos = [];

function checkDir(dir) {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) checkDir(full);
    else if (/\.(jpg|jpeg|png|webp)$/i.test(entry.name)) {
      const dims = getImageDimensions(full);
      const rel = path.relative('C:/Users/Utilizador/Desktop/PontoCar', full);
      if (dims) {
        allPhotos.push({ file: rel, ...dims });
        if (dims.width < 1200) {
          under1200.push({ file: rel, ...dims });
        }
      }
    }
  }
}

checkDir('C:/Users/Utilizador/Desktop/PontoCar/public');

console.log('Total photos found:', allPhotos.length);
allPhotos.forEach(p => console.log(`${p.file}: ${p.width}x${p.height} (${p.type})`));
console.log('\nUnder 1200px width:', under1200.length);
under1200.forEach(p => console.log(`  -> ${p.file}: ${p.width}x${p.height}`));

const docContent = `# Relatório de Fotografias com Resolução Inferior a 1200 px

Este documento lista todas as imagens locais do catálogo ou de suporte que possuem largura inferior a 1200 px, para futura substituição por fotografias de alta resolução em catálogo de produção.

| Ficheiro | Resolução Atual | Observações / Recomendação |
| :--- | :--- | :--- |
${under1200.map(p => `| \`/${p.file.replace(/\\/g, '/')}\` | ${p.width} × ${p.height} px | Substituir por fotografia de alta resolução (mínimo 1600 px de largura, enquadramento 4:3) |`).join('\n')}

*Total de fotografias a substituir:* ${under1200.length}
`;

fs.writeFileSync('C:/Users/Utilizador/Desktop/PontoCar/docs/fotos-a-substituir.md', docContent, 'utf8');
console.log('Saved to /docs/fotos-a-substituir.md');
