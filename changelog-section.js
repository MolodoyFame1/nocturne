'use strict';
// Печатает из CHANGELOG.md раздел указанной версии: node scripts/changelog-section.js 1.0.3
const fs = require('fs'), path = require('path');
const ver = String(process.argv[2] || '').replace(/^v/, '');
const lines = fs.readFileSync(path.join(__dirname, '..', 'CHANGELOG.md'), 'utf8').split(/\r?\n/);
const out = []; let on = false;
for (const l of lines) {
  const m = /^##\s+(\S+)/.exec(l);
  if (m) { if (on) break; on = m[1] === ver; continue; }
  if (on) out.push(l);
}
const text = out.join('\n').trim();
if (!text) { console.error('В CHANGELOG.md нет раздела для версии ' + ver); process.exit(1); }
console.log(text);
