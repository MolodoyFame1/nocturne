'use strict';
const { logf, findToken } = require('./util');
const { acceptToken } = require('./auth');

const OAUTH_URL = process.env.YMP_OAUTH_URL || 'https://oauth.yandex.ru/authorize?response_type=token&client_id=23cabbbdc6cd418abb4b39c32c41195d';
const LANDING = process.env.YMP_LANDING_HOST || 'music.yandex.';

// Вход через окно Яндекса. Окно создаёт openWindow(url) -> { onUrl(cb), onClosed(cb), navigate(url), currentURL(), close(), focus() }.
// Токен ловится из адреса перенаправления (access_token=…), проверяется запросом аккаунта и шифруется.
class Login {
  constructor({ ym, store, openWindow, timers }) {
    this.ym = ym; this.store = store; this.openWindow = openWindow; this.t = timers || { setInterval, clearInterval, now: Date.now };
    this.s = { state: 'idle', msg: '' }; this.win = null;
  }
  status() { return { ...this.s }; }
  async start() {
    if (this.s.state === 'waiting' && this.win) { try { this.win.focus(); } catch (e) { /* ignore */ } return; }
    this.s = { state: 'waiting', msg: 'Войди в аккаунт Яндекса в открывшемся окне — токен подставится сам.' };
    this.bad = new Set(); this.busy = false; this.renav = 0; this.landSince = 0;
    const w = this.win = this.openWindow(OAUTH_URL);
    w.onUrl(u => this.check(u));
    w.onClosed(() => { this.stop(); if (this.s.state === 'waiting') this.s = { state: 'error', msg: 'Окно входа закрыто до завершения. Попробуй ещё раз.' }; });
    const began = this.t.now();
    this.timer = this.t.setInterval(() => {
      if (this.s.state !== 'waiting') return this.stop();
      if (this.t.now() - began > 10 * 60 * 1000) { this.fail('Время ожидания входа вышло.'); return; }
      let u = ''; try { u = w.currentURL() || ''; } catch (e) { /* окно закрыто */ }
      this.check(u);
      // уже вошёл, но Яндекс отправил на главную музыки без токена — просим токен ещё раз
      if (u.includes(LANDING) && !findToken(u)) {
        if (!this.landSince) this.landSince = this.t.now();
        if (this.t.now() - this.landSince > 4000 && this.renav < 4) { this.renav++; this.landSince = 0; logf('вход: повторный запрос токена', this.renav); try { w.navigate(OAUTH_URL); } catch (e) { /* ignore */ } }
      } else this.landSince = 0;
    }, 700);
  }
  stop() { if (this.timer) { this.t.clearInterval(this.timer); this.timer = null; } }
  fail(msg) { this.stop(); this.s = { state: 'error', msg }; try { this.win && this.win.close(); } catch (e) { /* ignore */ } }
  async check(url) {
    const tok = findToken(url || '');
    if (!tok || this.bad.has(tok) || this.busy || this.s.state !== 'waiting') return;
    this.busy = true;
    try {
      const login = await acceptToken(this.ym, this.store, tok);
      this.stop(); this.s = { state: 'done', msg: '', login };
      try { this.win.close(); } catch (e) { /* ignore */ }
    } catch (e) {
      logf('вход: токен не принят:', e.message); this.bad.add(tok);
      if (this.bad.size > 12) this.fail('Яндекс не принял токен: ' + e.message);
    } finally { this.busy = false; }
  }
}
module.exports = { Login, OAUTH_URL };
