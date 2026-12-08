'use strict';
// Проксирует аудио с CDN через локальный сервер: нужно эквалайзеру (Web Audio молчит на чужом домене без CORS).
const { Readable } = require('stream');
async function proxyStream(link, req, res) {
  const h = {}; if (req.headers.range) h.Range = req.headers.range;
  const ac = new AbortController(); req.on('close', () => ac.abort());
  const r = await fetch(link, { headers: h, signal: ac.signal });
  const out = { 'Cache-Control': 'no-store' };
  for (const k of ['content-type', 'content-length', 'content-range', 'accept-ranges']) { const v = r.headers.get(k); if (v) out[k] = v; }
  res.writeHead(r.status, out);
  if (!r.body) { res.end(); return; }
  const rs = Readable.fromWeb(r.body);
  rs.on('error', () => { try { res.end(); } catch (e) {} });
  rs.pipe(res);
}
module.exports = { proxyStream };
