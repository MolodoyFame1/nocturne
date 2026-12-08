/* Плеер-режим: полноэкранный экран «как на видео» поверх Яндекс Музыки.
   Данные берёт из самого приложения: Media Session (название, исполнитель, обложка),
   аудио-элемент (время), перехват ответов с текстом песни (LRC), запасной источник LRCLIB. */
(() => {
  if (window.__ymPlayerMode) return;
  window.__ymPlayerMode = true;

  const PMD = {
    pm_auto: true, pm_view: 'player', pm_shift: true, pm_catAuto: true, pm_cats: '',
    pm_winbtn: false, pm_bt: 30, pm_hidenav: true, pm_dyn: true, pm_bgmode: 'cover', pm_glass: 80, pm_radius: 16,
    pm_cover: 'wide', pm_widgets: true, pm_rotate: true, pm_toasts: false,
    pm_grain: 0, pm_blur: 6, pm_size: 100, pm_offset: 0, pm_msg: '', pm_lrclib: true, pm_discord: true, pm_dcid: '', pm_side: false,
  };
  const T = { title: '', artist: '', album: '', cover: '', key: '', since: 0, audio: null, plays: new Set(), H: {},
    pends: [], lyrTry: 0, lyrNext: 0, lyr: null, lyrSrc: '', lyrBusy: false, lyrFail: '', pend: null, act: -2, bat: null, dyn: null, ph: 0, origFetch: null, notes: [] };
  const A = () => window.__ymt;
  const S = k => { const st = A() && A().state, v = st && st[k]; return v === undefined ? PMD[k] : v; };

  // ================= хелперы =================
  const pad = n => (n < 10 ? '0' : '') + n;
  const fmt = s => { s = Math.max(0, Math.floor(s || 0)); return Math.floor(s / 60) + ':' + pad(s % 60); };
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const el = (t, c, h) => { const e = document.createElement(t); if (c) e.className = c; if (h != null) e.innerHTML = h; return e; };
  const hex2rgb = hex => { let h = String(hex).replace('#', ''); if (h.length === 3) h = h.split('').map(c => c + c).join(''); const n = parseInt(h, 16) || 0; return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  function rgb2hsl(r, g, b) { r /= 255; g /= 255; b /= 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn, l = (mx + mn) / 2; let h = 0, s = 0; if (d) { s = l > .5 ? d / (2 - mx - mn) : d / (mx + mn); h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60; } return [h, s, l]; }
  function hsl2rgb(h, s, l) { h = (((h % 360) + 360) % 360) / 360; if (!s) { const v = Math.round(l * 255); return [v, v, v]; } const q = l < .5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q; const f = t => { if (t < 0) t += 1; if (t > 1) t -= 1; return t < 1 / 6 ? p + (q - p) * 6 * t : t < .5 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; }; return [f(h + 1 / 3), f(h), f(h - 1 / 3)].map(v => Math.round(v * 255)); }
  const note = m => { T.notes.push(m); if (T.notes.length > 6) T.notes.shift(); };

  // ================= перехваты (работают с самого старта страницы) =================
  try {   // аудио-элементы приложения
    const mp = HTMLMediaElement.prototype, op = mp.play;
    mp.play = function () { try { T.plays.add(this); } catch (e) {} return op.apply(this, arguments); };
  } catch (e) {}
  try {   // обработчики медиаклавиш (следующий / предыдущий / пауза)
    if (window.MediaSession && MediaSession.prototype.setActionHandler) {
      const o = MediaSession.prototype.setActionHandler;
      MediaSession.prototype.setActionHandler = function (a, h) { try { if (h) T.H[a] = h; else delete T.H[a]; } catch (e) {} return o.apply(this, arguments); };
    }
  } catch (e) {}

  const STAMP = /\[\d{1,2}:\d{2}(?:[.:]\d{1,3})?\]/g;
  function parseLRC(txt) {
    const out = [];
    String(txt).split(/\r?\n/).forEach(line => {
      const st = [...line.matchAll(/\[(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?\]/g)];
      if (!st.length) return;
      const text = line.replace(/\[[^\]]*\]/g, '').replace(/<\d{1,2}:\d{2}(?:[.:]\d{1,3})?>/g, '').replace(/\s+/g, ' ').trim();
      st.forEach(m => out.push({ t: +m[1] * 60 + +m[2] + (m[3] ? +('0.' + m[3]) : 0), text }));
    });
    out.sort((a, b) => a.t - b.t);
    return out;
  }
  function findLrcIn(v, depth) {
    if (depth > 6 || v == null) return null;
    if (typeof v === 'string') return (v.length > 40 && (v.match(STAMP) || []).length >= 6) ? v : null;
    if (typeof v === 'object') for (const k in v) { const r = findLrcIn(v[k], depth + 1); if (r) return r; }
    return null;
  }
  function sniff(txt) {
    if (!txt || txt.length < 40 || txt.length > 400000) return;
    let lrc = null;
    const c = txt.trimStart()[0];
    if (c === '{' || c === '[') { try { lrc = findLrcIn(JSON.parse(txt), 0); } catch (e) {} }
    if (!lrc && (txt.match(STAMP) || []).length >= 6 && c !== '{') lrc = txt;
    if (!lrc) return;
    const lines = parseLRC(lrc);
    if (lines.length >= 4) { T.pends.push({ t: Date.now(), lines }); if (T.pends.length > 6) T.pends.shift(); T.pend = T.pends[T.pends.length - 1]; }
  }
  try {   // fetch
    const of = window.fetch; T.origFetch = of.bind(window);
    window.fetch = function () {
      const p = of.apply(this, arguments);
      try {
        p.then(r => {
          try {
            if (!r || !r.ok) return;
            const ct = r.headers.get('content-type') || '', cl = +r.headers.get('content-length') || 0;
            if (cl > 400000 || /audio|video|image|font|wasm|mpegurl/i.test(ct) || (/octet-stream/i.test(ct) && !(cl > 0 && cl < 100000))) return;
            r.clone().text().then(sniff).catch(() => {});
          } catch (e) {}
        }).catch(() => {});
      } catch (e) {}
      return p;
    };
  } catch (e) {}
  try {   // XHR
    const xs = XMLHttpRequest.prototype.send;
    XMLHttpRequest.prototype.send = function () {
      try { this.addEventListener('load', () => { try { if ((this.responseType === '' || this.responseType === 'text') && this.responseText) sniff(this.responseText); } catch (e) {} }); } catch (e) {}
      return xs.apply(this, arguments);
    };
  } catch (e) {}

  // ================= данные трека =================
  function readMeta() {
    try {
      const m = navigator.mediaSession && navigator.mediaSession.metadata; if (!m) return null;
      let best = '', bs = -1;
      (m.artwork || []).forEach(a => { const mm = /(\d+)x(\d+)/.exec(a.sizes || ''); const s = mm ? +mm[1] : 0; if (s >= bs) { bs = s; best = a.src; } });
      if (best) best = String(best).replace('%%', '600x600');
      return { title: m.title || '', artist: m.artist || '', album: m.album || '', cover: best };
    } catch (e) { return null; }
  }
  function pickAudio() {
    const list = [...T.plays]; document.querySelectorAll('audio,video').forEach(a => { if (!list.includes(a)) list.push(a); });
    let best = null;
    for (const a of list) { if (a.readyState >= 1 && isFinite(a.duration) && a.duration > 20 && !a.paused) { best = a; break; } }
    if (!best) for (let i = list.length - 1; i >= 0; i--) { const a = list[i]; if (isFinite(a.duration) && a.duration > 20) { best = a; break; } }
    T.audio = best || T.audio;
    return T.audio;
  }
  const isPlaying = () => { const a = T.audio; if (a && isFinite(a.duration)) return !a.paused; try { return navigator.mediaSession.playbackState === 'playing'; } catch (e) { return false; } };

  const clickBy = re => {
    for (const e of document.querySelectorAll('button,[role="button"]')) {
      if (e.closest('#ymt-player,#ymt-panel')) continue;
      const s = [e.getAttribute('aria-label'), e.title, e.getAttribute('data-test-id')].join(' ');
      if (re.test(s)) { e.click(); return true; }
    }
    return false;
  };
  function findLike(kind) {
    const all = [...document.querySelectorAll('button,[role="button"],[role="switch"]')].filter(e => !e.closest('#ymt-player,#ymt-panel'));
    const id = e => String(e.getAttribute('data-test-id') || ''), lb = e => [e.getAttribute('aria-label'), e.title].join(' ');
    const isDis = e => /DISLIKE/i.test(id(e)) || /не нрав|дизлайк|dislike|не рекоменд|скрыть трек/i.test(lb(e));
    const isLike = e => (/LIKE/i.test(id(e)) && !/DISLIKE/i.test(id(e))) || (!isDis(e) && /нравится|лайк|\blike|в любимое|убрать из любимых/i.test(lb(e)));
    const list = all.filter(kind === 'like' ? isLike : isDis);
    return list.find(e => /PLAYERBAR|PLAYER/i.test(id(e))) || list.filter(vis)[0] || list[0] || null;
  }
  function likeState(e) {
    if (!e) return false;
    const pr = e.getAttribute('aria-pressed') || e.getAttribute('aria-checked');
    if (pr) return pr === 'true';
    return /убрать|удалить|remove|unlike|liked|active|selected/i.test([e.getAttribute('aria-label'), e.title, e.getAttribute('data-test-id'), e.className].join(' '));
  }
  function likeBtn(kind) {
    const e = findLike(kind);
    if (!e) { toastMsg('⚠️', kind === 'like' ? 'Лайк' : 'Дизлайк', 'Кнопка в приложении не найдена'); return false; }
    try { e.click(); } catch (x) { return false; }
    toastMsg(kind === 'like' ? '❤️' : '👎', kind === 'like' ? 'Нравится' : 'Не нравится', T.title || '');
    return true;
  }
  const act = {
    next() { if (T.H.nexttrack) { try { T.H.nexttrack(); return; } catch (e) {} } clickBy(/next_track|next|след|forward/i); },
    prev() { if (T.H.previoustrack) { try { T.H.previoustrack(); return; } catch (e) {} } clickBy(/prev|пред|back/i); },
    toggle() {
      const pl = isPlaying(), h = pl ? T.H.pause : T.H.play;
      if (h) { try { h(); return; } catch (e) {} }
      if (T.audio) { try { pl ? T.audio.pause() : T.audio.play(); return; } catch (e) {} }
      clickBy(pl ? /pause|пауз/i : /play|воспроизв|слушать/i);
    },
    like() { if (window.__ymApp) return window.__ymApp.like(); return likeBtn('like'); },
    dislike() { if (window.__ymApp) return window.__ymApp.dislike(); return likeBtn('dislike'); },
    seek(sec) { if (T.audio) { try { T.audio.currentTime = sec; return; } catch (e) {} } if (T.H.seekto) { try { T.H.seekto({ seekTime: sec }); } catch (e) {} } },
  };

  // ================= текст песни =================
  const LSK = 'ymt-pm-lyr-v2';
  let cache = {}; try { cache = JSON.parse(localStorage.getItem(LSK) || '{}') || {}; } catch (e) {}
  const saveCache = (key, lines, src) => {
    try { cache[key] = { s: src, l: lines.map(x => [Math.round(x.t * 100) / 100, x.text]) }; const ks = Object.keys(cache); if (ks.length > 50) delete cache[ks[0]]; localStorage.setItem(LSK, JSON.stringify(cache)); } catch (e) {}
  };
  function finalize(raw) {
    const lines = [];
    raw.forEach(r => { if (!r.text) { if (!lines.length || !lines[lines.length - 1].text) return; } lines.push({ t: r.t, text: r.text }); });
    lines.forEach((ln, i) => { const nx = lines[i + 1] ? lines[i + 1].t : ln.t + 6; ln.dur = clamp(nx - ln.t, .6, 14); const w = ln.text ? ln.text.split(/\s+/).length : 1; ln.span = Math.min(ln.dur * .92, Math.max(.9, w * .55)); });
    return lines;
  }
  async function fetchLRCLIB(title, artist, dur, attempt) {
    const f = T.origFetch || fetch.bind(window);
    const clean = x => String(x || '').replace(/\s*[\(\[][^\)\]]*(feat|ft\.|remix|version|live|prod|slowed|speed|mix|edit|cover|deluxe|remaster)[^\)\]]*[\)\]]/ig, '').replace(/\s+-\s+(remaster|live|radio|single|from).*$/i, '').trim();
    const ar1 = String(artist || '').split(/,|&|;| feat\.? | ft\.? | x /i)[0].trim(), t1 = clean(title);
    const qs = [
      new URLSearchParams({ track_name: t1, artist_name: ar1 }),
      new URLSearchParams({ q: (ar1 + ' ' + t1).trim() }),
      new URLSearchParams({ q: t1 }),
      new URLSearchParams({ track_name: String(title || ''), artist_name: String(artist || '') }),
    ];
    const order = attempt > 1 ? qs.slice((attempt - 1) % qs.length).concat(qs.slice(0, (attempt - 1) % qs.length)) : qs;
    const norm = x => String(x || '').toLowerCase().replace(/[^a-zа-яё0-9]+/g, '');
    let arr = [], neterr = null;
    for (const q of order) {
      const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), 9000);
      try {
        const r = await f('https://lrclib.net/api/search?' + q, { signal: ctl.signal });
        if (!r.ok) { neterr = new Error('LRCLIB HTTP ' + r.status); continue; }
        const a = await r.json(); if (Array.isArray(a) && a.length) { arr = a; if (a.some(x => x.syncedLyrics)) break; }
      } catch (e) { neterr = e; } finally { clearTimeout(to); }
    }
    if (!arr.length) throw (neterr || new Error('не найдено'));
    const score = x => (dur ? Math.abs((x.duration || 0) - dur) : 0) + (norm(x.trackName) === norm(t1) ? 0 : 6) + (norm(x.artistName).includes(norm(ar1)) || norm(ar1).includes(norm(x.artistName)) ? 0 : 6);
    const synced = arr.filter(x => x.syncedLyrics).sort((a, b) => score(a) - score(b))[0];
    if (synced && (!dur || Math.abs((synced.duration || 0) - dur) < 15)) return { lines: parseLRC(synced.syncedLyrics), plain: false };
    const plain = arr.filter(x => x.plainLyrics).sort((a, b) => score(a) - score(b))[0];
    if (plain) return { lines: plain.plainLyrics.split(/\r?\n/).map(x => ({ t: 0, text: x.trim() })), plain: true };
    throw new Error('не найдено');
  }
  function setLyrics(raw, src, plain) {
    let lines = raw;
    if (plain) {   // без таймкодов: равномерно по длине трека (приблизительно)
      const d = (T.audio && isFinite(T.audio.duration)) ? T.audio.duration : 200, n = raw.length || 1;
      lines = raw.map((x, i) => ({ t: i * d / n, text: x.text }));
    }
    lines = finalize(lines);
    if (lines.length < 2) return;
    T.lyr = { lines, src: src + (plain ? ' (примерно)' : '') }; T.lyrSrc = src; T.lyrFail = '';
    buildLyrics();
    if (!plain && src !== 'кэш') saveCache(T.key, lines, src);
    toastMsg('📝', 'Текст песни', 'Найден · ' + T.lyr.src);
  }
  function pickPend() {
    const d = T.audio && isFinite(T.audio.duration) ? T.audio.duration : 0;
    for (let i = T.pends.length - 1; i >= 0; i--) {
      const q = T.pends[i];
      if (q.t < T.since - 12000 || q.t > T.since + 60000) continue;
      const last = q.lines[q.lines.length - 1].t;
      if (d && (last > d + 12 || last < d * .35)) continue;
      return i;
    }
    return -1;
  }
  function resolveLyrics() {
    if (!T.key) return;
    const now = Date.now(), age = now - T.since, Y = window.__ymCur;
    if (Y && (Y.title === T.title || String(Y.title || '').trim().toLowerCase() === String(T.title || '').trim().toLowerCase())) {   // собственное приложение: текст берём у сервера по id трека (Яндекс → LRCLIB)
      if (T.lyr) return;
      if (cache[T.key]) { setLyrics(cache[T.key].l.map(x => ({ t: x[0], text: x[1] })), 'кэш', false); return; }
      if (T.lyrBusy || now < T.lyrNext || T.lyrTry >= 3) return;
      const key = T.key, n = ++T.lyrTry, dur = (T.audio && isFinite(T.audio.duration) && T.audio.duration) || Y.duration || 0;
      T.lyrBusy = true;
      const f = T.origFetch || fetch.bind(window);
      f('/api/lyrics?' + new URLSearchParams({ id: Y.id || '', title: Y.title, artist: Y.artist || '', dur: String(Math.round(dur)) }), { signal: AbortSignal.timeout(28000) })
        .then(r => r.json().then(j => { if (!r.ok || !j || !j.lines) throw new Error((j && j.error) || 'не найдено'); return j; }))
        .then(j => { if (key === T.key && !T.lyr) setLyrics(j.lines, j.src || 'сервер', !!j.plain); })
        .catch(e => { if (key !== T.key) return; T.lyrNext = Date.now() + 2500 * n; if (T.lyrTry >= 3) { T.lyrFail = String(e && e.message || e); } })
        .finally(() => { T.lyrBusy = false; });
      return;
    }
    if (T.lyrSrc !== 'приложение') {
      const i = pickPend();
      if (i >= 0) { const q = T.pends.splice(i, 1)[0]; setLyrics(q.lines, 'приложение', false); return; }
    }
    if (T.lyr) return;
    if (cache[T.key]) { setLyrics(cache[T.key].l.map(x => ({ t: x[0], text: x[1] })), 'кэш', false); return; }
    // даём приложению шанс отдать свой текст, потом ищем в LRCLIB (до 4 попыток с паузами)
    if (!S('pm_lrclib') && age > 6000 && !T.lyrFail) T.lyrFail = 'запасной источник выключен';
    if (S('pm_lrclib') && !T.lyrBusy && age > 2500 && now >= T.lyrNext && T.lyrTry < 4) {
      const key = T.key, n = ++T.lyrTry; T.lyrBusy = true;
      fetchLRCLIB(T.title, T.artist, T.audio && isFinite(T.audio.duration) ? T.audio.duration : 0, n)
        .then(res => { if (key === T.key && !T.lyr) setLyrics(res.lines, 'LRCLIB', res.plain); })
        .catch(e => {
          if (key !== T.key) return;
          T.lyrNext = Date.now() + 3000 * n;
          if (T.lyrTry >= 4) { T.lyrFail = String(e && e.message || e); toastMsg('⚠️', 'Текст песни', 'Не найден'); }
        })
        .finally(() => { T.lyrBusy = false; });
    }
  }

  // ================= цвет обложки =================
  function sampleColor(url) {
    return new Promise(res => {
      const im = new Image(); im.crossOrigin = 'anonymous';
      im.onload = () => {
        try {
          const c = el('canvas'); c.width = c.height = 24; const x = c.getContext('2d'); x.drawImage(im, 0, 0, 24, 24);
          const d = x.getImageData(0, 0, 24, 24).data; let R = 0, G = 0, B = 0, W = 0;
          for (let i = 0; i < d.length; i += 4) {
            const r = d[i], g = d[i + 1], b = d[i + 2], mx = Math.max(r, g, b), mn = Math.min(r, g, b), s = (mx - mn) / (mx || 1), l = (mx + mn) / 510, w = s * s * (1 - Math.abs(l - .5)) + .02;
            R += r * w; G += g * w; B += b * w; W += w;
          }
          const [h, s, l] = rgb2hsl(R / W, G / W, B / W); res(hsl2rgb(h, Math.max(s, .62), clamp(l, .46, .58)));
        } catch (e) { res(null); }
      };
      im.onerror = () => res(null); im.src = url;
    });
  }

  // ================= интерфейс =================
  const R = { open: false, raf: 0, root: null, lines: [], pair: 0, last: 0, styleKey: '', tileTimer: 0, tiles: [null, null], msgTimer: 0 };
  const q = (e, k) => e.querySelector('[data-x="' + k + '"]');
  const SVG = {
    prev: '<svg viewBox="0 0 24 24"><path d="M6 5h2.2v14H6zM20 5v14L9.5 12z" fill="currentColor"/></svg>',
    next: '<svg viewBox="0 0 24 24"><path d="M15.8 5H18v14h-2.2zM4 5v14l10.5-7z" fill="currentColor"/></svg>',
    play: '<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z" fill="currentColor"/></svg>',
    heart: '<svg viewBox="0 0 24 24"><path d="M12 20.5S3.5 15 3.5 9A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 8.5 2c0 6-8.5 11.5-8.5 11.5z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>',
    dis: '<svg viewBox="0 0 24 24"><path d="M12 20.5S3.5 15 3.5 9A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 8.5 2c0 6-8.5 11.5-8.5 11.5z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M5 4l14 16" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
    min: '<svg viewBox="0 0 24 24"><path d="M5 12h14" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
    max: '<svg viewBox="0 0 24 24"><rect x="5.5" y="5.5" width="13" height="13" rx="2" fill="none" stroke="currentColor" stroke-width="2"/></svg>',
    cls: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
    pause: '<svg viewBox="0 0 24 24"><path d="M7 5h3.6v14H7zM13.4 5H17v14h-3.6z" fill="currentColor"/></svg>',
  };

  const CSS = `
  #ymt-player{position:fixed;inset:0;z-index:2147482000;display:none;overflow:hidden;color:#fff;
    --a:214,30,50;--base:20,4,7;--on:#fff;--g:1;--r:24px;--pm-blur:6px;--pm-grain:.18;--pm-size:1;--pm-font:Inter,Manrope,"SF Pro Display","Segoe UI",system-ui,sans-serif;
    font-family:var(--pm-font);background:rgb(var(--base));-webkit-font-smoothing:antialiased}
  #ymt-player *{box-sizing:border-box;font-family:inherit}
  #ymt-player.open{display:block;animation:pmIn .35s ease both}
  @keyframes pmIn{from{opacity:0;transform:scale(1.015)}to{opacity:1;transform:none}}
  #ymt-player .pm-bg{position:absolute;inset:0;background:
    radial-gradient(75% 60% at 16% 92%,rgba(var(--a),.62) 0%,transparent 62%),
    radial-gradient(55% 55% at 90% 38%,rgba(var(--a),.34) 0%,transparent 66%),
    radial-gradient(45% 35% at 52% 6%,rgba(var(--a),.2) 0%,transparent 62%),rgb(var(--base));transition:background 1s}
  #ymt-player .pm-blob{position:absolute;width:60vw;height:60vw;border-radius:50%;filter:blur(60px);opacity:.5;background:radial-gradient(circle,rgba(var(--a),.55),transparent 65%);animation:pmDrift 22s ease-in-out infinite}
  #ymt-player .pm-blob.b1{left:-12vw;bottom:-22vw}
  #ymt-player .pm-blob.b2{right:-18vw;top:-18vw;animation-duration:29s;animation-direction:reverse;opacity:.38}
  @keyframes pmDrift{0%,100%{transform:translate(0,0) scale(1)}50%{transform:translate(6vw,-4vw) scale(1.18)}}
  #ymt-player .pm-grain{position:absolute;inset:-60px;pointer-events:none;opacity:var(--pm-grain);mix-blend-mode:overlay;animation:pmGrain .9s steps(5) infinite;
    background-image:url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='220' height='220'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 1.4 -.2'/></filter><rect width='100%25' height='100%25' filter='url(%23n)'/></svg>")}
  @keyframes pmGrain{0%{transform:translate(0,0)}25%{transform:translate(-18px,9px)}50%{transform:translate(12px,-14px)}75%{transform:translate(-8px,-6px)}100%{transform:translate(0,0)}}
  #ymt-player .pm-vig{position:absolute;inset:0;pointer-events:none;background:radial-gradient(ellipse at 50% 45%,transparent 50%,rgba(0,0,0,.55) 100%)}

  #ymt-player .pm-glass{background:linear-gradient(180deg,rgba(255,255,255,calc(.11*var(--g))),rgba(255,255,255,calc(.035*var(--g)))),linear-gradient(180deg,rgba(var(--a),calc(.2*var(--g))),rgba(var(--a),calc(.06*var(--g))));
    border:1px solid rgba(255,255,255,.17);border-radius:var(--r);backdrop-filter:blur(22px) saturate(1.5);-webkit-backdrop-filter:blur(22px) saturate(1.5);
    box-shadow:inset 0 1px 0 rgba(255,255,255,.2),0 14px 44px rgba(0,0,0,.38)}

  /* верхняя панель: категории, плеер-пилюля, инструменты */
  #ymt-player .pm-bar{box-sizing:border-box;position:absolute;left:0;right:0;top:0;height:calc(56px + var(--bt,30px));display:flex;align-items:center;gap:10px;padding:var(--bt,30px) 152px 0 14px;z-index:5;transition:background .3s}
  #ymt-player .pm-sp{-webkit-app-region:drag}
  #ymt-player .pm-bar *:not(.pm-sp){-webkit-app-region:no-drag!important}
  #ymt-player .pm-sp{flex:1;min-width:8px}
  #ymt-player .pm-brand{flex:none;width:40px;height:40px;cursor:pointer;border-radius:12px;box-shadow:0 0 20px rgba(var(--a),.45);transition:transform .2s}
  #ymt-player .pm-brand:hover{transform:scale(1.1) rotate(-5deg)}
  #ymt-player .pm-brand svg{display:block;border-radius:12px}
  @keyframes pmSpin{to{transform:rotate(360deg)}}
  #ymt-player .pm-cats{position:relative;display:flex;gap:2px;overflow-x:auto;scrollbar-width:none;min-width:0;padding:5px;border-radius:99px;
    background:linear-gradient(180deg,rgba(255,255,255,calc(.12*var(--g))),rgba(255,255,255,calc(.04*var(--g))));border:1px solid rgba(255,255,255,.16);
    -webkit-backdrop-filter:blur(22px) saturate(1.6);backdrop-filter:blur(22px) saturate(1.6);box-shadow:0 10px 34px rgba(0,0,0,.35),inset 0 1px 0 rgba(255,255,255,.2)}
  #ymt-player .pm-cats::-webkit-scrollbar{display:none}
  #ymt-player .pm-ind{position:absolute;top:5px;bottom:5px;left:0;width:0;border-radius:99px;pointer-events:none;background:linear-gradient(135deg,rgb(var(--a)),rgba(var(--a),.7));
    box-shadow:0 4px 20px rgba(var(--a),.65),inset 0 1px 0 rgba(255,255,255,.35);transition:left .38s cubic-bezier(.3,1.35,.5,1),width .38s cubic-bezier(.3,1.35,.5,1),opacity .2s;opacity:0}
  #ymt-player .pm-cat{all:unset;box-sizing:border-box;position:relative;z-index:1;cursor:pointer;flex:none;display:flex;align-items:center;gap:8px;height:34px;padding:0 15px;border-radius:99px;font-size:13.5px;font-weight:600;white-space:nowrap;color:rgba(255,255,255,.78);transition:color .2s,transform .15s}
  #ymt-player .pm-cat:hover{color:#fff}
  #ymt-player .pm-cat:hover svg{animation:pmHop .45s ease}
  #ymt-player .pm-cat:active{transform:scale(.94)}
  #ymt-player .pm-cat svg{width:17px;height:17px;flex:none}
  #ymt-player .pm-cat.on{color:var(--on)}
  @keyframes pmHop{30%{transform:translateY(-4px) scale(1.15)}60%{transform:translateY(1px)}}
    #ymt-player .pm-pill{position:relative;flex:none;display:flex;align-items:center;gap:9px;height:44px;max-width:360px;padding:4px 8px 4px 4px;border-radius:99px;overflow:hidden;
    background:rgba(255,255,255,calc(.1*var(--g)));border:1px solid rgba(255,255,255,.16);-webkit-backdrop-filter:blur(18px);backdrop-filter:blur(18px);box-shadow:0 8px 30px rgba(var(--a),.28)}
  #ymt-player .pm-ic{width:34px;height:34px;border-radius:50%;background:rgba(var(--a),.4) center/cover;flex:none;cursor:pointer;animation:pmSpin 14s linear infinite;box-shadow:0 0 0 2px rgba(255,255,255,.25)}
  #ymt-player.paused .pm-ic{filter:saturate(.5);animation-play-state:paused}
  #ymt-player .pm-it{display:flex;flex-direction:column;min-width:0;line-height:1.2;max-width:170px}
  #ymt-player .pm-it b{font-size:12.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  #ymt-player .pm-it span{font-size:11px;opacity:.65;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  #ymt-player .pm-pc{display:flex;gap:2px;flex:none}
  #ymt-player .pm-pc button{all:unset;cursor:pointer;width:28px;height:28px;border-radius:50%;display:grid;place-items:center}
  #ymt-player .pm-pc button:hover{background:rgba(255,255,255,.18)}
  #ymt-player .pm-pc svg{width:15px;height:15px}
  #ymt-player .pm-pbar{position:absolute;left:0;bottom:0;height:2px;background:rgb(var(--a));width:0}
  #ymt-player .pm-tools{display:flex;gap:6px;flex:none;align-items:center}
  #ymt-player .pm-win{display:flex;gap:4px;margin-left:8px;padding-left:10px;border-left:1px solid rgba(255,255,255,.18)}
  #ymt-player .pm-win button{width:34px;height:34px;border-radius:10px}
  #ymt-player .pm-win svg{width:16px;height:16px}
  #ymt-player .pm-win .cl:hover{background:#e5384c}
  #ymt-player:not(.winbtn) .pm-win{display:none}
  #ymt-player.winbtn .pm-bar{padding-right:12px}
  #ymt-player .pm-tools button{all:unset;cursor:pointer;width:36px;height:36px;border-radius:50%;display:grid;place-items:center;font-size:15px;background:rgba(255,255,255,calc(.09*var(--g)));border:1px solid rgba(255,255,255,.12);transition:background .15s,transform .12s}
  #ymt-player .pm-tools button:hover{background:rgba(255,255,255,.22);transform:translateY(-1px)}
  #ymt-player .pm-wave{display:flex;gap:3px;align-items:center;height:22px}
  #ymt-player .pm-wave u{display:block;width:3px;border-radius:2px;background:#fff;height:30%;animation:pmEq 1s ease-in-out infinite}
  #ymt-player .pm-wave u:nth-child(2n){animation-duration:.7s}
  #ymt-player .pm-wave u:nth-child(3n){animation-duration:1.3s;animation-delay:-.4s}
  #ymt-player .pm-wave u:nth-child(4n){animation-delay:-.7s}
  #ymt-player.paused .pm-wave u{animation-play-state:paused;height:22%}
  @keyframes pmEq{0%,100%{height:22%}50%{height:100%}}

  /* режим «приложение»: поверх остаётся только верхняя панель */
  #ymt-player.v-app{background:transparent;pointer-events:none}
  #ymt-player.v-app .pm-bg,#ymt-player.v-app .pm-grain,#ymt-player.v-app .pm-vig,#ymt-player.v-app .pm-main{display:none}
  #ymt-player .pm-bar{pointer-events:auto}
  #ymt-player.v-app .pm-bar{background:linear-gradient(180deg,rgba(var(--base),.92),rgba(var(--base),.8));-webkit-backdrop-filter:blur(26px) saturate(1.5);backdrop-filter:blur(26px) saturate(1.5);border-bottom:1px solid rgba(255,255,255,.1);box-shadow:0 6px 24px rgba(0,0,0,.28)}
  .ymt-sb{width:0!important;min-width:0!important;max-width:0!important;padding:0!important;margin:0!important;overflow:hidden!important;opacity:0!important;pointer-events:none!important;border:0!important}
  html.ymt-shift body{padding-top:calc(56px + var(--ymt-bt,30px))!important;box-sizing:border-box!important}

  /* фон: режимы */
  #ymt-player .pm-cbg{position:absolute;inset:-12%;display:none;background:center/cover;filter:blur(70px) saturate(1.5) brightness(.62);transition:background-image .6s}
  #ymt-player.bgm-cover .pm-cbg{display:block}
  #ymt-player.bgm-photo .pm-cbg{display:block;inset:0;filter:brightness(.62) saturate(1.12);transition:background-image .6s}
  #ymt-player.bgm-photo .pm-bg{background:linear-gradient(180deg,rgba(var(--base),.25),rgba(var(--base),.62))}
  #ymt-player.bgm-photo .pm-blob{display:none}
  #ymt-player.bgm-cover .pm-bg{background:rgba(var(--base),.55)}
  #ymt-player.bgm-cover .pm-blob,#ymt-player.bgm-flat .pm-blob{display:none}
  #ymt-player.bgm-flat .pm-bg{background:radial-gradient(70% 55% at 50% 105%,rgba(var(--a),.3),transparent 70%),rgb(var(--base))}

  /* сетка */
  #ymt-player .pm-main{position:absolute;inset:calc(72px + var(--bt,30px)) 2.6vw 34px 2.6vw;display:grid;grid-template-columns:minmax(340px,31vw) 1fr;gap:3.4vw;z-index:2}
  #ymt-player .pm-left{display:flex;flex-direction:column;gap:14px;justify-content:center;min-height:0;max-width:600px}
  #ymt-player .pm-hero{position:relative;aspect-ratio:16/10;border-radius:var(--r);overflow:hidden;background:#1a0a0c center/cover;border:1px solid rgba(255,255,255,.22);box-shadow:0 18px 50px rgba(0,0,0,.5),inset 0 0 0 1px rgba(0,0,0,.2);transition:background-image .4s}
  #ymt-player.sq .pm-hero{aspect-ratio:1/1;max-height:42vh;margin:0 auto;width:auto}
  #ymt-player .pm-hero::after{content:"";position:absolute;inset:0;background:linear-gradient(180deg,transparent 55%,rgba(var(--a),.28));pointer-events:none}
  #ymt-player .pm-msg{position:absolute;inset:0;z-index:2;padding:18px 20px;background:linear-gradient(180deg,#fff,#f1dfe2);color:#111;display:flex;flex-direction:column;justify-content:space-between;opacity:0;transition:opacity .5s;pointer-events:none}
  #ymt-player .pm-msg.on{opacity:1}
  #ymt-player .pm-msg em{font-style:normal;align-self:flex-start;background:#111;color:#fff;font-size:11px;font-weight:700;padding:4px 10px;border-radius:99px;letter-spacing:.04em}
  #ymt-player .pm-msg b{font-size:clamp(22px,2.3vw,38px);line-height:1.1;font-weight:800;letter-spacing:-.02em}
  #ymt-player .pm-msg span{font-size:13px;opacity:.6}

  #ymt-player .pm-mini{padding:14px 18px 12px}
  #ymt-player .pm-mt{display:flex;align-items:center;gap:14px}
  #ymt-player .pm-tt{display:flex;flex-direction:column;min-width:0;flex:1}
  #ymt-player .pm-tt b{font-size:clamp(20px,1.9vw,30px);font-weight:800;letter-spacing:-.02em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  #ymt-player .pm-tt span{font-size:15px;opacity:.72;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  #ymt-player .pm-ctl{display:flex;align-items:center;gap:10px}
  #ymt-player .pm-ctl button{all:unset;cursor:pointer;display:grid;place-items:center;width:30px;height:30px;color:#fff;border-radius:50%;transition:transform .12s,background .12s}
  #ymt-player .pm-ctl button:hover{background:rgba(255,255,255,.16)}
  #ymt-player .pm-ctl button:active{transform:scale(.9)}
  #ymt-player .pm-ctl button svg{width:20px;height:20px}
  #ymt-player .pm-ctl .fb{opacity:.75}
  #ymt-player .pm-ctl .fb:hover{opacity:1}
  #ymt-player .pm-ctl .fb.on{color:rgb(var(--a));opacity:1}
  #ymt-player .pm-ctl .fb.on svg path:first-child{fill:currentColor}
  #ymt-player .pm-mini .pm-wave{display:none}
  #ymt-player .pm-ctl .pp{width:40px;height:40px;background:#fff;color:#111}
  #ymt-player .pm-ctl .pp:hover{background:#fff;transform:scale(1.06)}
  #ymt-player .pm-prog{height:5px;border-radius:3px;background:rgba(255,255,255,.2);margin-top:12px;cursor:pointer;position:relative}
  #ymt-player .pm-prog i{position:absolute;left:0;top:0;bottom:0;border-radius:3px;background:#fff;width:0}
  #ymt-player .pm-times{display:flex;justify-content:space-between;font-size:11px;opacity:.7;margin-top:5px;font-variant-numeric:tabular-nums}

  #ymt-player .pm-vol{display:flex;align-items:center;gap:10px;margin-top:10px}
  #ymt-player .pm-vol button{all:unset;cursor:pointer;width:26px;height:26px;display:grid;place-items:center;border-radius:50%;font-size:14px}
  #ymt-player .pm-vol button:hover{background:rgba(255,255,255,.16)}
  #ymt-player .pm-vol b{font-size:11px;opacity:.7;width:26px;text-align:right;font-variant-numeric:tabular-nums}
  #ymt-player .pm-vol input{-webkit-appearance:none;appearance:none;flex:1;height:5px;border-radius:3px;outline:none;cursor:pointer;--p:100%;background:linear-gradient(90deg,#fff var(--p),rgba(255,255,255,.2) var(--p))}
  #ymt-player .pm-vol input::-webkit-slider-thumb{-webkit-appearance:none;width:14px;height:14px;border-radius:50%;background:#fff;box-shadow:0 1px 6px rgba(0,0,0,.5)}
  #ymt-player .pm-tiles{display:grid;grid-template-columns:1fr 1fr;gap:14px}
  #ymt-player .pm-tile{aspect-ratio:1/.92;padding:14px 16px;display:flex;flex-direction:column;overflow:hidden;transition:opacity .35s,transform .35s;position:relative}
  #ymt-player .pm-tile.out{opacity:0;transform:scale(.96)}
  #ymt-player .pm-tile .th{display:flex;align-items:center;gap:7px;font-size:10.5px;font-weight:700;letter-spacing:.06em;opacity:.85}
  #ymt-player .pm-tile .th i{width:13px;height:13px;border-radius:4px;display:block}
  #ymt-player .pm-tile .tb{flex:1;display:flex;flex-direction:column;justify-content:center;position:relative}
  #ymt-player .big{font-size:clamp(34px,3.6vw,58px);font-weight:800;letter-spacing:-.03em;line-height:1;font-variant-numeric:tabular-nums}
  #ymt-player .big small{font-size:.48em;opacity:.8;margin-left:2px}
  #ymt-player .sub{font-size:11px;opacity:.62;margin-top:8px}
  #ymt-player .bat{height:22px;border:2px solid rgba(255,255,255,.55);border-radius:7px;padding:2px;margin-top:10px;position:relative}
  #ymt-player .bat i{display:block;height:100%;border-radius:4px;background:linear-gradient(90deg,#ff5468,#ff2d4a);width:50%}
  #ymt-player .bat u{position:absolute;inset:0;display:grid;place-items:center;text-decoration:none;font-size:13px}
  #ymt-player .ring{position:relative;width:min(100%,120px);aspect-ratio:1;margin:0 auto}
  #ymt-player .ring svg{width:100%;height:100%;transform:rotate(-90deg)}
  #ymt-player .ring circle{fill:none;stroke-width:9;stroke-linecap:round}
  #ymt-player .ring .trk{stroke:rgba(255,255,255,.16)}
  #ymt-player .ring .val{stroke:rgb(var(--a));filter:drop-shadow(0 0 6px rgba(var(--a),.8));transition:stroke-dashoffset .3s linear}
  #ymt-player .ring b{position:absolute;inset:0;display:grid;place-items:center;font-size:24px;font-weight:800}
  #ymt-player .vizsvg{width:100%;height:64px}
  #ymt-player .vizsvg path{fill:none;stroke:rgb(var(--a));stroke-width:2.4;stroke-linecap:round;filter:drop-shadow(0 0 5px rgba(var(--a),.9))}
  #ymt-player .barline{height:7px;border-radius:4px;background:rgba(255,255,255,.18);margin-top:12px;overflow:hidden}
  #ymt-player .barline i{display:block;height:100%;background:linear-gradient(90deg,#ff5468,#ff2d4a);border-radius:4px}
  #ymt-player .bars{display:flex;gap:4px;align-items:flex-end;height:46px;margin-top:10px}
  #ymt-player .bars u{flex:1;border-radius:2px;background:linear-gradient(180deg,#ff5468,#ff2d4a);height:30%;animation:pmEq 1.1s ease-in-out infinite}
  #ymt-player .bars u:nth-child(2n){animation-duration:.8s}#ymt-player .bars u:nth-child(3n){animation-duration:1.4s;animation-delay:-.5s}#ymt-player .bars u:nth-child(5n){animation-delay:-.2s}
  #ymt-player.paused .bars u{animation-play-state:paused}

  /* текст песни */
  #ymt-player .pm-right{display:flex;flex-direction:column;min-width:0;min-height:0}
  #ymt-player .pm-chips{display:flex;align-items:center;gap:12px;font-size:12px;font-weight:700;letter-spacing:.07em;opacity:.9;height:30px}
  #ymt-player .pm-chips>span{opacity:.62}
  #ymt-player .pm-chips .pm-live{opacity:1;display:flex;align-items:center;gap:6px;background:rgba(255,255,255,.14);padding:4px 10px;border-radius:99px;font-size:10.5px}
  #ymt-player .pm-live i{width:6px;height:6px;border-radius:50%;background:rgb(var(--a));box-shadow:0 0 8px rgb(var(--a));animation:pmPulse 1.4s ease-in-out infinite}
  #ymt-player.paused .pm-live i{animation:none;opacity:.4}
  #ymt-player .pm-link{cursor:pointer;pointer-events:auto}#ymt-player .pm-link:hover{text-decoration:underline;opacity:1}
  #ymt-player .pm-live{max-width:260px;white-space:nowrap;text-transform:uppercase}
  @keyframes pmPulse{50%{opacity:.35;transform:scale(.75)}}
  #ymt-player .pm-chips em{font-style:normal;font-weight:500;letter-spacing:0;opacity:.45;margin-left:auto}
  #ymt-player .pm-lvp{position:relative;flex:1;overflow:hidden;-webkit-mask-image:linear-gradient(transparent 0,#000 13%,#000 78%,transparent 100%);mask-image:linear-gradient(transparent 0,#000 13%,#000 78%,transparent 100%)}
  #ymt-player .pm-lyr{position:relative;transition:transform .75s cubic-bezier(.2,.8,.2,1);padding-right:2vw}
  #ymt-player .pm-line{font-size:calc(clamp(30px,3.9vw,76px) * var(--pm-size));font-weight:800;line-height:1.1;letter-spacing:-.025em;margin:0 0 .42em;cursor:pointer;
    opacity:0;transition:opacity .32s,filter .32s,transform .4s;transform-origin:left center;color:#fff}
  #ymt-player .pm-line[data-d="0"]{opacity:1;filter:none}
  #ymt-player .pm-line[data-d="1"],#ymt-player .pm-line[data-d="-1"]{opacity:.5;filter:blur(calc(var(--pm-blur) * .45))}
  #ymt-player .pm-line[data-d="2"],#ymt-player .pm-line[data-d="-2"]{opacity:.3;filter:blur(var(--pm-blur))}
  #ymt-player .pm-line[data-d="3"],#ymt-player .pm-line[data-d="-3"]{opacity:.12;filter:blur(calc(var(--pm-blur) * 1.6))}
  #ymt-player .pm-line .pm-w{--f:1;background:linear-gradient(90deg,#fff calc(var(--f) * 100%),rgba(255,255,255,.36) calc(var(--f) * 100%));-webkit-background-clip:text;background-clip:text;color:transparent}
  #ymt-player .pm-line:not([data-d="0"]) .pm-w{background:none;color:inherit;-webkit-background-clip:border-box}
  #ymt-player .pm-line.gap{font-size:calc(clamp(30px,3.9vw,76px) * .6 * var(--pm-size));letter-spacing:.2em}
  #ymt-player .pm-nolyr{position:absolute;inset:0;display:none;flex-direction:column;justify-content:center;gap:10px}
  #ymt-player .pm-lvp[data-s="none"] .pm-nolyr,#ymt-player .pm-lvp[data-s="wait"] .pm-nolyr{display:flex}
  #ymt-player .pm-lvp[data-s="none"] .pm-lyr,#ymt-player .pm-lvp[data-s="wait"] .pm-lyr{display:none}
  #ymt-player .pm-nolyr b{font-size:calc(clamp(32px,4.2vw,80px) * var(--pm-size));font-weight:800;letter-spacing:-.03em;line-height:1.05}
  #ymt-player .pm-nolyr span{font-size:20px;opacity:.7}
  #ymt-player .pm-nolyr em{font-style:normal;font-size:13px;opacity:.5}

  /* уведомления */
  #ymt-player .pm-toasts{position:absolute;right:2.6vw;top:calc(68px + var(--bt,30px));width:340px;display:flex;flex-direction:column;gap:8px;z-index:4;pointer-events:none}
  #ymt-player .pm-toast{display:flex;gap:11px;align-items:center;padding:10px 14px;border-radius:18px;animation:pmToast .45s cubic-bezier(.2,1.2,.4,1) both;
    background:rgba(20,8,10,.55);border:1px solid rgba(255,255,255,.14);backdrop-filter:blur(22px) saturate(1.5);-webkit-backdrop-filter:blur(22px) saturate(1.5);box-shadow:0 10px 30px rgba(0,0,0,.4)}
  #ymt-player .pm-toast.out{animation:pmToastOut .4s ease both}
  @keyframes pmToast{from{opacity:0;transform:translateY(-16px) scale(.94)}to{opacity:1;transform:none}}
  @keyframes pmToastOut{to{opacity:0;transform:translateY(-10px) scale(.96)}}
  #ymt-player .pm-toast i{width:30px;height:30px;border-radius:9px;background:rgba(255,255,255,.16);display:grid;place-items:center;font-style:normal;flex:none;font-size:16px}
  #ymt-player .pm-toast div{min-width:0;flex:1;line-height:1.25}
  #ymt-player .pm-toast b{display:block;font-size:12.5px}
  #ymt-player .pm-toast span{display:block;font-size:12px;opacity:.78;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  #ymt-player .pm-toast small{font-size:10.5px;opacity:.5;align-self:flex-start}
  #ymt-btn2{position:fixed;right:14px;top:calc(50% + 56px);z-index:2147483646;width:46px;height:46px;border-radius:50%;cursor:pointer;font-size:18px;color:#fff;padding:0;
    background:rgba(22,12,15,.72);border:1px solid rgba(255,255,255,.22);-webkit-backdrop-filter:blur(16px);backdrop-filter:blur(16px);box-shadow:0 8px 24px rgba(0,0,0,.45);transition:transform .15s}
  #ymt-btn2:hover{transform:scale(1.1)}
  #ymt-btn2{display:none!important}

  @media (max-width:1250px){#ymt-player .pm-pill .pm-it{display:none}}
  @media (max-width:1000px){#ymt-player .pm-pill{display:none}
    #ymt-player .pm-main{grid-template-columns:1fr;gap:10px;overflow:auto}
    #ymt-player .pm-tiles{display:none}
    #ymt-player .pm-hero{display:none}
    #ymt-player .pm-lvp{min-height:55vh}
  }
  @media (max-height:700px){#ymt-player .pm-tiles{display:none}}
  `;

  // ---------- виджеты ----------
  const WG = {
    battery: { label: 'БАТАРЕЯ', c: '#34c759', ok: () => !!T.bat,
      html: '<div class="big"><b data-x="p">100</b><small>%</small></div><div class="bat"><i data-x="f"></i><u data-x="z">⚡</u></div><div class="sub" data-x="s"></div>',
      upd(e) { const b = T.bat, p = Math.round(b.level * 100); q(e, 'p').textContent = p; q(e, 'f').style.width = p + '%'; q(e, 'z').style.display = b.charging ? '' : 'none'; q(e, 's').textContent = b.charging ? 'Питание от сети' : 'Работает от батареи'; } },
    progress: { label: 'ТРЕК', c: '#ff453a', ok: () => !!(T.audio && isFinite(T.audio.duration)),
      html: '<div class="ring"><svg viewBox="0 0 100 100"><circle class="trk" cx="50" cy="50" r="40"/><circle class="val" data-x="r" cx="50" cy="50" r="40" stroke-dasharray="251.3" stroke-dashoffset="251.3"/></svg><b data-x="p">0%</b></div><div class="sub" data-x="s" style="text-align:center"></div>',
      upd(e) { const a = T.audio, p = a.currentTime / (a.duration || 1); q(e, 'r').style.strokeDashoffset = 251.3 * (1 - clamp(p, 0, 1)); q(e, 'p').textContent = Math.round(p * 100) + '%'; q(e, 's').textContent = 'осталось ' + fmt(a.duration - a.currentTime); } },
    viz: { label: 'СИГНАЛ', c: '#ff9f0a', ok: () => true,
      html: '<svg class="vizsvg" viewBox="0 0 200 60" preserveAspectRatio="none"><path data-x="w" d="M0 30 L200 30"/></svg><div class="big" style="font-size:clamp(26px,2.6vw,40px)"><b data-x="p">100</b><small> % онлайн</small></div>',
      upd(e) { q(e, 'p').textContent = navigator.onLine ? '100' : '0'; },
      fr(e, dt) { const pl = isPlaying(); T.amp = (T.amp == null ? 3 : T.amp) + ((pl ? 22 : 3) - (T.amp == null ? 3 : T.amp)) * Math.min(1, dt * 4); T.ph += dt * (pl ? 5 : .6); let d = ''; for (let x = 0; x <= 200; x += 4) { const env = Math.sin(Math.PI * x / 200), y = 30 + T.amp * env * (Math.sin(x * .07 + T.ph) * .62 + Math.sin(x * .15 - T.ph * 1.7) * .38); d += (x ? 'L' : 'M') + x + ' ' + y.toFixed(1); } q(e, 'w').setAttribute('d', d); } },
    volume: { label: 'ГРОМКОСТЬ', c: '#0a84ff', ok: () => !!T.audio,
      html: '<div class="big"><b data-x="p">100</b><small>%</small></div><div class="barline"><i data-x="b"></i></div><div class="sub">уровень плеера</div>',
      upd(e) { const v = Math.round(clamp(T.audio.volume, 0, 1) * 100); q(e, 'p').textContent = v; q(e, 'b').style.width = v + '%'; } },
    clock: { label: 'ВРЕМЯ', c: '#bf5af2', ok: () => true,
      html: '<div class="big"><b data-x="t">9:41</b></div><div class="sub" data-x="d" style="font-size:12px"></div>',
      upd(e) { const d = new Date(); q(e, 't').textContent = d.getHours() + ':' + pad(d.getMinutes()); q(e, 'd').textContent = d.toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' }); } },
    device: { label: 'СИСТЕМА', c: '#30d158', ok: () => true,
      html: '<div class="big"><b data-x="c">12</b><small> ядер</small></div><div class="bars"><u></u><u></u><u></u><u></u><u></u><u></u><u></u><u></u><u></u><u></u></div><div class="sub" data-x="m"></div>',
      upd(e) { q(e, 'c').textContent = navigator.hardwareConcurrency || '?'; q(e, 'm').textContent = navigator.deviceMemory ? 'ОЗУ ≥ ' + navigator.deviceMemory + ' ГБ' : 'Яндекс Музыка'; } },
    lyric: { label: 'ТЕКСТ', c: '#ffd60a', ok: () => !!T.lyr,
      html: '<div class="big"><b data-x="i">0</b><small data-x="n"> / 0</small></div><div class="barline"><i data-x="b"></i></div><div class="sub" data-x="s"></div>',
      upd(e) { const L = T.lyr, n = L.lines.length, i = Math.max(0, T.act + 1); q(e, 'i').textContent = i; q(e, 'n').textContent = ' / ' + n; q(e, 'b').style.width = (100 * i / n) + '%'; q(e, 's').textContent = 'источник: ' + L.src; } },
  };
  function setTiles(first) {
    const names = Object.keys(WG).filter(k => WG[k].ok());
    const n = names.length || 1, pick = [names[(2 * R.pair) % n], names[(2 * R.pair + 1) % n]];
    const build = () => {
      [R.t1, R.t2].forEach((t, i) => {
        const w = WG[pick[i]]; if (!w) return;
        t.innerHTML = '<div class="th"><i style="background:' + w.c + '"></i>' + w.label + '</div><div class="tb">' + w.html + '</div>';
        t._w = w; t._tb = t.querySelector('.tb'); t.classList.remove('out'); if (w.upd) try { w.upd(t._tb); } catch (e) {}
      });
    };
    if (first) build(); else { R.t1.classList.add('out'); R.t2.classList.add('out'); setTimeout(build, 360); }
  }

  // ---------- построение ----------
  function build() {
    const root = el('div'); root.id = 'ymt-player';
    root.innerHTML = `
      <div class="pm-bg"><div class="pm-cbg" data-r="cbg"></div><div class="pm-blob b1"></div><div class="pm-blob b2"></div></div>
      <div class="pm-grain"></div><div class="pm-vig"></div>
      <div class="pm-bar" data-r="bar">
        <div class="pm-brand" data-a="view" title="Плеер / приложение (F8)"><svg viewBox="0 0 512 512" width="40" height="40"><use href="#nlogo"/></svg></div>
        <nav class="pm-cats" data-r="cats"></nav>
        <div class="pm-sp"></div>
        <div class="pm-pill" data-r="pill" title="Сейчас играет">
          <i class="pm-ic" data-r="icover" data-a="player"></i>
          <span class="pm-it"><b data-r="itext"></b><span data-r="iartist"></span></span>
          <span class="pm-pc"><button data-a="prev" title="Предыдущий">${SVG.prev}</button><button data-a="toggle" data-r="pp2" title="Пауза / играть">${SVG.pause}</button><button data-a="next" title="Следующий">${SVG.next}</button></span>
          <i class="pm-pbar" data-r="pbar"></i>
        </div>
        <div class="pm-tools"><span class="pm-win" data-r="win"><button data-a="wmin" title="Свернуть">${SVG.min}</button><button data-a="wmax" title="Развернуть / уменьшить">${SVG.max}</button><button data-a="wclose" class="cl" title="Закрыть">${SVG.cls}</button></span></div>
      </div>
      <div class="pm-main">
        <div class="pm-left">
          <div class="pm-hero" data-r="hero"><div class="pm-msg" data-r="msg"><em>ЗАМЕТКА</em><b data-r="msgt"></b><span data-r="msgs"></span></div></div>
          <div class="pm-mini pm-glass">
            <div class="pm-mt">
              <div class="pm-tt"><b data-r="title"></b><span data-r="artist"></span></div>
              <div class="pm-wave"><u></u><u></u><u></u><u></u><u></u><u></u><u></u><u></u><u></u><u></u><u></u><u></u></div>
              <div class="pm-ctl"><button data-a="dislike" data-r="bdis" class="fb" title="Не нравится">${SVG.dis}</button><button data-a="prev" title="Предыдущий">${SVG.prev}</button><button class="pp" data-a="toggle" data-r="pp" title="Пауза / играть">${SVG.pause}</button><button data-a="next" title="Следующий">${SVG.next}</button><button data-a="like" data-r="blike" class="fb" title="Нравится">${SVG.heart}</button></div>
            </div>
            <div class="pm-prog" data-r="prog"><i data-r="pfill"></i></div>
            <div class="pm-times"><span data-r="tcur">0:00</span><span data-r="trem">−0:00</span></div>
            <div class="pm-vol"><button data-a="mute" data-r="vico" title="Звук">🔊</button><input type="range" data-r="vol" min="0" max="100" step="1" value="100" title="Громкость"><b data-r="vnum">100</b></div>
          </div>
          <div class="pm-tiles"><div class="pm-tile pm-glass" data-r="t1"></div><div class="pm-tile pm-glass" data-r="t2"></div></div>
        </div>
        <div class="pm-right">
          <div class="pm-chips"><span class="pm-live" data-r="live"><i></i>LIVE</span><span>ТЕКСТ ПЕСНИ</span><em data-r="lsrc"></em></div>
          <div class="pm-lvp" data-r="lvp" data-s="wait"><div class="pm-lyr" data-r="lyr"></div>
            <div class="pm-nolyr"><b data-r="nt"></b><span data-r="na"></span><em data-r="ns"></em></div></div>
        </div>
      </div>
      <div class="pm-toasts" data-r="toasts"></div>
`;
    root.querySelectorAll('[data-r]').forEach(e => { R[e.dataset.r] = e; });
    root.addEventListener('dblclick', e => { if (e.target.closest('.pm-sp')) winCmd('max'); });
    root.addEventListener('input', e => {
      if (e.target !== R.vol) return; const a = pickAudio(); const v = +R.vol.value / 100;
      if (a) { try { a.muted = false; a.volume = v; } catch (x) {} }
      R.vol.style.setProperty('--p', R.vol.value + '%'); R.vnum.textContent = R.vol.value; R.volT = Date.now();
    });
    root.addEventListener('click', e => {
      const b = e.target.closest('[data-a]'); if (b) { const k = b.dataset.a; if (act[k]) act[k](); else if (ui[k]) ui[k](); setTimeout(tick, 120); return; }
      const ct = e.target.closest('[data-cat]'); if (ct) { goCat(ct.dataset.cat); return; }
      const p = e.target.closest('[data-r=prog]'); if (p && T.audio && isFinite(T.audio.duration)) { const r = p.getBoundingClientRect(); act.seek(clamp((e.clientX - r.left) / r.width, 0, 1) * T.audio.duration); }
    });
    R.root = root; return root;
  }

  function buildLyrics() {
    const box = R.lyr; if (!box) return;
    box.replaceChildren(); R.lines = []; R.lastFill = -1;
    const L = T.lyr; if (!L) return;
    L.lines.forEach(ln => {
      const d = el('div', 'pm-line'); d.dataset.d = '3';
      if (!ln.text) { d.classList.add('gap'); d.textContent = '♪ ♪ ♪'; d._ws = []; }
      else {
        const tot = ln.text.replace(/\s+/g, '').length || 1; let c = 0; ln.cum = [];
        ln.text.split(/\s+/).forEach(w => { const s = el('span', 'pm-w'); s.textContent = w; d.append(s, document.createTextNode(' ')); ln.cum.push([c / tot, (c += w.length) / tot]); });
        d._ws = [...d.querySelectorAll('.pm-w')];
      }
      d.onclick = () => act.seek(ln.t - S('pm_offset') / 1000);
      box.append(d); R.lines.push(d);
    });
    T.act = -2; R.lvp.dataset.s = 'ok'; R.lsrc.textContent = 'источник: ' + L.src;
  }
  function place() {
    const i = Math.max(0, T.act), ln = R.lines[i]; if (!ln) return;
    R.lyr.style.transform = 'translateY(' + Math.round(R.lvp.clientHeight * .38 - (ln.offsetTop + ln.offsetHeight / 2)) + 'px)';
  }
  function setActive(idx) {
    R.lines.forEach((d, i) => { const k = clamp(i - idx, -3, 3); if (d.dataset.d != k) d.dataset.d = k; });
    const ln = R.lines[idx]; if (ln) ln._ws.forEach(w => w.style.setProperty('--f', 0));
    place();
  }
  function findActive(lines, t) { let lo = 0, hi = lines.length - 1, a = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (lines[m].t <= t) { a = m; lo = m + 1; } else hi = m - 1; } return a; }

  // ---------- кадр (60 fps) ----------
  const LEAD = .38;   // подсветка чуть раньше: компенсирует задержку анимации и таймкодов
  function frame(ts) {
    if (!R.open) { R.raf = 0; return; }
    R.raf = requestAnimationFrame(frame);
    if (R.view !== 'player') return;
    const dt = Math.min(.1, (ts - (R.last || ts)) / 1000); R.last = ts;
    const a = T.audio, ok = a && isFinite(a.duration) && a.duration > 0, t = ok ? a.currentTime : 0;
    if (ok) {
      const p = clamp(t / a.duration, 0, 1); R.pfill.style.width = (p * 100) + '%';
      const c = fmt(t), r = '−' + fmt(a.duration - t); if (R.tcur.textContent !== c) R.tcur.textContent = c; if (R.trem.textContent !== r) R.trem.textContent = r;
    }
    const L = T.lyr;
    if (L) {
      const tt = t + LEAD + S('pm_offset') / 1000, idx = findActive(L.lines, tt);
      if (idx !== T.act) { T.act = idx; setActive(idx); }
      const ln = L.lines[idx];
      if (ln && ln.cum) {
        const p = clamp((tt - ln.t) / (ln.span || 1), 0, 1), d = R.lines[idx];
        const key = Math.round(p * 200); if (key !== R.lastFill) { R.lastFill = key; d._ws.forEach((w, j) => { const [s, e2] = ln.cum[j]; w.style.setProperty('--f', clamp((p - s) / ((e2 - s) || 1), 0, 1).toFixed(2)); }); }
      }
    }
    [R.t1, R.t2].forEach(t2 => { if (t2._w && t2._w.fr && !t2.classList.contains('out')) try { t2._w.fr(t2._tb, dt); } catch (e) {} });
  }

  // ---------- 4 раза в секунду ----------
  function applyStyle() {
    const st = A().state, dyn = S('pm_dyn') && T.dyn;
    const key = [st.accent, dyn && T.dyn.join(), S('pm_grain'), S('pm_blur'), S('pm_size'), S('pm_cover'), S('pm_glass'), S('pm_radius'), S('pm_bgmode'), st.bgImage, S('pm_dyn'), S('pm_winbtn'), S('pm_bt'), st.font, st.fontCustom].join('|');
    if (key === R.styleKey) return; R.styleKey = key;
    const rgb = dyn ? T.dyn : hex2rgb(st.accent || '#ff3b4a');
    const base = rgb.map(v => Math.round(v * .085));
    const r = R.root.style;
    r.setProperty('--a', rgb.join(',')); r.setProperty('--base', base.join(','));
    r.setProperty('--on', (0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]) / 255 > .6 ? '#000' : '#fff');
    r.setProperty('--bt', S('pm_bt') + 'px'); document.documentElement.style.setProperty('--ymt-bt', S('pm_bt') + 'px');
    r.setProperty('--g', (S('pm_glass') / 100).toFixed(2)); r.setProperty('--r', S('pm_radius') + 'px');
    r.setProperty('--pm-blur', S('pm_blur') + 'px'); r.setProperty('--pm-grain', (S('pm_grain') / 100).toFixed(2)); r.setProperty('--pm-size', (S('pm_size') / 100).toFixed(2));
    const fam = st.fontCustom || (st.font === '__custom' ? 'YMTCustom' : st.font);
    r.setProperty('--pm-font', fam ? '"' + fam + '",system-ui,sans-serif' : 'Inter,Manrope,"SF Pro Display","Segoe UI",system-ui,sans-serif');
    R.root.classList.toggle('sq', S('pm_cover') === 'square'); R.root.classList.toggle('winbtn', !!S('pm_winbtn'));
    ['aurora', 'flat', 'cover', 'photo'].forEach(m => R.root.classList.toggle('bgm-' + m, S('pm_bgmode') === m));
    R.root.querySelector('.pm-tiles').style.display = S('pm_widgets') ? '' : 'none';
    if (dyn) {   // приложение тоже красится в цвет обложки
      const hx = '#' + rgb.map(v => v.toString(16).padStart(2, '0')).join('');
      if (st.accent !== hx) { if (!R.acc0) R.acc0 = st.accent; st.accent = hx; R.dynHex = hx; try { A().applyAll('accent'); } catch (e) {} }
    } else if (R.acc0) {   // «по обложке» выключили: вернуть прежний акцент (если его не сменили вручную)
      if (st.accent === R.dynHex) { st.accent = R.acc0; try { A().applyAll('accent'); } catch (e) {} }
      R.acc0 = null; R.dynHex = null;
    }
    updCbg();
    setTimeout(place, 50);
  }
  function updCbg() {
    const st = A().state;
    const v = S('pm_bgmode') === 'photo' && st.bgImage ? 'url("' + st.bgImage + '")' : (T.cover ? 'url("' + T.cover + '")' : '');
    if (R.cbg && R.cbg._v !== v) { R.cbg._v = v; R.cbg.style.backgroundImage = v; }
  }
  function toastMsg(icon, title, text) {
    if (!R.open || !S('pm_toasts') || !R.toasts) return;
    const n = el('div', 'pm-toast', '<i>' + icon + '</i><div><b></b><span></span></div><small>сейчас</small>');
    n.querySelector('b').textContent = title; n.querySelector('span').textContent = text;
    R.toasts.prepend(n); while (R.toasts.children.length > 3) R.toasts.lastChild.remove();
    setTimeout(() => { n.classList.add('out'); setTimeout(() => n.remove(), 420); }, 4200);
  }
  function onTrack(m) {
    T.title = m.title; T.artist = m.artist; T.album = m.album; T.cover = m.cover; T.key = m.title + '|' + m.artist; T.since = Date.now();
    T.lyr = null; T.lyrSrc = ''; T.lyrFail = ''; T.lyrTry = 0; T.lyrNext = 0; T.act = -2; T.dyn = null;
    if (R.lyr) { R.lyr.replaceChildren(); R.lines = []; R.lvp.dataset.s = 'wait'; R.lsrc.textContent = ''; }
    if (m.cover) sampleColor(m.cover).then(c => { if (c && m.cover === T.cover) T.dyn = c; });
    toastMsg('🎵', 'Сейчас играет', m.title + (m.artist ? ' — ' + m.artist : ''));
  }
  let lastPlaying = null;
  function tick() {
    if (!R.open) return;
    const m = readMeta(); pickAudio();
    if (m && (m.title + '|' + m.artist) !== T.key) onTrack(m);
    else if (m && m.cover !== T.cover) { T.cover = m.cover; sampleColor(m.cover).then(c => { if (c) T.dyn = c; }); }
    if (document.hidden) return;   // окно свёрнуто: интерфейс не перерисовываем
    if (!R._ab) { R._ab = 1; [R.artist, R.iartist].forEach(e => { if (!e) return; e.classList.add('pm-link'); e.title = 'Открыть профиль исполнителя'; e.onclick = () => { if (window.__ymApp && window.__ymApp.openArtist()) setView('app'); }; }); }
    applyStyle();
    const pl = isPlaying(); R.root.classList.toggle('paused', !pl);
    R.pp.innerHTML = R.pp2.innerHTML = pl ? SVG.pause : SVG.play; R.live.lastChild.textContent = (window.__ymCur && window.__ymCur.cat) || (pl ? 'LIVE' : 'ПАУЗА');
    if (lastPlaying !== null && lastPlaying !== pl) toastMsg(pl ? '▶️' : '⏸', 'Плеер', pl ? 'Воспроизведение' : 'Пауза');
    lastPlaying = pl;
    const title = T.title || (document.title || '').split(/[—•|\-]/)[0].trim() || 'Ничего не играет';
    R.title.textContent = title; R.artist.textContent = T.artist || T.album || '';
    if (R.itext.textContent !== title) R.itext.textContent = title;
    const art = T.artist || T.album || ''; if (R.iartist.textContent !== art) R.iartist.textContent = art;
    if (T.audio && isFinite(T.audio.duration) && T.audio.duration > 0) R.pbar.style.width = (100 * clamp(T.audio.currentTime / T.audio.duration, 0, 1)) + '%';
    const bg = T.cover ? 'url("' + T.cover + '")' : '';
    if (R.hero._bg !== bg) { R.hero._bg = bg; R.hero.style.backgroundImage = bg; R.icover.style.backgroundImage = bg; }
    updCbg();
    renderCats();
    resolveLyrics();
    const L = R.lvp.dataset.s;
    if (!T.lyr) {
      const st = T.lyrFail ? 'none' : 'wait'; if (L !== st) R.lvp.dataset.s = st;
      R.nt.textContent = title; R.na.textContent = T.artist; R.ns.textContent = T.lyrFail ? 'Текст песни не найден' : 'Ищу текст песни…';
    }
    [R.t1, R.t2].forEach(t => { if (t._w && t._w.upd && !t.classList.contains('out')) { try { t._w.upd(t._tb); } catch (e) {} } });
    if ((R.lk = (R.lk || 0) + 1) % 4 === 0) {
      const ok = e => e && e.isConnected;
      if (!(R.lk % 16) || !ok(R.eLike) || !ok(R.eDis)) { R.eLike = findLike('like'); R.eDis = findLike('dislike'); }   // поиск по DOM — раз в 4 с, а не каждую секунду
      if (window.__ymApp) { R.blike.classList.toggle('on', window.__ymApp.liked()); R.bdis.classList.remove('on'); } else { R.blike.classList.toggle('on', likeState(R.eLike)); R.bdis.classList.toggle('on', likeState(R.eDis)); }
    }
    if (T.audio && Date.now() - (R.volT || 0) > 600) {
      const v = T.audio.muted ? 0 : Math.round(clamp(T.audio.volume, 0, 1) * 100);
      if (+R.vol.value !== v) R.vol.value = v;
      R.vol.style.setProperty('--p', v + '%'); R.vnum.textContent = v;
      R.vico.textContent = v === 0 ? '🔇' : v < 40 ? '🔈' : '🔊';
    }
    // заметка на обложке
    const msg = (S('pm_msg') || '').trim();
    if (msg && R.msgt.textContent !== msg) { R.msgt.textContent = msg; R.msgs.textContent = 'Заметка · ' + (T.title || ''); }
    R.msg.classList.toggle('on', !!msg && (Math.floor(Date.now() / 6000) % 2 === 1));
  }

  // ---------- категории сверху ----------
  const vis = e => !!(e.offsetWidth || e.offsetHeight || e.getClientRects().length);
  const IC = {
    home: '<path d="M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z"/>',
    radio: '<circle cx="12" cy="12" r="2"/><path d="M7.8 7.8a6 6 0 0 0 0 8.4M16.2 7.8a6 6 0 0 1 0 8.4M4.9 4.9a10 10 0 0 0 0 14.2M19.1 4.9a10 10 0 0 1 0 14.2"/>',
    podcast: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
    compass: '<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>',
    library: '<path d="M5 4v16M10 4v16M15 5l4 15"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
    list: '<path d="M4 7h11M4 12h11M4 17h6"/><path d="M19 8v8"/><circle cx="17" cy="16" r="2"/>',
    friends: '<circle cx="9" cy="9" r="3"/><path d="M3.5 19a5.5 5.5 0 0 1 11 0"/><circle cx="17" cy="10" r="2.3"/><path d="M16 14.2a4.5 4.5 0 0 1 5 4.3"/>',
    phones: '<path d="M4 15v-3a8 8 0 0 1 16 0v3"/><rect x="3" y="14" width="4" height="6" rx="1.5"/><rect x="17" y="14" width="4" height="6" rx="1.5"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.9.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.9V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    dot: '<circle cx="12" cy="12" r="3"/>',
  };
  const ico = n => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + (IC[n] || IC.dot) + '</svg>';
  const ICONS = [[/главн|home|main/i, 'home'], [/волн|wave/i, 'radio'], [/настрой|settings/i, 'gear'], [/радио|radio|rotor/i, 'radio'], [/подкаст|podcast|книг|book/i, 'podcast'], [/каталог|обзор|browse|catalog|чарт|chart|новинк/i, 'compass'],
    [/коллекц|библиот|library|collection|мо[яеи] музык|избранн|любим|лайк/i, 'library'], [/поиск|search/i, 'search'], [/плейлист|playlist|подборк/i, 'list'], [/друз|friend|соц/i, 'friends']];
  const iconFor = t => { for (const [re, i] of ICONS) if (re.test(t)) return ico(i); return ico('dot'); };
  const CATS0 = [
    { k: 'home', l: 'Главная', i: ico('home'), re: /^(главная|home|main)$/i, hrefs: [/^\/?(home)?\/?$/i], ids: /^(NAVBAR|MAIN|HOME)/i },
    { k: 'radio', l: 'Радио', i: ico('radio'), re: /^(радио|radio)$|радио|\bradio\b|rotor/i, hrefs: [/\/(radio|rotor)/i] },
    { k: 'cat', l: 'Каталог', i: ico('compass'), re: /^(каталог|обзор|catalog|browse)$|каталог|catalog|обзор|browse/i, hrefs: [/\/(non-music|catalog|browse|chart|genres)/i] },
    { k: 'coll', l: 'Коллекция', i: ico('library'), re: /коллекц|библиот|library|collection|мо[яеи] музык|избранн|любим/i },
    { k: 'search', l: 'Поиск', i: ico('search'), re: /поиск|search/i, search: true },
  ];
  const CAT_PLAYER = { k: 'player', l: 'Плеер', i: ico('phones') };
    const navCands = () => [...document.querySelectorAll('a[href],button,[role="link"],[role="tab"],[role="button"],[role="menuitem"]')].filter(e => !e.closest('#ymt-player,#ymt-panel') && vis(e));
  const txtOf = e => [e.textContent, e.getAttribute('aria-label'), e.title, e.getAttribute('href'), e.getAttribute('data-test-id')].join(' ');
  function discover() {
    const out = [], seen = new Set();
    document.querySelectorAll('nav a[href],aside a[href],[class*="avbar"] a[href],[class*="idebar"] a[href],[class*="NavigationMenu"] a[href],[class*="MainMenu"] a[href]').forEach(e => {
      if (out.length >= 8 || e.closest('#ymt-player,#ymt-panel') || !vis(e)) return;
      const t = (e.getAttribute('aria-label') || e.textContent || '').replace(/\s+/g, ' ').trim();
      if (t.length < 2 || t.length > 22 || seen.has(t.toLowerCase())) return;
      seen.add(t.toLowerCase()); out.push({ k: 'a:' + t, l: t, i: iconFor(t + ' ' + (e.getAttribute('href') || '')), el: e, href: e.getAttribute('href') });
    });
    return out;
  }
  function customCats() {
    return String(S('pm_cats') || '').split(/\r?\n/).map(x => x.trim()).filter(Boolean).slice(0, 12).map(line => {
      const [l, tg] = line.split('|').map(x => x.trim()); const t = tg || l;
      return { k: 'c:' + line, l, i: iconFor(l + ' ' + t), target: t };
    });
  }
  let catSig = '', catTick = 0, catList = [];
  function markNav() {
    const on = !!S('pm_hidenav') && R.open, all = new Set();
    if (on) document.querySelectorAll('nav a[href],aside a[href],[class*="avbar"] a[href],[class*="idebar"] a[href],[class*="NavigationMenu"] a[href],[class*="MainMenu"] a[href]').forEach(a => {
      const c = a.closest('nav,aside,[class*="avbar"],[class*="idebar"],[class*="NavigationMenu"],[class*="MainMenu"]');
      if (!c || c.closest('#ymt-player,#ymt-panel') || c.classList.contains('ymt-sb')) return;
      const r = c.getBoundingClientRect();
      if (r.left < 24 && r.width > 20 && r.width < innerWidth * .3 && r.height > innerHeight * .5) all.add(c);
    });
    all.forEach(c => c.classList.add('ymt-sb'));
    if (!on) document.querySelectorAll('.ymt-sb').forEach(c => c.classList.remove('ymt-sb'));
  }
  function moveInd() {
    const on = R.cats.querySelector('.pm-cat.on'), ind = R.cats.querySelector('.pm-ind'); if (!ind) return;
    if (!on) { ind.style.opacity = 0; return; }
    ind.style.left = on.offsetLeft + 'px'; ind.style.width = on.offsetWidth + 'px'; ind.style.opacity = 1;
  }
  function renderCats() {
    if (!R.cats) return;
    if (!(catTick++ % 8) || !catList.length) {
      let base = S('pm_catAuto') ? discover() : []; if (base.length < 3) base = CATS0.slice();
      catList = [CAT_PLAYER].concat(base, customCats()); markNav();
    }
    const sig = catList.map(c => c.k + ':' + c.l).join('|') + '#' + R.cat + '#' + R.view;
    if (sig === catSig) return; catSig = sig;
    const ind = el('i', 'pm-ind');
    R.cats.replaceChildren(ind, ...catList.map(c => { const b = el('button', 'pm-cat' + (R.cat === c.k ? ' on' : ''), c.i); b.dataset.cat = c.k; b.append(el('span', '', '')); b.lastChild.textContent = c.l; return b; }));
    requestAnimationFrame(moveInd); setTimeout(moveInd, 120);
  }
  const hrefOf = e => { const h = e.getAttribute('href') || ''; return h.replace(/^https?:\/\/[^/]+/i, '').replace(/[?#].*$/, ''); };
  const ownTxt = e => (e.getAttribute('aria-label') || e.title || e.textContent || '').replace(/\s+/g, ' ').trim();
  function findTarget(c) {
    if (c.el && c.el.isConnected && vis(c.el)) return c.el;
    const cands = navCands();
    if (c.href) { const e = cands.find(x => x.getAttribute('href') === c.href); if (e) return e; }
    let re = c.re;
    if (!re && c.target) {
      if (/^\//.test(c.target) || /^https?:/i.test(c.target)) { const path = c.target.replace(/^https?:\/\/[^/]+/i, ''); return cands.find(x => hrefOf(x) === path) || null; }
      re = new RegExp(c.target.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    }
    if (!re) re = new RegExp(String(c.l).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    const others = catList.concat(CATS0).filter(o => o.k !== c.k && o.re && !o.search);
    const bad = e => { const t = ownTxt(e); return t.length < 30 && others.some(o => o.re.test(t) && !re.test(t)); };
    // 1) по адресу ссылки (самый надёжный)
    if (c.hrefs) { const e = cands.find(x => x.tagName === 'A' && c.hrefs.some(h => h.test(hrefOf(x)))); if (e) return e; }
    // 2) по точному тексту/aria-label, 3) по тексту короткого элемента, 4) по data-test-id
    const pool = cands.filter(x => !bad(x));
    return pool.find(x => { const t = ownTxt(x); return t.length < 30 && re.test(t); })
      || pool.find(x => re.test(txtOf(x)) && (x.textContent || '').length < 40) || null;
  }
  function goCat(k) {
    if (k === 'player') { setView('player'); return; }
    const c = catList.find(x => x.k === k); if (!c) return;
    setView('app'); R.cat = k; catSig = ''; renderCats();
    let n = 0;
    const clickIt = e => {
      const tgt = e.closest('a[href],button,[role="link"],[role="tab"],[role="button"],[role="menuitem"]') || e;
      try { tgt.scrollIntoView({ block: 'nearest' }); } catch (x) {}
      try { tgt.focus && tgt.focus({ preventScroll: true }); } catch (x) {}
      ['pointerdown', 'mousedown', 'pointerup', 'mouseup'].forEach(t => { try { tgt.dispatchEvent(new MouseEvent(t, { bubbles: true, cancelable: true, view: window })); } catch (x) {} });
      try { tgt.click(); } catch (x) {}
    };
    const attempt = () => {
      if (R.cat !== k) return;   // пользователь уже выбрал другое
      const e = findTarget(c);
      if (e) { clickIt(e); if (c.search) setTimeout(() => { const i = document.querySelector('input[type="search"],input[placeholder*="оиск"],input[placeholder*="earch"]'); if (i && !i.closest('#ymt-player,#ymt-panel')) i.focus(); }, 250); return; }
      if (c.search) { const i = document.querySelector('input[type="search"],input[placeholder*="оиск"],input[placeholder*="earch"],input[name*="earch"]'); if (i && !i.closest('#ymt-player,#ymt-panel')) { i.focus(); return; } }
      if (++n < 6) { setTimeout(attempt, 150); return; }
      const path = c.target && /^\//.test(c.target) ? c.target : (c.hrefs && c.pathGuess) || '';
      if (path) { try { history.pushState({}, '', path); window.dispatchEvent(new PopStateEvent('popstate')); return; } catch (x) {} }
      A().toast('Не нашёл «' + c.l + '» в приложении. Поправь список: Оформление → Интерфейс → Категории');
    };
    setTimeout(attempt, 60);
  }
  function winCmd(c) {
    try { if (typeof window.ymtCmd === 'function') { window.ymtCmd(c); return; } } catch (e) {}
    if (c === 'close') { try { window.close(); return; } catch (e) {} }
    if (c === 'max') { try { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen(); return; } catch (e) {} }
    A().toast('Эта кнопка работает, когда приложение запущено через ярлык с темами (INSTALL.bat)');
  }
  const ui = {
    view() { setView(R.view === 'player' ? 'app' : 'player'); },
    player() { setView('player'); },
    settings() { const p = A().panel; p.classList.toggle('open'); },
    close() { hide(); },
    wmin() { winCmd('min'); }, wmax() { winCmd('max'); }, wclose() { winCmd('close'); },
    mute() { if (T.audio) { try { T.audio.muted = !T.audio.muted; } catch (e) {} } },
  };

  // ---------- открыть / закрыть ----------
  let timers = [];
  function setView(v) {
    R.view = v; R.root.classList.toggle('v-player', v === 'player'); R.root.classList.toggle('v-app', v === 'app');
    document.documentElement.classList.toggle('ymt-shift', v === 'app' && !!S('pm_shift'));
    if (A().state.pm_view !== v) { A().state.pm_view = v; A().save(); }
    R.cat = v === 'player' ? 'player' : (R.cat === 'player' ? '' : R.cat);
    catSig = ''; renderCats(); R.last = 0;
    if (v === 'player') setTimeout(place, 60);
  }
  function show(view) {
    if (!R.root) document.body.append(build());
    Object.keys(PMD).forEach(k => { if (A().state[k] === undefined) A().state[k] = PMD[k]; });
    R.open = true; R.styleKey = ''; R.root.classList.add('open');
    document.documentElement.classList.add('ymt-barOn');
    try { document.body.append(R.root, R.btn2); } catch (e) {}
    setView(view || S('pm_view') || 'player');
    tick(); setTiles(true); R.last = 0;
    if (!R.raf) R.raf = requestAnimationFrame(frame);
    timers.forEach(clearInterval); timers = [];
    timers.push(setInterval(tick, 250));
    timers.push(setInterval(() => { if (R.view !== 'player' || !S('pm_widgets') || !S('pm_rotate')) return; R.pair++; setTiles(false); }, 8000));
    if (T.lyr) buildLyrics();
  }
  // ---------- Discord Rich Presence (через inject.ps1) ----------
  const DC = { sig: '', start: 0, last: 0 };
  function discordSync() {
    try {
      if (typeof window.ymtRpc !== 'function') return;
      const id = String(S('pm_dcid') || '').trim(), a = T.audio, pl = isPlaying();
      const idOk = id === '' || /^\d{15,22}$/.test(id);
      const on = !!S('pm_discord') && idOk && !!T.title && pl;
      const pos = a && isFinite(a.currentTime) ? a.currentTime : 0, dur = a && isFinite(a.duration) ? a.duration : 0;
      const start = Date.now() / 1000 - pos;
      const sig = on ? id + '|' + T.title + '|' + T.artist + '|' + T.cover : 'off|' + id + '|' + (S('pm_discord') ? 1 : 0);
      if (sig === DC.sig && Date.now() - DC.last < 30000 && (!on || !dur || Math.abs(start - DC.start) < 3)) return;
      if (Date.now() - DC.last < 1500) return;   // лимит Discord: не чаще раза в пару секунд
      DC.sig = sig; DC.start = start; DC.last = Date.now();
      const m = on ? { id, t: T.title, a: T.artist || '', c: /^https:/.test(T.cover || '') ? T.cover : '', al: T.album || '', p: Math.round(pos), d: Math.round(dur) } : { id, off: 1 };
      window.ymtRpc(JSON.stringify(m));
    } catch (e) {}
  }
  setInterval(discordSync, 1500);
  function hide() {
    R.open = false; if (R.root) R.root.classList.remove('open');
    document.documentElement.classList.remove('ymt-barOn', 'ymt-shift'); markNav();
    timers.forEach(clearInterval); timers = [];
  }
  const toggle = () => { if (!R.open) show(); else ui.view(); };

  // ---------- вкладка настроек ----------
  function statusText() {
    const a = T.audio, hs = Object.keys(T.H);
    return [
      'Трек: ' + (T.title ? T.title + ' — ' + T.artist : 'не определён (Media Session пуст)'),
      'Аудио: ' + (a ? 'найдено, ' + fmt(a.duration) + (a.paused ? ', пауза' : ', играет') : 'не найдено (нет полосы прогресса)'),
      'Управление: ' + (hs.length ? hs.join(', ') : 'через кнопки приложения'),
      'Текст: ' + (T.lyr ? T.lyr.lines.length + ' строк, ' + T.lyr.src : (T.lyrFail ? 'нет (' + T.lyrFail + ')' : 'ищу…')),
      'Discord: ' + (typeof window.ymtRpc !== 'function' ? 'нет связи с лаунчером (запусти через ярлык с темами)' : (!S('pm_discord') ? 'выключено' : (/^(\d{15,22})?$/.test(String(S('pm_dcid') || '').trim()) ? (DC.last ? 'отправлено ' + Math.round((Date.now() - DC.last) / 1000) + ' с назад' : 'ждёт трек') : 'неверный Application ID (нужно 17–20 цифр или пусто)'))),
      'Батарея: ' + (T.bat ? 'доступна' : 'нет'),
    ].join('\n');
  }
  function buildTab(api) {
    const sec = api.addTab('Интерфейс', 1);
    const pre = api.mk('div', { className: 'rule', style: 'white-space:pre-wrap;font:11px/1.5 monospace' });
    const R2 = d => api.mkRow(d), H = t => api.mk('h4', { textContent: t });
    const cats = api.mk('textarea', { placeholder: 'Название | что искать в приложении\nнапример:\nПодкасты | подкаст\nЧарт | /chart', style: 'height:84px' }); cats.dataset.k = 'pm_cats';
    const msg = api.mk('input', { type: 'text', placeholder: 'своя карточка на обложке (пусто = выключено)' }); msg.dataset.k = 'pm_msg';
    const dcid = api.mk('input', { type: 'text', placeholder: 'Application ID (необязательно)' }); dcid.dataset.k = 'pm_dcid';
    sec.append(
      api.mk('div', { className: 'note', textContent: 'Новая оболочка: сверху категории и мини-плеер, по ♪ открывается большой плеер с текстом песни. F8 — переключить плеер/приложение.' }),
      api.mk('div', { className: 'chips' },
        api.mk('button', { className: 'b pri', textContent: '▶ Большой плеер', onclick: () => { api.panel.classList.remove('open'); show('player'); } }),
        api.mk('button', { className: 'b', textContent: '🧭 Приложение', onclick: () => { show('app'); } }),
        ),
      R2({ t: 'check', k: 'pm_winbtn', l: 'Свои кнопки окна (свернуть / развернуть / закрыть)' }),
      R2({ t: 'check', k: 'pm_side', l: 'Стеклянная боковая панель вместо верхних категорий' }),
      R2({ t: 'check', k: 'pm_hidenav', l: 'Скрыть боковое меню приложения' }),
      R2({ t: 'range', k: 'pm_bt', l: 'Отступ панели сверху, px (если кнопки не нажимаются)', min: 0, max: 70 }),
      R2({ t: 'check', k: 'pm_shift', l: 'Сдвигать приложение под верхнюю панель' }),
      H('Категории сверху'),
      R2({ t: 'check', k: 'pm_catAuto', l: 'Брать из меню приложения' }),
      api.mk('div', { className: 'note', textContent: 'Свои кнопки (каждая с новой строки): «Название | слово из названия или адрес /путь».' }), cats,
      H('Вид'),
      R2({ t: 'check', k: 'pm_dyn', l: 'Цвета по обложке трека' }),
      R2({ t: 'select', k: 'pm_bgmode', l: 'Фон плеера', o: [['aurora', 'Свечение'], ['photo', 'Фото стиля'], ['cover', 'Размытая обложка'], ['flat', 'Спокойный']] }),
      R2({ t: 'range', k: 'pm_glass', l: 'Стекло, %', min: 30, max: 170 }),
      R2({ t: 'range', k: 'pm_radius', l: 'Скругление, px', min: 0, max: 40 }),
      R2({ t: 'select', k: 'pm_cover', l: 'Обложка', o: [['wide', 'Широкая'], ['square', 'Квадрат']] }),
      R2({ t: 'range', k: 'pm_grain', l: 'Зерно', min: 0, max: 45 }),
      H('Плеер'),
      R2({ t: 'check', k: 'pm_widgets', l: 'Виджеты' }), R2({ t: 'check', k: 'pm_rotate', l: 'Менять виджеты (8 с)' }),
      R2({ t: 'check', k: 'pm_toasts', l: 'Уведомления' }), R2({ t: 'check', k: 'pm_lrclib', l: 'Искать текст в LRCLIB' }),
      R2({ t: 'range', k: 'pm_blur', l: 'Размытие строк, px', min: 0, max: 12 }),
      R2({ t: 'range', k: 'pm_size', l: 'Размер текста, %', min: 60, max: 140 }),
      R2({ t: 'range', k: 'pm_offset', l: 'Сдвиг текста, мс', min: -2000, max: 2000, step: 50 }),
      H('Discord: что слушаю в статусе'),
      api.mk('div', { className: 'note', textContent: 'Работает сразу, свой Application ID вводить не обязательно (поле можно оставить пустым). Если хочешь своё название в статусе: discord.com/developers/applications → New Application, скопируй Application ID сюда. В Discord должно быть включено «Показывать текущую активность». Работает, когда приложение запущено через ярлык с темами.' }),
      R2({ t: 'check', k: 'pm_discord', l: 'Показывать трек в Discord' }), dcid,
      H('Карточка-заметка поверх обложки'), msg,
      H('Состояние'), pre);
    setInterval(() => { if (api.panel.classList.contains('open')) { pickAudio(); pre.textContent = statusText(); } }, 1000);
    api.syncInputs();
  }

  // ---------- доп. возможности: меню «⋯», таймер сна, скорость, стеклянная боковая панель ----------
  const X = { mode: 0, until: 0, pop: null, side: null, sig: '', vol0: null, speed: 1 };
  const EXCSS = `
  #ymt-player .pm-pop{position:absolute;right:calc(2.6vw);top:calc(64px + var(--bt,30px));width:290px;z-index:30;padding:16px;border-radius:20px;
    background:rgba(18,18,22,calc(.58*var(--g)));backdrop-filter:blur(26px) saturate(1.5);-webkit-backdrop-filter:blur(26px) saturate(1.5);border:1px solid rgba(255,255,255,.14);
    box-shadow:0 24px 60px rgba(0,0,0,.5);color:#fff;font-size:12px;opacity:0;transform:translateY(-8px) scale(.97);pointer-events:none;transition:opacity .2s,transform .2s}
  #ymt-player .pm-pop.on{opacity:1;transform:none;pointer-events:auto}
  #ymt-player .pm-pop h5{margin:12px 0 7px;font-size:10.5px;letter-spacing:.12em;text-transform:uppercase;opacity:.55;font-weight:700}
  #ymt-player .pm-pop h5:first-child{margin-top:0}
  #ymt-player .pm-pop .row{display:flex;flex-wrap:wrap;gap:6px}
  #ymt-player .pm-pop .row button{all:unset;cursor:pointer;padding:6px 11px;border-radius:10px;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.1);transition:background .15s}
  #ymt-player .pm-pop .row button:hover{background:rgba(255,255,255,.18)}
  #ymt-player .pm-pop .row button.on{background:#fff;color:#111;font-weight:700}
  #ymt-player .pm-pop input[type=range]{width:100%;accent-color:rgb(var(--a))}
  #ymt-player .pm-pop .sw{display:flex;justify-content:space-between;align-items:center;margin-top:12px}
  #ymt-player .pm-pop .st{margin-top:8px;opacity:.7}
  #ymt-player .pm-side{position:absolute;left:14px;top:50%;transform:translateY(-50%);z-index:20;width:54px;max-height:78vh;padding:10px 7px;border-radius:30px;overflow:hidden;
    background:rgba(255,255,255,calc(.07*var(--g)));backdrop-filter:blur(24px) saturate(1.6);-webkit-backdrop-filter:blur(24px) saturate(1.6);border:1px solid rgba(255,255,255,.14);
    box-shadow:0 20px 50px rgba(0,0,0,.45),inset 0 1px 0 rgba(255,255,255,.12);display:none;flex-direction:column;gap:4px;transition:width .32s cubic-bezier(.2,.8,.2,1),border-radius .32s}
  #ymt-player.side .pm-side{display:flex;pointer-events:auto}
  body.pm-sideon main#app{padding-left:84px!important;box-sizing:border-box}
  #ymt-player.side .pm-side:hover{width:196px;border-radius:26px}
  #ymt-player.side .pm-cats{display:none}
  #ymt-player.side .pm-main{left:calc(2.6vw + 70px)}
  #ymt-player .pm-side button{all:unset;cursor:pointer;display:flex;align-items:center;gap:12px;height:40px;padding:0 11px;border-radius:20px;white-space:nowrap;color:rgba(255,255,255,.78);transition:background .18s,color .18s}
  #ymt-player .pm-side button svg{width:20px;height:20px;flex:none}
  #ymt-player .pm-side button span{opacity:0;transition:opacity .2s;font-size:13px;font-weight:600}
  #ymt-player .pm-side:hover button span{opacity:1}
  #ymt-player .pm-side button:hover{background:rgba(255,255,255,.12);color:#fff}
  #ymt-player .pm-side button.on{background:#fff;color:#111;box-shadow:0 6px 18px rgba(0,0,0,.35)}
  `;
  const fmtLeft = ms => { const s = Math.max(0, Math.round(ms / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  function setSleep(m) {   // m: 0 выкл, минуты, или 'end'
    X.mode = m; X.until = typeof m === 'number' && m > 0 ? Date.now() + m * 60000 : 0;
    if (!m && X.vol0 != null) { const a = pickAudio(); if (a) try { a.volume = X.vol0; } catch (e) {} X.vol0 = null; }
    drawPop();
  }
  function setSpeed(v) { X.speed = v; const a = pickAudio(); if (a) { try { a.preservesPitch = true; a.playbackRate = v; } catch (e) {} } drawPop(); }
  function sleepTick() {
    const a = pickAudio(); if (!a) return;
    if (a.playbackRate !== X.speed && !a.paused) { try { a.playbackRate = X.speed; } catch (e) {} }
    let left = null;
    if (X.mode === 'end') left = isFinite(a.duration) ? (a.duration - a.currentTime) * 1000 : null;
    else if (X.until) left = X.until - Date.now();
    if (left == null) return;
    if (left < 8000 && X.vol0 == null && !a.paused) X.vol0 = a.volume;      // плавное затухание
    if (X.vol0 != null) { try { a.volume = Math.max(0, X.vol0 * Math.min(1, left / 8000)); } catch (e) {} }
    if (left <= (X.mode === 'end' ? 350 : 0)) {
      if (!a.paused) { try { a.pause(); } catch (e) {} }
      if (X.vol0 != null) { try { a.volume = X.vol0; } catch (e) {} X.vol0 = null; }
      X.mode = 0; X.until = 0; toastMsg('🌙', 'Таймер сна', 'Музыка остановлена'); drawPop();
    }
  }
  function drawPop() {
    const p = X.pop; if (!p) return;
    const b = (t, on, k) => `<button class="${on ? 'on' : ''}" data-x="${k}">${t}</button>`;
    const left = X.mode === 'end' ? 'до конца трека' : X.until ? 'осталось ' + fmtLeft(X.until - Date.now()) : 'выключен';
    p.innerHTML = `<h5>Таймер сна</h5><div class="row">${b('Выкл', !X.mode, 'sl:0')}${[15, 30, 45, 60].map(m => b(m + ' мин', X.mode === m, 'sl:' + m)).join('')}${b('До конца трека', X.mode === 'end', 'sl:end')}</div><div class="st">Сейчас: ${left}</div>
      <h5>Скорость</h5><div class="row">${[.75, 1, 1.25, 1.5, 2].map(v => b(v + '×', X.speed === v, 'sp:' + v)).join('')}</div>
      <h5>Размер текста песни: <span data-r2="sz">${S('pm_size')}</span>%</h5><input type="range" min="60" max="140" step="5" value="${S('pm_size')}" data-x="size">
      <div class="sw"><span>Боковая стеклянная панель</span><div class="row">${b(S('pm_side') ? 'Вкл' : 'Выкл', !!S('pm_side'), 'side')}</div></div>`;
  }
  function mountExtras() {
    if (!R.root || X.mounted === R.root) return; X.mounted = R.root;
    document.head.append(Object.assign(el('style'), { id: 'ymt-player-extras', textContent: EXCSS }));
    const tools = R.root.querySelector('.pm-tools'); if (tools) {
    }
    X.pop = el('div', 'pm-pop'); X.side = el('div', 'pm-side'); R.root.append(X.pop, X.side); drawPop();
    R.root.addEventListener('click', e => {
      const t = e.target.closest('[data-x]'); if (!t) { if (X.pop.classList.contains('on') && !e.target.closest('.pm-pop')) X.pop.classList.remove('on'); return; }
      e.stopPropagation(); const [k, v] = t.dataset.x.split(':');
      if (k === 'menu') { drawPop(); X.pop.classList.toggle('on'); }
      else if (k === 'sl') setSleep(v === 'end' ? 'end' : +v);
      else if (k === 'sp') setSpeed(+v);
      else if (k === 'side') { A().state.pm_side = !S('pm_side'); A().save(); applySide(); drawPop(); }
    }, true);
    X.pop.addEventListener('input', e => {
      if (e.target.dataset.x !== 'size') return; A().state.pm_size = +e.target.value; R.styleKey = ''; applyStyle();
      const s = X.pop.querySelector('[data-r2=sz]'); if (s) s.textContent = e.target.value;
    });
    X.pop.addEventListener('change', () => { try { A().save(); } catch (e) {} });
    applySide();
    window.__ymX = {
      speed: () => X.speed, setSpeed: v => setSpeed(+v),
      side: () => !!S('pm_side'), setSide: on => { A().state.pm_side = !!on; A().save(); applySide(); },
      size: () => S('pm_size'), setSize: v => { A().state.pm_size = +v; R.styleKey = ''; applyStyle(); try { A().save(); } catch (e) {} },
      state: k => S(k), set: (k, v) => { A().state[k] = v; try { A().save(); } catch (e) {} R.styleKey = ''; },
    };
  }
  function applySide() { if (R.root) R.root.classList.toggle('side', !!S('pm_side')); document.body.classList.toggle('pm-sideon', !!S('pm_side')); X.sig = ''; renderSide(); }
  function renderSide() {
    if (!X.side || !S('pm_side') || typeof catList === 'undefined') return;
    const sig = catList.map(c => c.k + ':' + c.l).join('|') + '#' + R.cat + '#' + R.view; if (sig === X.sig) return; X.sig = sig;
    X.side.replaceChildren(...catList.map(c => { const b = el('button', R.cat === c.k ? 'on' : '', c.i); b.dataset.cat = c.k; b.title = c.l; const s = el('span'); s.textContent = c.l; b.append(s); return b; }));
  }
  setInterval(() => { try { mountExtras(); if (R.root) R.root.classList.toggle('side', !!S('pm_side')); renderSide(); sleepTick(); if (X.pop && X.pop.classList.contains('on') && X.mode) drawPop(); } catch (e) {} }, 500);

  // ---------- запуск ----------
  function init() {
    const api = A(); Object.assign(api.DEFAULT, PMD);
    Object.keys(PMD).forEach(k => { if (api.state[k] === undefined) api.state[k] = PMD[k]; });
    R.btn2 = el('button'); R.btn2.id = 'ymt-btn2'; R.btn2.textContent = '✨'; R.btn2.title = 'Новый интерфейс (F8)'; R.btn2.onclick = () => show();
    document.head.append(Object.assign(el('style'), { id: 'ymt-player-style', textContent: CSS }));
    document.body.append(R.btn2);
    try { if (navigator.getBattery) navigator.getBattery().then(b => { T.bat = b; }).catch(() => {}); } catch (e) {}
    try { buildTab(api); } catch (e) { note('tab: ' + e.message); }
    document.addEventListener('keydown', e => {
      const tag = (e.target && e.target.tagName) || '';
      if (e.key === 'F8') { e.preventDefault(); toggle(); return; }
      if (!R.open || R.view !== 'player' || /INPUT|TEXTAREA|SELECT/.test(tag) || (e.target.closest && e.target.closest('#ymt-panel'))) return;
      if (e.key === 'Escape' && !api.panel.classList.contains('open')) setView('app');
      else if (e.key === ' ') { e.preventDefault(); act.toggle(); }
      else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); const a = pickAudio(); if (a) { try { a.muted = false; a.volume = clamp(a.volume + (e.key === 'ArrowUp' ? .05 : -.05), 0, 1); R.volT = 0; } catch (x) {} } }
      else if (e.key === 'm' || e.key === 'M' || e.key === 'ь' || e.key === 'Ь') ui.mute();
      else if (e.key === 'l' || e.key === 'L' || e.key === 'д' || e.key === 'Д') act.like();
      else if (e.key === 'ArrowRight') act.next();
      else if (e.key === 'ArrowLeft') act.prev();
    }, true);
    setInterval(() => { if (!R.btn2.isConnected) document.body.append(R.btn2); if (R.root && !R.root.isConnected) document.body.append(R.root); }, 2000);
    window.__ymtPlayer = { show, hide, toggle, setView, goCat, T, act, statusText, R };
    if (true) {
      show('player');
    }
  }
  const go = () => { try { init(); } catch (e) { try { console.error('player-mode', e); } catch (e2) {} } };
  if (A() && A().ready) go(); else window.addEventListener('ymt-ready', go, { once: true });
})();
