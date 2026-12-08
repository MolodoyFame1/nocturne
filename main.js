'use strict';
const { app, BrowserWindow, safeStorage, shell, Menu, session } = require('electron');
const path = require('path');
const fs = require('fs');
const { setLogFile, logf } = require('./src/util');
const { Store } = require('./src/store');
const { YM } = require('./src/ym');
const { Login } = require('./src/login');
const { Discord } = require('./src/discord');
const { createApp } = require('./src/server');
const { Updater } = require('./src/updater');

app.setAppUserModelId('app.nocturne.desktop');
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
app.commandLine.appendSwitch('enable-features', 'HardwareMediaKeyHandling,MediaSessionService');
if (!app.requestSingleInstanceLock()) { app.quit(); }

let win = null, srv = null, discord = null, updater = null;
const TITLE = 'Nocturne';

function readBounds(file) { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { return {}; } }

function loginWindow(url) {
  const w = new BrowserWindow({
    width: 520, height: 740, parent: win || undefined, modal: false, autoHideMenuBar: true, title: 'Вход в Яндекс',
    webPreferences: { partition: 'persist:yandex-login', contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  w.setMenuBarVisibility(false);
  const wc = w.webContents, cbs = [], emit = u => cbs.forEach(cb => cb(u));
  ['will-redirect', 'will-navigate', 'did-navigate', 'did-redirect-navigation', 'did-navigate-in-page'].forEach(ev => wc.on(ev, (e, u) => emit(typeof u === 'string' ? u : (e && e.url) || '')));
  wc.session.webRequest.onBeforeRequest({ urls: ['*://*/*'] }, (d, cb) => { if (d.url.includes('access_token=')) emit(d.url); cb({}); });
  wc.setWindowOpenHandler(({ url }) => { w.loadURL(url); return { action: 'deny' }; });
  w.loadURL(url).catch(() => {});
  return {
    onUrl: cb => cbs.push(cb), onClosed: cb => w.on('closed', cb),
    navigate: u => w.loadURL(u).catch(() => {}), currentURL: () => (w.isDestroyed() ? '' : wc.getURL()),
    close: () => { if (!w.isDestroyed()) w.destroy(); }, focus: () => { if (!w.isDestroyed()) w.focus(); },
  };
}

function readChangelog() {
  try {
    const out = []; let cur = null;
    fs.readFileSync(path.join(__dirname, 'CHANGELOG.md'), 'utf8').split(/\r?\n/).forEach(l => {
      const m = /^##\s+v?(\d+\.\d+\.\d+)\s*(?:[—-]\s*(\S+))?/.exec(l);
      if (m) { cur = { version: m[1], date: m[2] || '', notes: '' }; out.push(cur); } else if (cur) cur.notes += l + '\n';
    });
    out.forEach(x => { x.notes = x.notes.trim(); }); return out;
  } catch (e) { return []; }
}

// electron-builder кладёт repo в resources/app-update.yml (блок build из package.json в сборке вырезается)
function readPublish() {
  try {
    const t = fs.readFileSync(path.join(process.resourcesPath, 'app-update.yml'), 'utf8');
    const g = k => { const m = new RegExp('^' + k + ':\\s*[\'"]?([^\'"\\r\\n]+?)[\'"]?\\s*$', 'm').exec(t); return m ? m[1] : ''; };
    if (g('provider') === 'github' && g('owner') && g('repo')) return { owner: g('owner'), repo: g('repo') };
  } catch (e) { /* файла нет */ }
  try { const pub = (require('./package.json').build || {}).publish; const o = Array.isArray(pub) ? pub[0] : pub; if (o && o.owner) return { owner: o.owner, repo: o.repo }; } catch (e) { /* нет */ }
  return null;
}

function makeUpdater() {
  const version = app.getVersion(), changelog = readChangelog();
  try {
    if (!app.isPackaged) return new Updater({ version, changelog, reason: 'режим разработки' });
    const o = readPublish();
    if (!o || !o.owner || /^YOUR_/.test(o.owner)) return new Updater({ version, changelog, reason: 'не указан GitHub-репозиторий для обновлений' });
    return new Updater({ lib: require('electron-updater').autoUpdater, version, changelog, repo: { owner: o.owner, repo: o.repo } });
  } catch (e) { logf('Автообновление выключено:', e.message); return new Updater({ version, changelog, reason: e.message }); }
}

async function boot() {
  const dir = app.getPath('userData'); fs.mkdirSync(dir, { recursive: true });
  setLogFile(path.join(dir, 'nocturne.log'));
  const canEnc = safeStorage.isEncryptionAvailable();
  const store = new Store(dir, canEnc ? { enc: s => safeStorage.encryptString(s), dec: b => safeStorage.decryptString(b) } : null);
  logf('Nocturne запускается; шифрование токена:', canEnc);
  const ym = new YM(() => store.load());
  discord = new Discord();
  const login = new Login({ ym, store, openWindow: loginWindow });
  const winCmd = c => {
    if (!win) return;
    if (c === 'min') win.minimize();
    else if (c === 'max') (win.isMaximized() ? win.unmaximize() : win.maximize());
    else if (c === 'close') win.close();
    else if (c === 'front') { if (win.isMinimized()) win.restore(); win.show(); win.focus(); }
  };
  updater = makeUpdater(); updater.start();
  srv = await createApp({ ym, store, webRoot: path.join(__dirname, 'renderer'), login, win: winCmd, discord, updater }).listen(47821);

  const bf = path.join(dir, 'window.json'), b = readBounds(bf);
  win = new BrowserWindow({
    width: b.width || 1280, height: b.height || 820, x: b.x, y: b.y, minWidth: 900, minHeight: 600, title: TITLE, backgroundColor: '#0b0b0f',
    icon: path.join(__dirname, 'assets', 'icon.ico'), autoHideMenuBar: true, show: false,
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: false, spellcheck: false },
  });
  Menu.setApplicationMenu(null);
  if (b.max) win.maximize();
  win.once('ready-to-show', () => win.show());
  win.on('page-title-updated', e => e.preventDefault());
  win.on('close', () => {
    try { const n = win.getNormalBounds(); fs.writeFileSync(bf, JSON.stringify({ ...n, max: win.isMaximized() })); } catch (e) { /* не критично */ }
  });
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith(`http://127.0.0.1:${srv.port}`)) { e.preventDefault(); if (/^https?:/.test(url)) shell.openExternal(url); } });
  session.defaultSession.setPermissionRequestHandler((wc, perm, cb) => cb(false));
  win.loadURL(`http://127.0.0.1:${srv.port}/`);
}

app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.show(); win.focus(); } });
app.whenReady().then(boot).catch(e => { logf('fatal', e); require('electron').dialog.showErrorBox(TITLE, 'Не удалось запустить: ' + e.message); app.quit(); });
app.on('window-all-closed', () => app.quit());
app.on('before-quit', () => { try { discord && discord.bye(); } catch (e) { /* ignore */ } try { srv && srv.server && srv.server.close(); } catch (e) { /* ignore */ } });
