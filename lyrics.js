'use strict';
const crypto = require('crypto');
const { logf } = require('./util');

const LRC_TIME = /\[(\d+):(\d+(?:[.:]\d+)?)\]/g;
function parseLRC(text) {
  const lines = []; let synced = false;
  for (const ln of String(text).replace(/\r/g, '').split('\n')) {
    const ms = [...ln.matchAll(LRC_TIME)]; if (!ms.length) continue;
    const last = ms[ms.length - 1], txt = ln.slice(last.index + last[0].length).trim();
    for (const m of ms) { lines.push({ t: parseInt(m[1], 10) * 60 + parseFloat(m[2].replace(':', '.')), text: txt }); synced = true; }
  }
  lines.sort((a, b) => a.t - b.t);
  return { lines, synced };
}
const plainLines = s => String(s).replace(/\r/g, '').split('\n').map(x => ({ t: 0, text: x.trim() }));
const norm = s => { const x = String(s || '').toLowerCase().normalize('NFKC'); return x.replace(/[^\p{L}\p{N}]+/gu, '').replace(/ё/g, 'е'); };
const sameName = (a, b) => { const x = norm(a), y = norm(b); if (!x || !y) return false; if (x === y) return true; const [s1, l1] = x.length < y.length ? [x, y] : [y, x]; return s1.length >= 4 && l1.includes(s1) && s1.length / l1.length >= 0.6; };
const CLEAN = /\s*[([][^)\]]*(feat|ft\.|remix|version|live|prod|slowed|speed|mix|edit|cover|deluxe|remaster)[^)\]]*[)\]]|\s+-\s+(remaster|live|radio|single|from).*$/ig;

async function getText(u) {
  const r = await fetch(u, { headers: { 'User-Agent': 'Nocturne/1.0' }, signal: AbortSignal.timeout(7000) });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.text();
}

// Собственный синхронный текст Яндекса: тайминги совпадают с самим треком.
async function yandexLyrics(ym, id) {
  const ts = String(Math.floor(Date.now() / 1000));
  const sign = crypto.createHmac('sha256', 'p93jhgh689SBReK6ghtw62').update(id + ts).digest('base64');
  const r = await ym.do('GET', `/tracks/${encodeURIComponent(id)}/lyrics`, { q: { format: 'LRC', timeStamp: ts, sign } });
  if (!r || !r.downloadUrl) throw new Error('у Яндекса нет текста');
  const txt = await getText(r.downloadUrl);
  const p = parseLRC(txt);
  if (p.synced && p.lines.length > 1) return { lines: p.lines, plain: false, src: 'Яндекс Музыка' };
  const pl = plainLines(txt); if (pl.length > 1) return { lines: pl, plain: true, src: 'Яндекс Музыка' };
  throw new Error('пустой текст');
}

async function lrclib(title, artist, dur, base = process.env.YMP_LRCLIB || 'https://lrclib.net/api/') {
  const t1 = String(title).replace(CLEAN, '').trim();
  const a1 = String(artist).split(/,|&|;| feat\.? | ft\.? | x /i)[0].trim();
  let all = [];
  const attempt = async (path, params) => {
    try {
      const j = JSON.parse(await getText(base + path + '?' + new URLSearchParams(params).toString()));
      all = all.concat(Array.isArray(j) ? j : (j && (j.syncedLyrics || j.plainLyrics) ? [j] : []));
    } catch (e) { /* пробуем следующий запрос */ }
  };
  await Promise.all([
    dur > 0 ? attempt('get', { track_name: t1, artist_name: a1, duration: String(Math.round(dur)) }) : null,
    attempt('search', { track_name: t1, artist_name: a1 }),
    attempt('search', { q: a1 + ' ' + t1 }),
    attempt('search', { q: t1 }),
  ]);
  // совпадать должны И название, И исполнитель (иначе берём не ту песню), и длительность, если она известна
  const okTitle = x => sameName(x.trackName, t1) || sameName(x.trackName, title);
  const okArtist = x => !a1 || sameName(x.artistName, a1) || norm(x.artistName).includes(norm(a1)) || norm(a1).includes(norm(x.artistName)) || sameName(x.artistName, artist);
  const dd = x => (dur > 0 && x.duration ? Math.abs(x.duration - dur) : 0);
  const seen = new Set();
  all = all.filter(x => x && okTitle(x) && okArtist(x) && (dur <= 0 || !x.duration || dd(x) <= 6) && !seen.has(x.id || x.trackName + x.duration) && seen.add(x.id || x.trackName + x.duration));
  all.sort((a, b) => dd(a) - dd(b));
  for (const x of all) {
    if (x.syncedLyrics) { const p = parseLRC(x.syncedLyrics); if (p.synced && p.lines.length > 1) return { lines: p.lines, plain: false, src: 'LRCLIB' }; }
  }
  for (const x of all) if (x.plainLyrics) { const pl = plainLines(x.plainLyrics); if (pl.length > 1) return { lines: pl, plain: true, src: 'LRCLIB' }; }
  throw new Error('не найдено');
}

async function getLyrics(ym, { id, title, artist, dur }) {
  const work = (async () => {
    if (id && !id.startsWith('f')) {
      for (const v of [...new Set([id, id.split(':')[0]])]) {
        try { return await yandexLyrics(ym, v); } catch (e) { logf('lyrics yandex', v, e.message); }
      }
    }
    try { return await lrclib(title, artist, dur); } catch (e) { logf('lyrics lrclib', title, e.message); throw e; }
  })();
  let to; const lim = new Promise((_, rej) => { to = setTimeout(() => rej(new Error('поиск текста занял слишком долго')), 22000); });
  try { return await Promise.race([work, lim]); } finally { clearTimeout(to); work.catch(() => {}); }
}
module.exports = { parseLRC, getLyrics, lrclib, norm, sameName };
