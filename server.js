'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const { logf, logText, extractToken } = require('./util');
const { acceptToken } = require('./auth');
const { getLyrics } = require('./lyrics');
const { proxyStream } = require('./proxy');
const { importList } = require('./importer');

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json' };

function createApp({ ym, store, webRoot, login, win, discord, updater }) {
  const app = { port: 0, last: Date.now() };
  const jsonOut = (res, code, v) => { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(v)); };
  const readBody = req => new Promise(r => { let b = ''; req.on('data', d => { b += d; if (b.length > 65536) req.destroy(); }); req.on('end', () => r(b)); req.on('error', () => r('')); });

  const api = {};
  const get = (p, f) => { api[p] = { f }; };
  const post = (p, f) => { api[p] = { f, post: true }; };
  const q = (u, k) => u.searchParams.get(k) || '';

  get('/api/ping', async () => ({ ok: true, app: 'nocturne' }));
  get('/api/ready', async () => ({ ok: true }));
  get('/api/config', async (req, u) => {
    if (req.method === 'POST') {
      let tok = ''; try { tok = extractToken(JSON.parse(await readBody(req)).token); } catch (e) { /* пусто */ }
      if (!tok) throw new Error('не похоже на токен');
      return { ok: true, login: await acceptToken(ym, store, tok) };
    }
    const res = { hasToken: store.has(), encrypted: store.encrypted };
    if (res.hasToken) { try { res.login = (await ym.account()).login; } catch (e) { /* токен мог устареть */ } }
    return res;
  });
  post('/api/login/start', async () => { await login.start(); return { ok: true }; });
  get('/api/login/status', async () => login.status());
  post('/api/logout', async () => { store.remove(); ym.reset(); return { ok: true }; });
  post('/api/import', async req => { let b = {}; try { b = JSON.parse(await readBody(req)); } catch (e) { /* пусто */ } return importList(ym, b.input); });
  get('/api/likes', () => ym.likes());
  get('/api/home', () => ym.home());
  get('/api/playlists', () => ym.playlists());
  get('/api/playlist', (r, u) => ym.playlist(q(u, 'uid'), q(u, 'kind')));
  get('/api/chart', () => ym.chart());
  get('/api/radio', () => ym.radio());
  get('/api/genres', (r, u) => ym.stationsOf(['mood', 'activity', 'epoch'].includes(q(u, 'type')) ? q(u, 'type') : 'genre'));
  get('/api/radio/tracks', (r, u) => ym.radioTracks(q(u, 'st'), q(u, 'queue')));
  get('/api/albums', () => ym.likedAlbums());
  get('/api/newreleases', () => ym.newReleases());
  get('/api/album', (r, u) => ym.album(q(u, 'id')));
  get('/api/artists', () => ym.likedArtists());
  get('/api/artist', (r, u) => ym.artistTracks(q(u, 'id'), parseInt(q(u, 'page'), 10) || 0));
  get('/api/artistinfo', (r, u) => ym.artist(q(u, 'id')));
  get('/api/search', (r, u) => ym.search(q(u, 'q'), parseInt(q(u, 'page'), 10) || 0));
  get('/api/lyrics', (r, u) => getLyrics(ym, { id: q(u, 'id'), title: q(u, 'title'), artist: q(u, 'artist'), dur: parseFloat(q(u, 'dur')) || 0 }));
  post('/api/like', async (r, u) => { await ym.like(q(u, 'id'), q(u, 'on') !== '0'); return { ok: true }; });
  post('/api/likeartist', async (r, u) => { await ym.likeArtist(q(u, 'id'), q(u, 'on') !== '0'); return { ok: true }; });
  post('/api/dislike', async (r, u) => { await ym.dislike(q(u, 'id')); return { ok: true }; });
  post('/api/feedback', async (r, u) => { await ym.feedback(q(u, 'st'), q(u, 'type'), q(u, 'id'), parseFloat(q(u, 'sec')) || 0); return { ok: true }; });
  get('/api/update', async () => (updater ? updater.status() : { state: 'off', current: '', reason: 'нет модуля' }));
  post('/api/update/check', async () => (updater ? updater.check() : { state: 'off' }));
  get('/api/releases', async () => (updater ? updater.releases() : { current: '', items: [], canPick: false }));
  post('/api/update/pick', async (r, u) => (updater ? updater.pick(q(u, 'tag')) : { state: 'off' }));
  post('/api/update/install', async () => ({ ok: !!(updater && updater.install()) }));
  get('/api/win', async (r, u) => { const c = q(u, 'cmd'); if (win && ['min', 'max', 'close', 'front'].includes(c)) win(c); return { ok: true }; });

  const guard = (req, res) => {
    const host = req.headers.host, o = req.headers.origin;
    if (host !== `127.0.0.1:${app.port}` && host !== `localhost:${app.port}`) { res.writeHead(403); res.end('forbidden'); return false; }
    if (o && o !== 'http://' + host) { res.writeHead(403); res.end('forbidden'); return false; }
    app.last = Date.now(); return true;
  };

  async function handler(req, res) {
    if (!guard(req, res)) return;
    const u = new URL(req.url, 'http://' + req.headers.host);
    try {
      if (u.pathname === '/api/stream') {
        if (q(u, 'proxy')) {
          try { await proxyStream(await ym.streamURL(q(u, 'id')), req, res); }
          catch (e) { if (!res.headersSent) { res.writeHead(502, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end(e.message); } else res.end(); }
          return;
        }
        try { const link = await ym.streamURL(q(u, 'id')); res.writeHead(302, { Location: link, 'Cache-Control': 'no-store' }); res.end(); }
        catch (e) { res.writeHead(502, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end(e.message); }
        return;
      }
      if (u.pathname === '/api/log') { res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end(logText()); return; }
      if (u.pathname === '/api/rpc') {
        const b = await readBody(req); try { if (discord) discord.handle(JSON.parse(b)); } catch (e) { /* мусор */ }
        res.writeHead(204); res.end(); return;
      }
      const ep = api[u.pathname];
      if (ep) {
        if (ep.post && req.method !== 'POST') return jsonOut(res, 500, { error: 'нужен POST' });
        try { return jsonOut(res, 200, await ep.f(req, u)); }
        catch (e) {
          const m = e.message || String(e), code = (e.noToken || e.status === 401 || /^HTTP 40/.test(m)) ? 401 : 500;
          return jsonOut(res, code, { error: m });
        }
      }
      // статические файлы
      let rel = decodeURIComponent(u.pathname); if (rel === '/') rel = '/index.html';
      const f = path.normalize(path.join(webRoot, rel));
      if (!f.startsWith(path.normalize(webRoot + path.sep))) { res.writeHead(403); res.end('forbidden'); return; }
      fs.readFile(f, (err, data) => {
        if (err) { res.writeHead(404); res.end('not found'); return; }
        res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); res.end(data);
      });
    } catch (e) { logf('server error:', e); try { res.writeHead(500); res.end('error'); } catch (x) { /* ignore */ } }
  }

  app.listen = (preferred = 47821) => new Promise((resolve, reject) => {
    const srv = http.createServer(handler);
    const tryPort = (p, retry) => {
      srv.once('error', e => { if (retry && e.code === 'EADDRINUSE') tryPort(0, false); else reject(e); });
      srv.listen(p, '127.0.0.1', () => { app.port = srv.address().port; app.server = srv; resolve(app); });
    };
    tryPort(preferred, true);
  });
  return app;
}
module.exports = { createApp };
