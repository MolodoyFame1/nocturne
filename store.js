'use strict';
const fs = require('fs');
const path = require('path');
const { logf } = require('./util');

// Токен хранится только в зашифрованном виде. crypt = { enc(str)->Buffer, dec(Buffer)->str } (Electron safeStorage = Windows DPAPI).
// Если шифрование недоступно, токен живёт только в памяти и на диск не пишется.
class Store {
  constructor(dir, crypt) { this.dir = dir; this.crypt = crypt || null; this.mem = ''; this.file = path.join(dir, 'token.dat'); }
  get encrypted() { return !!this.crypt; }
  save(tok) {
    this.mem = tok;
    if (!this.crypt) return;
    fs.mkdirSync(this.dir, { recursive: true });
    fs.writeFileSync(this.file, this.crypt.enc(tok), { mode: 0o600 });
  }
  load() {
    if (this.mem) return this.mem;
    if (!this.crypt) return '';
    try {
      const b = fs.readFileSync(this.file);
      this.mem = this.crypt.dec(b).trim();
      return this.mem;
    } catch (e) {
      if (e.code !== 'ENOENT') logf('не удалось прочитать токен:', e.message);
      return '';
    }
  }
  has() { return !!this.load(); }
  remove() { this.mem = ''; try { fs.unlinkSync(this.file); } catch (e) { /* нет файла */ } }
}
module.exports = { Store };
