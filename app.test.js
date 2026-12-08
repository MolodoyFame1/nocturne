'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), os = require('os'), path = require('path'), net = require('net');
const mock = require('./mock');
const { YM } = require('../src/ym');
const { Store } = require('../src/store');
const { createApp } = require('../src/server');
const { Login } = require('../src/login');
const { parseLRC, lrclib } = require('../src/lyrics');
const { Discord, frame } = require('../src/discord');
const { extractToken, findToken } = require('../src/util');

const GOOD = 'goodTOKEN1234567890abcd';
// «шифрование» для проверки: токен не должен лежать на диске открытым текстом
const fake = { enc: s => Buffer.from('ENC:' + Buffer.from(s).toString('hex').split('').reverse().join('')), dec: b => Buffer.from(b.toString().slice(4).split('').reverse().join(''), 'hex').toString() };

async function setup(opts = {}) {
  const m = await mock.start(), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ymp-'));
  const store = new Store(dir, 'crypt' in opts ? opts.crypt : fake);
  const ym = new YM(() => store.load(), m.url);
  const discord = new Discord();
  const app = await createApp({ ym, store, webRoot: path.join(__dirname, '..', 'renderer'), login: opts.login || { start: async () => {}, status: () => ({ state: 'idle' }) }, win: opts.win, discord }).listen(0);
  const base = `http://127.0.0.1:${app.port}`;
  const j = async (p, init) => { const r = await fetch(base + p, init); return { s: r.status, j: await r.json().catch(() => null) }; };
  return { m, dir, store, ym, app, base, j, done: () => { m.close(); app.server.close(); } };
}

test('токены: извлечение', () => {
  assert.equal(extractToken('https://music.yandex.ru/#access_token=abc123_DEF-xyz.1&token_type=bearer'), 'abc123_DEF-xyz.1');
  assert.equal(extractToken('  y0_AgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA '), 'y0_AgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA');
  assert.equal(extractToken('привет'), '');
  assert.ok(findToken('https://x/#access_token=' + GOOD));
});

test('токен хранится только зашифрованным и не раскрывается', async () => {
  const t = await setup();
  assert.equal((await t.j('/api/likes')).s, 401);
  const r = await t.j('/api/config', { method: 'POST', body: JSON.stringify({ token: 'https://x/#access_token=' + GOOD }) });
  assert.equal(r.j.login, 'tester');
  const raw = fs.readFileSync(path.join(t.dir, 'token.dat'));
  assert.ok(!raw.toString().includes(GOOD));
  assert.equal(new Store(t.dir, fake).load(), GOOD);
  const c = await t.j('/api/config'); assert.deepEqual([c.j.hasToken, c.j.encrypted, c.j.login], [true, true, 'tester']);
  assert.ok(!JSON.stringify(c.j).includes(GOOD));
  await t.j('/api/logout', { method: 'POST' });
  assert.equal(fs.existsSync(path.join(t.dir, 'token.dat')), false);
  assert.equal((await t.j('/api/likes')).s, 401);
  t.done();
});

test('плохой токен отклоняется и не сохраняется; без шифрования на диск не пишем', async () => {
  const t = await setup();
  const r = await t.j('/api/config', { method: 'POST', body: JSON.stringify({ token: 'badtoken_badtoken_badtoken' }) });
  assert.ok(r.s >= 400); assert.equal(fs.existsSync(path.join(t.dir, 'token.dat')), false);
  t.done();
  const t2 = await setup({ crypt: null });
  await t2.j('/api/config', { method: 'POST', body: JSON.stringify({ token: GOOD }) });
  assert.deepEqual(fs.readdirSync(t2.dir), []);
  assert.equal((await t2.j('/api/likes')).s, 200); // в памяти работает
  t2.done();
});

test('защита: чужой Host/Origin и GET на изменяющих методах', async () => {
  const t = await setup(); await t.store.save(GOOD);
  const bad = await fetch(t.base + '/api/ping', { headers: { Origin: 'http://evil.example' } }); assert.equal(bad.status, 403);
  assert.equal((await t.j('/api/like?id=1:2')).s, 500);
  assert.equal((await t.j('/api/ping')).j.app, 'nocturne');
  assert.equal((await fetch(t.base + '/../package.json')).status !== 200, true);
  const idx = await fetch(t.base + '/'); assert.ok((await idx.text()).includes('<html'));
  t.done();
});

test('API: лайки (1234), плейлисты, чарт, радио, категории, поиск, альбомы, артист', async () => {
  const t = await setup(); t.store.save(GOOD);
  assert.equal((await t.j('/api/likes')).j.length, 1234);
  assert.equal((await t.j('/api/home')).j[0].title, 'Плейлист дня');
  assert.equal((await t.j('/api/chart')).j.length, 100);
  const radio = (await t.j('/api/radio')).j; assert.equal(radio[0].id, 'user:onyourwave'); assert.ok(radio.some(s => s.id === 'mood:sad') && !radio.some(s => s.id === 'genre:rock'));
  assert.equal((await t.j('/api/genres?type=genre')).j[0].id, 'genre:rock');
  assert.equal((await t.j('/api/genres?type=epoch')).j[0].id, 'epoch:90s');
  assert.equal((await t.j('/api/radio/tracks?st=user:onyourwave')).j.length, 2);
  const s = (await t.j('/api/search?q=abc&page=1')).j; assert.equal(s.length, 10); assert.ok(s[0].title.includes('abc'));
  assert.equal((await t.j('/api/newreleases')).j[0].title, 'Album A');
  assert.equal((await t.j('/api/album?id=77')).j.length, 2);
  const a = (await t.j('/api/artistinfo?id=9')).j; assert.deepEqual([a.name, a.likes, a.tracks.length, a.albums.length, a.similar.length, a.liked], ['Some Artist', 1234, 1, 1, 1, true]);
  assert.equal(a.tracks[0].artists[0].id, '9');
  assert.equal((await t.j('/api/artists')).j[0].name, 'Some Artist');
  t.done();
});

test('лайки, дизлайки, обратная связь волны', async () => {
  const t = await setup(); t.store.save(GOOD);
  const P = p => t.j(p, { method: 'POST' });
  for (const p of ['/api/like?id=1:2&on=1', '/api/like?id=1:2&on=0', '/api/dislike?id=1:2', '/api/likeartist?id=9&on=1', '/api/feedback?st=user:onyourwave&type=skip&id=1:2&sec=12', '/api/feedback?st=user:onyourwave&type=trackStarted&id=1:2']) assert.equal((await P(p)).s, 200, p);
  assert.ok((await P('/api/feedback?st=x&type=bad&id=1')).s >= 400);
  assert.ok(t.m.calls.some(c => c.includes('likes/tracks/add-multiple') && c.includes('track-ids=1%3A2')));
  assert.ok(t.m.calls.some(c => c.includes('/rotor/station/user:onyourwave/feedback') && c.includes('"type":"skip"') && c.includes('"totalPlayedSeconds":12')));
  t.done();
});

test('тексты: разбор LRC, Яндекс, запасной LRCLIB', async () => {
  const l = parseLRC('[00:01.50] a\n[01:02.25][00:03.00] b\nпросто текст\n');
  assert.deepEqual(l.lines.map(x => [x.t, x.text]), [[1.5, 'a'], [3, 'b'], [62.25, 'b']]);
  const t = await setup(); t.store.save(GOOD);
  const y = (await t.j('/api/lyrics?id=5&title=x&artist=y&dur=200')).j; assert.equal(y.lines.length, 3); assert.equal(y.src, 'Яндекс Музыка'); assert.equal(y.plain, false);
  process.env.YMP_LRCLIB = t.m.url + '/lrclib/';
  const z = await lrclib('X (feat. Z)', 'Y, Q', 200, t.m.url + '/lrclib/'); assert.equal(z.src, 'LRCLIB'); assert.equal(z.lines[0].text, 'из lrclib');
  await assert.rejects(lrclib('Совсем другая песня', 'Y', 200, t.m.url + '/lrclib/'));
  await assert.rejects(lrclib('X', 'Y', 90, t.m.url + '/lrclib/'));
  t.done();
});

test('поток: выбирается mp3 с лучшим битрейтом, ссылка подписана', async () => {
  const t = await setup(); t.store.save(GOOD);
  const r = await fetch(t.base + '/api/stream?id=5:77', { redirect: 'manual' });
  assert.equal(r.status, 302);
  assert.match(r.headers.get('location'), /^https:\/\/cdn\.example\/get-mp3\/[0-9a-f]{32}\/5a\/abc\/def$/);
  assert.ok(t.m.calls.some(c => c.includes('/tracks/5/download-info')));
  t.done();
});

test('окно: команды и вход через окно (поддельное)', async () => {
  const cmds = [], t0 = await setup({ win: c => cmds.push(c) });
  await t0.j('/api/win?cmd=min'); await t0.j('/api/win?cmd=max'); await t0.j('/api/win?cmd=evil'); assert.deepEqual(cmds, ['min', 'max']); t0.done();
  const t = await setup();
  let urlCb, closedCb, closed = false, cur = 'https://oauth.yandex.ru/x';
  const login = new Login({ ym: t.ym, store: t.store, openWindow: () => ({ onUrl: cb => { urlCb = cb; }, onClosed: cb => { closedCb = cb; }, navigate() {}, currentURL: () => cur, close: () => { closed = true; }, focus() {} }) });
  await login.start(); assert.equal(login.status().state, 'waiting');
  await urlCb('https://music.yandex.ru/#access_token=falseTOKENfalseTOKEN1234'); assert.equal(login.status().state, 'waiting'); // чужой токен: ждём дальше
  await urlCb('https://music.yandex.ru/#access_token=' + GOOD + '&token_type=bearer&expires_in=1');
  assert.deepEqual([login.status().state, login.status().login, closed], ['done', 'tester', true]);
  assert.equal(new Store(t.dir, fake).load(), GOOD);
  login.stop(); t.done();
  const t2 = await setup(); const l2 = new Login({ ym: t2.ym, store: t2.store, openWindow: () => ({ onUrl() {}, onClosed: cb => { closedCb = cb; }, navigate() {}, currentURL: () => '', close() {}, focus() {} }) });
  await l2.start(); closedCb(); assert.equal(l2.status().state, 'error'); t2.done();
});

test('Discord: рукопожатие и SET_ACTIVITY', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dc-')); process.env.YMP_DISCORD_DIR = dir;
  const got = [];
  const srv = net.createServer(s => { let buf = Buffer.alloc(0); s.on('data', d => { buf = Buffer.concat([buf, d]); while (buf.length >= 8 && buf.length >= 8 + buf.readUInt32LE(4)) { const n = buf.readUInt32LE(4); got.push({ op: buf.readUInt32LE(0), j: JSON.parse(buf.subarray(8, 8 + n)) }); const op = buf.readUInt32LE(0); buf = buf.subarray(8 + n); if (op === 0) s.write(frame(1, { cmd: 'DISPATCH', evt: 'READY' })); } }); });
  await new Promise(r => srv.listen(path.join(dir, 'discord-ipc-0'), r));
  const d = new Discord();
  await d.handle({ id: '123456789012345678', off: 0, t: 'Песня', a: 'Группа', c: 'https://x/c.jpg', al: 'Альбом', p: 10, d: 200 });
  await new Promise(r => setTimeout(r, 150));
  const act = got.find(g => g.op === 1).j;
  assert.equal(got[0].j.client_id, '123456789012345678'); assert.equal(act.cmd, 'SET_ACTIVITY'); assert.equal(act.args.activity.type, 2); assert.equal(act.args.activity.details, 'Песня');
  assert.equal(act.args.activity.timestamps.end - act.args.activity.timestamps.start, 200);
  await d.handle({ id: '123456789012345678', off: 1 }); await new Promise(r => setTimeout(r, 150)); assert.equal(got.filter(g => g.op === 1).pop().j.args.activity, null);
  d.close(); srv.close();
});

test('Discord: без ID в настройках берётся ID по умолчанию', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dc-')); process.env.YMP_DISCORD_DIR = dir; process.env.NOCTURNE_DISCORD_ID = '987654321098765432';
  const got = [];
  const srv = net.createServer(s => { s.on('data', d => { got.push(JSON.parse(d.subarray(8, 8 + d.readUInt32LE(4)))); if (d.readUInt32LE(0) === 0) s.write(frame(1, { cmd: 'DISPATCH', evt: 'READY' })); }); });
  await new Promise(r => srv.listen(path.join(dir, 'discord-ipc-0'), r));
  const d = new Discord(); await d.handle({ id: '', t: 'Песня', a: 'Группа', p: 0, d: 100 }); await new Promise(r => setTimeout(r, 150));
  assert.equal(got[0].client_id, '987654321098765432');
  delete process.env.NOCTURNE_DISCORD_ID; got.length = 0;
  const d2 = new Discord(); await d2.handle({ id: '', t: 'Песня' }); await new Promise(r => setTimeout(r, 150)); assert.equal(got[0].client_id, '1571850721941524561');
  d.close(); d2.close(); srv.close();
});

test('прокси потока: Range и заголовки передаются', async () => {
  const http = require('http'); const { proxyStream } = require('../src/proxy');
  const data = Buffer.from('0123456789');
  const cdn = http.createServer((q, r) => { const m = /bytes=(\d+)-(\d+)?/.exec(q.headers.range || ''); if (m) { const a = +m[1], b = m[2] ? +m[2] : 9; r.writeHead(206, { 'content-type': 'audio/mpeg', 'content-range': `bytes ${a}-${b}/10`, 'content-length': b - a + 1 }); r.end(data.slice(a, b + 1)); } else { r.writeHead(200, { 'content-type': 'audio/mpeg', 'content-length': 10 }); r.end(data); } }).listen(0, '127.0.0.1');
  await new Promise(r => cdn.once('listening', r));
  const app = http.createServer((q, r) => proxyStream('http://127.0.0.1:' + cdn.address().port + '/a.mp3', q, r)).listen(0, '127.0.0.1');
  await new Promise(r => app.once('listening', r));
  const u = 'http://127.0.0.1:' + app.address().port + '/';
  const a = await fetch(u); assert.equal(a.status, 200); assert.equal(Buffer.from(await a.arrayBuffer()).toString(), '0123456789');
  const b = await fetch(u, { headers: { Range: 'bytes=2-4' } }); assert.equal(b.status, 206); assert.equal(b.headers.get('content-range'), 'bytes 2-4/10'); assert.equal(Buffer.from(await b.arrayBuffer()).toString(), '234');
  app.close(); cdn.close();
});

test('импорт: Deezer, Spotify (embed), текстовый список и сопоставление с Яндексом', async () => {
  const http = require('http'); const { importList, detect } = require('../src/importer');
  const next = { props: { pageProps: { state: { data: { entity: { type: 'playlist', name: 'Мой плейлист', trackList: [{ title: 'Песня Один', subtitle: 'Группа А' }, { title: 'Song Two', subtitle: 'Band B, Guest' }, { title: 'Нет такой', subtitle: 'Никто' }] } } } } } };
  const srv = http.createServer((q, r) => {
    if (q.url.startsWith('/playlist/77/tracks')) { r.end(JSON.stringify({ data: [{ title: 'Song Three', artist: { name: 'Band C' }, duration: 200 }] })); return; }
    if (q.url.startsWith('/playlist/77')) { r.end(JSON.stringify({ title: 'DZ list', tracks: { data: [{ title: 'Song Two', artist: { name: 'Band B' }, duration: 180 }, { title: 'Ghost', artist: { name: 'X' } }], next: 'http://api.deezer.com/playlist/77/tracks?index=2' } })); return; }
    if (q.url.startsWith('/embed/playlist/abc')) { r.setHeader('content-type', 'text/html'); r.end('<html><script id="__NEXT_DATA__" type="application/json">' + JSON.stringify(next) + '</script></html>'); return; }
    r.statusCode = 404; r.end('{}');
  }).listen(0, '127.0.0.1'); await new Promise(r => srv.once('listening', r));
  const base = 'http://127.0.0.1:' + srv.address().port;
  process.env.YMP_DEEZER = base; process.env.YMP_SPOTIFY_EMBED = base + '/embed';
  const lib = [{ id: '1:1', title: 'Песня Один', artist: 'Группа А', duration: 100 }, { id: '2:2', title: 'Song Two (feat. G)', artist: 'Band B', duration: 180 }, { id: '3:3', title: 'Song Three', artist: 'Band C', duration: 200 }];
  const ym = { search: async q => lib.filter(t => q.toLowerCase().includes(t.title.toLowerCase().split(' (')[0]) || q.toLowerCase().includes(t.title.toLowerCase())) };
  const sp = await importList(ym, 'https://open.spotify.com/playlist/abc?si=1');
  assert.equal(sp.src, 'Spotify'); assert.equal(sp.title, 'Мой плейлист'); assert.equal(sp.total, 3); assert.deepEqual(sp.found.map(t => t.id), ['1:1', '2:2']); assert.equal(sp.missing[0].title, 'Нет такой');
  const dz = await importList(ym, 'https://www.deezer.com/ru/playlist/77');
  assert.equal(dz.src, 'Deezer'); assert.equal(dz.total, 3); assert.deepEqual(dz.found.map(t => t.id), ['2:2', '3:3']); assert.equal(dz.missing.length, 1);
  const tx = await importList(ym, '1. Группа А - Песня Один\nSong Three\nнеизвестно что');
  assert.deepEqual(tx.found.map(t => t.id), ['1:1', '3:3']);
  assert.throws(() => detect('https://evil.example/playlist/1'), /не поддерживается/);
  await assert.rejects(importList(ym, 'https://open.spotify.com/playlist/zzz'), /HTTP 404/);
  delete process.env.YMP_DEEZER; delete process.env.YMP_SPOTIFY_EMBED; srv.close();
});

test('автообновление: состояния и установка', async () => {
  const { Updater } = require('../src/updater'); const { EventEmitter } = require('events');
  const lib = new EventEmitter(); let checked = 0, installed = 0; lib.checkForUpdates = async () => { checked++; lib.emit('checking-for-update'); lib.emit('update-available', { version: '1.2.0' }); }; lib.quitAndInstall = () => { installed++; };
  const u = new Updater({ lib, version: '1.0.0' });
  assert.equal(u.status().state, 'idle'); assert.equal(u.install(), false);
  await u.check(); assert.equal(checked, 1); assert.equal(u.status().state, 'downloading'); assert.equal(u.status().version, '1.2.0');
  lib.emit('download-progress', { percent: 42.4 }); assert.equal(u.status().percent, 42);
  lib.emit('update-downloaded', { version: '1.2.0' }); assert.equal(u.status().state, 'ready');
  assert.equal(u.install(), true); await new Promise(r => setImmediate(r)); assert.equal(installed, 1);
  assert.equal(new Updater({ version: '1', reason: 'x' }).status().state, 'off');
});

test('версии: список из GitHub, запасной список и выбор версии', async () => {
  const { Updater } = require('../src/updater'); const { EventEmitter } = require('events');
  const lib = new EventEmitter(), feeds = []; lib.setFeedURL = f => feeds.push(f); lib.checkForUpdates = async () => { lib.emit('update-available', { version: '0.9.0' }); };
  const fetchFn = async () => ({ ok: true, json: async () => [{ tag_name: 'v1.0.1', published_at: '2026-12-10T00:00:00Z', body: 'Новое', draft: false }, { tag_name: 'v1.0.0', published_at: '2026-12-05T00:00:00Z', body: 'Старое' }, { tag_name: 'v2.0.0', draft: true }] });
  const u = new Updater({ lib, version: '1.0.0', repo: { owner: 'a', repo: 'b' }, fetchFn });
  const r = await u.releases(); assert.equal(r.items.length, 2); assert.equal(r.items[1].current, true); assert.equal(r.source, 'github'); assert.equal(r.canPick, true);
  await u.pick('v0.9.0'); assert.equal(lib.allowDowngrade, true); assert.match(feeds[0].url, /releases\/download\/v0\.9\.0\/$/);
  await assert.rejects(() => u.pick('../x'), /неверная/);
  const off = new Updater({ version: '1.0.0', changelog: [{ version: '1.0.0', date: 'д', notes: 'н' }], fetchFn: async () => { throw new Error('нет сети'); } });
  const o = await off.releases(); assert.equal(o.items[0].version, '1.0.0'); assert.equal(o.canPick, false); assert.equal(o.items[0].installable, false);
});
