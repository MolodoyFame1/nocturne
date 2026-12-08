'use strict';
// Импорт списков треков с других площадок (только названия/исполнители) и поиск тех же песен в Яндекс Музыке.
// Файлы с других сервисов не скачиваются и не расшифровываются.
const { logf } = require('./util');
const { sameName, norm } = require('./lyrics');

const HOSTS = /^(?:[\w-]+\.)?(deezer\.com|deezer\.page\.link|spotify\.com|spotify\.link)$/i;
const DEEZER = () => process.env.YMP_DEEZER || 'https://api.deezer.com';
const SPOTIFY_EMBED = () => process.env.YMP_SPOTIFY_EMBED || 'https://open.spotify.com/embed';

async function getText(u, opts = {}) {
  const r = await fetch(u, { headers: { 'User-Agent': 'Mozilla/5.0 Nocturne/1.0', 'Accept-Language': 'en' }, redirect: 'follow', signal: AbortSignal.timeout(12000), ...opts });
  if (!r.ok) throw new Error('HTTP ' + r.status + ' при чтении ' + new URL(u).hostname);
  return { text: await r.text(), url: r.url };
}

function detect(input) {
  const s = String(input || '').trim();
  const m = /https?:\/\/[^\s]+/.exec(s);
  if (m && !s.includes('\n')) {
    let u; try { u = new URL(m[0]); } catch (e) { throw new Error('не похоже на ссылку'); }
    if (!HOSTS.test(u.hostname)) throw new Error('эта площадка не поддерживается (Deezer и Spotify; для остальных вставь список текстом)');
    return { kind: 'link', url: u.toString() };
  }
  return { kind: 'text', text: s };
}

async function deezerList(url) {
  let u = new URL(url), id, type;
  const pick = x => /\/(playlist|album)\/(\d+)/.exec(x);
  let m = pick(u.pathname);
  if (!m) { const r = await getText(url); m = pick(new URL(r.url).pathname); }   // короткие ссылки link.deezer.com
  if (!m) throw new Error('не нашёл плейлист или альбом Deezer в ссылке');
  [, type, id] = m;
  const meta = JSON.parse((await getText(`${DEEZER()}/${type}/${id}`)).text);
  if (meta.error) throw new Error('Deezer: ' + (meta.error.message || 'плейлист недоступен (приватный?)'));
  let data = (meta.tracks && meta.tracks.data) || [], next = meta.tracks && meta.tracks.next, guard = 0;
  while (next && guard++ < 10 && data.length < 500) {
    const nu = new URL(next); const base = new URL(DEEZER());
    const j = JSON.parse((await getText(base.origin + nu.pathname + nu.search)).text); data = data.concat(j.data || []); next = j.next;
  }
  const albumArtist = meta.artist && meta.artist.name;
  return { title: meta.title || 'Deezer', src: 'Deezer', items: data.map(t => ({ title: t.title || t.title_short || '', artist: (t.artist && t.artist.name) || albumArtist || '', dur: t.duration || 0 })).filter(t => t.title) };
}

function findTrackList(o, depth = 0) {
  if (!o || typeof o !== 'object' || depth > 12) return null;
  if (Array.isArray(o)) { if (o.length && o.every(x => x && typeof x === 'object' && x.title && (x.subtitle !== undefined || x.artists))) return o; for (const x of o) { const r = findTrackList(x, depth + 1); if (r) return r; } return null; }
  for (const k of Object.keys(o)) { const r = findTrackList(o[k], depth + 1); if (r) return r; }
  return null;
}
async function spotifyList(url) {
  const u = new URL(url); let m = /\/(playlist|album|track)\/([A-Za-z0-9]+)/.exec(u.pathname);
  if (!m) { const r = await getText(url); m = /\/(playlist|album|track)\/([A-Za-z0-9]+)/.exec(new URL(r.url).pathname); }
  if (!m) throw new Error('не нашёл плейлист или альбом Spotify в ссылке');
  const html = (await getText(`${SPOTIFY_EMBED()}/${m[1]}/${m[2]}`)).text;
  const nd = /<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/.exec(html);
  if (!nd) throw new Error('Spotify не отдал список (плейлист приватный или страница изменилась)');
  const j = JSON.parse(nd[1]); const list = findTrackList(j);
  if (!list) throw new Error('Spotify: в ответе нет списка треков');
  let title = 'Spotify'; (function f(o, d) { if (d > 10 || !o || typeof o !== 'object') return; if (typeof o.name === 'string' && (o.type === 'playlist' || o.type === 'album' || o.trackList)) { title = o.name; return; } Object.values(o).forEach(v => f(v, d + 1)); })(j, 0);
  return { title, src: 'Spotify', items: list.map(t => ({ title: String(t.title || '').trim(), artist: String(t.subtitle || (t.artists || []).map(a => a.name).join(', ') || '').replace(/ /g, ' ').trim(), dur: t.duration ? Math.round(t.duration / (t.duration > 3000 ? 1000 : 1)) : 0 })).filter(t => t.title) };
}

function textList(text) {
  const items = String(text).split(/\r?\n/).map(l => l.replace(/^\s*\d+[.)]\s+/, '').trim()).filter(Boolean).slice(0, 300).map(l => {
    const m = /^(.+?)\s+[-–—]\s+(.+)$/.exec(l); return m ? { artist: m[1].trim(), title: m[2].trim(), dur: 0, line: l } : { artist: '', title: l, dur: 0, line: l };
  });
  return { title: 'Мой список', src: 'текст', items };
}

async function matchOne(ym, it) {
  const tries = [`${it.artist} ${it.title}`.trim()]; if (it.line) tries.push(it.line.replace(/[-–—]/g, ' '));
  for (const q of tries) {
    let res = []; try { res = await ym.search(q); } catch (e) { logf('import search', q, e.message); continue; }
    const cl = s => String(s).replace(/\s*[([][^)\]]*(feat|ft\.|remix|version|live|prod|slowed|speed|mix|edit|cover|deluxe|remaster)[^)\]]*[)\]]/ig, '');
    const a1 = String(it.artist).split(/,|&| feat\.? | ft\.? /i)[0];
    const cand = res.filter(t => (sameName(cl(t.title), cl(it.title)) || (it.line && norm(t.title) && norm(it.line).includes(norm(cl(t.title))))) && (!a1 || norm(t.artist).includes(norm(a1)) || norm(a1).includes(norm(t.artist.split(',')[0])) || (it.line && norm(it.line).includes(norm(t.artist.split(',')[0])))));
    if (!cand.length) continue;
    cand.sort((x, y) => (it.dur ? Math.abs(x.duration - it.dur) - Math.abs(y.duration - it.dur) : 0));
    return cand[0];
  }
  return null;
}

async function importList(ym, input, only) {
  const d = detect(input);
  const src = d.kind === 'text' ? textList(d.text) : /deezer/i.test(new URL(d.url).hostname) ? await deezerList(d.url) : await spotifyList(d.url);
  if (!src.items.length) throw new Error('в списке не нашлось ни одного трека');
  const items = src.items.slice(0, only || 300), found = new Array(items.length).fill(null); let k = 0;
  await Promise.all(Array.from({ length: 4 }, async () => { while (k < items.length) { const i = k++; found[i] = await matchOne(ym, items[i]); } }));
  const seen = new Set(), tracks = [], missing = [];
  found.forEach((t, i) => { if (t) { if (!seen.has(t.id)) { seen.add(t.id); tracks.push(t); } } else missing.push({ title: items[i].title, artist: items[i].artist }); });
  return { title: src.title, src: src.src, total: items.length, found: tracks, missing };
}
module.exports = { importList, detect, textList, matchOne };
