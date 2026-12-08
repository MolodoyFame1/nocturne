'use strict';
const { logf } = require('./util');

// Автообновление через electron-updater (GitHub Releases). lib: объект autoUpdater или null (выключено).
// Состояния: off, idle, checking, available, downloading, ready, error.
class Updater {
  constructor({ lib, version, reason, repo, fetchFn, changelog }) {
    this.lib = lib; this.repo = repo || null; this.fetchFn = fetchFn || (typeof fetch === 'function' ? fetch : null); this.localLog = changelog || []; this.cache = null; this.version = version || '0.0.0';
    this.s = { state: lib ? 'idle' : 'off', current: this.version, version: '', percent: 0, error: '', reason: lib ? '' : (reason || '') };
    this.timer = null;
    if (!lib) return;
    lib.autoDownload = true; lib.autoInstallOnAppQuit = true; lib.allowPrerelease = false;
    const set = (o) => { Object.assign(this.s, o); };
    lib.on('checking-for-update', () => set({ state: 'checking', error: '' }));
    lib.on('update-available', i => { set({ state: 'downloading', version: i && i.version || '', percent: 0 }); logf('Обновление найдено:', i && i.version); });
    lib.on('update-not-available', () => set({ state: 'idle' }));
    lib.on('download-progress', p => set({ state: 'downloading', percent: Math.round((p && p.percent) || 0) }));
    lib.on('update-downloaded', i => { set({ state: 'ready', version: i && i.version || this.s.version, percent: 100 }); logf('Обновление скачано:', this.s.version); });
    lib.on('error', e => { set({ state: 'error', error: String(e && e.message || e).slice(0, 200) }); logf('Обновление: ошибка', e && e.message); });
  }
  status() { return Object.assign({}, this.s); }
  async check() {
    if (!this.lib) return this.status();
    if (['checking', 'downloading', 'ready'].includes(this.s.state)) return this.status();
    this._feed(null);
    try { await this.lib.checkForUpdates(); } catch (e) { this.s.state = 'error'; this.s.error = String(e.message || e).slice(0, 200); }
    return this.status();
  }
  _feed(tag) {
    if (!this.lib || !this.repo || !this.lib.setFeedURL) return;
    try {
      if (tag) { this.lib.allowDowngrade = true; this.lib.setFeedURL({ provider: 'generic', url: 'https://github.com/' + this.repo.owner + '/' + this.repo.repo + '/releases/download/' + encodeURIComponent(tag) + '/' }); }
      else { this.lib.allowDowngrade = false; this.lib.setFeedURL({ provider: 'github', owner: this.repo.owner, repo: this.repo.repo }); }
    } catch (e) { logf('Обновление: feed', e.message); }
  }
  // Список версий: релизы GitHub (с описаниями), а без сети или репозитория — встроенный CHANGELOG.md.
  async releases() {
    const cur = this.version; let items = [], src = 'local';
    if (this.repo && this.fetchFn) {
      try {
        const r = await this.fetchFn('https://api.github.com/repos/' + this.repo.owner + '/' + this.repo.repo + '/releases?per_page=30', { headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'Nocturne' } });
        if (r.ok) {
          const j = await r.json();
          items = (Array.isArray(j) ? j : []).filter(x => x && !x.draft && !x.prerelease).map(x => ({ tag: x.tag_name, version: String(x.tag_name || '').replace(/^v/, ''), date: String(x.published_at || '').slice(0, 10), notes: String(x.body || '').trim().slice(0, 4000), installable: true }));
          src = 'github'; this.cache = items;
        }
      } catch (e) { logf('Список версий:', e.message); }
    }
    if (!items.length) items = this.cache || this.localLog.map(x => Object.assign({ tag: 'v' + x.version, installable: false }, x));
    items = items.map(x => Object.assign({}, x, { current: x.version === cur }));
    return { current: cur, source: src, canPick: !!(this.lib && this.repo), items };
  }
  async pick(tag) {
    if (!this.lib || !this.repo) throw new Error('автообновление выключено');
    if (!/^v?\d+\.\d+\.\d+([-.\w]*)?$/.test(tag || '')) throw new Error('неверная версия');
    if (['checking', 'downloading'].includes(this.s.state)) return this.status();
    this.s.state = 'checking'; this.s.error = ''; this._feed(tag);
    try { await this.lib.checkForUpdates(); } catch (e) { this.s.state = 'error'; this.s.error = String(e.message || e).slice(0, 200); }
    return this.status();
  }
  install() {
    if (!this.lib || this.s.state !== 'ready') return false;
    setImmediate(() => { try { this.lib.quitAndInstall(false, true); } catch (e) { logf('Обновление: установка не удалась', e.message); } });
    return true;
  }
  start(firstMs = 8000, everyMs = 3 * 3600 * 1000) {
    if (!this.lib) return;
    setTimeout(() => this.check(), firstMs).unref && 0;
    this.timer = setInterval(() => this.check(), everyMs); if (this.timer.unref) this.timer.unref();
  }
}
module.exports = { Updater };
