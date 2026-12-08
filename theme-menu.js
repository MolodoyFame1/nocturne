(() => {
  if (window.__ymThemeMenu3) return;
  window.__ymThemeMenu3 = true;

  const KEY = 'ym-theme-menu-v4', UKEY = 'ym-theme-menu-v4-user';
  const load = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } };
  const store = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };

  // ---------- цветовая математика ----------
  const hex2rgb = hex => { let h = String(hex).replace('#', ''); if (h.length === 3) h = h.split('').map(c => c + c).join(''); const n = parseInt(h, 16) || 0; return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  const hexToRgba = (hex, a) => { const [r, g, b] = hex2rgb(hex); return `rgba(${r},${g},${b},${a})`; };
  const lum = (r, g, b) => (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  const onColor = hex => (lum(...hex2rgb(hex)) > 0.6 ? '#000' : '#fff');
  const mixc = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
  const angDiff = (a, b) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };
  function rgb2hsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn, l = (mx + mn) / 2; let h = 0, s = 0;
    if (d) { s = l > .5 ? d / (2 - mx - mn) : d / (mx + mn); h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60; }
    return [h, s, l];
  }
  function hsl2rgb(h, s, l) {
    h = (((h % 360) + 360) % 360) / 360;
    if (!s) { const v = Math.round(l * 255); return [v, v, v]; }
    const q = l < .5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
    const f = t => { if (t < 0) t += 1; if (t > 1) t -= 1; return t < 1 / 6 ? p + (q - p) * 6 * t : t < .5 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; };
    return [f(h + 1 / 3), f(h), f(h - 1 / 3)].map(v => Math.round(v * 255));
  }
  const RGBRE = /rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)(?:[,\s/]+([\d.]+%?))?\s*\)/;
  let pctx = null;
  function parseCol(s) {
    if (!s || s === 'none' || s === 'transparent') return null;
    const m = RGBRE.exec(s);
    if (m) {
      const a = m[4] == null ? 1 : (m[4].endsWith('%') ? parseFloat(m[4]) / 100 : parseFloat(m[4]));
      return [+m[1], +m[2], +m[3], a];
    }
    // color(srgb …), oklch(), lab() и т.п. — разбираем через canvas
    if (!/^(color|ok|lab|lch|hsl|hwb)/i.test(s)) return null;
    try {
      if (!pctx) { const c = document.createElement('canvas'); c.width = c.height = 1; pctx = c.getContext('2d', { willReadFrequently: true }); }
      pctx.clearRect(0, 0, 1, 1); pctx.fillStyle = '#010203'; pctx.fillStyle = s; pctx.fillRect(0, 0, 1, 1);
      const d = pctx.getImageData(0, 0, 1, 1).data; if (!d[3]) return null;
      return [d[0], d[1], d[2], +(d[3] / 255).toFixed(3)];
    } catch (e) { return null; }
  }

  // ================= ДАННЫЕ =================
  const GRADS = {
    'Аврора': 'linear-gradient(135deg,#123a4a 0%,#23a58f 50%,#8a4fd1 100%)',
    'Закат': 'linear-gradient(135deg,#4a1a8a 0%,#e0407a 55%,#ffb04a 100%)',
    'Океан': 'linear-gradient(160deg,#0a3a66 0%,#1580b8 55%,#3fd0e8 100%)',
    'Туманность': 'radial-gradient(circle at 20% 20%,#5b2a86 0,transparent 50%),radial-gradient(circle at 80% 70%,#1b6ca8 0,transparent 55%),#0b0716',
    'Лес': 'linear-gradient(160deg,#0c3a22 0%,#1f8f55 60%,#7ad67a 100%)',
    'Лёд': 'linear-gradient(160deg,#16405c 0%,#3a8fb8 55%,#c4efff 100%)',
    'Синтвейв': 'linear-gradient(180deg,#1a0640 0%,#5a1fd0 50%,#ff3d9a 100%)',
    'Пламя': 'linear-gradient(160deg,#4a0a00 0%,#c23400 55%,#ffb020 100%)',
    'Сакура': 'linear-gradient(135deg,#5a1a46 0%,#c64a8f 50%,#ffc2da 100%)',
    'Графит': 'linear-gradient(160deg,#0c0c0f 0%,#1d1f27 100%)',
    'Токио': 'radial-gradient(circle at 15% 85%,#ff2fb8 0,transparent 45%),radial-gradient(circle at 85% 15%,#2f8cff 0,transparent 50%),radial-gradient(circle at 60% 60%,#6a2fd6 0,transparent 55%),#0a0614',
    'Луна': 'radial-gradient(circle at 78% 18%,#ff3b3b 0,#8a0f18 14%,transparent 40%),radial-gradient(circle at 20% 90%,#4a0a10 0,transparent 55%),#0d0204',
  };
  const GRAD_OPTS = [['none', 'Нет'], ...Object.keys(GRADS).map(k => [k, k]), ['custom', 'Свой (2 цвета)']];

  const FONTS = [
    ['По умолчанию', '', 's'],
    ['Segoe UI', 'Segoe UI', 's'], ['Arial', 'Arial', 's'], ['Verdana', 'Verdana', 's'], ['Trebuchet MS', 'Trebuchet MS', 's'],
    ['Georgia', 'Georgia', 's'], ['Times New Roman', 'Times New Roman', 's'], ['Consolas', 'Consolas', 's'],
    ['Courier New', 'Courier New', 's'], ['Comic Sans MS', 'Comic Sans MS', 's'], ['Impact', 'Impact', 's'],
    ['Inter', 'Inter', 'g'], ['Montserrat', 'Montserrat', 'g'], ['Roboto', 'Roboto', 'g'], ['Nunito', 'Nunito', 'g'],
    ['Comfortaa', 'Comfortaa', 'g'], ['Manrope', 'Manrope', 'g'], ['Rubik', 'Rubik', 'g'], ['Unbounded', 'Unbounded', 'g'],
    ['Oswald', 'Oswald', 'g'], ['Playfair Display', 'Playfair Display', 'g'], ['Caveat', 'Caveat', 'g'],
    ['JetBrains Mono', 'JetBrains Mono', 'g'], ['Exo 2', 'Exo 2', 'g'], ['Jura', 'Jura', 'g'],
    ['Pacifico', 'Pacifico', 'g1'], ['Press Start 2P', 'Press Start 2P', 'g1'], ['Russo One', 'Russo One', 'g1'],
    ['Bebas Neue', 'Bebas Neue', 'g1'], ['Marck Script', 'Marck Script', 'g1'], ['Lobster', 'Lobster', 'g1'],
  ];

  const DEFAULT = {
    enabled: true, mode: 'basic', flat: false, preset: 'Mono Pro',
    accent: '#ffffff', bg: '#0a0a0b', panel: '#141416', text: '#ffffff', panelAlpha: 78,
    grad: 'none', gradA: '#ff7eb3', gradB: '#4d9fff', gradAngle: 135, gradAnim: false, gradSpeed: 14,
    bgImage: '', bgDim: 35, bgBlur: 0, bgPos: 'center',
    font: 'Inter', fontCustom: '', fontUrl: '', fontWeight: 0, letterSpacing: 0,
    radius: 14, glass: 14, glow: 0, hover: false, scroll: false, hideNative: true, bgBright: 100, bgSat: 100,
    grain: 0, scan: 0, vignette: 0, hue: 0, sat: 100, bright: 100, contrast: 100,
    particles: 'none', pCount: 60, pSpeed: 100,
    rules: [], css: '',
  };

  // Стили нового интерфейса (pm_* — настройки плеера: цвет по обложке, фон, стекло, скругление)
  const PRESETS = {
    'Mono Pro': { accent: '#ffffff', bg: '#0a0a0b', panel: '#141416', text: '#ffffff', font: 'Inter', panelAlpha: 78, glass: 14, radius: 14, glow: 0, grain: 0, vignette: 0, hideNative: true, pm_dyn: true, pm_bgmode: 'cover', pm_glass: 80, pm_radius: 16, pm_grain: 0 },
    'По обложке': { accent: '#ff3b4a', bg: '#0b0709', panel: '#1a1216', text: '#ffffff', font: 'Inter', panelAlpha: 52, glass: 22, radius: 18, glow: 4, grain: 10, vignette: 35, hideNative: true, pm_dyn: true, pm_bgmode: 'cover', pm_glass: 100, pm_radius: 24 },
    'Sakura': { accent: '#ff8fb8', bg: '#1c0f17', panel: '#2e1824', text: '#fff0f6', font: 'Comfortaa', grad: 'Сакура', panelAlpha: 48, glass: 22, radius: 26, glow: 4, particles: 'sakura', pCount: 40, hideNative: true, pm_dyn: false, pm_bgmode: 'aurora', pm_glass: 110, pm_radius: 30 },
    'Tokyo Night': { accent: '#ff4fd8', bg: '#0a0614', panel: '#1a1030', text: '#fff4ff', font: 'Manrope', grad: 'Токио', gradAnim: true, panelAlpha: 46, glass: 24, radius: 22, glow: 12, particles: 'stars', pCount: 70, hideNative: true, pm_dyn: false, pm_bgmode: 'aurora', pm_glass: 110, pm_radius: 28 },
    'Aurora': { accent: '#4dffc3', bg: '#03120f', panel: '#0a2a26', text: '#eafff8', font: 'Manrope', grad: 'Аврора', gradAnim: true, panelAlpha: 46, glass: 26, radius: 24, glow: 8, particles: 'fireflies', pCount: 36, hideNative: true, pm_dyn: false, pm_bgmode: 'aurora', pm_glass: 110, pm_radius: 30 },
    'Miami': { accent: '#ff6ad5', bg: '#12062a', panel: '#2a0f4a', text: '#fff0fb', font: 'Unbounded', grad: 'Синтвейв', gradAnim: true, panelAlpha: 44, glass: 22, radius: 20, glow: 14, hideNative: true, pm_dyn: false, pm_bgmode: 'aurora', pm_glass: 100, pm_radius: 26 },
    'Blood Moon': { accent: '#ff3b3b', bg: '#0d0204', panel: '#2a080c', text: '#fff1f1', font: 'Inter', grad: 'Луна', panelAlpha: 46, glass: 22, radius: 18, glow: 10, grain: 12, vignette: 45, particles: 'fireflies', pCount: 26, hideNative: true, pm_dyn: false, pm_bgmode: 'aurora', pm_glass: 100, pm_radius: 24 },
    'Deep Space': { accent: '#8b7bff', bg: '#05030f', panel: '#150f35', text: '#efeaff', font: 'Manrope', grad: 'Туманность', gradAnim: true, panelAlpha: 44, glass: 26, radius: 24, glow: 10, particles: 'stars', pCount: 110, hideNative: true, pm_dyn: false, pm_bgmode: 'aurora', pm_glass: 120, pm_radius: 30 },
    'Gold Noir': { accent: '#ffd27a', bg: '#0a0805', panel: '#1c1508', text: '#fff6e0', font: 'Playfair Display', grad: 'Графит', panelAlpha: 56, glass: 18, radius: 14, glow: 6, grain: 14, vignette: 50, hideNative: true, pm_dyn: false, pm_bgmode: 'flat', pm_glass: 90, pm_radius: 18 },
    'Frozen': { accent: '#9fe8ff', bg: '#06121a', panel: '#10283a', text: '#eefaff', font: 'Inter', grad: 'Лёд', panelAlpha: 40, glass: 32, radius: 26, glow: 4, particles: 'snow', pCount: 80, hideNative: true, pm_dyn: false, pm_bgmode: 'aurora', pm_glass: 140, pm_radius: 32 },
  };


  // ================= СОСТОЯНИЕ / ЭЛЕМЕНТЫ =================
  const oldV3 = load('ym-theme-menu-v3', null);
  let state = { ...DEFAULT, ...(load(KEY, null) || (oldV3 ? { rules: oldV3.rules || [], css: oldV3.css || '', bgImage: oldV3.bgImage || '', fontUrl: oldV3.fontUrl || '' } : {})) };
  state.mode = 'basic';
  let userPresets = load(UKEY, {});
  let saveTimer = 0;
  const mk = (tag, props = {}, ...kids) => { const e = document.createElement(tag); Object.assign(e, props); kids.forEach(k => e.append(k)); return e; };
  const isOurs = el => !el || !el.closest || !!el.closest('#ymt-panel,#ymt-btn,#ymt-toast,#ymt-hl,#ymt-bg,#ymt-fx,#ymt-canvas,#ymt-player,#ymt-btn2');
  const themeStyle = mk('style', { id: 'ymt-theme-style' });
  const uiStyle = mk('style', { id: 'ymt-ui-style' });
  const bgLayer = mk('div', { id: 'ymt-bg' });
  const fxLayer = mk('div', { id: 'ymt-fx' });
  const cv = mk('canvas', { id: 'ymt-canvas' });
  const cx = cv.getContext('2d');
  const hl = mk('div', { id: 'ymt-hl' });
  const toastEl = mk('div', { id: 'ymt-toast' });
  const btn = mk('button', { id: 'ymt-btn', title: 'Оформление', textContent: '🎨' });
  const panel = mk('div', { id: 'ymt-panel' });

  const save = () => { clearTimeout(saveTimer); saveTimer = setTimeout(() => { if (!store(KEY, state)) toast('Не удалось сохранить: слишком большой файл'); }, 250); };
  let toastT = 0;
  function toast(msg) { toastEl.textContent = msg; toastEl.style.display = 'block'; clearTimeout(toastT); toastT = setTimeout(() => toastEl.style.display = 'none', 2800); }

  uiStyle.textContent = `
    @keyframes ymtGrad{0%{background-position:0% 50%}50%{background-position:100% 50%}100%{background-position:0% 50%}}
    #ymt-bg{position:fixed;inset:0;z-index:-1;pointer-events:none}
    #ymt-fx{position:fixed;inset:0;z-index:2147483000;pointer-events:none}
    #ymt-canvas{position:fixed;inset:0;z-index:2147483001;pointer-events:none}
    #ymt-hl{position:fixed;z-index:2147483645;pointer-events:none;display:none;outline:2px solid #ff3b7a;background:rgba(255,59,122,.15)}
    #ymt-toast{position:fixed;left:50%;bottom:28px;transform:translateX(-50%);z-index:2147483647;display:none;background:#222;color:#fff;
      padding:10px 16px;border-radius:12px;font:13px system-ui,sans-serif;box-shadow:0 8px 30px rgba(0,0,0,.5);border:1px solid #444}
    #ymt-btn{position:fixed;right:14px;top:50%;transform:translateY(-50%);z-index:2147483646;width:46px;height:46px;border-radius:50%;cursor:pointer;font-size:19px;padding:0;
      border:1px solid rgba(255,255,255,.22);background:rgba(22,12,15,.72);color:#fff;-webkit-backdrop-filter:blur(16px);backdrop-filter:blur(16px);
      box-shadow:0 8px 24px rgba(0,0,0,.45),0 0 0 3px color-mix(in srgb,var(--ac,#ff3b4a) 35%,transparent);transition:transform .15s}
    #ymt-btn:hover{transform:translateY(-50%) scale(1.1)}
    #ymt-btn{display:none!important}
    #ymt-panel{--ac:#ff3b4a;--on:#fff;position:fixed;right:14px;top:92px;bottom:14px;width:392px;max-width:calc(100vw - 28px);z-index:2147483647;display:none;flex-direction:column;
      background:linear-gradient(180deg,rgba(255,255,255,.08),rgba(255,255,255,.02)),rgba(17,10,13,.84);-webkit-backdrop-filter:blur(30px) saturate(1.6);backdrop-filter:blur(30px) saturate(1.6);
      border:1px solid rgba(255,255,255,.14);border-radius:22px;color:#f4f2f5;font:13px/1.4 Inter,"Segoe UI",system-ui,sans-serif;color-scheme:dark;
      box-shadow:0 24px 70px rgba(0,0,0,.6),inset 0 1px 0 rgba(255,255,255,.12);overflow:hidden}
    #ymt-panel.open{display:flex;animation:ymtPan .22s ease both}
    @keyframes ymtPan{from{opacity:0;transform:translateX(18px)}to{opacity:1;transform:none}}
    #ymt-panel *{box-sizing:border-box;font-family:inherit}
    #ymt-panel .hd{display:flex;justify-content:space-between;align-items:center;padding:16px 16px 10px}
    #ymt-panel .hd b{display:block;font-size:19px;font-weight:800;letter-spacing:-.02em}
    #ymt-panel .hd small{opacity:.5;font-size:11.5px}
    #ymt-panel .hd .x{all:unset;cursor:pointer;width:30px;height:30px;border-radius:50%;display:grid;place-items:center;background:rgba(255,255,255,.1);font-size:18px;line-height:1}
    #ymt-panel .hd .x:hover{background:rgba(255,255,255,.2)}
    #ymt-panel .tabs{display:flex;gap:6px;padding:2px 16px 12px;overflow-x:auto;scrollbar-width:none;flex:none}
    #ymt-panel .tabs::-webkit-scrollbar{display:none}
    #ymt-panel .tab{flex:none;border:0;background:rgba(255,255,255,.08);color:#d8d4da;border-radius:99px;padding:7px 14px;cursor:pointer;font-size:12.5px;font-weight:600;transition:background .15s}
    #ymt-panel .tab:hover{background:rgba(255,255,255,.15)}
    #ymt-panel .tab.on{background:var(--ac);color:var(--on)}
    #ymt-panel .bd{padding:2px 16px 18px;overflow:auto;flex:1;scrollbar-width:thin;scrollbar-color:rgba(255,255,255,.25) transparent}
    #ymt-panel .sec{display:none}#ymt-panel .sec.on{display:block;animation:ymtSec .2s ease both}
    @keyframes ymtSec{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}
    #ymt-panel .row{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:6px 0;padding:10px 12px;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.07);border-radius:14px}
    #ymt-panel .row>span{flex:1;min-width:0}
    #ymt-panel .row.select{flex-direction:column;align-items:stretch;gap:6px}
    #ymt-panel .row.range{flex-wrap:wrap;gap:8px 10px}
    #ymt-panel .row.range>input{flex:0 0 100%;order:3}
    #ymt-panel .row .v{font-style:normal;opacity:.6;font-size:11.5px;font-variant-numeric:tabular-nums}
    #ymt-panel .row.check{cursor:pointer}
    #ymt-panel .sw-in{position:absolute;opacity:0;pointer-events:none}
    #ymt-panel .sw{flex:none;width:42px;height:25px;border-radius:99px;background:rgba(255,255,255,.2);position:relative;transition:background .2s}
    #ymt-panel .sw::after{content:"";position:absolute;left:3px;top:3px;width:19px;height:19px;border-radius:50%;background:#fff;box-shadow:0 1px 4px rgba(0,0,0,.4);transition:transform .2s}
    #ymt-panel .sw-in:checked+.sw{background:var(--ac)}
    #ymt-panel .sw-in:checked+.sw::after{transform:translateX(17px)}
    #ymt-panel input[type=range]{-webkit-appearance:none;appearance:none;height:6px;border-radius:3px;outline:none;cursor:pointer;--p:50%;background:linear-gradient(90deg,var(--ac) var(--p),rgba(255,255,255,.18) var(--p))}
    #ymt-panel input[type=range]::-webkit-slider-thumb{-webkit-appearance:none;width:18px;height:18px;border-radius:50%;background:#fff;border:3px solid var(--ac);box-shadow:0 2px 8px rgba(0,0,0,.45)}
    #ymt-panel input[type=color]{-webkit-appearance:none;appearance:none;width:44px;height:28px;border:2px solid rgba(255,255,255,.3);border-radius:10px;padding:0;background:none;cursor:pointer;overflow:hidden}
    #ymt-panel input[type=color]::-webkit-color-swatch-wrapper{padding:0}#ymt-panel input[type=color]::-webkit-color-swatch{border:0;border-radius:7px}
    #ymt-panel select,#ymt-panel input[type=text],#ymt-panel textarea{background:rgba(0,0,0,.32);color:#f4f2f5;border:1px solid rgba(255,255,255,.14);border-radius:11px;padding:8px 10px;outline:none;font-size:12.5px}
    #ymt-panel select:focus,#ymt-panel input[type=text]:focus,#ymt-panel textarea:focus{border-color:var(--ac)}
    #ymt-panel textarea{width:100%;height:110px;font:12px monospace;resize:vertical}
    #ymt-panel input[type=text]{width:100%;margin:4px 0}
    #ymt-panel .chips{display:flex;flex-wrap:wrap;gap:8px;margin:8px 0 12px}
    #ymt-panel .b{border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.08);color:#fff;border-radius:99px;padding:8px 14px;cursor:pointer;font-size:12.5px;font-weight:600;transition:background .15s,transform .1s}
    #ymt-panel .b:hover{background:rgba(255,255,255,.17)}#ymt-panel .b:active{transform:scale(.97)}
    #ymt-panel .b.pri{background:var(--ac);color:var(--on);border-color:transparent}
    #ymt-panel .cards{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:8px 0 14px}
    #ymt-panel .card{all:unset;box-sizing:border-box;cursor:pointer;position:relative;border-radius:16px;overflow:hidden;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.1);transition:transform .15s,border-color .15s}
    #ymt-panel .card:hover{transform:translateY(-2px);border-color:rgba(255,255,255,.35)}
    #ymt-panel .card.on{border-color:var(--ac);box-shadow:0 0 0 2px var(--ac)}
    #ymt-panel .card .sw2{height:64px;position:relative}
    #ymt-panel .card .sw2 i{position:absolute;left:10px;top:10px;width:14px;height:14px;border-radius:50%;box-shadow:0 0 0 3px rgba(255,255,255,.25)}
    #ymt-panel .card .sw2 u{position:absolute;right:8px;top:8px;text-decoration:none;font-size:10px;font-weight:700;background:rgba(0,0,0,.45);padding:2px 7px;border-radius:99px}
    #ymt-panel .card .sw2 u:empty{display:none}
    #ymt-panel .card>span{display:block;padding:8px 11px 10px;font-weight:700;font-size:12.5px}
    #ymt-panel .card em{position:absolute;right:6px;bottom:6px;font-style:normal;width:20px;height:20px;border-radius:50%;background:rgba(0,0,0,.5);display:grid;place-items:center;color:#ff8d9b}
    #ymt-panel h4{margin:18px 0 8px;font-size:11px;opacity:.55;font-weight:700;text-transform:uppercase;letter-spacing:.09em}
    #ymt-panel .note{opacity:.6;font-size:11.5px;margin:6px 0}
    #ymt-panel .rule{display:flex;justify-content:space-between;gap:8px;background:rgba(0,0,0,.3);border-radius:10px;padding:7px 9px;margin:5px 0;font:11px monospace;word-break:break-all}
    #ymt-panel .rule button{border:0;background:none;color:#ff6b81;cursor:pointer;font-size:14px}
    /* атмосфера */
    #ymt-panel::before{content:"";position:absolute;inset:-30% -20% auto -20%;height:70%;pointer-events:none;z-index:0;opacity:.55;
      background:radial-gradient(40% 55% at 25% 30%,color-mix(in srgb,var(--ac) 55%,transparent),transparent 70%),radial-gradient(35% 50% at 80% 10%,color-mix(in srgb,var(--ac) 30%,transparent),transparent 70%);
      filter:blur(30px);animation:ymtDrift 14s ease-in-out infinite alternate}
    @keyframes ymtDrift{to{transform:translate(8%,10%) scale(1.15)}}
    #ymt-panel::after{content:"";position:absolute;inset:0;pointer-events:none;z-index:0;opacity:.07;mix-blend-mode:overlay;
      background-image:url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/></filter><rect width='100%25' height='100%25' filter='url(%23n)'/></svg>")}
    #ymt-panel>*{position:relative;z-index:1}
    #ymt-panel.open{animation:ymtPan .34s cubic-bezier(.2,1.15,.3,1) both}
    @keyframes ymtPan{from{opacity:0;transform:translateX(26px) scale(.97)}to{opacity:1;transform:none}}
    #ymt-panel .sec.on{animation:none}
    #ymt-panel .sec.on>*{animation:ymtIn .4s cubic-bezier(.2,.8,.2,1) both;animation-delay:calc(var(--i,0)*24ms)}
    @keyframes ymtIn{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:none}}
    #ymt-panel .row{transition:background .18s,border-color .18s,transform .18s}
    #ymt-panel .row:hover{background:rgba(255,255,255,.085);border-color:rgba(255,255,255,.17)}
    #ymt-panel .tabs{position:relative}
    #ymt-panel .tab{position:relative;z-index:1;transition:color .2s,background .2s}
    #ymt-panel .tab.on{background:transparent}
    #ymt-panel .tabs .ind{position:absolute;top:2px;height:calc(100% - 14px);left:0;width:0;border-radius:99px;background:linear-gradient(135deg,var(--ac),color-mix(in srgb,var(--ac) 70%,#000));
      box-shadow:0 4px 16px color-mix(in srgb,var(--ac) 55%,transparent);transition:left .38s cubic-bezier(.3,1.35,.5,1),width .38s cubic-bezier(.3,1.35,.5,1);pointer-events:none}
    #ymt-panel .sr{padding:0 16px 10px;flex:none}
    #ymt-panel .sr input{width:100%;background:rgba(0,0,0,.3);border:1px solid rgba(255,255,255,.12);border-radius:99px;padding:8px 14px 8px 34px;color:#f4f2f5;outline:none;font-size:12.5px;transition:border-color .2s,background .2s;
      background-image:url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%23ffffff99' stroke-width='2' stroke-linecap='round'><circle cx='11' cy='11' r='6.5'/><path d='M16 16l4.5 4.5'/></svg>");background-repeat:no-repeat;background-position:12px 50%}
    #ymt-panel .sr input:focus{border-color:var(--ac);background-color:rgba(0,0,0,.42)}
    #ymt-panel .bd.searching .sec{display:block!important}
    #ymt-panel .bd.searching .sec>*:not(.row):not(.cards){display:none!important}
    #ymt-panel .card.nm{display:none!important}
    #ymt-panel .row.nm{display:none!important}
    #ymt-panel .card .sw2{background-color:rgba(255,255,255,.05)}
    #ymt-panel .ft{flex:none;display:flex;justify-content:space-between;align-items:center;gap:8px;padding:9px 16px;font-size:11px;color:rgba(255,255,255,.5);border-top:1px solid rgba(255,255,255,.08);background:rgba(0,0,0,.18)}
    #ymt-panel .ft b{color:var(--ac);font-weight:700}
    #ymt-panel .ft kbd{font:inherit;background:rgba(255,255,255,.1);border-radius:5px;padding:1px 6px;margin:0 2px}
    #ymt-toast{background:rgba(20,12,15,.82);-webkit-backdrop-filter:blur(20px);backdrop-filter:blur(20px);border:1px solid rgba(255,255,255,.16);border-left:3px solid var(--ac,#ff3b4a);border-radius:14px;padding:11px 18px;font:500 13px Inter,"Segoe UI",system-ui,sans-serif;animation:ymtTo .35s cubic-bezier(.2,1.3,.4,1) both}
    @keyframes ymtTo{from{opacity:0;transform:translate(-50%,16px) scale(.94)}to{opacity:1;transform:translateX(-50%)}}
  `;

  const hasMedia = () => !!(state.bgImage || state.grad !== 'none');
  const alphaEff = () => Math.min(state.panelAlpha, hasMedia() ? 65 : (state.glass > 0 ? 85 : 100)) / 100;

  // ================= ДВИЖОК ПЕРЕКРАСКИ (не зависит от названий классов) =================
  const E = {
    cols: [], idx: new Map(), grads: [], gIdx: new Map(), orig: new WeakMap(),
    usedB: new Set(), usedT: new Set(), usedG: new Set(), usedF: new Set(), queue: new Set(), timer: 0, scanned: false,
    sheet: mk('style', { id: 'ymt-engine-style' }), stats: { proc: 0, bg: 0, txt: 0, grad: 0 }, errs: [], P: null,
  };
  const ATTRS = ['data-ymtb', 'data-ymtc', 'data-ymtg', 'data-ymta', 'data-ymtp', 'data-ymtf', 'data-ymts'];
  const SKIP = new Set(['SCRIPT', 'STYLE', 'LINK', 'META', 'HEAD', 'TITLE', 'NOSCRIPT', 'IMG', 'VIDEO', 'CANVAS', 'BR', 'SOURCE']);
  const SVG_SKIP = new Set(['defs', 'style', 'title', 'desc', 'lineargradient', 'radialgradient', 'stop', 'clippath', 'mask', 'filter', 'pattern', 'symbol', 'metadata']);
  const engineOn = () => state.enabled && state.mode !== 'basic';
  const colId = c => { const k = c.join(','); let i = E.idx.get(k); if (i == null) { i = E.cols.length; E.cols.push(c); E.idx.set(k, i); } return i; };

  function palette() {
    const s = state, bg = hex2rgb(s.bg), panel = hex2rgb(s.panel), text = hex2rgb(s.text), accent = hex2rgb(s.accent);
    E.P = { bg, panel, text, accent, p2: mixc(panel, text, .25), dh: rgb2hsl(...accent)[0] - 52 };
  }
  function ramp(L) {
    const P = E.P;
    if (L <= .04) return P.bg;
    if (L <= .14) return mixc(P.bg, P.panel, (L - .04) / .10);
    if (L <= .32) return mixc(P.panel, P.p2, (L - .14) / .18);
    return mixc(P.p2, P.text, (L - .32) / .68);
  }
  function mapBg(c, big) {
    const P = E.P, [r, g, b, a] = c, L = lum(r, g, b), [h, s, l] = rgb2hsl(r, g, b);
    if (L < .38 || s < .28) return { rgb: (big && L < .16) ? P.bg : ramp(L), a, acc: false };   // тёмные и серые = поверхности
    return { rgb: angDiff(h, 52) < 30 ? P.accent : hsl2rgb(h + P.dh, s, l), a, acc: true };
  }
  function mapText(c) {
    const P = E.P, [r, g, b, a] = c, L = lum(r, g, b), [h, s, l] = rgb2hsl(r, g, b);
    if (s >= .4 && L >= .25) return { rgb: angDiff(h, 52) < 30 ? P.accent : hsl2rgb(h + P.dh, s, l), a, acc: true };
    return { rgb: L > .6 ? P.text : mixc(P.panel, P.text, L), a, acc: false };
  }

  function genRules() {
    if (!engineOn()) { E.sheet.textContent = ''; return; }
    palette();
    const media = hasMedia(), af = alphaEff(), out = [];
    const rgba = (rgb, a) => `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${+a.toFixed(3)})`;
    E.usedB.forEach(key => {
      const m = /^(\d+)(B?)(h?)$/.exec(key); if (!m) return;
      const big = !!m[2], hov = !!m[3], r = mapBg(E.cols[+m[1]], big); let a = r.a, val;
      if (big && !r.acc && media) val = 'transparent';
      else { if (!r.acc && !big) a *= af; val = rgba(r.rgb, a); }
      out.push(`[data-ymtb="${key}"]${hov ? ':not(:hover)' : ''}{background-color:${val}!important}`);
    });
    E.usedT.forEach(key => {
      const k = key[0], id = +key.slice(1); let val;
      if (k === 't') { const r = mapText(E.cols[id]); val = rgba(r.rgb, r.a); }
      else { const r = mapBg(E.cols[id], false); val = lum(...r.rgb) > .6 ? '#000' : '#fff'; }
      out.push(`[data-ymtc="${key}"]{color:${val}!important}`);
    });
    E.usedG.forEach(id => {
      const mapped = E.grads[id].replace(/rgba?\([^)]*\)/g, tok => { const c = parseCol(tok); if (!c) return tok; const r = mapBg(c, false); return rgba(r.rgb, r.a); });
      out.push(`[data-ymtg="${id}"]{background-image:${mapped}!important}`);
    });
    E.usedF.forEach(key => {
      const id = +key.slice(1), r = mapBg(E.cols[id], false);
      out.push(`[data-ymt${key[0]}="${id}"]{${key[0] === 'f' ? 'fill' : 'stroke'}:${rgba(r.rgb, r.a)}!important}`);
    });
    E.sheet.textContent = out.join('\n');
  }

  // SVG-иконки: перекрашиваем только цветные (акцентные) fill/stroke; серые и белые идут через currentColor
  function processSvg(list) {
    const rd = [];
    list.forEach(el => {
      ['data-ymtf', 'data-ymts', 'data-ymta'].forEach(a => { if (el.hasAttribute(a)) el.removeAttribute(a); });
    });
    list.forEach(el => { const cs = getComputedStyle(el); rd.push({ el, f: parseCol(cs.fill), s: parseCol(cs.stroke) }); });
    rd.forEach(({ el, f, s }) => {
      let acc = false;
      [['f', f], ['s', s]].forEach(([k, c]) => {
        if (!c || c[3] < .05) return;
        const [, sat] = rgb2hsl(c[0], c[1], c[2]), L = lum(c[0], c[1], c[2]);
        if (sat >= .4 && L >= .25) { const key = k + colId(c); E.usedF.add(key); el.setAttribute('data-ymt' + k, key.slice(1)); acc = true; E.stats.svg = (E.stats.svg || 0) + 1; }
      });
      if (acc) el.setAttribute('data-ymta', '1');
    });
  }


  // ---------- поиск «родного» фона и свечения приложения ----------
  const WIN = () => innerWidth * innerHeight;
  function layerInfo(el) {   // что это за слой: для авто-скрытия и для списка слоёв
    const r = el.getBoundingClientRect(), a = r.width * r.height / WIN();
    const cs = getComputedStyle(el), why = [], tag = el.tagName;
    const bi = cs.backgroundImage || '';
    if (tag === 'CANVAS') why.push('canvas');
    if (tag === 'VIDEO') why.push('video');
    if (/svg/i.test(tag) && !(el.parentNode instanceof SVGElement)) why.push('svg');
    if (tag === 'IMG') why.push('img');
    if (/blur\(/.test(cs.filter)) why.push('blur');
    if (cs.mixBlendMode && cs.mixBlendMode !== 'normal') why.push('blend:' + cs.mixBlendMode);
    if (bi.indexOf('url(') > -1) why.push('bg-image');
    if (/(radial|conic)-gradient/.test(bi)) why.push('radial');
    else if (bi.indexOf('gradient(') > -1) why.push('gradient');
    let pse = false;
    ['::before', '::after'].forEach(ps => {
      const p = getComputedStyle(el, ps);
      if (p.content !== 'none' && p.content !== 'normal' && (/blur\(/.test(p.filter) || /gradient\(|url\(/.test(p.backgroundImage))) pse = true;
    });
    if (pse) why.push('::pseudo');
    return { a, why, cs };
  }
  function nativeKind(el) {
    const rr = el.getBoundingClientRect();
    if (rr.width * rr.height < WIN() * .06) return null;   // дёшево отсеиваем мелочь до getComputedStyle
    const { a, why, cs } = layerInfo(el), tag = el.tagName;
    if (a < .06) return null;
    if (tag === 'CANVAS' || tag === 'VIDEO') return 'm';
    if (why.includes('blur')) return 'm';
    if (a >= .15 && why.some(w => w.startsWith('blend:')) && tag !== 'IMG') return 'm';
    if (a >= .2 && /svg/i.test(tag)) return 'm';
    if (tag !== 'IMG' && a >= .25 && why.includes('bg-image')) return 'b';
    if (a >= .10 && why.includes('radial') && !el.textContent.trim()) return 'g';
    if (a >= .10 && why.includes('::pseudo')) return 'p';
    return null;
  }
  function markNative(list) {
    list.forEach(el => {
      if (el.nodeType !== 1 || !el.isConnected || isOurs(el) || el === document.documentElement || el === document.body) return;
      if (el instanceof SVGElement && el.tagName.toLowerCase() !== 'svg') return;
      const k = nativeKind(el);
      if (k) el.setAttribute('data-ymtn', k); else if (el.hasAttribute('data-ymtn')) el.removeAttribute('data-ymtn');
    });
  }

  function processBatch(list) {
    const svgs = list.filter(el => el.nodeType === 1 && el.isConnected && el instanceof SVGElement && el.tagName !== 'svg' && !SVG_SKIP.has(el.tagName.toLowerCase()) && !isOurs(el));
    if (svgs.length) processSvg(svgs);
    if (state.hideNative) markNative(list);
    const els = list.filter(el => el.nodeType === 1 && el.isConnected && !SKIP.has(el.tagName) && !(el instanceof SVGElement) && !isOurs(el));
    els.forEach(el => ATTRS.forEach(a => { if (el.hasAttribute(a)) el.removeAttribute(a); }));
    const W = innerWidth * innerHeight, rd = [];
    els.forEach(el => {
      const cs = getComputedStyle(el), r = el.getBoundingClientRect();
      rd.push({ el, bg: parseCol(cs.backgroundColor), col: parseCol(cs.color), bi: cs.backgroundImage, area: r.width * r.height, ptr: cs.cursor === 'pointer' });
    });
    rd.forEach(({ el, bg, col, bi, area, ptr }) => {
      E.stats.proc++;
      let acc = false, pan = false;
      if (bg && bg[3] > .04) {
        const big = area >= W * .05, key = colId(bg) + (big ? 'B' : '') + (ptr && !big ? 'h' : '');
        E.usedB.add(key); el.setAttribute('data-ymtb', key); E.stats.bg++;
        const m = mapBg(bg, big); if (m.acc) acc = true; else if (!big && area > 6000 && bg[3] > .5) pan = true;
      }
      if (bi && bi.indexOf('gradient(') > -1 && bi.indexOf('url(') < 0) {
        let id = E.gIdx.get(bi); if (id == null) { id = E.grads.length; E.grads.push(bi); E.gIdx.set(bi, id); }
        E.usedG.add(id); el.setAttribute('data-ymtg', id); E.stats.grad++;
      }
      if (col) {
        const par = el.parentElement, pc = par ? E.orig.get(par) : null;
        E.orig.set(el, col);
        const direct = !(pc && pc.join() === col.join()) || /^(BUTTON|A|INPUT|TEXTAREA|SELECT|LABEL)$/.test(el.tagName) ||
          [...el.childNodes].some(n => (n.nodeType === 3 && n.nodeValue.trim()) || n.nodeName === 'svg');
        if (direct) {
          const L = lum(col[0], col[1], col[2]), own = bg && bg[3] > .5; let key = null;
          if (L < .25 && own) key = 'd' + colId(bg);
          else if (L >= .2 || own) { key = 't' + colId(col); if (mapText(col).acc) acc = true; }
          if (key) { E.usedT.add(key); el.setAttribute('data-ymtc', key); E.stats.txt++; }
        }
      }
      if (acc) el.setAttribute('data-ymta', '1');
      if (pan) el.setAttribute('data-ymtp', '1');
    });
    genRules();
  }
  function runQueue() {
    E.timer = 0;
    if (!engineOn()) { E.queue.clear(); E.scanned = false; return; }
    const batch = [];
    for (const el of E.queue) { batch.push(el); E.queue.delete(el); if (batch.length >= 400) break; }
    try { processBatch(batch); } catch (e) { E.errs.push(String(e && e.message || e)); }
    if (E.queue.size) E.timer = setTimeout(runQueue, 16);
  }
  const enqueue = el => { E.queue.add(el); if (!E.timer) E.timer = setTimeout(runQueue, 40); };
  function scanAll() { E.scanned = true; enqueue(document.documentElement); document.querySelectorAll('*').forEach(enqueue); }
  const mo = new MutationObserver(muts => {
    if (!engineOn()) return;
    for (const m of muts) {
      if (m.type === 'childList') m.addedNodes.forEach(n => { if (n.nodeType === 1 && !isOurs(n)) { enqueue(n); n.querySelectorAll('*').forEach(enqueue); } });
      else if (!isOurs(m.target)) enqueue(m.target);
    }
  });

  // ================= CSS ТЕМЫ =================
  const gradCss = () => state.grad === 'none' ? '' : state.grad === 'custom' ? `linear-gradient(${state.gradAngle}deg,${state.gradA},${state.gradB})` : (GRADS[state.grad] || '');
  const APP = 'body *:not([id^="ymt-"]):not([id^="ymt-"] *)';

  function buildCSS() {
    const s = state; if (!s.enabled) return '';
    const media = hasMedia(), alpha = alphaEff(), pal = alpha < 1 ? hexToRgba(s.panel, alpha) : s.panel, bgv = media ? 'transparent' : s.bg;
    let c = `:root{--ymt-accent:${s.accent};
      --ym-background-color-primary-enabled-content:${bgv}!important;--ym-background-color-primary-enabled-basic:${bgv}!important;
      --ym-background-color-secondary-enabled-content:${pal}!important;--ym-background-color-secondary-enabled-basic:${pal}!important;
      --ym-controls-color-primary-default-enabled:${s.accent}!important;--ym-controls-color-primary-default-hovered:${s.accent}!important;
      --ym-controls-color-primary-text-enabled:${s.accent}!important;--ym-logo-color-primary-variant:${s.accent}!important;
      --ym-font-color-primary:${s.text}!important;}
      html{background-color:${s.bg}!important}
      body{background-color:${media ? 'transparent' : s.bg}!important}
      input[type="range"]{accent-color:${s.accent}}`;
    if (s.mode === 'hard') {
      c += `[class*="PageRoot"],[class*="Layout_root"],[class*="Content_root"]{background-color:${media ? 'transparent' : s.bg}!important;color:${s.text}!important}
        [class*="Navbar"],[class*="Sidebar"],[class*="PlayerBar"],[class*="Player_root"],[class*="Modal_"],[class*="Popup"],[class*="Menu_"]{background-color:${pal}!important;color:${s.text}!important}`;
    }
    if (s.fontUrl) c += `@font-face{font-family:"YMTCustom";src:url("${s.fontUrl}")}`;
    const fam = s.fontCustom || (s.font === '__custom' ? 'YMTCustom' : s.font);
    if (fam) c += `html,body,${APP}{font-family:"${fam}",system-ui,sans-serif!important}`;
    if (s.fontWeight > 0) c += `${APP}{font-weight:${s.fontWeight}!important}`;
    if (s.letterSpacing !== 0) c += `${APP}{letter-spacing:${s.letterSpacing}px!important}`;
    if (s.hideNative) c += `html body [data-ymtn="m"]{opacity:0!important}html body [data-ymtn="b"],html body [data-ymtn="g"]{background-image:none!important}html body [data-ymtn="p"]::before,html body [data-ymtn="p"]::after{opacity:0!important;background-image:none!important;filter:none!important}`;
    if (s.radius > 0) c += `[data-ymtp]{border-radius:${s.radius}px!important}`;
    if (s.glass > 0) c += `[data-ymtp]{backdrop-filter:blur(${s.glass}px)!important}`;
    if (s.glow > 0) c += `[data-ymta]{text-shadow:0 0 ${s.glow}px ${s.accent};filter:drop-shadow(0 0 ${Math.max(1, Math.round(s.glow / 2))}px ${s.accent})}`;
    if (s.hover) c += `body img{transition:transform .25s ease}body img:hover{transform:scale(1.06)}`;
    if (s.scroll) c += `::-webkit-scrollbar{width:8px;height:8px}::-webkit-scrollbar-thumb{background:${s.accent};border-radius:8px}::-webkit-scrollbar-track{background:transparent}`;
    if (s.flat) c += `${APP}{box-shadow:none!important;outline:none!important;border-color:transparent!important}`;
    if (s.hue || s.sat !== 100 || s.bright !== 100 || s.contrast !== 100)
      c += `body>*:not([id^="ymt-"]){filter:hue-rotate(${s.hue}deg) saturate(${s.sat}%) brightness(${s.bright}%) contrast(${s.contrast}%)}`;
    (s.rules || []).forEach(r => {
      const decl = r.css.split(';').map(x => x.trim()).filter(Boolean).map(x => x + '!important').join(';');
      c += `${r.sel}{${decl}}`;
    });
    return c + '\n' + (s.css || '');
  }

  function renderBg() {
    const s = state;
    if (!(s.enabled && hasMedia())) { bgLayer.style.cssText = 'display:none'; return; }
    const layers = [];
    if (s.bgImage) { const d = s.bgDim / 100; layers.push(`linear-gradient(rgba(0,0,0,${d}),rgba(0,0,0,${d}))`, `url("${s.bgImage}")`); }
    const g = gradCss(); if (g) layers.push(g);
    const anim = s.gradAnim && !s.bgImage && g;
    bgLayer.style.cssText = `display:block;background:${layers.join(',')};background-size:${anim ? '300% 300%' : 'cover'};background-position:${s.bgPos};background-repeat:no-repeat;` +
      `filter:${s.bgBlur > 0 ? `blur(${s.bgBlur}px) ` : ''}brightness(${s.bgBright}%) saturate(${s.bgSat}%);` + (s.bgBlur > 0 ? 'transform:scale(1.08);' : '') + (anim ? `animation:ymtGrad ${s.gradSpeed}s ease infinite;` : '');
  }
  function renderFx() {
    const s = state, l = [];
    if (s.enabled) {
      if (s.vignette > 0) l.push(`radial-gradient(ellipse at center,transparent 55%,rgba(0,0,0,${s.vignette / 100}) 100%)`);
      if (s.scan > 0) l.push(`repeating-linear-gradient(0deg,rgba(0,0,0,${s.scan / 100}) 0,rgba(0,0,0,${s.scan / 100}) 1px,transparent 1px,transparent 3px)`);
      if (s.grain > 0) l.push(`url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2'/></filter><rect width='100%25' height='100%25' filter='url(%23n)' opacity='${(s.grain / 100).toFixed(2)}'/></svg>")`);
    }
    fxLayer.style.cssText = l.length ? `display:block;background:${l.join(',')}` : 'display:none';
  }
  const loadedFonts = new Set();
  function ensureFont() {
    const f = FONTS.find(x => x[1] === state.font);
    if (!f || f[2] === 's' || loadedFonts.has(f[1])) return;
    loadedFonts.add(f[1]);
    document.head.appendChild(mk('link', { rel: 'stylesheet', href: `https://fonts.googleapis.com/css2?family=${f[1].replace(/ /g, '+')}${f[2] === 'g' ? ':wght@400;700' : ''}&display=swap` }));
  }

  // ================= ЧАСТИЦЫ =================
  let raf = 0, parts = [];
  const resizeCv = () => { cv.width = innerWidth; cv.height = innerHeight; };
  addEventListener('resize', resizeCv);
  function newPart(init) {
    const W = cv.width, H = cv.height, r = Math.random, t = state.particles;
    const p = { x: r() * W, y: init ? r() * H : -10, r: 1 + r() * 3, vx: -.3 + r() * .6, vy: .5 + r() * 1.2, a: .5 + r() * .5, t: r() * 6, rot: r() * 6, tw: r() * 6, len: 10 + r() * 15 };
    if (t === 'sakura') { p.r = 3 + r() * 4; p.vx = .3 + r() * .8; p.vy = .6 + r(); }
    if (t === 'rain') { p.vy = 10 + r() * 8; p.vx = -1.5; }
    if (t === 'fireflies') { p.r = 1.5 + r() * 2; p.vx = (r() - .5) * .6; p.vy = (r() - .5) * .6; }
    if (t === 'bubbles') { p.r = 3 + r() * 10; p.vy = -(.4 + r()); p.y = init ? r() * H : H + 10; p.a = .2 + r() * .3; }
    return p;
  }
  function drawPart(p, k) {
    const t = state.particles, W = cv.width, H = cv.height, TAU = 6.283;
    cx.globalAlpha = 1;
    if (t === 'snow') {
      p.t += .02 * k; p.x += (p.vx + Math.sin(p.t) * .4) * k; p.y += p.vy * k; if (p.y > H + 10) { p.y = -10; p.x = Math.random() * W; }
      cx.globalAlpha = p.a; cx.fillStyle = '#fff'; cx.beginPath(); cx.arc(p.x, p.y, p.r, 0, TAU); cx.fill();
    } else if (t === 'sakura') {
      p.t += .03 * k; p.x += (p.vx + Math.sin(p.t)) * k * .8; p.y += p.vy * k; p.rot += .02 * k;
      if (p.y > H + 15 || p.x > W + 15) { p.y = -15; p.x = Math.random() * W - 50; }
      cx.save(); cx.translate(p.x, p.y); cx.rotate(p.rot); cx.globalAlpha = .8; cx.fillStyle = '#ffb7d5';
      cx.beginPath(); cx.ellipse(0, 0, p.r, p.r * .6, 0, 0, TAU); cx.fill(); cx.restore();
    } else if (t === 'stars') {
      p.tw += .04 * k; cx.globalAlpha = .3 + .7 * Math.abs(Math.sin(p.tw)); cx.fillStyle = '#fff'; cx.beginPath(); cx.arc(p.x, p.y, p.r * .6, 0, TAU); cx.fill();
    } else if (t === 'rain') {
      p.y += p.vy * k; p.x += p.vx * k; if (p.y > H) { p.y = -20; p.x = Math.random() * W; }
      cx.globalAlpha = .35; cx.strokeStyle = state.accent; cx.lineWidth = 1; cx.beginPath(); cx.moveTo(p.x, p.y); cx.lineTo(p.x + p.vx * 2, p.y + p.len); cx.stroke();
    } else if (t === 'fireflies') {
      p.t += .03 * k; p.x += p.vx * k + Math.sin(p.t) * .3; p.y += p.vy * k + Math.cos(p.t) * .3;
      if (p.x < 0) p.x = W; if (p.x > W) p.x = 0; if (p.y < 0) p.y = H; if (p.y > H) p.y = 0;
      cx.globalAlpha = .4 + .6 * Math.abs(Math.sin(p.t)); cx.fillStyle = state.accent; cx.shadowColor = state.accent; cx.shadowBlur = 12;
      cx.beginPath(); cx.arc(p.x, p.y, p.r, 0, TAU); cx.fill(); cx.shadowBlur = 0;
    } else if (t === 'bubbles') {
      p.y += p.vy * k; p.x += Math.sin(p.y / 30) * .3; if (p.y < -20) { p.y = H + 20; p.x = Math.random() * W; }
      cx.globalAlpha = p.a; cx.strokeStyle = state.accent; cx.lineWidth = 1.5; cx.beginPath(); cx.arc(p.x, p.y, p.r, 0, TAU); cx.stroke();
    }
  }
  function loop() {
    if (!state.enabled || state.particles === 'none') { cx.clearRect(0, 0, cv.width, cv.height); raf = 0; return; }
    cx.clearRect(0, 0, cv.width, cv.height);
    const k = state.pSpeed / 100; for (const p of parts) drawPart(p, k);
    raf = requestAnimationFrame(loop);
  }
  function setParticles() {
    cancelAnimationFrame(raf); raf = 0; parts = []; resizeCv(); cx.clearRect(0, 0, cv.width, cv.height);
    if (!state.enabled || state.particles === 'none') { cv.style.display = 'none'; return; }
    cv.style.display = 'block';
    for (let i = 0; i < state.pCount; i++) parts.push(newPart(true));
    raf = requestAnimationFrame(loop);
  }

  // ================= ПРИМЕНЕНИЕ =================
  function applyAll(changed) {
    try {
      themeStyle.textContent = buildCSS();
      const rk = [hasMedia(), state.hideNative, state.mode, state.enabled].join();
      if (rk !== E.rk) { E.rk = rk; E.scanned = false; }
      genRules();
      if (engineOn() && !E.scanned) scanAll();
      else if (!engineOn() && state.hideNative && state.enabled && !E.scanned) scanAll();
      if (!engineOn()) E.scanned = false;
      renderBg(); renderFx(); ensureFont();
      toastEl.style.setProperty('--ac', state.accent); ftName.textContent = state.preset || 'свой'; panel.style.setProperty('--ac', state.accent); panel.style.setProperty('--on', onColor(state.accent)); btn.style.setProperty('--ac', state.accent);
      if (!changed || ['particles', 'pCount', 'enabled'].includes(changed)) setParticles();
    } catch (e) { E.errs.push(String(e && e.message || e)); toast('Ошибка: ' + (e && e.message)); }
  }

  // ================= ПАНЕЛЬ =================
  const C = (k, l, w) => ({ t: 'color', k, l, w }), K = (k, l, w) => ({ t: 'check', k, l, w });
  const R = (k, l, min, max, w, step = 1) => ({ t: 'range', k, l, min, max, w, step });
  const S = (k, l, o, w) => ({ t: 'select', k, l, o, w });
  const fontOpts = [...FONTS.map(f => [f[1], f[0] + (f[2] !== 's' ? ' (web)' : '')]), ['__custom', 'Свой файл (загрузить ниже)']];

  const SCHEMA = {
    'Цвета': [
      K('enabled', 'Тема включена'),
      S('mode', 'Режим', [['auto', 'Авто: перекрашивает всё (рекомендую)'], ['hard', 'Авто + жёстко по классам'], ['basic', 'Базовый: только фон']]),
      C('accent', 'Акцент (жёлтый → твой цвет)'), C('bg', 'Фон'), C('panel', 'Панели'), C('text', 'Текст'),
      R('panelAlpha', 'Прозрачность панелей, %', 20, 100),
      K('flat', 'Убрать все контуры и тени'),
    ],
    'Фон': [
      S('grad', 'Градиент', GRAD_OPTS),
      C('gradA', 'Цвет 1', s => s.grad === 'custom'), C('gradB', 'Цвет 2', s => s.grad === 'custom'),
      R('gradAngle', 'Угол', 0, 360, s => s.grad === 'custom'),
      K('hideNative', 'Убрать родной фон приложения (фон трека)'),
      R('bgBright', 'Яркость фона, %', 40, 200, s => hasMedia()),
      R('bgSat', 'Насыщенность фона, %', 0, 250, s => hasMedia()),
      K('gradAnim', 'Анимация градиента', s => s.grad !== 'none'),
      R('gradSpeed', 'Скорость, сек', 3, 40, s => s.grad !== 'none' && s.gradAnim),
      '#bgimg',
      R('bgDim', 'Затемнение картинки, %', 0, 90, s => !!s.bgImage),
      R('bgBlur', 'Размытие фона, px', 0, 30, s => !!s.bgImage || s.grad !== 'none'),
      S('bgPos', 'Положение картинки', [['center', 'По центру'], ['top', 'Сверху'], ['bottom', 'Снизу'], ['left', 'Слева'], ['right', 'Справа']], s => !!s.bgImage),
    ],
    'Шрифт': [
      S('font', 'Шрифт', fontOpts), '#fontfile', '#fontcustom',
      S('fontWeight', 'Толщина', [[0, 'Как в приложении'], [300, 'Тонкий'], [400, 'Обычный'], [500, 'Средний'], [600, 'Полужирный'], [700, 'Жирный'], [800, 'Очень жирный']]),
      R('letterSpacing', 'Межбуквенный, px', -1, 6, null, 0.5), '#fontnote',
    ],
    'Эффекты': [
      S('particles', 'Частицы', [['none', 'Нет'], ['snow', 'Снег'], ['sakura', 'Лепестки сакуры'], ['stars', 'Звёзды'], ['rain', 'Дождь'], ['fireflies', 'Светлячки'], ['bubbles', 'Пузырьки']]),
      R('pCount', 'Количество', 10, 200, s => s.particles !== 'none'),
      R('pSpeed', 'Скорость, %', 20, 300, s => s.particles !== 'none'),
      R('glow', 'Неоновое свечение акцентов', 0, 30),
      R('glass', 'Стекло (размытие панелей)', 0, 30),
      R('grain', 'Зерно плёнки', 0, 40), R('scan', 'Линии CRT', 0, 60), R('vignette', 'Виньетка', 0, 90),
      R('hue', 'Сдвиг оттенка, °', 0, 360), R('sat', 'Насыщенность, %', 0, 200),
      R('bright', 'Яркость, %', 40, 160), R('contrast', 'Контраст, %', 50, 160),
      R('radius', 'Скругление панелей, px', 0, 40),
      K('hover', 'Увеличение картинок при наведении'), K('scroll', 'Цветной скроллбар'),
    ],
  };

  const tabs = mk('div', { className: 'tabs' }), body = mk('div', { className: 'bd' });
  const sections = {}, tabBtns = {};
const tabInd = mk('i', { className: 'ind' }); tabs.append(tabInd);
  const searchInp = mk('input', { type: 'text', placeholder: 'Найти настройку…' });
  const ftName = mk('b', { textContent: 'Machine' });
  panel.append(mk('div', { className: 'hd' }, mk('div', {}, mk('b', { textContent: 'Оформление' }), mk('small', { textContent: 'стили · цвета · фон · шрифты' })), mk('button', { className: 'x', textContent: '×', title: 'Закрыть (Esc)', onclick: () => panel.classList.remove('open') })),
    mk('div', { className: 'sr' }, searchInp), tabs, body,
    mk('div', { className: 'ft' }, mk('span', {}, 'Стиль: ', ftName), mk('span', {}, mk('kbd', { textContent: 'F9' }), 'меню', mk('kbd', { textContent: 'F8' }), 'плеер', mk('kbd', { textContent: 'Esc' }), 'закрыть')));
  function moveInd() {
    const on = tabs.querySelector('.tab.on'); if (!on || !panel.classList.contains('open')) return;
    tabInd.style.left = on.offsetLeft + 'px'; tabInd.style.width = on.offsetWidth + 'px';
    const want = on.offsetLeft - (tabs.clientWidth - on.offsetWidth) / 2; try { tabs.scrollTo({ left: Math.max(0, want), behavior: 'smooth' }); } catch (e) { tabs.scrollLeft = Math.max(0, want); }
  }
  function doSearch() {
    const q = searchInp.value.trim().toLowerCase();
    body.classList.toggle('searching', !!q);
    body.querySelectorAll('.row,.card').forEach(r => r.classList.toggle('nm', !!q && !(r.textContent || '').toLowerCase().includes(q)));
  }
  searchInp.addEventListener('input', doSearch);
  new MutationObserver(() => { if (panel.classList.contains('open')) { setTimeout(moveInd, 30); } else if (searchInp.value) { searchInp.value = ''; doSearch(); } }).observe(panel, { attributes: true, attributeFilter: ['class'] });
  function addTab(name, idx) {
    const sec = mk('div', { className: 'sec' }); sections[name] = sec; body.append(sec);
    const b = mk('button', { className: 'tab', textContent: name, onclick: () => switchTab(name) }); tabBtns[name] = b;
    const ref = idx != null ? tabs.children[idx + 1] : null; if (ref) tabs.insertBefore(b, ref); else tabs.append(b);
    return sec;
  }
  function switchTab(name) { Object.keys(sections).forEach(n => { sections[n].classList.toggle('on', n === name); tabBtns[n].classList.toggle('on', n === name); });
    if (searchInp.value) { searchInp.value = ''; doSearch(); }
    [...(sections[name] ? sections[name].children : [])].forEach((c, i) => c.style.setProperty('--i', Math.min(i, 14)));
    body.scrollTop = 0; requestAnimationFrame(moveInd); try { localStorage.setItem('ym-theme-tab', name); } catch (e) {} }
  const fillRange = el => { const mn = +el.min || 0, mx = +el.max || 100; el.style.setProperty('--p', (100 * ((+el.value) - mn) / ((mx - mn) || 1)) + '%'); };

  function mkRow(d) {
    const r = mk('label', { className: 'row ' + (d.t || '') }); r._d = d; let inp;
    if (d.t === 'select') { inp = mk('select'); d.o.forEach(([v, n]) => inp.append(mk('option', { value: v, textContent: n }))); }
    else { inp = mk('input', { type: d.t === 'check' ? 'checkbox' : d.t }); if (d.t === 'range') { inp.min = d.min; inp.max = d.max; inp.step = d.step || 1; } if (d.t === 'check') inp.className = 'sw-in'; }
    inp.dataset.k = d.k; r.append(mk('span', { textContent: d.l }));
    if (d.t === 'range') r.append(mk('em', { className: 'v' }));
    r.append(inp);
    if (d.t === 'check') r.append(mk('i', { className: 'sw' }));
    return r;
  }
  const pickFile = (accept, cb) => { const i = mk('input', { type: 'file', accept }); i.onchange = () => { if (i.files[0]) cb(i.files[0]); }; i.click(); };
  const readURL = f => new Promise(res => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(f); });
  async function shrinkImage(f) {
    const url = await readURL(f); if (f.type === 'image/gif') return url;
    return new Promise(res => {
      const im = new Image();
      im.onload = () => { const sc = Math.min(1, 1920 / Math.max(im.width, im.height)), c = mk('canvas'); c.width = Math.round(im.width * sc); c.height = Math.round(im.height * sc); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); res(c.toDataURL('image/jpeg', .82)); };
      im.onerror = () => res(url); im.src = url;
    });
  }

// --- «Стили»
  const secThemes = addTab('Стили');
  const presetBox = mk('div', { className: 'cards' }), userBox = mk('div', { className: 'cards' });
  function applyPreset(p, name) {
    const cur = PRESETS[state.preset];
    const keep = { rules: state.rules, css: state.css, bgImage: state.bgImage, fontUrl: state.fontUrl, mode: 'basic' };
    Object.keys(state).forEach(k => { if (k.indexOf('pm_') === 0) keep[k] = state[k]; });
    if (cur && cur.bgImage && state.bgImage === cur.bgImage && !p.bgImage) keep.bgImage = '';   // фото прошлого стиля не тянем в новый
    if (p.bgImage) { const im = new Image(); im.onerror = () => toast('Фото не загрузилось: приложение или сеть блокируют внешние картинки. Стиль применён без него.'); im.src = p.bgImage; }
    state = { ...DEFAULT, ...keep, ...p, enabled: true, preset: name || '' }; syncInputs(); applyAll(); save(); renderPresets();
  }
  const thumbIO = 'IntersectionObserver' in window ? new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting) return; const el = e.target; thumbIO.unobserve(el);
    el.style.backgroundImage = 'linear-gradient(180deg,rgba(0,0,0,.05),rgba(0,0,0,.45)),url("' + el.dataset.ph + '"),' + el.style.backgroundImage;
    el.style.backgroundSize = 'cover,cover,auto,auto,auto'; el.style.backgroundPosition = 'center';
  }), { root: null, rootMargin: '120px' }) : null;
  const lazyThumb = el => { if (thumbIO) thumbIO.observe(el); };   // фото-превью грузятся только когда карточка видна
  function card(name, p, onDel) {
    const sw = mk('div', { className: 'sw2', style: `background:radial-gradient(90% 120% at 12% 110%,${hexToRgba(p.accent || DEFAULT.accent, .95)},transparent 62%),radial-gradient(70% 90% at 100% 0%,${hexToRgba(p.accent || DEFAULT.accent, .35)},transparent 65%),linear-gradient(135deg,${p.bg || DEFAULT.bg},${p.panel || DEFAULT.panel})` },
      mk('i', { style: `background:${p.accent || DEFAULT.accent}` }), mk('u', { textContent: p.pm_dyn ? 'авто' : '' }));
    const c = mk('button', { className: 'card' + (state.preset === name ? ' on' : '') }, sw, mk('span', { textContent: name }));
    if (p.bgImage) { sw.dataset.ph = p.bgImage.replace('w=1920', 'w=420'); lazyThumb(sw); }
    c.onclick = () => applyPreset(p, name);
    if (onDel) { const x = mk('em', { textContent: '×', title: 'Удалить' }); x.onclick = e => { e.stopPropagation(); onDel(); }; c.append(x); }
    return c;
  }
  function renderPresets() {
    presetBox.replaceChildren(...Object.entries(PRESETS).map(([n, p]) => card(n, p)));
    userBox.replaceChildren(...Object.entries(userPresets).map(([n, p]) => card(n, p, () => { delete userPresets[n]; store(UKEY, userPresets); renderPresets(); })));
    userBox.style.display = Object.keys(userPresets).length ? '' : 'none'; userHead.style.display = userBox.style.display;
  }
  const nameInp = mk('input', { type: 'text', placeholder: 'Название своего стиля' });
  const userHead = mk('h4', { textContent: 'Мои стили' });
  const rnd = mk('button', { className: 'b', textContent: '🎲 Случайный стиль', onclick: () => { const all = Object.entries(PRESETS); const [n, p] = all[Math.floor(Math.random() * all.length)]; applyPreset(p, n); toast('Стиль: ' + n); } });
  secThemes.append(mk('div', { className: 'chips' }, rnd), mk('h4', { textContent: 'Стили интерфейса' }), presetBox, userHead, userBox, mk('h4', { textContent: 'Сохранить текущий вид' }), nameInp,
    mk('div', { className: 'chips' }, mk('button', {
      className: 'b pri', textContent: '💾 Сохранить как свой стиль', onclick: () => {
        const n = nameInp.value.trim(); if (!n) return toast('Введи название');
        const { enabled, preset, ...rest } = state; userPresets[n] = rest; state.preset = n;
        toast(store(UKEY, userPresets) ? 'Сохранено: ' + n : 'Не хватило места (большая картинка?)'); nameInp.value = ''; renderPresets(); save();
      }
    })));


  // --- схемные вкладки
  Object.entries(SCHEMA).forEach(([name, rows]) => {
    const sec = addTab(name);
    rows.forEach(d => {
      if (typeof d !== 'string') return sec.append(mkRow(d));
      if (d === '#bgimg') {
        const url = mk('input', { type: 'text', placeholder: 'или вставь ссылку на картинку https://…' });
        url.onchange = () => { state.bgImage = url.value.trim(); applyAll(); save(); syncInputs(); };
        sec.append(mk('h4', { textContent: 'Картинка на фон' }), mk('div', { className: 'chips' },
          mk('button', { className: 'b', textContent: '🖼 Загрузить файл', onclick: () => pickFile('image/*', async f => { state.bgImage = await shrinkImage(f); applyAll(); save(); syncInputs(); toast('Картинка применена'); }) }),
          mk('button', { className: 'b', textContent: 'Убрать', onclick: () => { state.bgImage = ''; url.value = ''; applyAll(); save(); syncInputs(); } })), url);
      } else if (d === '#fontfile') {
        sec.append(mk('div', { className: 'chips' }, mk('button', { className: 'b', textContent: '🔤 Загрузить свой шрифт (ttf/otf/woff2)', onclick: () => pickFile('.ttf,.otf,.woff,.woff2', async f => { state.fontUrl = await readURL(f); state.font = '__custom'; state.fontCustom = ''; applyAll(); save(); syncInputs(); toast('Шрифт загружен'); }) })));
      } else if (d === '#fontcustom') {
        const i = mk('input', { type: 'text', placeholder: 'или название шрифта, установленного в Windows' }); i.dataset.k = 'fontCustom'; sec.append(i);
      } else if (d === '#fontnote') {
        sec.append(mk('div', { className: 'note', textContent: 'Шрифты с пометкой (web) подгружаются из Google Fonts. Если интернет или политика приложения их блокирует, используй системный шрифт или свой файл.' }));
      }
    });
  });

  // --- «Элементы»
  const secEl = addTab('Правка');
  const ruleList = mk('div');
  const pickInfo = mk('div', { className: 'note', textContent: 'Нажми «Выбрать элемент», потом кликни по кривому месту в приложении.' });
  const chainSel = mk('select', { style: 'width:100%;margin:6px 0' });
  const selInp = mk('input', { type: 'text', placeholder: 'CSS-селектор' });
  const propSel = mk('select', { style: 'width:100%;margin:6px 0' });
  ['background-color', 'background', 'color', 'border', 'border-radius', 'box-shadow', 'outline', 'opacity', 'backdrop-filter', 'filter', 'display', 'font-family', 'font-size'].forEach(p => propSel.append(mk('option', { value: p, textContent: p })));
  const valInp = mk('input', { type: 'text', placeholder: 'значение, например #222 или transparent' });
  let chain = [];
  function selOf(el) {
    if (el.id && !/\d{3,}/.test(el.id)) return '#' + CSS.escape(el.id);
    const cls = [...el.classList], c = cls.find(x => /__[\w-]+$/.test(x)) || cls[0];
    if (c) return /__[\w-]+$/.test(c) ? `[class*="${c.replace(/__[\w-]+$/, '')}"]` : `${el.tagName.toLowerCase()}.${CSS.escape(c)}`;
    return el.tagName.toLowerCase();
  }
  function showPicked(el) {
    chain = []; for (let e = el, i = 0; e && e !== document.documentElement && i < 6; e = e.parentElement, i++) chain.push(e);
    chainSel.replaceChildren(...chain.map((e, i) => { const r = e.getBoundingClientRect(); return mk('option', { value: i, textContent: `${i ? '↑ ' : ''}${selOf(e)}  (${Math.round(r.width)}×${Math.round(r.height)})` }); }));
    selInp.value = selOf(chain[0]); pickInfo.textContent = 'Выбрано. Если выделился не тот блок, выбери уровень выше в списке.';
  }
  chainSel.onchange = () => { selInp.value = selOf(chain[+chainSel.value]); };
  function addRule(css) {
    const sel = selInp.value.trim(); if (!sel) return toast('Сначала выбери элемент');
    state.rules = [...(state.rules || []), { sel, css }]; applyAll('rules'); save(); renderRules();
  }
  function renderRules() {
    ruleList.replaceChildren(...(state.rules || []).map((r, i) => mk('div', { className: 'rule' }, mk('span', { textContent: `${r.sel} { ${r.css} }` }),
      mk('button', { textContent: '✕', onclick: () => { state.rules.splice(i, 1); applyAll('rules'); save(); renderRules(); } }))));
    if (!(state.rules || []).length) ruleList.append(mk('div', { className: 'note', textContent: 'Правил пока нет.' }));
  }
  let picking = false;
  function startPick() { picking = true; panel.classList.remove('open'); hl.style.display = 'block'; toast('Кликни по элементу (Esc — отмена)'); }
  function stopPick() { picking = false; hl.style.display = 'none'; }
  document.addEventListener('mousemove', e => {
    if (!picking || isOurs(e.target)) return; const r = e.target.getBoundingClientRect();
    Object.assign(hl.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
  }, true);
  ['mousedown', 'mouseup', 'pointerdown', 'pointerup'].forEach(t => document.addEventListener(t, e => { if (picking && !isOurs(e.target)) { e.preventDefault(); e.stopPropagation(); } }, true));
  document.addEventListener('click', e => {
    if (!picking || isOurs(e.target)) return; e.preventDefault(); e.stopPropagation();
    stopPick(); showPicked(e.target); panel.classList.add('open'); switchTab('Правка');
  }, true);
  document.addEventListener('keydown', e => { if (e.key !== 'Escape') return; if (picking) { stopPick(); panel.classList.add('open'); } else if (!panel.classList.contains('emb')) panel.classList.remove('open'); });
  secEl.append(
    mk('div', { className: 'chips' }, mk('button', { className: 'b', textContent: '🎯 Выбрать элемент', onclick: startPick })), pickInfo, chainSel, selInp,
    mk('h4', { textContent: 'Быстро исправить' }),
    mk('div', { className: 'chips' },
      mk('button', { className: 'b', textContent: 'Прозрачный фон', onclick: () => addRule('background:transparent') }),
      mk('button', { className: 'b', textContent: 'Убрать рамки и тени', onclick: () => addRule('border:none;outline:none;box-shadow:none') }),
      mk('button', { className: 'b', textContent: 'Скрыть', onclick: () => addRule('display:none') })),
    mk('h4', { textContent: 'Своё свойство' }), propSel, valInp,
    mk('div', { className: 'chips' }, mk('button', { className: 'b', textContent: '+ Добавить правило', onclick: () => { if (!valInp.value.trim()) return toast('Впиши значение'); addRule(`${propSel.value}:${valInp.value.trim()}`); valInp.value = ''; } })),
    mk('h4', { textContent: 'Мои правила' }), ruleList);


  // --- слои (свечение, родной фон)
  const layerList = mk('div');
  function pathSel(el) {
    const parts = [];
    for (let e = el; e && e !== document.body && e.parentElement; e = e.parentElement) {
      const i = [...e.parentElement.children].indexOf(e) + 1;
      parts.unshift(`${e.tagName.toLowerCase()}:nth-child(${i})`);
    }
    return 'body>' + parts.join('>');
  }
  function findLayers() {
    const out = [];
    document.querySelectorAll('body *').forEach(el => {
      if (isOurs(el) || (el instanceof SVGElement && el.tagName.toLowerCase() !== 'svg')) return;
      const { a, why } = layerInfo(el);
      const useful = why.filter(w => w !== 'gradient' && w !== 'img');
      if (a >= .08 && (useful.length || (why.includes('img') && a >= .25))) out.push({ el, a, why });
    });
    out.sort((x, y) => y.a - x.a);
    layerList.replaceChildren(...out.slice(0, 20).map(o => {
      const sel = pathSel(o.el), hidden = (state.rules || []).some(r => r.sel === sel);
      const row = mk('div', { className: 'rule', style: 'flex-direction:column;gap:4px' });
      const b = mk('button', {
        className: 'b', style: 'align-self:flex-start;color:#fff', textContent: hidden ? '👁 Показать обратно' : '🙈 Скрыть этот слой',
        onclick: () => {
          const has = (state.rules || []).findIndex(r => r.sel === sel);
          if (has >= 0) state.rules.splice(has, 1); else state.rules = [...(state.rules || []), { sel, css: 'opacity:0;visibility:hidden' }];
          applyAll('rules'); save(); renderRules(); findLayers();
        }
      });
      row.append(mk('span', { textContent: `${o.el.tagName.toLowerCase()}${o.el.className && typeof o.el.className === 'string' ? '.' + o.el.className.split(' ')[0].slice(0, 26) : ''} · ${Math.round(o.a * 100)}% экрана · ${o.why.join(', ')}` }), b);
      row.onmouseenter = () => { const r = o.el.getBoundingClientRect(); Object.assign(hl.style, { display: 'block', left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' }); };
      row.onmouseleave = () => { hl.style.display = 'none'; };
      return row;
    }));
    if (!out.length) layerList.append(mk('div', { className: 'note', textContent: 'Крупных слоёв не найдено.' }));
  }
  secEl.append(
    mk('h4', { textContent: 'Слои: свечение и родной фон' }),
    mk('div', { className: 'note', textContent: 'Нажми «Найти слои», наводи на строки (слой подсветится на экране) и скрывай тот, что даёт свечение.' }),
    mk('div', { className: 'chips' }, mk('button', { className: 'b', textContent: '🔍 Найти слои', onclick: findLayers })), layerList);

  // --- «CSS»
  const secCss = addTab('Код');
  const cssArea = mk('textarea', { placeholder: "Свой CSS, например: [class*='Cover'] { filter: saturate(1.4); }" }); cssArea.dataset.k = 'css';
  const ioArea = mk('textarea', { placeholder: 'Здесь появится код темы или диагностика. Для импорта вставь сюда код и нажми «Импорт»' });
  function diagText() {
    return [`mode=${state.mode} enabled=${state.enabled} engine=${engineOn()} scanned=${E.scanned}`,
      `elements=${E.stats.proc} withBg=${E.stats.bg} withText=${E.stats.txt} gradients=${E.stats.grad} colors=${E.cols.length}`,
      `queue=${E.queue.size} rulesChars=${E.sheet.textContent.length}`,
      `hasRoot=${!!document.getElementById('root')} iframes=${document.querySelectorAll('iframe').length} url=${location.href}`,
      `body>: ${[...document.body.children].map(e => e.tagName + '#' + e.id + '.' + String(e.className).slice(0, 30)).join(' | ')}`,
      `big: ${[...document.querySelectorAll('body *')].filter(e => !isOurs(e)).map(e => { const r = e.getBoundingClientRect(); return { e, a: r.width * r.height }; }).filter(o => o.a > innerWidth * innerHeight * .15).sort((x, y) => y.a - x.a).slice(0, 8).map(o => { const c = getComputedStyle(o.e); return `${o.e.tagName}.${String(o.e.className).split(' ')[0].slice(0, 28)} ${Math.round(o.a / (innerWidth * innerHeight) * 100)}% bg=${c.backgroundColor} img=${c.backgroundImage.slice(0, 22)} b=${o.e.getAttribute('data-ymtb') || '-'} n=${o.e.getAttribute('data-ymtn') || '-'}`; }).join(' | ')}`,
      `errors: ${E.errs.slice(-5).join(' || ') || 'none'}`].join('\n');
  }
  secCss.append(mk('h4', { textContent: 'Свой CSS' }), cssArea, mk('h4', { textContent: 'Экспорт / импорт / диагностика' }), ioArea,
    mk('div', { className: 'chips' },
      mk('button', { className: 'b', textContent: 'Экспорт', onclick: () => { const o = { ...state }; if (o.bgImage.startsWith('data:')) o.bgImage = ''; o.fontUrl = ''; if (o.font === '__custom') o.font = ''; ioArea.value = JSON.stringify(o, null, 1); ioArea.select(); } }),
      mk('button', { className: 'b', textContent: 'Импорт', onclick: () => { try { state = { ...DEFAULT, ...JSON.parse(ioArea.value) }; syncInputs(); applyAll(); save(); renderRules(); toast('Тема импортирована'); } catch (e) { toast('Не удалось прочитать код'); } } }),
      mk('button', { className: 'b', textContent: 'Диагностика', onclick: () => { ioArea.value = diagText(); ioArea.select(); } }),
      mk('button', { className: 'b', textContent: '⟲ Сбросить всё', onclick: () => { state = { ...DEFAULT }; syncInputs(); applyAll(); save(); renderRules(); } })));

  // ================= СИНХРОНИЗАЦИЯ ВВОДА =================
  function syncVisibility() { panel.querySelectorAll('.row').forEach(r => { if (r._d && r._d.w) r.style.display = r._d.w(state) ? '' : 'none'; }); }
  function syncInputs() {
    panel.querySelectorAll('[data-k]').forEach(el => {
      const v = state[el.dataset.k];
      if (el.type === 'checkbox') el.checked = !!v; else el.value = v == null ? '' : v;
      if (el.type === 'range') { const o = el.parentElement.querySelector('.v'); if (o) o.textContent = el.value; fillRange(el); }
    });
    syncVisibility();
  }
  let rafA = 0, pendK;
  const schedApply = k => { pendK = k; if (rafA) return; rafA = requestAnimationFrame(() => { rafA = 0; applyAll(pendK); }); };
  panel.addEventListener('input', e => {
    const el = e.target, k = el.dataset && el.dataset.k; if (!k) return;
    let v = el.type === 'checkbox' ? el.checked : el.type === 'range' ? Number(el.value) : el.value;
    if (k === 'fontWeight') v = Number(v);
    state[k] = v;
    if (el.type === 'range') { const o = el.parentElement.querySelector('.v'); if (o) o.textContent = el.value; fillRange(el); }
    if (k === 'fontCustom' && v) state.font = '';
    if (k.indexOf('pm_') === 0) { save(); syncVisibility(); return; }   // настройки плеера подхватываются сами
    schedApply(k); save(); syncVisibility();
  });
  btn.onclick = () => panel.classList.toggle('open');
  try { const t = localStorage.getItem('ym-theme-tab'); if (t && sections[t]) switchTab(t); } catch (e) {}
  // клик мимо меню закрывает его
  document.addEventListener('mousedown', e => {
    if (!panel.classList.contains('open')) return;
    if (panel.classList.contains('emb')) return;
    if (e.target.closest && e.target.closest('#ymt-panel,#ymt-btn,[data-a="settings"],#ymt-picker,#ymt-hl')) return;
    panel.classList.remove('open');
  }, true);
  document.addEventListener('keydown', e => { if (e.key === 'F9') { e.preventDefault(); location.hash = '#settings'; } }, true);

  // ================= ЗАПУСК =================
  function mount() {
    try {
      document.head.append(themeStyle, E.sheet, uiStyle);
      document.body.append(bgLayer, fxLayer, cv, hl, toastEl, btn, panel);
      renderPresets(); renderRules(); syncInputs(); switchTab('Стили'); applyAll();
      mo.observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
      setInterval(() => { if (state.enabled && state.hideNative && !document.hidden) { try { markNative([...document.querySelectorAll('body *')]); } catch (e) { E.errs.push(String(e.message)); } } }, 6000);
      setInterval(() => {
        if (!btn.isConnected) document.body.append(bgLayer, fxLayer, cv, hl, toastEl, btn, panel);
        if (!themeStyle.isConnected) document.head.append(themeStyle, E.sheet, uiStyle);
      }, 2000);
    } catch (e) { alert('Theme menu error: ' + e.message); }
  }
  window.__ymt = {
    get state() { return state; }, FONTS, GRADS, applyPreset, DEFAULT, PRESETS, panel, mk, toast, save, addTab, switchTab, mkRow, syncInputs, applyAll, renderPresets, ready: false,
  };
  const ready = () => { window.__ymt.ready = true; try { window.dispatchEvent(new Event('ymt-ready')); } catch (e) {} };
  if (document.body && document.head) { mount(); ready(); } else document.addEventListener('DOMContentLoaded', () => { mount(); ready(); });
})();
