'use strict';
const net = require('net');
const { logf, trunc } = require('./util');

// Discord Rich Presence через локальный IPC (именованный канал discord-ipc-N).
function pipePath(i) {
  if (process.env.YMP_DISCORD_DIR) return require('path').join(process.env.YMP_DISCORD_DIR, 'discord-ipc-' + i);
  if (process.platform === 'win32') return '\\\\?\\pipe\\discord-ipc-' + i;
  return require('path').join(process.env.XDG_RUNTIME_DIR || process.env.TMPDIR || '/tmp', 'discord-ipc-' + i);
}
function frame(op, payload) {
  const body = Buffer.from(typeof payload === 'string' ? payload : JSON.stringify(payload));
  const h = Buffer.alloc(8); h.writeUInt32LE(op, 0); h.writeUInt32LE(body.length, 4);
  return Buffer.concat([h, body]);
}
const clip = s => { s = String(s || ''); const r = Array.from(s); return r.length > 120 ? r.slice(0, 120).join('') : r.length < 2 ? s + ' ' : s; };

class FrameReader {
  constructor(sock) { this.buf = Buffer.alloc(0); this.q = []; this.sock = sock; this.cbs = [];
    sock.on('data', d => { this.buf = Buffer.concat([this.buf, d]); this.pump(); });
    sock.on('close', () => { this.closed = true; this.cbs.splice(0).forEach(c => c.rej(new Error('канал закрыт'))); });
    sock.on('error', () => {});
  }
  pump() {
    for (;;) {
      if (this.buf.length < 8) return;
      const n = this.buf.readUInt32LE(4); if (this.buf.length < 8 + n) return;
      const f = { op: this.buf.readUInt32LE(0), p: this.buf.subarray(8, 8 + n).toString() }; this.buf = this.buf.subarray(8 + n);
      const c = this.cbs.shift(); if (c) c.res(f); else this.q.push(f);
    }
  }
  next(ms = 4000) {
    if (this.q.length) return Promise.resolve(this.q.shift());
    if (this.closed) return Promise.reject(new Error('канал закрыт'));
    return new Promise((res, rej) => { const c = { res, rej }; this.cbs.push(c); setTimeout(() => { const i = this.cbs.indexOf(c); if (i >= 0) { this.cbs.splice(i, 1); rej(new Error('нет ответа Discord')); } }, ms); });
  }
}
const dial = i => new Promise((res, rej) => { const s = net.connect(pipePath(i)); s.once('connect', () => res(s)); s.once('error', rej); });

// Application ID по умолчанию (приложение «Nocturne» на discord.com/developers/applications).
// Благодаря ему статус работает у всех без настройки. Можно переопределить в настройках или переменной NOCTURNE_DISCORD_ID.
const DEFAULT_ID = '1571850721941524561';
const defaultId = () => String(process.env.NOCTURNE_DISCORD_ID || DEFAULT_ID || '').trim();

class Discord {
  constructor() { this.sock = null; this.client = ''; this.busy = Promise.resolve(); }
  close() { if (this.sock) { try { this.sock.destroy(); } catch (e) { /* уже закрыт */ } this.sock = null; } }
  async connect(id) {
    this.close(); let last;
    for (let i = 0; i < 10; i++) {
      let s; try { s = await dial(i); } catch (e) { last = e; continue; }
      try {
        const fr = new FrameReader(s);
        s.write(frame(0, { v: 1, client_id: id }));
        const { op, p } = await fr.next();
        logf('Discord handshake (канал ' + i + '): op=' + op + ' ' + trunc(p, 120));
        if (op === 2) { s.destroy(); last = new Error('Discord отклонил Application ID: ' + trunc(p, 100)); continue; }
        this.sock = s; this.client = id;
        s.on('data', () => {}); s.on('close', () => { if (this.sock === s) this.sock = null; });
        return;
      } catch (e) { last = e; try { s.destroy(); } catch (x) { /* ignore */ } }
    }
    throw last || new Error('Discord не найден');
  }
  // m: {id, off, t, a, c, al, p, d}
  handle(m) { this.busy = this.busy.then(() => this._handle(m)).catch(e => logf('Discord:', e.message)); return this.busy; }
  async _handle(m) {
    if (!m) return;
    m = Object.assign({}, m, { id: /^\d{15,22}$/.test(String(m.id || '').trim()) ? String(m.id).trim() : defaultId() });
    if (!/^\d{15,22}$/.test(m.id)) { logf('Discord: нет Application ID (ни в настройках, ни по умолчанию)'); return; }
    let act = null;
    if (!m.off && m.t) {
      act = { type: 2, details: clip(m.t), state: clip(m.a || '—') };
      if (m.p >= 0) { const now = Math.floor(Date.now() / 1000); act.timestamps = { start: now - m.p }; if (m.d > 0) act.timestamps.end = now - m.p + m.d; }
      if (m.c) { act.assets = { large_image: m.c }; if (m.al) act.assets.large_text = clip(m.al); }
    }
    for (let attempt = 0; attempt < 2; attempt++) {
      if (!this.sock || this.client !== m.id) { if (!act) return; await this.connect(m.id); }
      try {
        this.sock.write(frame(1, { cmd: 'SET_ACTIVITY', nonce: Date.now().toString(36), args: { pid: process.pid, activity: act } }));
        logf('Discord set:', act ? m.t : 'очищено'); return;
      } catch (e) { logf('Discord: запись не удалась:', e.message); this.close(); }
    }
  }
  bye() { if (this.sock) { try { this.sock.write(frame(1, { cmd: 'SET_ACTIVITY', nonce: 'bye', args: { pid: process.pid, activity: null } })); } catch (e) { /* ignore */ } } this.close(); }
}
module.exports = { Discord, frame, FrameReader, defaultId };
