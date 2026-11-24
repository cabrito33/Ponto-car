// Reuse the existing vector identity to produce a static, portable social card.
const sharp = require('sharp');
const path = require('node:path');

async function main() {
  const root = path.resolve(__dirname, '..');
  const logo = await sharp(path.join(root, 'public/logo-dark.svg')).resize(520, 322, { fit: 'inside' }).png().toBuffer();
  const caption = Buffer.from(`<svg width="1200" height="630" xmlns="http://www.w3.org/2000/svg"><rect width="1200" height="630" fill="#060607"/><rect y="620" width="1200" height="10" fill="#E01F29"/><text x="80" y="470" fill="#F4F2EF" font-family="Arial, sans-serif" font-size="36">Comércio Automóvel · Amadora</text><text x="80" y="545" fill="#A7ABB2" font-family="Arial, sans-serif" font-size="28">Protótipo de demonstração · Catálogo ilustrativo</text></svg>`);
  await sharp(caption).composite([{ input: logo, left: 70, top: 60 }]).png().toFile(path.join(root, 'public/opengraph.png'));
}
main().catch(error => { console.error(error); process.exitCode = 1; });
