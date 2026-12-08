(function () {
  'use strict';
  var $ = function (s) { return document.querySelector(s); };
  var au = $('#au'), cur = { list: '', i: -1 };
  var fmt = function (s) { s = Math.round(s || 0); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  var toast = function (m) { try { window.__ymt && window.__ymt.toast(m); } catch (e) {} };

  function api(path, opt) {
    return fetch(path, opt).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) throw new Error(j.error || ('HTTP ' + r.status)); return j; });
    });
  }

  // ---------- вкладки ----------
  var names = ['home', 'artist', 'radio', 'catalog', 'coll', 'search', 'import', 'files', 'settings'];
  var loaded = {};
  function note(box, msg, retry) {
    box.replaceChildren(); var n = document.createElement('div'); n.className = 'note'; n.textContent = msg;
    if (retry) { var u = document.createElement('u'); u.textContent = ' Повторить'; u.onclick = retry; n.append(u); }
    box.append(n);
  }
  function route() {
    var h = (location.hash || '#home').slice(1), am = /^artist\/(.+)$/.exec(h);
    if (am) { names.forEach(function (n) { $('#v-' + n).classList.toggle('on', n === 'artist'); }); loadArtist(decodeURIComponent(am[1])); return; }
    if (names.indexOf(h) < 0 || h === 'artist') h = 'home';
    names.forEach(function (n) { $('#v-' + n).classList.toggle('on', n === h); });
    if (h === 'settings') { try { mountLook(); } catch (e) {} refreshLogin(); refreshLog(); syncSettings(); }
    if (h === 'search') { loadBrowse(); setTimeout(function () { $('#q').focus(); }, 50); }
    if (h === 'search') setTimeout(function () { $('#q').focus(); }, 50);
    if (h === 'home') setTimeout(wheelUpdate, 30);
    if (h === 'import') impSaved();
    if (!loaded[h] && LOAD[h]) { loaded[h] = true; LOAD[h](); }
  }
  window.addEventListener('hashchange', route);

  // ---------- списки и карточки ----------
  var lists = { hl: [], hr: [], hc: [], home: [], radio: [], catalog: [], coll: [], coll2: [], search: [], imp: [], files: [], new: [], genres: [], moods: [], activity: [], epoch: [], cat: [], albums: [], artists: [], recent: [] };
  function render(name) {
    var box = $('#l-' + name), arr = lists[name]; if (!box) return; box.replaceChildren();
    if (!arr.length) { note(box, name === 'files' ? 'Пока пусто.' : 'Здесь пока ничего нет.'); return; }
    var lim = arr._shown || 150;
    arr.forEach(function (t, i) {
      if (i >= lim || i < (arr._from || 0)) return;
      var r = document.createElement('div'); r.className = 'row' + (cur.list === name && cur.i === i ? ' on' : '');
      if (arr._rank) { var rk = document.createElement('span'); rk.className = 'rk'; rk.textContent = i + 1; r.append(rk); }
      var im = t.cover ? document.createElement('img') : document.createElement('div');
      if (t.cover) { im.src = t.cover.replace('600x600', '100x100'); im.loading = 'lazy'; } else im.className = 'ph';
      var tx = document.createElement('div'); tx.className = 't'; var b = document.createElement('b'), s = document.createElement('span');
      b.textContent = t.title; tx.append(b, s);
      if (t.artists && t.artists.length) {
        t.artists.forEach(function (a, k) {
          if (k) s.append(', '); var l = document.createElement('a'); l.className = 'al'; l.textContent = a.name; l.href = '#artist/' + encodeURIComponent(a.id);
          l.onclick = function (e) { e.stopPropagation(); }; s.append(l);
        });
      } else s.textContent = t.artist || t.album || '';
      var d = document.createElement('div'); d.className = 'd'; d.textContent = t.duration ? fmt(t.duration) : '';
      if (t.id && !t.src) { var hb = document.createElement('button'); hb.type = 'button'; hb.className = 'hb' + (isLiked(t) ? ' on' : ''); hb.textContent = '♥'; hb.title = 'Нравится';
        hb.onclick = function (e) { e.stopPropagation(); toggleLike(t, hb); }; r.append(im, tx, hb, d); } else r.append(im, tx, d);
      r.onclick = function () { play(name, i); }; box.append(r);
    });
    if (arr.length > lim) { var mb = document.createElement('button'); mb.type = 'button'; mb.className = 'btn g'; mb.style.cssText = 'margin:12px auto;display:block'; mb.textContent = 'Показать ещё (' + (arr.length - lim) + ')'; mb.onclick = function () { arr._shown = lim + 300; render(name); }; box.append(mb); }
  }
  var ICON = {
    play: '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z"/></svg>',
    radio: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="2"/><path d="M7.8 7.8a6 6 0 0 0 0 8.4M16.2 7.8a6 6 0 0 1 0 8.4M5 5a10 10 0 0 0 0 14M19 5a10 10 0 0 1 0 14"/></svg>',
    heart: '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M12 21s-7.5-4.6-9.6-9.2C.9 8.4 2.9 5 6.2 5c2 0 3.2 1 3.8 2 .6-1 1.8-2 3.8-2 3.3 0 5.3 3.4 3.8 6.8C19.5 16.4 12 21 12 21z"/></svg>',
    shuffle: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/></svg>',
  };
  var hue = function (str) { var h = 0; str = String(str); for (var i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) % 360; return h; };
  var EMO = [[/рок|rock|метал|metal|панк/i, '🎸'], [/поп|pop/i, '🎤'], [/хип|рэп|rap|hip|трэп|trap/i, '🎧'], [/джаз|jazz|блюз|blues/i, '🎷'], [/классик|орк/i, '🎻'],
    [/электрон|техно|house|хаус|dance|танц|клуб/i, '🪩'], [/спокой|релакс|расслаб|чилл|chill|lo-?fi|ambient|сон|ночь|ночн/i, '🌙'], [/грус|печал/i, '🌧️'], [/весел|радост|позитив|счасть/i, '😄'],
    [/тренир|спорт|бег|фитнес|энерг|бодр/i, '🏃'], [/работ|учёб|учеб|фокус|концентр/i, '💻'], [/дорог|путеш|авто/i, '🚗'], [/любов|романт/i, '💘'], [/вечеринк|party/i, '🎉'], [/кино|саундтрек|игр/i, '🎬'],
    [/русск|отечеств/i, '🪆'], [/кантри|фолк|народ/i, '🪕'], [/регги/i, '🌴'], [/металл/i, '🤘'], [/детск/i, '🧸'], [/лет|солн/i, '☀️'], [/зим|нов/i, '❄️'], [/19[5-9]\d|20[0-2]\d|-е|эпох/i, '📼'], [/волн/i, '🌊'], [/любим|нравит/i, '❤️']];
  var emo = function (n) { for (var i = 0; i < EMO.length; i++) if (EMO[i][0].test(n)) return EMO[i][1]; return ['🎵', '🎶', '✨', '💿', '🔥'][hue(n) % 5]; };
  var BR = ['42% 58% 55% 45% / 50% 42% 58% 50%', '58% 42% 46% 54% / 46% 56% 44% 54%', '50% 50% 38% 62% / 58% 44% 56% 42%', '46% 54% 60% 40% / 40% 60% 42% 58%'];
  function blob(name, img, glyph) {
    var b = document.createElement('div'), h = hue(name), k = h % 4; b.className = 'blob';
    b.style.cssText = '--h:' + h + ';--br:' + BR[k] + ';--br2:' + BR[(k + 2) % 4];
    if (img) { var i = document.createElement('img'); i.src = img; i.loading = 'lazy'; b.append(i); i.onerror = function () { i.remove(); var e = document.createElement('span'); e.textContent = glyph || emo(name); b.append(e); }; } else { var e = document.createElement('span'); e.textContent = glyph || emo(name); b.append(e); }
    return b;
  }
  // ---------- лайки ----------
  // ---------- нижняя панель плеера ----------
  var PLAYI = '<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor"><path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z"/></svg>',
    PAUSEI = '<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>';
  function dockUpdate() {
    var t = lists[cur.list] && lists[cur.list][cur.i], d = $('#dock'); if (!t) { d.hidden = true; document.body.classList.remove('has-dock'); return; }
    d.hidden = false; document.body.classList.add('has-dock');
    $('#dk-title').textContent = t.title;
    var a = $('#dk-art'); a.replaceChildren();
    if (t.artists && t.artists.length) t.artists.forEach(function (x, k) { if (k) a.append(', '); var l = document.createElement('a'); l.className = 'al'; l.textContent = x.name; l.href = '#artist/' + encodeURIComponent(x.id); a.append(l); });
    else a.textContent = t.artist || '';
    var im = $('#dk-img'); im.style.backgroundImage = t.cover ? 'url("' + t.cover + '")' : '';
    $('#dk-like').classList.toggle('on', isLiked(t)); $('#dk-like').hidden = !!t.src;
    dockTime();
  }
  function dockTime() {
    var d = au.duration, c = au.currentTime || 0;
    $('#dk-cur').textContent = fmt(c); $('#dk-dur').textContent = isFinite(d) ? fmt(d) : '0:00';
    $('#dk-fill').style.width = (isFinite(d) && d > 0 ? Math.min(100, c / d * 100) : 0) + '%';
    $('#dk-pp').innerHTML = au.paused ? PLAYI : PAUSEI;
  }
  ['timeupdate', 'play', 'pause', 'loadedmetadata', 'durationchange'].forEach(function (e) { au.addEventListener(e, dockTime); });
  $('#dk-pp').onclick = function () { au.paused ? resume() : au.pause(); };
  $('#dk-prev').onclick = function () { step(-1); };
  $('#dk-next').onclick = function () { step(1); };
  $('#dk-like').onclick = function () { if (window.__ymApp.like()) setTimeout(dockUpdate, 50); };
  $('#dk-full').onclick = function () { if (window.__ymtPlayer) window.__ymtPlayer.setView('player'); };
  $('#dk-img').onclick = $('#dk-full').onclick;
  $('#dk-bar').onclick = function (e) { var r = this.getBoundingClientRect(); if (isFinite(au.duration)) au.currentTime = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * au.duration; };
  $('#dk-vol').oninput = function () { au.volume = this.value / 100; };
  au.addEventListener('volumechange', function () { $('#dk-vol').value = Math.round(au.volume * 100); });
  var likedSet = {};
  var isLiked = function (t) { return !!(t && likedSet[t.id]); };
  function toggleLike(t, btn) {
    if (!t || !t.id || t.src) return; var on = !likedSet[t.id];
    if (on) likedSet[t.id] = 1; else delete likedSet[t.id];
    if (btn) btn.classList.toggle('on', on);
    api('/api/like?id=' + encodeURIComponent(t.id) + '&on=' + (on ? 1 : 0), { method: 'POST' }).then(function () { toast(on ? 'Добавлено в «Мне нравится»' : 'Убрано из «Мне нравится»'); loaded.coll = false; })
      .catch(function (e) { if (on) delete likedSet[t.id]; else likedSet[t.id] = 1; if (btn) btn.classList.toggle('on', !on); toast('Не удалось: ' + e.message); });
  }
  function loadLiked() { api('/api/likes').then(function (j) { likedSet = {}; (j || []).forEach(function (t) { likedSet[t.id] = 1; }); }).catch(function () {}); }
  var curTrack = function () { return lists[cur.list] && lists[cur.list][cur.i]; };
  function openArtist(id) { if (!id) return false; location.hash = '#artist/' + encodeURIComponent(id); return true; }
  var artistTok = 0;
  function loadArtist(id) {
    var tok = ++artistTok, box = $('#artist-body'); note(box, 'Загружаю профиль…');
    api('/api/artistinfo?id=' + encodeURIComponent(id)).then(function (p) {
      if (tok !== artistTok) return;
      box.replaceChildren();
      var hero = document.createElement('div'); hero.className = 'ahero';
      if (p.cover) hero.style.setProperty('--bg', 'url("' + p.cover + '")');
      var av = document.createElement('div'); av.className = 'av'; if (p.cover) { var im = document.createElement('img'); im.src = p.cover; av.append(im); } else av.append(blob(p.name, '', '🎤'));
      var info = document.createElement('div'); info.className = 'ai';
      var sm = document.createElement('small'); sm.textContent = 'ИСПОЛНИТЕЛЬ'; var h1 = document.createElement('h1'); h1.textContent = p.name;
      var meta = document.createElement('p'); meta.textContent = [p.likes ? p.likes.toLocaleString('ru-RU') + ' слушателей нравится' : '', (p.genres || []).slice(0, 3).join(' · ')].filter(Boolean).join('  ·  ');
      var bt = document.createElement('div'); bt.className = 'cbtns';
      var pb = document.createElement('button'); pb.type = 'button'; pb.className = 'btn'; pb.innerHTML = ICON.play + 'Слушать';
      var rb = document.createElement('button'); rb.type = 'button'; rb.className = 'btn g'; rb.innerHTML = ICON.radio + 'Радио артиста';
      var fb = document.createElement('button'); fb.type = 'button'; var fo = !!p.liked; var fbs = function () { fb.className = 'btn g' + (fo ? ' on' : ''); fb.innerHTML = ICON.heart + (fo ? 'Вы подписаны' : 'Подписаться'); }; fbs();
      fb.onclick = function () { fo = !fo; fbs(); api('/api/likeartist?id=' + encodeURIComponent(id) + '&on=' + (fo ? 1 : 0), { method: 'POST' }).then(function () { tabLoaded.artists = false; wheelDirty = true; }).catch(function (e) { fo = !fo; fbs(); toast(e.message); }); };
      bt.append(pb, rb, fb); info.append(sm, h1, meta, bt); hero.append(av, info); box.append(hero);
      lists.artist = p.tracks || []; labels.artist = p.name; delete stOf.artist;
      pb.onclick = function () { if (lists.artist.length) play('artist', 0); else toast('У исполнителя нет доступных треков'); };
      rb.onclick = function () { startCat({ k: 'st', title: 'Радио: ' + p.name, id: 'artist:' + id }); };
      var sec = function (t, extra) { var h = document.createElement('h3'); h.className = 'sec'; h.textContent = t; if (extra) h.append(extra); box.append(h); return h; };
      var hd = sec('Популярное'); hd.id = 'ah-title';
      var lw = document.createElement('div'); lw.className = 'list'; lw.id = 'l-artist'; box.append(lw); render('artist');
      if (!lists.artist.length) note(lw, 'Треков пока нет.');
      if (p.albums && p.albums.length) {
        sec('Альбомы'); var ga = document.createElement('div'); ga.className = 'grid shelf'; ga.id = 'g-aalb'; box.append(ga);
        cards('aalb', albCards(p.albums), function (it) {
          api('/api/album?id=' + encodeURIComponent(it.id)).then(function (j) { lists.artist = j || []; labels.artist = it.title; delete lists.artist._from; $('#ah-title').textContent = 'Альбом · ' + it.title; render('artist'); $('#ah-title').scrollIntoView({ behavior: 'smooth', block: 'start' }); }).catch(function (e) { toast(e.message); });
        });
      }
      if (p.similar && p.similar.length) {
        sec('Похожие исполнители'); var gs = document.createElement('div'); gs.className = 'grid shelf round'; gs.id = 'g-asim'; box.append(gs);
        cards('asim', p.similar.map(function (a) { return { title: a.name, cover: a.cover, id: a.id }; }), function (it) { openArtist(it.id); });
      }
      var app = $('#app'); if (app) app.scrollTop = 0;
    }).catch(function (e) { if (tok === artistTok) note(box, e.message, function () { loadArtist(id); }); });
  }
  $('#artist-back').onclick = function () { if (history.length > 1) history.back(); else location.hash = '#home'; };
  var wheelDirty = false;
  window.__ymApp = {
    openArtist: function () { var t = curTrack(); return !!(t && t.artists && t.artists[0] && openArtist(t.artists[0].id)); },
    liked: function () { return isLiked(curTrack()); },
    like: function () { var t = curTrack(); if (!t || t.src) { toast('Лайк доступен для треков Яндекса'); return false; } toggleLike(t, null); render(cur.list); return true; },
    dislike: function () {
      var t = curTrack(); if (!t || t.src) return false;
      api('/api/dislike?id=' + encodeURIComponent(t.id), { method: 'POST' }).then(function () { toast('Больше не будем предлагать'); }).catch(function (e) { toast(e.message); });
      step(1); return true;
    },
  };
  function cards(name, items, open) {
    var g = $('#g-' + name); g.replaceChildren();
    if (!items.length) { note(g, 'Пока ничего нет.'); return; }
    var tile = g.classList.contains('chips'), disc = g.classList.contains('discs');
    items.forEach(function (it) {
      var c = document.createElement('div');
      if (tile) {
        c.className = 'tile2'; c.style.setProperty('--h', hue(it.title)); var i = document.createElement('i'); var b = document.createElement('b'); b.textContent = it.title; c.append(b);
      } else if (disc) {
        c.className = 'disc'; c.style.setProperty('--h', hue(it.title)); c.dataset.id = it.id || '';
        var vn = document.createElement('div'); vn.className = 'vn'; var lb = document.createElement('div'); lb.className = 'lb'; lb.textContent = emo(it.title); vn.append(lb);
        var b2 = document.createElement('b'); b2.textContent = it.title; c.append(vn, b2);
      } else {
        c.className = 'card2'; var im = document.createElement('div'); im.className = 'im';
        if (it.cover) { var i2 = document.createElement('img'); i2.src = it.cover; i2.loading = 'lazy'; im.append(i2); }
        var b3 = document.createElement('b'); b3.textContent = it.title; var sp = document.createElement('span'); sp.textContent = it.sub || '';
        c.append(im, b3, sp);
      }
      c.onclick = function () { open(it); }; g.append(c);
    });
  }
  function pane(name, title, promise, listName) {   // открыть список внутри раздела
    var ln = listName || name, g = $('#m-' + name) || $('#g-' + name); labels[ln] = title;
    g.hidden = true; $('#d-' + name).hidden = false; $('#dt-' + name).textContent = title;
    note($('#l-' + ln), 'Загружаю…');
    return promise.then(function (j) { lists[ln] = j || []; render(ln); })
      .catch(function (e) { note($('#l-' + ln), e.message, function () { pane(name, title, promise, listName); }); });
  }
  document.querySelectorAll('[data-back]').forEach(function (b) {
    b.onclick = function () { var n = b.dataset.back; $('#d-' + n).hidden = true; ($('#m-' + n) || $('#g-' + n)).hidden = false; };
  });
  var plCards = function (j) { return (j || []).map(function (p) { return { title: p.title, sub: p.count ? p.count + ' треков' : '', cover: p.cover, p: p }; }); };
  var openPl = function (name, listName) { return function (it) { delete stOf[listName || name]; pane(name, it.title, api('/api/playlist?uid=' + encodeURIComponent(it.p.uid) + '&kind=' + encodeURIComponent(it.p.kind)), listName); }; };

  var stOf = {}, radioBusy = false;
  function goTab(h, ct) {
    location.hash = h;
    setTimeout(function () { var b = document.querySelector('#v-' + h.slice(1) + ' [data-ct="' + ct + '"]'); if (b) b.click(); }, 80);
  }
  // ---------- главная: «крутилка» категорий ----------
  var labels = {}, curCat = '', catTok = 0, wrows = [], wItems = [], catsP = null;
  var LBL = { hl: 'Мне нравится', coll: 'Мне нравится', coll2: 'Плейлист', catalog: 'Чарт', hc: 'Чарт', search: 'Поиск', files: 'Мои файлы', hr: 'Недавние', recent: 'Недавние', home: 'Для тебя', cat: 'Моя волна', radio: 'Радио', 'new': 'Новинки', albums: 'Альбом', artists: 'Исполнитель', genres: 'Жанры', moods: 'Настроение', activity: 'Занятия', epoch: 'Эпохи' };
  function labelOf(name) { return labels[name] || LBL[name] || ''; }
  function getCats() {
    if (catsP) return catsP;
    var ts = ['mood', 'activity', 'genre', 'epoch'];
    catsP = Promise.all(ts.map(function (t) {
      return api('/api/genres?type=' + t).then(function (j) { return (j || []).map(function (g) { return { k: 'st', title: g.name, id: g.id, type: t }; }); }).catch(function () { return []; });
    })).then(function (a) { if (!a.some(function (x) { return x.length; })) catsP = null; return a; });
    return catsP;
  }
  var WAVE = { k: 'wave', title: 'Моя волна', sub: 'Бесконечная подборка под тебя', id: 'user:onyourwave', glyph: '🌊' };
  var SUBS = { mood: 'Настроение', activity: 'Занятие', genre: 'Жанр', epoch: 'Эпоха' };
  function wheelUpdate() {
    var w = $('#wheel'); if (!w || !w.clientHeight || !wrows.length) return;
    var H = w.clientHeight, F = H * .08, mid = w.scrollTop + F, inn = $('#wh-in'); inn.style.padding = Math.max(0, F - 39) + 'px 0 ' + Math.max(0, H - F - 39) + 'px'; w.style.scrollPaddingTop = Math.max(0, F - 39) + 'px';
    wrows.forEach(function (r) {
      var d = Math.min(Math.abs((r.offsetTop + 39 - mid) / (H * .5)), 1.3);

    });
  }
  var wTick = 0;
  function wheelSoon() { if (!wTick) wTick = requestAnimationFrame(function () { wTick = 0; wheelUpdate(); }); }
  function markWheel(it) { wrows.forEach(function (r, i) { r.classList.toggle('on', wItems[i] === it); }); }
  function wheelTo(i, smooth) { var r = wrows[i], w = $('#wheel'); if (!r || !w) return; w.scrollTo({ top: r.offsetTop + 39 - w.clientHeight * .08, behavior: smooth ? 'smooth' : 'auto' }); }
  function renderWheel(items) {
    wItems = items.concat([{ k: 'back', title: 'Назад к привычному', sub: 'К началу списка', glyph: '↺' }]);
    var box = $('#wh-in'); box.replaceChildren(); wrows = [];
    wItems.forEach(function (it, idx) {
      var r = document.createElement('div'); r.className = 'wi' + (it.k === 'back' ? ' back' : '');
      var tx = document.createElement('div'); tx.className = 'tx'; var b = document.createElement('b'); b.textContent = it.title; var sp = document.createElement('span'); sp.textContent = it.sub || ''; tx.append(b, sp);
      var bars = document.createElement('div'); bars.className = 'bars'; bars.innerHTML = '<i></i><i></i><i></i>';
      r.append(blob(it.title, it.img, it.glyph), tx, bars);
      r.onclick = function () { if (it.k === 'back') { wheelTo(0, true); return; } wheelTo(idx, true); startCat(it); };
      box.append(r); wrows.push(r);
    });
    var cu = wItems.filter(function (x) { return x.title === curCat; })[0]; if (cu) markWheel(cu);
    wheelUpdate();
  }
  function buildWheel() {
    var base = [WAVE, { k: 'likes', title: 'Любимое', sub: 'Твои лайки', glyph: '❤️' }];
    renderWheel(base);
    Promise.all([getCats(), api('/api/artists').catch(function () { return []; })]).then(function (r) {
      var cats = r[0], ar = (r[1] || []).slice(0, 5).map(function (a) { return { k: 'artist', title: 'Артист ' + a.name, name: a.name, id: a.id, img: a.cover, sub: 'Твой исполнитель' }; });
      var out = base.concat(ar), mx = Math.max.apply(null, cats.map(function (x) { return x.length; }).concat([0]));
      for (var i = 0; i < mx; i++) cats.forEach(function (c) { if (c[i]) { c[i].sub = SUBS[c[i].type]; out.push(c[i]); } });
      renderWheel(out); wheelTo(0, false);
    });
  }
  function startCat(it) {
    var tok = ++catTok; curCat = it.title; labels.cat = it.title; delete stOf.cat; lists.cat = []; markWheel(it);
    $('#qt').textContent = 'Играет сейчас · ' + it.title; $('#s-q').hidden = false; note($('#l-cat'), 'Подбираю треки…');
    var p;
    if (it.k === 'likes') p = api('/api/likes');
    else if (it.k === 'chart') p = api('/api/chart');
    else if (it.k === 'artist') p = api('/api/artist?id=' + encodeURIComponent(it.id));
    else { stOf.cat = it.id; p = api('/api/radio/tracks?st=' + encodeURIComponent(it.id)); }
    return p.then(function (j) {
      if (tok !== catTok) return true;
      if (!j || !j.length) throw new Error('Яндекс не вернул треки для «' + it.title + '»');
      lists.cat = j; render('cat'); play('cat', 0); return true;
    }).catch(function (e) { if (tok === catTok) { note($('#l-cat'), e.message); toast(e.message); } return false; });
  }
  function greet() { var h = new Date().getHours(); return h < 5 ? 'Доброй ночи' : h < 12 ? 'Доброе утро' : h < 18 ? 'Добрый день' : 'Добрый вечер'; }
  $('#hplay').onclick = function () { startCat(WAVE); };
  function fillHero(covers) {
    var f = $('#hfloat'); f.replaceChildren(); covers = covers.filter(Boolean).slice(0, 5); if (!covers.length) return;
    $('#hbg').style.backgroundImage = 'url("' + covers[0] + '")';
    var spots = [[62, 14, 118, -8], [74, 48, 92, 9], [84, 12, 76, 14], [55, 52, 70, -14], [90, 54, 64, 6]];
    covers.forEach(function (c, i) { var s = spots[i], im = document.createElement('div'); im.className = 'fc'; im.style.cssText = 'left:' + s[0] + '%;top:' + s[1] + '%;width:' + s[2] + 'px;height:' + s[2] + 'px;--rot:' + s[3] + 'deg;animation-delay:' + (-i * 1.3) + 's;background-image:url("' + c + '")'; f.append(im); });
  }
  $('#roulbtn').onclick = function () {
    var pool = wItems.filter(function (x) { return x.k !== 'back' && x.title !== curCat; }); if (!pool.length) { toast('Категории ещё загружаются'); return; }
    var it = pool[Math.floor(Math.random() * pool.length)];
    toast('Выпало: ' + it.title); wheelTo(wItems.indexOf(it), true);
    setTimeout(function () { startCat(it); }, 500);
  };
  document.querySelectorAll('.qk').forEach(function (b) {
    b.onclick = function () {
      var q = b.dataset.q;
      if (q === 'likes') startCat({ k: 'likes', title: 'Любимое' });
      else if (q === 'chart') startCat({ k: 'chart', title: 'Чарт' });
      else if (q === 'new') { tabLoaded['new'] = false; location.hash = '#catalog'; setTimeout(function () { var t = document.querySelector('.tab[data-ct=new]'); if (t) t.click(); }, 50); }
      else location.hash = '#radio';
    };
  });
  var tracksCards = function (arr, listName) { return arr.map(function (t, i) { return { title: t.title, sub: t.artist, cover: t.cover, i: i }; }); };
  var LOAD = {
    home: function () {
      $('#greet').textContent = greet(); buildWheel();
      $('#loginCard').hidden = true; $('#s-foryou').hidden = false;
      api('/api/home').then(function (j) {
        if (!j || !j.length) { $('#s-foryou').hidden = true; return; }
        cards('home', plCards(j), openPl('home'));
      }).catch(function (e) { $('#s-foryou').hidden = true; if (/токен|HTTP 40[13]/.test(e.message)) $('#loginCard').hidden = false; });
      api('/api/newreleases').then(function (j) {
        if (!j || !j.length) return; $('#s-hn').hidden = false;
        fillHero(j.map(function (a) { return a.cover; }));
        cards('hn', albCards(j).slice(0, 20), function (it) { pane('home', it.title, api('/api/album?id=' + encodeURIComponent(it.id)), 'home'); });
      }).catch(function () {});
      var rc = recent().slice(0, 20);
      if (rc.length) { $('#s-hr').hidden = false; cards('hr', tracksCards(rc), function (it) { lists.hr = recent(); play('hr', it.i); }); }
    },
    radio: function () {
      var box = $('#rsec'); note(box, 'Загружаю…');
      getCats().then(function (a) {
        var TYPES = [['Настроение', 0], ['Занятия', 1], ['Жанры', 2], ['Эпохи', 3]], mx = Math.max.apply(null, a.map(function (x) { return x.length; }).concat([0]));
        if (!mx) throw new Error('Яндекс не вернул станции. Проверь вход в «Настройки».');
        var sel = null, qv = '';
        var open = function (it) { stOf.radio = it.id; pane('radio', it.title, api('/api/radio/tracks?st=' + encodeURIComponent(it.id))).then(function () { if (lists.radio.length) play('radio', 0); }); };
        var card = function (it, type) {
          var c = document.createElement('div'); c.className = 'st' + (it.title === curCat ? ' on' : ''); c.style.setProperty('--h', hue(it.title)); c.tabIndex = 0;
          c.innerHTML = '<small></small><b></b><span class="stp"><svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z"/></svg></span><span class="seq"><i></i><i></i><i></i></span>';
          c.children[0].textContent = type; c.children[1].textContent = it.title;
          c.onclick = function () { curCat = it.title; labels.radio = it.title; open(it); }; c.onkeydown = function (e) { if (e.key === 'Enter') c.onclick(); };
          return c;
        };
        var draw = function () {
          box.replaceChildren(); var n = 0;
          TYPES.forEach(function (t) {
            if (sel !== null && sel !== t[1]) return;
            var items = a[t[1]].filter(function (x) { return !qv || x.title.toLowerCase().indexOf(qv) >= 0; }); if (!items.length) return;
            var h = document.createElement('h3'); h.className = 'sec'; h.textContent = t[0]; var g = document.createElement('div'); g.className = 'grid stations';
            items.forEach(function (x) { g.append(card(x, t[0])); n++; }); box.append(h, g);
          });
          if (!n) note(box, 'Станции не найдены.');
        };
        var pl = $('#rpills'); pl.replaceChildren();
        [['Все', null]].concat(TYPES).forEach(function (g) {
          var b = document.createElement('button'); b.type = 'button'; b.className = 'pill' + (g[1] === null ? ' on' : ''); b.textContent = g[0];
          b.onclick = function () { sel = g[1]; pl.querySelectorAll('.pill').forEach(function (p) { p.classList.toggle('on', p === b); }); draw(); }; pl.append(b);
        });
        $('#rq').oninput = function () { qv = this.value.trim().toLowerCase(); draw(); };
        draw();
      }).catch(function (e) { loaded.radio = false; note(box, e.message, function () { loaded.radio = true; LOAD.radio(); }); });
    },
    catalog: function () {
      note($('#l-catalog'), 'Загружаю…');
      api('/api/chart').then(function (j) {
        lists.catalog = j || []; lists.catalog._rank = true; lists.catalog._from = 3; render('catalog');
        var pod = $('#pod'); pod.replaceChildren();
        lists.catalog.slice(0, 3).forEach(function (t, i) {
          var d = document.createElement('div'); d.className = 'pd'; if (t.cover) { var im = document.createElement('img'); im.src = t.cover; d.append(im); }
          var e = document.createElement('em'); e.textContent = i + 1; var pt = document.createElement('div'); pt.className = 'pt'; pt.innerHTML = '<b></b><span></span>';
          pt.firstChild.textContent = t.title; pt.lastChild.textContent = t.artist || ''; d.append(e, pt); d.onclick = function () { play('catalog', i); }; pod.append(d);
        });
      }).catch(function (e) { loaded.catalog = false; $('#pod').replaceChildren(); note($('#l-catalog'), e.message, function () { loaded.catalog = true; LOAD.catalog(); }); });
    },
    coll: function () {
      note($('#l-coll'), 'Загружаю…');
      api('/api/likes').then(function (j) {
        lists.coll = j || []; render('coll');
        var m = $('#mosaic'); m.replaceChildren();
        lists.coll.filter(function (t) { return t.cover; }).slice(0, 4).forEach(function (t) { var im = document.createElement('img'); im.src = t.cover.replace('600x600', '200x200'); m.append(im); });
        var n = lists.coll.length, m10 = n % 10, m100 = n % 100;
        $('#cc').textContent = n + (m10 === 1 && m100 !== 11 ? ' трек' : (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) ? ' трека' : ' треков');
      }).catch(function (e) { loaded.coll = false; note($('#l-coll'), e.message + ' — проверь «Настройки».', function () { loaded.coll = true; LOAD.coll(); }); });
    },
  };
  $('#c-play').onclick = function () { if (lists.coll.length) { labels.coll = 'Мне нравится'; play('coll', 0); } else toast('Лайков пока нет'); };
  $('#c-shuf').onclick = function () {
    var a = lists.coll; if (!a.length) { toast('Лайков пока нет'); return; }
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), x = a[i]; a[i] = a[j]; a[j] = x; }
    play('coll', 0);
  };
  $('#oa-wave').onkeydown = function (e) { if (e.key === 'Enter') this.click(); };
  $('#oa-wave').onclick = function () { curCat = 'Моя волна'; labels.radio = 'Моя волна'; stOf.radio = WAVE.id; pane('radio', 'Моя волна', api('/api/radio/tracks?st=user:onyourwave')).then(function () { if (lists.radio.length) play('radio', 0); }); };
  function catTab(name, type) {   // жанры / настроение / занятия / эпохи — станции радио по типу
    note($('#g-' + name), 'Загружаю…');
    api('/api/genres?type=' + type).then(function (j) {
      if (!j || !j.length) { note($('#g-' + name), 'Яндекс не вернул подборок этого типа.'); tabLoaded[name] = false; return; }
      cards(name, j.map(function (g) { return { title: g.name, id: g.id }; }), function (it) { stOf[name] = it.id; pane(name, it.title, api('/api/radio/tracks?st=' + encodeURIComponent(it.id))).then(function () { if (lists[name].length) play(name, 0); }); });
    }).catch(function (e) { tabLoaded[name] = false; note($('#g-' + name), e.message); });
  }
  var plLoaded = false, tabLoaded = {};
  var albCards = function (j) { return (j || []).map(function (a) { return { title: a.title, sub: a.artist, cover: a.cover, id: a.id }; }); };
  var TAB = {
    lists: function () { note($('#g-coll'), 'Загружаю…'); api('/api/playlists').then(function (j) { cards('coll', plCards(j), openPl('coll', 'coll2')); }).catch(function (e) { tabLoaded.lists = false; note($('#g-coll'), e.message); }); },
    albums: function () { note($('#g-albums'), 'Загружаю…'); api('/api/albums').then(function (j) { cards('albums', albCards(j), function (it) { pane('albums', it.title, api('/api/album?id=' + encodeURIComponent(it.id))); }); }).catch(function (e) { tabLoaded.albums = false; note($('#g-albums'), e.message); }); },
    artists: function () { note($('#g-artists'), 'Загружаю…'); api('/api/artists').then(function (j) { cards('artists', (j || []).map(function (a) { return { title: a.name, cover: a.cover, id: a.id }; }), function (it) { pane('artists', it.title, api('/api/artist?id=' + encodeURIComponent(it.id))); }); }).catch(function (e) { tabLoaded.artists = false; note($('#g-artists'), e.message); }); },
    new: function () { note($('#g-new'), 'Загружаю…'); api('/api/newreleases').then(function (j) { cards('new', albCards(j), function (it) { pane('new', it.title, api('/api/album?id=' + encodeURIComponent(it.id))); }); }).catch(function (e) { tabLoaded.new = false; note($('#g-new'), e.message); }); },
    genres: function () { catTab('genres', 'genre'); },
    moods: function () { catTab('moods', 'mood'); },
    activity: function () { catTab('activity', 'activity'); },
    epoch: function () { catTab('epoch', 'epoch'); },
    recent: function () { lists.recent = recent(); render('recent'); },
  };
  document.querySelectorAll('.tab[data-ct]').forEach(function (t) {
    t.onclick = function () {
      if (t.dataset.ct === 'files') { location.hash = '#files'; return; }
      var grp = t.parentNode.dataset.grp, ct = t.dataset.ct;
      t.parentNode.querySelectorAll('.tab').forEach(function (x) { x.classList.toggle('on', x === t); });
      document.querySelectorAll('[data-pane="' + grp + '"]').forEach(function (p) { p.hidden = p.id !== 'ct-' + ct; });
      if (TAB[ct] && (ct === 'recent' || !tabLoaded[ct])) { tabLoaded[ct] = true; TAB[ct](); }
    };
  });
  // история прослушивания (хранится только на этом компьютере)
  function recent() { try { return JSON.parse(localStorage.getItem('ymp-recent') || '[]'); } catch (e) { return []; } }
  function pushRecent(t) {
    if (!t || t.src || !t.id) return;
    try { var a = recent().filter(function (x) { return x.id !== t.id; }); a.unshift(t); localStorage.setItem('ymp-recent', JSON.stringify(a.slice(0, 100))); } catch (e) {}
  }
  var sq = '', spage = 0, sBusy = false, sTok = 0, sTimer = 0;
  var hist = function () { try { return JSON.parse(localStorage.getItem('ymp-sh') || '[]'); } catch (e) { return []; } };
  function pushHist(q) { try { var a = hist().filter(function (x) { return x !== q; }); a.unshift(q); localStorage.setItem('ymp-sh', JSON.stringify(a.slice(0, 8))); } catch (e) {} drawHist(); }
  function drawHist() {
    var a = hist(), box = $('#sugg'); box.replaceChildren(); $('#s-hist').hidden = !a.length;
    a.forEach(function (q) { var b = document.createElement('button'); b.type = 'button'; b.className = 'pill'; b.textContent = q; b.onclick = function () { $('#q').value = q; runSearch(true); }; box.append(b); });
  }
  $('#s-histclr').onclick = function () { try { localStorage.removeItem('ymp-sh'); } catch (e) {} drawHist(); };
  function searchMore(first) {
    if (sBusy) return; sBusy = true; var tok = sTok;
    var pages = first ? [0, 1, 2] : [spage + 1];
    Promise.all(pages.map(function (n) { return api('/api/search?q=' + encodeURIComponent(sq) + '&page=' + n).catch(function (e) { if (first && n === 0) throw e; return []; }); }))
      .then(function (rs) {
        if (tok !== sTok) return;
        var add = [].concat.apply([], rs), ids = {};
        if (first) lists.search = []; spage = pages[pages.length - 1];
        lists.search.forEach(function (t) { ids[t.id] = 1; });
        add.forEach(function (t) { if (!ids[t.id]) { ids[t.id] = 1; lists.search.push(t); } });
        labels.search = 'Поиск: ' + sq;
        lists.search._from = lists.search.length > 2 ? 1 : 0; render('search'); topCard();
        $('#s-cnt').textContent = lists.search.length ? (lists.search._from ? 'Ещё треки' : 'Треки') : 'Результаты';
        if (!lists.search.length) { note($('#l-search'), 'По запросу «' + sq + '» ничего не найдено.'); return; }
        if (add.length) { var b = document.createElement('button'); b.type = 'button'; b.className = 'btn g'; b.style.cssText = 'margin:12px auto;display:block'; b.textContent = 'Показать ещё'; b.onclick = function () { b.disabled = true; searchMore(false); }; $('#l-search').append(b); }
      }).catch(function (err) { if (tok === sTok) note($('#l-search'), err.message); })
      .then(function () { sBusy = false; });
  }
  function topCard() {
    var box = $('#s-top'), t = lists.search[0]; box.replaceChildren();
    if (!t || lists.search._from !== 1) { box.hidden = true; return; }
    box.hidden = false; var d = document.createElement('div'); d.className = 'top';
    if (t.cover) { var im = document.createElement('img'); im.src = t.cover; d.append(im); }
    var x = document.createElement('div'); x.innerHTML = '<small>ЛУЧШЕЕ СОВПАДЕНИЕ</small><b></b><span></span>'; x.children[1].textContent = t.title; x.children[2].textContent = t.artist || '';
    var bt = document.createElement('button'); bt.type = 'button'; bt.className = 'btn'; bt.innerHTML = ICON.play + 'Слушать'; bt.onclick = function () { play('search', 0); }; x.append(bt); d.append(x); box.append(d);
  }
  function runSearch(save) {
    var q = $('#q').value.trim(); clearTimeout(sTimer);
    $('#qclr').hidden = !$('#q').value;
    if (q.length < 2) { sTok++; sBusy = false; $('#s-res').hidden = true; $('#s-empty').hidden = false; return; }
    sq = q; spage = 0; sTok++; sBusy = false; $('#s-empty').hidden = true; $('#s-res').hidden = false; $('#s-top').hidden = true;
    note($('#l-search'), 'Ищу…'); if (save) pushHist(q); searchMore(true);
  }
  $('#q').oninput = function () { $('#qclr').hidden = !this.value; clearTimeout(sTimer); sTimer = setTimeout(function () { runSearch(false); }, 450); };
  $('#qclr').onclick = function () { $('#q').value = ''; runSearch(false); $('#q').focus(); };
  $('#sf').onsubmit = function (e) { e.preventDefault(); runSearch(true); };
  var browseDone = false;
  function loadBrowse() {
    if (browseDone) return;
    getCats().then(function (a) {
      var items = [];
      for (var i = 0; i < 4; i++) { [a[2], a[0], a[1], a[3]].forEach(function (c) { if (c && c[i]) items.push(c[i]); }); }
      if (!items.length) return; browseDone = true;
      cards('sbrowse', items.slice(0, 14).map(function (x) { return { title: x.title, id: x.id }; }), function (it) { startCat({ k: 'st', title: it.title, id: it.id }); location.hash = '#home'; });
    });
  }
  drawHist();

  // ---------- файлы ----------
  function addFiles(fl) {
    Array.prototype.forEach.call(fl, function (f) {
      if (!/^audio\//.test(f.type) && !/\.(mp3|flac|m4a|aac|ogg|opus|wav)$/i.test(f.name)) return;
      var base = f.name.replace(/\.[^.]+$/, ''), m = base.split(/\s+[-–—]\s+/), a = '', t = base;
      if (m.length > 1) { a = m[0]; t = m.slice(1).join(' - '); }
      lists.files.push({ id: 'f' + Date.now() + Math.random(), title: t, artist: a, album: '', cover: '', duration: 0, src: URL.createObjectURL(f) });
    });
    render('files');
  }
  $('#fi').onchange = function () { addFiles(this.files); this.value = ''; };
  var drop = $('#drop');
  ['dragenter', 'dragover'].forEach(function (ev) { document.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.add('over'); }); });
  ['dragleave', 'drop'].forEach(function (ev) { document.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.remove('over'); }); });
  document.addEventListener('drop', function (e) { if (e.dataTransfer && e.dataTransfer.files.length) { addFiles(e.dataTransfer.files); location.hash = '#files'; } });

  // ---------- воспроизведение ----------
  var ms = navigator.mediaSession;
  function play(name, i) {
    var t = lists[name][i]; if (!t) return;
    pushRecent(t);
    fbSend('skip'); cur = { list: name, i: i }; render(name);
    if (stOf[name]) fbPrev = { st: stOf[name], id: t.id }; else fbPrev = null;
    if (fbPrev) fbPost('trackStarted', fbPrev, 0);
    dockUpdate();
    window.__ymCur = { artists: t.artists || [], id: t.src ? '' : t.id, title: t.title, artist: t.artist || '', duration: t.duration || 0, cat: labelOf(name) };
    if (stOf[name] && i >= lists[name].length - 2) moreRadio(name);
    au.src = trackUrl(t);
    au.play().catch(function (e) { if (e && e.name !== 'AbortError') toast('Не удалось начать воспроизведение: ' + e.message); });
    if (ms) {
      try {
        ms.metadata = new MediaMetadata({ title: t.title, artist: t.artist || '', album: t.album || '',
          artwork: t.cover ? [{ src: t.cover, sizes: '600x600', type: 'image/jpeg' }] : [] });
      } catch (e) {}
    }
  }
  var fbPrev = null;
  function fbPost(type, p, sec) { if (!p) return; api('/api/feedback?st=' + encodeURIComponent(p.st) + '&type=' + type + '&id=' + encodeURIComponent(p.id) + '&sec=' + (sec || 0), { method: 'POST' }).catch(function () {}); }
  function fbSend(type) {   // что случилось с предыдущим треком станции
    if (!fbPrev || !au.getAttribute('src')) return; var p = fbPrev; fbPrev = null;
    var d = au.duration, t = au.currentTime || 0;
    fbPost(type === 'skip' && isFinite(d) && t >= d - 3 ? 'trackFinished' : type, p, t);
  }
  // ---------- кнопка «плей» ----------
  function trackUrl(t) { return t.src || ('/api/stream?id=' + encodeURIComponent(t.id) + (EQ.proxy ? '&proxy=1' : '')); }

  // ---------- импорт плейлистов с других площадок ----------
  var impCur = null;
  function impStore() { try { return JSON.parse(localStorage.getItem('ymp-imports') || '[]') || []; } catch (e) { return []; } }
  function impPut(v) { try { localStorage.setItem('ymp-imports', JSON.stringify(v.slice(0, 30))); } catch (e) { toast('Не удалось сохранить'); } }
  function impShow(r) {
    impCur = r; lists.imp = r.found.slice(); $('#imp-res').hidden = false; $('#imp-title').textContent = r.title + ' · ' + r.src;
    $('#imp-sum').textContent = 'Найдено ' + r.found.length + ' из ' + r.total + (r.missing && r.missing.length ? ' · не нашлось: ' + r.missing.length : '');
    render('imp'); var d = $('#imp-miss'); d.hidden = !(r.missing && r.missing.length);
    $('#imp-ml').textContent = (r.missing || []).map(function (m) { return (m.artist ? m.artist + ' — ' : '') + m.title; }).join('\n'); $('#imp-ml').style.whiteSpace = 'pre-line';
  }
  function impSaved() {
    var s = impStore(), box = $('#imp-grid'); $('#imp-saved').hidden = !s.length; box.replaceChildren();
    s.forEach(function (r, i) {
      var b = document.createElement('div'); b.className = 'stc'; b.tabIndex = 0; b.style.cursor = 'pointer';
      b.style.setProperty('--pv', 'radial-gradient(circle at 20% 90%,hsl(' + hue(r.title) + ' 80% 55%),transparent 60%),#121214');
      b.innerHTML = '<span class="stv"></span><b></b>'; b.lastChild.textContent = r.title + ' · ' + r.found.length;
      var x = document.createElement('u'); x.textContent = '×'; x.title = 'Удалить'; x.className = 'impx'; x.onclick = function (e) { e.stopPropagation(); s.splice(i, 1); impPut(s); impSaved(); }; b.querySelector('.stv').append(x);
      b.onclick = function () { impShow(r); window.scrollTo(0, 0); }; box.append(b);
    });
  }
  $('#imp-go').onclick = function () {
    var v = $('#imp-in').value.trim(); if (!v) { toast('Вставь ссылку или список'); return; }
    var go = $('#imp-go'); go.disabled = true; $('#imp-st').textContent = 'Читаю список и ищу треки… это может занять до минуты';
    fetch('/api/import', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ input: v }), signal: AbortSignal.timeout(180000) })
      .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || 'ошибка'); return j; }); })
      .then(function (j) { $('#imp-st').textContent = ''; impShow(j); if (!j.found.length) toast('Ничего не нашлось в Яндекс Музыке'); })
      .catch(function (e) { $('#imp-st').textContent = 'Ошибка: ' + e.message; })
      .finally(function () { go.disabled = false; });
  };
  $('#imp-play').onclick = function () { if (lists.imp.length) play('imp', 0); else toast('Нечего играть'); };
  $('#imp-save').onclick = function () { if (!impCur) return; var s = impStore().filter(function (x) { return x.title !== impCur.title; }); s.unshift({ title: impCur.title, src: impCur.src, total: impCur.total, found: impCur.found, missing: impCur.missing || [] }); impPut(s); toast('Сохранено'); impSaved(); };
  // ---------- эквалайзер (Web Audio) ----------
  var EQF = [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000], EQL = ['31', '62', '125', '250', '500', '1k', '2k', '4k', '8k', '16k'];
  var EQP = { 'Без изменений': [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], 'Рок': [4, 3, 2, -1, -2, -1, 2, 3, 4, 4], 'Поп': [-1, 1, 3, 4, 3, 0, -1, -1, 1, 2], 'Джаз': [3, 2, 1, 2, -1, -1, 0, 1, 2, 3], 'Классика': [4, 3, 2, 2, -1, -1, 0, 2, 3, 4], 'Больше баса': [6, 5, 4, 2, 0, 0, 0, 0, 0, 0], 'Больше высоких': [0, 0, 0, 0, 0, 1, 3, 4, 5, 6], 'Вокал': [-2, -2, -1, 1, 3, 3, 2, 1, 0, -1], 'Электроника': [5, 4, 1, 0, -2, 2, 1, 2, 4, 5] };
  var EQ = { on: false, g: EQF.map(function () { return 0; }), proxy: false, ctx: null, f: [], preset: 'Без изменений' };
  try { var es = JSON.parse(localStorage.getItem('ymp-eq') || 'null'); if (es && es.g && es.g.length === 10) { EQ.on = !!es.on; EQ.g = es.g.map(Number); EQ.preset = es.preset || ''; EQ.proxy = EQ.on; } } catch (e) {}
  function eqSave() { try { localStorage.setItem('ymp-eq', JSON.stringify({ on: EQ.on, g: EQ.g, preset: EQ.preset })); } catch (e) {} }
  function eqApply() { EQ.f.forEach(function (f, i) { f.gain.value = EQ.on ? EQ.g[i] : 0; }); }
  function eqGraph() {
    if (EQ.ctx) return true;
    try {
      var C = window.AudioContext || window.webkitAudioContext; var ctx = new C(), src = ctx.createMediaElementSource(au), node = src;
      EQ.f = EQF.map(function (hz, i) { var f = ctx.createBiquadFilter(); f.type = i === 0 ? 'lowshelf' : i === 9 ? 'highshelf' : 'peaking'; f.frequency.value = hz; f.Q.value = 1.1; node.connect(f); node = f; return f; });
      node.connect(ctx.destination); EQ.ctx = ctx; return true;
    } catch (e) { EQ.ctx = null; return false; }
  }
  function eqSet(on) {
    EQ.on = !!on; eqSave();
    if (EQ.on && !EQ.proxy) {   // аудио с чужого домена Web Audio не отдаёт: перезагружаем трек через локальный прокси
      EQ.proxy = true; var t = lists[cur.list] && lists[cur.list][cur.i];
      if (t && !t.src && au.src) { var paused = au.paused; reloadCurrent(); if (paused) au.pause(); }
    }
    if (EQ.on) { if (!eqGraph()) { EQ.on = false; eqSave(); toast('Эквалайзер недоступен в этом окружении'); } else if (EQ.ctx.state === 'suspended') EQ.ctx.resume().catch(function () {}); }
    eqApply(); eqUi();
  }
  if (EQ.on) au.addEventListener('play', function once() { au.removeEventListener('play', once); if (EQ.on && eqGraph()) { eqApply(); if (EQ.ctx.state === 'suspended') EQ.ctx.resume().catch(function () {}); } });
  function eqUi() {
    var sw = $('#eq-on'); if (!sw) return; setSw('#eq-on', EQ.on);
    document.querySelectorAll('#eq-bands input').forEach(function (r, i) { r.value = EQ.g[i]; r.nextSibling.textContent = (EQ.g[i] > 0 ? '+' : '') + EQ.g[i]; });
    document.querySelectorAll('#eq-pre .pill').forEach(function (p) { p.classList.toggle('on', p.dataset.n === EQ.preset); });
    $('#eq-wrap').classList.toggle('off', !EQ.on);
  }
  function eqInit() {
    var box = $('#eq-bands'), pre = $('#eq-pre'); if (!box || box.children.length) return;
    EQF.forEach(function (hz, i) {
      var c = document.createElement('div'); c.className = 'eqb'; var r = document.createElement('input'); r.type = 'range'; r.min = -12; r.max = 12; r.step = 1; r.value = 0; r.setAttribute('orient', 'vertical');
      var v = document.createElement('em'); v.textContent = '0'; var l = document.createElement('span'); l.textContent = EQL[i];
      r.oninput = function () { EQ.g[i] = +r.value; EQ.preset = ''; eqApply(); eqSave(); eqUi(); };
      c.append(r, v, l); box.append(c);
    });
    Object.keys(EQP).forEach(function (n) { var b = document.createElement('button'); b.type = 'button'; b.className = 'pill'; b.dataset.n = n; b.textContent = n; b.onclick = function () { EQ.g = EQP[n].slice(); EQ.preset = n; if (!EQ.on) eqSet(true); eqApply(); eqSave(); eqUi(); }; pre.append(b); });
    $('#eq-on').onclick = function () { eqSet(!EQ.on); };
    $('#eq-reset').onclick = function () { EQ.g = EQP['Без изменений'].slice(); EQ.preset = 'Без изменений'; eqApply(); eqSave(); eqUi(); };
    eqUi();
  }
  function reloadCurrent() {   // ссылка могла устареть: запрашиваем заново и продолжаем с того же места
    var t = lists[cur.list] && lists[cur.list][cur.i]; if (!t) return startDefault();
    var pos = au.currentTime || 0;
    au.src = trackUrl(t);
    au.addEventListener('loadedmetadata', function f() { au.removeEventListener('loadedmetadata', f); if (pos > 1 && isFinite(au.duration)) au.currentTime = Math.min(pos, au.duration - 1); });
    au.play().catch(function (e) { if (e && e.name !== 'AbortError') toast('Не удалось начать воспроизведение: ' + e.message); });
  }
  function startDefault() {     // первый «плей»: включаем «Мою волну»; нет входа — что найдётся
    toast('Включаю «Мою волну»…');
    startCat(WAVE).then(function (ok) {
      if (ok) return;
      var pools = ['hl', 'coll', 'search', 'catalog', 'files', 'home'];
      for (var i = 0; i < pools.length; i++) if (lists[pools[i]] && lists[pools[i]].length) { play(pools[i], 0); return; }
      var rc = recent(); if (rc.length) { lists.hr = rc; play('hr', 0); return; }
      toast('Нечего играть. Войди в аккаунт (Настройки) или выбери трек.');
    });
  }
  function resume() {
    if (!au.getAttribute('src') || !cur.list) { startDefault(); return; }
    var p = au.play();
    if (au.error || au.networkState === 3) { reloadCurrent(); return; }
    if (p && p.catch) p.catch(function (e) { if (e && e.name === 'AbortError') return; reloadCurrent(); });
  }
  function moreRadio(name) {
    var arr = lists[name]; if (radioBusy || !stOf[name] || !arr.length) return; radioBusy = true;
    api('/api/radio/tracks?st=' + encodeURIComponent(stOf[name]) + '&queue=' + encodeURIComponent(arr[arr.length - 1].id))
      .then(function (j) { var ids = {}; arr.forEach(function (t) { ids[t.id] = 1; }); (j || []).forEach(function (t) { if (!ids[t.id]) arr.push(t); }); if (cur.list === name) render(name); })
      .catch(function () {}).then(function () { radioBusy = false; });
  }
  function step(d) {
    var arr = lists[cur.list]; if (!arr || !arr.length) return;
    play(cur.list, (cur.i + d + arr.length) % arr.length);
  }
  au.addEventListener('ended', function () { fbSend('trackFinished'); step(1); });
  var errRun = 0; au.addEventListener('playing', function () { errRun = 0; });
  au.addEventListener('error', function () {
    if (!au.src || !cur.list) return;
    var t = lists[cur.list][cur.i];
    if (t && !t.src) fetch('/api/stream?id=' + encodeURIComponent(t.id)).then(function (r) { return r.ok ? '' : r.text(); })
      .then(function (m) { toast('Трек не загрузился' + (m ? ': ' + m.slice(0, 120) : '')); refreshLog(); }).catch(function () {});
    else toast('Файл не удалось воспроизвести');
    if (++errRun <= 3) setTimeout(function () { step(1); }, 1200);
  });
  if (ms) {
    var h = function (n, f) { try { ms.setActionHandler(n, f); } catch (e) {} };
    h('play', resume); h('pause', function () { if (au.error) reloadCurrent(); else au.pause(); });
    h('nexttrack', function () { step(1); }); h('previoustrack', function () { if (au.currentTime > 4) au.currentTime = 0; else step(-1); });
    h('seekto', function (d) { if (d && isFinite(d.seekTime)) au.currentTime = d.seekTime; });
  }
  ['play', 'playing', 'pause', 'ended', 'error', 'emptied', 'abort', 'loadstart'].forEach(function (ev) {
    au.addEventListener(ev, function () { if (ms) ms.playbackState = (au.paused || au.ended || au.error) ? 'paused' : 'playing'; });
  });
  au.addEventListener('loadedmetadata', function () {
    var t = lists[cur.list] && lists[cur.list][cur.i]; if (t && !t.duration && isFinite(au.duration)) { t.duration = au.duration; render(cur.list); }
  });
  document.addEventListener('error', function (e) { var t = e.target; if (t && t.tagName === 'IMG') t.style.visibility = 'hidden'; }, true);
  document.addEventListener('keydown', function (e) {
    if (/INPUT|TEXTAREA|SELECT/.test((e.target.tagName || ''))) return;
    if (e.code === 'Space') { e.preventDefault(); au.paused ? resume() : au.pause(); }
    else if (e.code === 'ArrowRight' && isFinite(au.duration)) au.currentTime = Math.min(au.duration, au.currentTime + 10);
    else if (e.code === 'ArrowLeft') au.currentTime = Math.max(0, au.currentTime - 10);
  });

  // ---------- настройки ----------
  function refreshLogin() {
    api('/api/config').then(function (j) { $('#lgbtn').hidden = !!j.hasToken; $('#lgout').hidden = !j.hasToken; $('#accname').textContent = j.hasToken ? (j.login || 'Токен сохранён') : 'Не выполнен вход'; $('#ava').textContent = j.login ? j.login[0].toUpperCase() : '?'; $('#login').textContent = j.hasToken ? (j.login ? 'Вход выполнен: ' + j.login : 'Токен сохранён.') + (j.encrypted ? ' · токен зашифрован (Windows DPAPI)' : '') : 'Не выполнен вход.'; }).catch(function () {});
  }
  function refreshLog() { fetch('/api/log').then(function (r) { return r.text(); }).then(function (t) { $('#log').textContent = t || '(пусто)'; }).catch(function () {}); }
  $('#dg').onclick = refreshLog;
  $('#tf').onsubmit = function (e) {
    e.preventDefault(); var v = $('#tok').value.trim(); if (!v) return;
    api('/api/config', { method: 'POST', body: JSON.stringify({ token: v }) })
      .then(function (j) { $('#tok').value = ''; $('#login').textContent = 'Вход выполнен: ' + j.login; refreshLogin(); loaded = {}; tabLoaded = {}; loadLiked(); toast('Вход выполнен'); location.hash = '#home'; route(); })
      .catch(function (err) { $('#login').textContent = 'Ошибка входа: ' + err.message; refreshLog(); });
  };


  // ---------- вход через Яндекс ----------
  var lgTimer = 0;
  function afterLogin(login) {
    $('#login').textContent = 'Вход выполнен: ' + login; refreshLogin(); $('#lgmsg').textContent = ''; loaded = {}; tabLoaded = {}; loadLiked(); toast('Вход выполнен');
    location.hash = '#home'; route();
  }
  $('#lgbtn').onclick = function () {
    $('#lgmsg').textContent = 'Открываю окно входа…';
    api('/api/login/start', { method: 'POST' }).then(function () {
      clearInterval(lgTimer);
      lgTimer = setInterval(function () {
        api('/api/login/status').then(function (s) {
          if (s.state === 'waiting') $('#lgmsg').textContent = s.msg;
          else if (s.state === 'done') { clearInterval(lgTimer); afterLogin(s.login); }
          else if (s.state === 'error') { clearInterval(lgTimer); $('#lgmsg').textContent = s.msg; refreshLog(); }
        }).catch(function () {});
      }, 1000);
    }).catch(function (e) { $('#lgmsg').textContent = e.message; refreshLog(); });
  };
  $('#lgout').onclick = function () {
    api('/api/logout', { method: 'POST' }).then(function () { $('#login').textContent = 'Не выполнен вход.'; refreshLogin(); lists.coll = []; loaded = {}; tabLoaded = {}; toast('Вы вышли'); });
  };
  try { var v0 = parseFloat(localStorage.getItem('ymp-vol')); if (isFinite(v0)) au.volume = Math.min(1, Math.max(0, v0)); } catch (e) {}
  au.addEventListener('volumechange', function () { try { localStorage.setItem('ymp-vol', String(au.volume)); } catch (e) {} });
  // таймер сна: плавно приглушаем и ставим на паузу
  var slT = 0, slI = 0, slEnd = 0;
  function sleepSet(min) {
    clearTimeout(slT); clearInterval(slI); slEnd = 0; $('#slmsg').textContent = '';
    document.querySelectorAll('[data-sl]').forEach(function (b) { b.classList.toggle('on', +b.dataset.sl === min && min > 0); });
    if (!min) { toast('Таймер сна выключен'); return; }
    slEnd = Date.now() + min * 60000; toast('Таймер сна: ' + min + ' мин');
    var upd = function () { var m = Math.max(0, Math.ceil((slEnd - Date.now()) / 60000)); $('#slmsg').textContent = 'Остановлю через ' + m + ' мин'; }; upd(); slI = setInterval(upd, 15000);
    slT = setTimeout(function () {
      clearInterval(slI); var v = au.volume, n = 0;
      var f = setInterval(function () { n++; au.volume = Math.max(0, v * (1 - n / 20)); if (n >= 20) { clearInterval(f); au.pause(); au.volume = v; $('#slmsg').textContent = 'Таймер сна сработал.'; document.querySelectorAll('[data-sl]').forEach(function (b) { b.classList.remove('on'); }); } }, 250);
    }, min * 60000);
  }
  document.querySelectorAll('[data-sl]').forEach(function (b) { b.onclick = function () { sleepSet(+b.dataset.sl); }; });
  $('#clrhist').onclick = function () { try { localStorage.removeItem('ymp-recent'); } catch (e) {} lists.hr = []; $('#s-hr').hidden = true; toast('История очищена'); };
  // ---------- панель настроек ----------
  document.querySelectorAll('.sn').forEach(function (b) {
    b.onclick = function () {
      document.querySelectorAll('.sn').forEach(function (x) { x.classList.toggle('on', x === b); });
      document.querySelectorAll('.sp').forEach(function (p) { p.hidden = p.dataset.p !== b.dataset.sec; });
      try { localStorage.setItem('ymp-sec', b.dataset.sec); } catch (e) {}
    };
  });
  try { var sec0 = localStorage.getItem('ymp-sec'), sb = sec0 && document.querySelector('.sn[data-sec=' + sec0 + ']'); if (sb) sb.click(); } catch (e) {}
  var X = function () { return window.__ymX || { speed: function () { return 1; }, setSpeed: function () {}, side: function () { return false; }, setSide: function () {}, size: function () { return 100; }, setSize: function () {}, state: function () { return ''; }, set: function () {} }; };
  function setSw(id, on) { var b = $(id); b.classList.toggle('on', !!on); b.setAttribute('aria-checked', on ? 'true' : 'false'); }

  // ---------- Оформление: вкладки Стили / Шрифт / Эффекты / Цвета ----------
  var lookCtl = [];
  function lookInit() {
    var T = window.__ymt; if (!T || lookInit.done) return; lookInit.done = true;
    function put(host, c) { var w = document.createElement('div'); w.className = 'sc'; var l = document.createElement('label'); l.textContent = c.l; w.append(l); var inp;
      if (c.t === 'select') { inp = document.createElement('select'); c.o.forEach(function (o) { var op = document.createElement('option'); op.value = o[0]; op.textContent = o[1]; inp.append(op); }); }
      else { inp = document.createElement('input'); inp.type = c.t; if (c.t === 'range') { inp.min = c.min; inp.max = c.max; inp.step = c.step || 1; } }
      var v = document.createElement('b'); v.className = 'lv'; if (c.t === 'range') l.append(' ', v);
      function read() { return c.t === 'range' ? +inp.value : c.t === 'select' && typeof T.DEFAULT[c.k] === 'number' ? +inp.value : inp.value; }
      inp.addEventListener('input', function () { T.state[c.k] = read(); T.state.preset = ''; v.textContent = inp.value; T.applyAll(c.k); T.save(); presetMarks(); });
      inp.addEventListener('change', function () { if (c.t === 'select') { T.state[c.k] = read(); T.state.preset = ''; T.applyAll(c.k); T.save(); presetMarks(); } });
      w.append(inp); host.append(w); lookCtl.push(function () { var s = T.state[c.k]; if (s === undefined) s = T.DEFAULT[c.k]; inp.value = s; v.textContent = s; });
    }
    var fonts = T.FONTS.map(function (f) { return [f[1], f[0] + (f[2] === 's' ? '' : ' · web')]; });
    var grads = [['none', 'Нет']].concat(Object.keys(T.GRADS).map(function (k) { return [k, k]; }));
    var wt = [[0, 'Как в приложении'], [300, 'Тонкий'], [400, 'Обычный'], [500, 'Средний'], [600, 'Полужирный'], [700, 'Жирный'], [800, 'Очень жирный']];
    [{ t: 'select', k: 'font', l: 'Шрифт', o: fonts }, { t: 'select', k: 'fontWeight', l: 'Толщина', o: wt }, { t: 'range', k: 'letterSpacing', l: 'Межбуквенный интервал, px', min: -1, max: 6, step: .5 }].forEach(function (c) { put($('#op-fn'), c); });
    var pt = [['none', 'Без частиц'], ['sakura', 'Лепестки сакуры'], ['stars', 'Звёзды'], ['fireflies', 'Светлячки'], ['snow', 'Снег'], ['rain', 'Дождь'], ['bubbles', 'Пузырьки']];
    [{ t: 'select', k: 'particles', l: 'Частицы', o: pt }, { t: 'range', k: 'pCount', l: 'Количество частиц', min: 10, max: 200 }, { t: 'range', k: 'pSpeed', l: 'Скорость частиц, %', min: 30, max: 250 },
     { t: 'select', k: 'grad', l: 'Градиентный фон', o: grads }, { t: 'range', k: 'glow', l: 'Свечение', min: 0, max: 30 }, { t: 'range', k: 'grain', l: 'Зерно плёнки', min: 0, max: 40 },
     { t: 'range', k: 'vignette', l: 'Виньетка', min: 0, max: 80 }, { t: 'range', k: 'glass', l: 'Размытие стекла', min: 0, max: 40 }, { t: 'range', k: 'radius', l: 'Скругление углов', min: 0, max: 40 }].forEach(function (c) { put($('#op-fx'), c); });
    [{ t: 'color', k: 'accent', l: 'Свой акцентный цвет' }, { t: 'color', k: 'bg', l: 'Фон' }, { t: 'color', k: 'panel', l: 'Панели' }, { t: 'color', k: 'text', l: 'Текст' }, { t: 'range', k: 'panelAlpha', l: 'Прозрачность панелей, %', min: 20, max: 100 }].forEach(function (c) { put($('#op-cl'), c); });
    document.querySelectorAll('.ot').forEach(function (b) { b.onclick = function () {
      document.querySelectorAll('.ot').forEach(function (x) { x.classList.toggle('on', x === b); });
      document.querySelectorAll('.op').forEach(function (p) { p.hidden = p.dataset.o !== b.dataset.o; });
      try { localStorage.setItem('ymp-ot', b.dataset.o); } catch (e) {} }; });
    try { var o0 = localStorage.getItem('ymp-ot'), ob = o0 && document.querySelector('.ot[data-o=' + o0 + ']'); if (ob) ob.click(); } catch (e) {}
  }
  function presetMarks() { var T = window.__ymt; if (!T) return; document.querySelectorAll('#presets .stc').forEach(function (b) { b.classList.toggle('on', T.state.preset === b.dataset.n); }); }
  function syncLook() { lookInit(); lookCtl.forEach(function (f) { f(); }); }
  function syncSettings() { eqInit(); eqUi();
    var x = X(); $('#vols').value = Math.round(au.volume * 100); $('#volv').textContent = $('#vols').value;
    document.querySelectorAll('#spd .pill').forEach(function (p) { p.classList.toggle('on', +p.dataset.v === au.playbackRate); });
    setSw('#t-side', x.side()); setSw('#t-dyn', x.state('pm_dyn')); setSw('#t-lrc', x.state('pm_lrclib')); setSw('#t-dc', x.state('pm_discord'));
    $('#szs').value = x.size(); $('#szv').textContent = x.size(); $('#ofs').value = x.state('pm_offset') || 0; $('#ofv').textContent = x.state('pm_offset') || 0;
    if (document.activeElement !== $('#dcid')) $('#dcid').value = x.state('pm_dcid') || '';
    var T = window.__ymt; if (T) { syncLook();
      var pr = $('#presets'); if (!pr.children.length) {
        Object.keys(T.PRESETS).forEach(function (n) {
          var p = T.PRESETS[n], b = document.createElement('button'); b.type = 'button'; b.className = 'stc'; b.dataset.n = n;
          b.style.setProperty('--pv', 'radial-gradient(circle at 18% 95%,' + p.accent + ' 0,transparent 58%),radial-gradient(circle at 92% 8%,' + (p.panel || p.bg) + ' 0,transparent 70%),' + p.bg);
          b.innerHTML = '<span class="stv"><i style="background:' + p.accent + '"></i></span><b></b>'; b.lastChild.textContent = n;
          b.onclick = function () { T.applyPreset(T.PRESETS[n], n); syncSettings(); }; pr.append(b);
        });
      }
      pr.querySelectorAll('.stc').forEach(function (b) { b.classList.toggle('on', T.state.preset === b.dataset.n); });
      var ac = $('#accents'); if (!ac.children.length) {
        ['#ffffff', '#ff3b4a', '#ff8a3d', '#ffd23d', '#4be37a', '#38e0c0', '#3d9bff', '#8b6bff', '#ff5fa8'].forEach(function (c) {
          var b = document.createElement('button'); b.type = 'button'; b.className = 'swc'; b.style.background = c; b.dataset.c = c; b.title = c;
          b.onclick = function () { T.state.accent = c; T.applyAll(); T.save(); syncSettings(); }; ac.append(b);
        });
      }
      ac.querySelectorAll('.swc').forEach(function (b) { b.classList.toggle('on', (T.state.accent || '').toLowerCase() === b.dataset.c); });
    }
  }
  [0.75, 1, 1.25, 1.5, 2].forEach(function (v) { var b = document.createElement('button'); b.type = 'button'; b.className = 'pill'; b.textContent = v + '×'; b.dataset.v = v; b.onclick = function () { au.preservesPitch = true; au.playbackRate = v; try { X().setSpeed(v); } catch (e) {} syncSettings(); }; $('#spd').append(b); });
  au.addEventListener('loadedmetadata', function () { if (au.playbackRate !== 1 && au.defaultPlaybackRate !== au.playbackRate) au.playbackRate = au.defaultPlaybackRate; });
  $('#vols').oninput = function () { au.volume = this.value / 100; $('#volv').textContent = this.value; };
  $('#szs').oninput = function () { X().setSize(+this.value); $('#szv').textContent = this.value; };
  $('#ofs').oninput = function () { X().set('pm_offset', +this.value); $('#ofv').textContent = this.value; };
  $('#t-side').onclick = function () { X().setSide(!X().side()); syncSettings(); };
  $('#t-dyn').onclick = function () { X().set('pm_dyn', !X().state('pm_dyn')); syncSettings(); };
  $('#t-lrc').onclick = function () { X().set('pm_lrclib', !X().state('pm_lrclib')); syncSettings(); };
  $('#t-dc').onclick = function () { X().set('pm_discord', !X().state('pm_discord')); syncSettings(); };
  $('#dcid').oninput = function () { X().set('pm_dcid', this.value.replace(/\D/g, '')); };
  function mountLook() {}
  mountLook(); window.addEventListener('load', mountLook);

  // ---------- автообновление ----------
  var updTimer = null;
  function updRender(u) {
    var bar = $('#updbar'), txt = $('#upd-txt'), go = $('#upd-go'), fill = $('#upd-fill');
    var line = 'Версия: ' + (u.current || '—');
    if (u.state === 'off') line += ' · автообновление выключено' + (u.reason ? ' (' + u.reason + ')' : '');
    else if (u.state === 'error') line += ' · не удалось проверить: ' + (u.error || '');
    else if (u.state === 'checking') line += ' · проверка…';
    else if (u.state === 'downloading') line += ' · загружается ' + (u.version || '') + ' (' + u.percent + '%)';
    else if (u.state === 'ready') line += ' · готово к установке: ' + u.version;
    else line += ' · установлена последняя версия';
    $('#upd-line').textContent = line;
    var show = u.state === 'downloading' || u.state === 'ready';
    bar.hidden = !show; bar.className = u.state === 'ready' ? 'ready' : '';
    if (show) {
      txt.textContent = u.state === 'ready' ? 'Доступна новая версия ' + u.version : 'Загружается обновление ' + (u.version || '') + '… ' + u.percent + '%';
      fill.style.width = u.percent + '%'; go.hidden = u.state !== 'ready';
    }
    clearTimeout(updTimer);
    updTimer = setTimeout(updPoll, u.state === 'downloading' || u.state === 'checking' ? 2000 : 60000);
  }
  function updPoll() { api('/api/update').then(updRender).catch(function () { clearTimeout(updTimer); updTimer = setTimeout(updPoll, 60000); }); }
  $('#upd-check').onclick = function () { $('#upd-line').textContent = 'Проверка…'; api('/api/update/check', { method: 'POST' }).then(updRender).catch(function (e) { toast(e.message); }); };
  $('#upd-go').onclick = function () { api('/api/update/install', { method: 'POST' }).catch(function () {}); };
  updPoll();

  // ---------- версии и список изменений ----------
  function relLoad() {
    var box = $('#rel-list');
    api('/api/releases').then(function (r) {
      box.textContent = '';
      if (!r.items.length) { var p = document.createElement('p'); p.className = 'muted'; p.textContent = 'Список изменений пока пуст.'; box.appendChild(p); return; }
      r.items.forEach(function (it) {
        var d = document.createElement('div'); d.className = 'rel' + (it.current ? ' cur' : '');
        var h = document.createElement('div'); h.className = 'rel-h';
        var t = document.createElement('b'); t.textContent = 'Версия ' + it.version + (it.date ? ' · ' + it.date : '') + (it.current ? ' · установлена' : '');
        h.appendChild(t);
        if (r.canPick && it.installable && !it.current) {
          var b = document.createElement('button'); b.className = 'btn g'; b.type = 'button'; b.textContent = 'Установить эту версию';
          b.onclick = function () {
            if (!confirm('Установить версию ' + it.version + '? Приложение скачает её и предложит перезапуск. Настройки и вход сохранятся.')) return;
            api('/api/update/pick?tag=' + encodeURIComponent(it.tag), { method: 'POST' }).then(function (u) { updRender(u); toast('Загрузка версии ' + it.version + '…'); }).catch(function (e) { toast('Не удалось: ' + e.message); });
          };
          h.appendChild(b);
        }
        d.appendChild(h);
        var n = document.createElement('div'); n.className = 'rel-n'; n.textContent = it.notes || 'Описание не указано.'; d.appendChild(n);
        box.appendChild(d);
      });
    }).catch(function (e) { box.textContent = 'Не удалось загрузить: ' + e.message; });
  }
  relLoad();
  loadLiked();
  render('files'); route();
  // при первом запуске показываем списки, а не большой плеер (переключение: ♪ сверху или F8)
  try { if (!localStorage.getItem('ymp-first') && window.__ymtPlayer) { localStorage.setItem('ymp-first', '1'); window.__ymtPlayer.setView('app'); } } catch (e) {}
})();
