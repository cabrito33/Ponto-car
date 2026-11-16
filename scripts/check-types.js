const fs = require('fs');
const content = fs.readFileSync('src/lib/types.ts', 'utf8');
content.split('\n').forEach((line, idx) => {
  if (line.includes('ink')) console.log(idx + 1, line);
});
