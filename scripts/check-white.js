const fs = require('fs');
const lines = fs.readFileSync('C:/Users/Utilizador/Desktop/PontoCar/app/page.tsx', 'utf8').split('\n');
lines.forEach((l, i) => {
  if (l.includes('bg-white')) {
    console.log(`Line ${i + 1}: ${l.trim()}`);
  }
});
