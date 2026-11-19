const fs = require('node:fs');

console.log('## Dependency audit\n');
for (const scope of ['full', 'production']) {
  const report = JSON.parse(fs.readFileSync(`audit-results/${scope}.json`, 'utf8'));
  console.log(`### ${scope}\n`);
  if (!report.metadata?.vulnerabilities || report.error) {
    console.log('Audit unavailable or failed; inspect the JSON artifact.\n');
    process.exitCode = 1;
    continue;
  }
  console.log(`Counts: ${JSON.stringify(report.metadata.vulnerabilities)}\n`);
  for (const [name, finding] of Object.entries(report.vulnerabilities || {})) {
    console.log(`- ${name}: ${finding.severity}; affected range: ${finding.range}`);
    for (const advisory of finding.via) {
      console.log(typeof advisory === 'string'
        ? `  - Via dependency: ${advisory}`
        : `  - ${advisory.title}: ${advisory.url}`);
    }
  }
}
