'use strict';
const crypto = require('crypto');
const { logf, trunc, str } = require('./util');

class NoTokenError extends Error { constructor() { super('нужен токен: войдите в аккаунт (Настройки)'); this.noToken = true; } }

function coverURL(u) {
  if (!u) return '';
  u = String(u).replace(/%%/g, '600x600');
  return /^https?:/.test(u) ? u : 'https://' + u;
}
function toTrack(r) {
  let id = str(r.id) || str(r.realId);
  const t = { id, title: r.title || '', artist: '', album: '', cover: '', duration: (r.durationMs || 0) / 1000 };
  if (r.version) t.title += ' (' + r.version + ')';
  const names = [], refs = [];
  for (const a of r.artists || []) { names.push(a.name); if (str(a.id)) refs.push({ id: str(a.id), name: a.name }); }
  t.artist = names.join(', '); if (refs.length) t.artists = refs;
  let cu = r.coverUri || '';
  const al = (r.albums || [])[0];
  if (al) {
    t.album = al.title || ''; if (!cu) cu = al.coverUri || '';
    if (!id.includes(':') && str(al.id)) t.id = id + ':' + str(al.id);
  }
  t.cover = coverURL(cu);
  return t;
}
const toAlbum = a => ({ id: str(a.id), title: a.title || '', artist: (a.artists || []).map(x => x.name).join(', '), cover: coverURL(a.coverUri) });
const toPlaylist = p => ({ uid: str(p.uid), kind: str(p.kind), title: p.title || '', count: p.trackCount || 0, cover: coverURL((p.cover && p.cover.uri) || p.ogImage || '') });
const base = id => String(id).split(':')[0];

class YM {
  constructor(getToken, baseUrl) {
    this.getToken = getToken;
    this.base = (baseUrl || process.env.YMP_API || 'https://api.music.yandex.net').replace(/\/+$/, '');
    this.uid = ''; this.user = '';
  }
  reset() { this.uid = ''; this.user = ''; }

  async do(method, path, { q, form, json } = {}) {
    const tok = this.getToken();
    if (!tok) throw new NoTokenError();
    let u = this.base + path;
    if (q && Object.keys(q).length) u += '?' + new URLSearchParams(q).toString();
    const headers = { Authorization: 'OAuth ' + tok, 'X-Yandex-Music-Client': 'YandexMusicAndroid/24023621', 'User-Agent': 'Yandex-Music-API', 'Accept-Language': 'ru' };
    let body;
    if (form) { body = new URLSearchParams(form).toString(); headers['Content-Type'] = 'application/x-www-form-urlencoded'; }
    else if (json) { body = JSON.stringify(json); headers['Content-Type'] = 'application/json'; }
    let resp, text;
    try {
      resp = await fetch(u, { method, headers, body, signal: AbortSignal.timeout(25000) });
      text = await resp.text();
    } catch (e) { throw new Error('нет связи с Яндексом: ' + (e.cause && e.cause.message || e.message)); }
    if (resp.status === 401 || resp.status === 403) { logf('API', method, path, '->', resp.status); const er = new Error('HTTP ' + resp.status + ': токен не принят, войдите заново'); er.status = 401; throw er; }
    if (resp.status >= 300) { logf('API', method, path, '->', resp.status, trunc(text, 200)); throw new Error('Яндекс ответил HTTP ' + resp.status); }
    let env;
    try { env = JSON.parse(text); } catch (e) { throw new Error('непонятный ответ Яндекса: ' + e.message); }
    if (env.result === undefined || env.result === null) {
      if (env.error) throw new Error('Яндекс: ' + trunc(JSON.stringify(env.error), 160));
      return null;
    }
    return env.result;
  }

  async account() {
    if (this.uid) return { uid: this.uid, login: this.user };
    const r = await this.do('GET', '/account/status');
    const a = r && r.account;
    if (!a || !str(a.uid)) throw new Error('Яндекс не вернул аккаунт');
    this.uid = str(a.uid); this.user = a.login || '';
    return { uid: this.uid, login: this.user };
  }

  async tracksByIDs(ids) {
    if (!ids.length) return [];
    const res = (await this.do('POST', '/tracks', { form: { 'track-ids': ids.join(','), 'with-positions': 'False' } })) || [];
    const by = new Map();
    for (const r of res) { const t = toTrack(r); by.set(base(t.id), t); }
    return ids.map(id => by.get(base(id))).filter(Boolean);
  }

  // short: [{id, albumId, track?}] -> полные треки; недостающие докачиваются пачками по 150 (до 6 параллельно)
  async resolve(short, limit = 0) {
    const out = [], need = [], pos = new Map();
    short.forEach((s, i) => {
      if (limit > 0 && i >= limit) return;
      if (s.track && s.track.title) { out.push(toTrack(s.track)); return; }
      let id = str(s.id); if (str(s.albumId)) id += ':' + str(s.albumId);
      pos.set(id, out.length); out.push({ id }); need.push(id);
    });
    const chunks = [];
    for (let i = 0; i < need.length; i += 150) chunks.push(need.slice(i, i + 150));
    const results = new Array(chunks.length);
    let next = 0;
    const worker = async () => { for (;;) { const ci = next++; if (ci >= chunks.length) return; results[ci] = await this.tracksByIDs(chunks[ci]); } };
    await Promise.all(Array.from({ length: Math.min(6, chunks.length) }, worker));
    const byBase = new Map(); for (const [id, p] of pos) byBase.set(base(id), p);
    for (const got of results) for (const g of got) {
      if (pos.has(g.id)) out[pos.get(g.id)] = g; else if (byBase.has(base(g.id))) out[byBase.get(base(g.id))] = g;
    }
    return out.filter(t => t.title);
  }

  async likes() {
    const { uid } = await this.account();
    const r = await this.do('GET', `/users/${uid}/likes/tracks`);
    return this.resolve((r && r.library && r.library.tracks) || []);
  }
  async playlists() {
    const { uid } = await this.account();
    return ((await this.do('GET', `/users/${uid}/playlists/list`)) || []).map(toPlaylist);
  }
  async home() {
    const out = [];
    try {
      const r = await this.do('GET', '/landing3', { q: { blocks: 'personalplaylists' } });
      for (const b of (r && r.blocks) || []) for (const e of b.entities || []) {
        const p = toPlaylist((e.data && e.data.data) || {}); if (p.kind && p.uid) out.push(p);
      }
    } catch (e) { if (e.noToken) throw e; }
    return out.length ? out : this.playlists();
  }
  async playlist(uid, kind) {
    const r = await this.do('GET', `/users/${encodeURIComponent(uid)}/playlists/${encodeURIComponent(kind)}`);
    return this.resolve((r && r.tracks) || []);
  }
  async chart() {
    const r = await this.do('GET', '/landing3/chart');
    return this.resolve((r && r.chart && r.chart.tracks) || [], 100);
  }

  async stations() {
    const r = (await this.do('GET', '/rotor/stations/list', { q: { language: 'ru' } })) || [];
    return r.map(s => ({ id: s.station.id.type + ':' + s.station.id.tag, name: s.station.name, type: s.station.id.type }));
  }
  async radio() {
    const all = await this.stations();
    return [{ id: 'user:onyourwave', name: 'Моя волна' }, ...all.filter(s => s.type !== 'genre' && s.id !== 'user:onyourwave').map(({ id, name }) => ({ id, name }))];
  }
  async stationsOf(kind) { return (await this.stations()).filter(s => s.type === kind).map(({ id, name }) => ({ id, name })); }
  async radioTracks(st, queue) {
    const q = { settings2: 'true' }; if (queue) q.queue = queue;
    const r = await this.do('GET', `/rotor/station/${st}/tracks`, { q });
    return ((r && r.sequence) || []).map(s => toTrack(s.track || {})).filter(t => t.title);
  }

  async albumsByIDs(ids) {
    if (!ids.length) return [];
    return ((await this.do('POST', '/albums', { form: { 'album-ids': ids.join(',') } })) || []).map(toAlbum);
  }
  async newReleases() {
    const r = await this.do('GET', '/landing3/new-releases');
    return this.albumsByIDs(((r && r.newReleases) || []).slice(0, 100).map(str));
  }
  async likedAlbums() {
    const { uid } = await this.account();
    const r = (await this.do('GET', `/users/${uid}/likes/albums`, { q: { rich: 'true' } })) || [];
    const out = [], need = [];
    for (const x of r) { if (x.album && x.album.title) out.push(toAlbum(x.album)); else if (str(x.id)) need.push(str(x.id)); }
    if (need.length) { try { out.push(...await this.albumsByIDs(need)); } catch (e) { /* не критично */ } }
    return out;
  }
  async album(id) {
    const r = await this.do('GET', `/albums/${encodeURIComponent(id)}/with-tracks`);
    return ((r && r.volumes) || []).flat().map(toTrack);
  }
  async likedArtists() {
    const { uid } = await this.account();
    return ((await this.do('GET', `/users/${uid}/likes/artists`)) || []).map(a => ({ id: str(a.id), name: a.name || '', cover: coverURL(a.cover && a.cover.uri) }));
  }
  async artistTracks(id, page) {
    const r = await this.do('GET', `/artists/${encodeURIComponent(id)}/tracks`, { q: { 'page-size': '100', page: String(page || 0) } });
    return ((r && r.tracks) || []).map(toTrack);
  }
  async search(text, page) {
    const r = await this.do('GET', '/search', { q: { text, type: 'track', page: String(page || 0), nocorrect: 'false' } });
    return ((r && r.tracks && r.tracks.results) || []).map(toTrack);
  }

  async artist(id) {
    const r = (await this.do('GET', `/artists/${encodeURIComponent(id)}/brief-info`)) || {};
    const a = r.artist || {};
    const p = {
      id, name: a.name || '', cover: coverURL(a.cover && a.cover.uri), likes: a.likesCount || 0, genres: a.genres || [], liked: false,
      tracks: (r.popularTracks || []).map(toTrack), albums: (r.albums || []).map(toAlbum),
      similar: (r.similarArtists || []).map(x => ({ id: str(x.id), name: x.name || '', cover: coverURL(x.cover && x.cover.uri) })),
    };
    try { p.liked = (await this.likedArtists()).some(x => x.id === id); } catch (e) { /* не критично */ }
    if (!p.tracks.length) { try { p.tracks = (await this.artistTracks(id, 0)).slice(0, 20); } catch (e) { /* не критично */ } }
    if (!p.name && p.tracks.length) p.name = p.tracks[0].artist.split(',')[0];
    return p;
  }
  async likeArtist(id, on) { const { uid } = await this.account(); await this.do('POST', `/users/${uid}/likes/artists/${on ? 'add-multiple' : 'remove'}`, { form: { 'artist-ids': id } }); }
  async like(id, on) { const { uid } = await this.account(); await this.do('POST', `/users/${uid}/likes/tracks/${on ? 'add-multiple' : 'remove'}`, { form: { 'track-ids': id } }); }
  async dislike(id) { const { uid } = await this.account(); await this.do('POST', `/users/${uid}/dislikes/tracks/add-multiple`, { form: { 'track-ids': id } }); }
  async feedback(st, type, id, secs) {
    if (!st || !id) throw new Error('нужны станция и трек');
    if (!['trackStarted', 'trackFinished', 'skip'].includes(type)) throw new Error('неизвестный тип');
    const m = { type, trackId: id, timestamp: new Date().toISOString().replace('Z', '000Z') };
    if (type !== 'trackStarted') m.totalPlayedSeconds = secs || 0;
    await this.do('POST', `/rotor/station/${st}/feedback`, { json: m });
  }

  // ---- ссылка на поток ----
  async streamURL(id) {
    id = base(id);
    let e1;
    try { return await this.streamOld(id); } catch (e) { e1 = e; logf('stream(download-info)', id, e.message); }
    try { return await this.streamNew(id); } catch (e) { logf('stream(get-file-info)', id, e.message); }
    throw new Error('не удалось получить ссылку на трек (' + e1.message + ')');
  }
  async streamOld(id) {
    const infos = (await this.do('GET', `/tracks/${encodeURIComponent(id)}/download-info`)) || [];
    let best = null;
    for (const f of infos) if (f.codec === 'mp3' && (!best || f.bitrateInKbps > best.bitrateInKbps)) best = f;
    if (!best) throw new Error('нет mp3-вариантов');
    const resp = await fetch(best.downloadInfoUrl + '&format=json', { headers: { Authorization: 'OAuth ' + this.getToken() }, signal: AbortSignal.timeout(25000) });
    let d; try { d = await resp.json(); } catch (e) { d = {}; }
    if (!d.host) throw new Error('download-info: пустой ответ (HTTP ' + resp.status + ')');
    const sum = crypto.createHash('md5').update('XGRlBW9FXlekgbPrRHuSiA' + String(d.path).replace(/^\//, '') + d.s).digest('hex');
    return 'https://' + d.host + '/get-mp3/' + sum + '/' + d.ts + d.path;
  }
  async streamNew(id) {
    const ts = String(Math.floor(Date.now() / 1000)), codecs = 'mp3,aac';
    const sign = crypto.createHmac('sha256', 'kzqU4XhfCaY6B6JTHODeq5').update(ts + id + 'nq' + codecs.replace(',', '') + 'raw').digest('base64').replace(/=+$/, '');
    const r = await this.do('GET', '/get-file-info', { q: { ts, trackId: id, quality: 'nq', codecs, transports: 'raw', sign } });
    const di = r && r.downloadInfo;
    if (!di || !di.url) throw new Error('get-file-info: нет ссылки');
    if (di.transport === 'encraw') throw new Error('зашифрованный поток не поддерживается');
    return di.url;
  }
}
module.exports = { YM, NoTokenError, toTrack, coverURL };
