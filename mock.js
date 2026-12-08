'use strict';
const http = require('http');
// Поддельный сервер Яндекс Музыки для проверок без сети.
const tr = (id, title, artist) => ({ id, realId: id, title, durationMs: 200000, artists: [{ id: 9, name: artist }], albums: [{ id: 77, title: 'Alb ' + title, coverUri: 'avatars.yandex.net/get-music-content/1/abc/%%' }], coverUri: 'avatars.yandex.net/get-music-content/1/abc/%%' });
function start() {
  const calls = [];
  const srv = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x'), p = u.pathname; let body = '';
    req.on('data', d => { body += d; });
    req.on('end', () => {
      calls.push(req.method + ' ' + p + (body ? ' ' + body : ''));
      const ok = v => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify({ result: v })); };
      if (p === '/lrcfile') { res.end('[00:01.50] Первая строка\n[00:05.00] Вторая строка\n[01:02.25] Третья\n'); return; }
      if (p.startsWith('/lrclib/')) { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(p.endsWith('/get') ? { trackName: 'X', artistName: 'Y', duration: 200, syncedLyrics: '[00:02.00] из lrclib\n[00:04.00] вторая', plainLyrics: 'из lrclib\nвторая' } : [])); return; }
      if (!(req.headers.authorization || '').startsWith('OAuth good')) { res.statusCode = 401; res.end('{}'); return; }
      const form = new URLSearchParams(body);
      if (p === '/account/status') return ok({ account: { uid: 12345, login: 'tester' } });
      if (p === '/users/12345/likes/tracks') return ok({ library: { tracks: Array.from({ length: 1234 }, (_, i) => ({ id: String(1000 + i), albumId: '77' })) } });
      if (p === '/tracks' && req.method === 'POST') return ok(form.get('track-ids').split(',').map(id => tr(id.split(':')[0] + ':77', 'Song ' + id.split(':')[0], 'Band')));
      if (p.endsWith('/lyrics') && p.startsWith('/tracks/')) return ok({ downloadUrl: 'http://' + req.headers.host + '/lrcfile' });
      if (p.includes('/likes/tracks/') || p.includes('/likes/artists/') && req.method === 'POST' || p.includes('/dislikes/tracks/') || p.endsWith('/feedback')) return ok('ok');
      if (p === '/users/12345/likes/artists') return ok([{ id: 9, name: 'Some Artist', cover: { uri: 'avatars.yandex.net/a/%%' } }]);
      if (p === '/users/12345/playlists/list') return ok([{ uid: 12345, kind: 1003, title: 'Мой плейлист', trackCount: 5 }]);
      if (p === '/landing3') return ok({ blocks: [{ entities: [{ data: { data: { uid: 503646255, kind: 1, title: 'Плейлист дня', trackCount: 20, cover: { uri: 'avatars.yandex.net/p/%%' } } } }] }] });
      if (p === '/landing3/chart') return ok({ chart: { tracks: Array.from({ length: 120 }, (_, i) => ({ id: String(2000 + i), albumId: '77', track: tr(String(2000 + i), 'Chart ' + i, 'Band') })) } });
      if (p === '/rotor/stations/list') return ok(['genre:rock', 'mood:sad', 'activity:sport', 'epoch:90s', 'user:onyourwave'].map(s => ({ station: { id: { type: s.split(':')[0], tag: s.split(':')[1] }, name: s.split(':')[1] } })));
      if (p.startsWith('/rotor/station/') && p.endsWith('/tracks')) return ok({ sequence: [{ track: tr('31:77', 'Wave 1', 'Band') }, { track: tr('32:77', 'Wave 2', 'Band') }] });
      if (p === '/search') return ok({ tracks: { results: Array.from({ length: 10 }, (_, i) => tr(String(3000 + i), 'Found ' + u.searchParams.get('text') + i, 'Band')) } });
      if (p === '/landing3/new-releases') return ok({ newReleases: [77, 78] });
      if (p === '/albums' && req.method === 'POST') return ok([{ id: 77, title: 'Album A', coverUri: 'avatars.yandex.net/b/%%', artists: [{ name: 'Band' }] }]);
      if (p === '/albums/77/with-tracks') return ok({ volumes: [[tr('51:77', 'A1', 'Band'), tr('52:77', 'A2', 'Band')]] });
      if (p.endsWith('/brief-info')) return ok({ artist: { id: 9, name: 'Some Artist', likesCount: 1234, genres: ['rock'], cover: { uri: 'avatars.yandex.net/a/%%' } }, popularTracks: [tr('41', 'Hit one', 'Some Artist')], albums: [{ id: 77, title: 'Album A', artists: [{ name: 'Some Artist' }] }], similarArtists: [{ id: 10, name: 'Другой', cover: { uri: 'avatars.yandex.net/c/%%' } }] });
      if (p.endsWith('/download-info')) return ok([{ codec: 'mp3', bitrateInKbps: 192, downloadInfoUrl: 'http://' + req.headers.host + '/dl?x=1' }, { codec: 'mp3', bitrateInKbps: 320, downloadInfoUrl: 'http://' + req.headers.host + '/dl?x=2' }]);
      if (p === '/dl') { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify({ host: 'cdn.example', path: '/abc/def', ts: '5a', s: 'ss' })); return; }
      res.statusCode = 404; res.end('{}');
    });
  });
  return new Promise(r => srv.listen(0, '127.0.0.1', () => r({ srv, calls, url: 'http://127.0.0.1:' + srv.address().port, close: () => srv.close() })));
}
module.exports = { start };
