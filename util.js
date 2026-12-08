'use strict';
const fs = require('fs');
const path = require('path');

let logFile = null;
const ring = [];
function setLogFile(f) { logFile = f; }
function logf(...a) {
  const line = new Date().toISOString().replace('T', ' ').slice(0, 19) + ' ' + a.map(x => (x instanceof Error ? x.message : String(x))).join(' ');
  ring.push(line); if (ring.length > 300) ring.shift();
  if (logFile) { try { fs.appendFileSync(logFile, line + '\n'); } catch (e) { /* ignore */ } }
}
const logText = () => ring.join('\n');
const trunc = (s, n) => (String(s).length > n ? String(s).slice(0, n) : String(s));
const str = v => (v === null || v === undefined ? '' : String(v));

// Токены: ссылка с access_token=… или «голый» токен.
const TOK_RE = /access_token=([A-Za-z0-9_\-.]+)/;
const PLAIN_TOK = /\b(y0_[A-Za-z0-9_-]{30,}|AQAAAA[A-Za-z0-9_-]{20,})/;
function extractToken(s) {
  s = String(s || '').trim();
  let m = TOK_RE.exec(s); if (m) return m[1];
  if (/^[A-Za-z0-9_\-.]{20,}$/.test(s)) return s;
  return '';
}
function findToken(s) {
  let m = TOK_RE.exec(s || ''); if (m) return m[1];
  m = PLAIN_TOK.exec(s || ''); return m ? m[1] : '';
}
module.exports = { setLogFile, logf, logText, trunc, str, extractToken, findToken, path };
