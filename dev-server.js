'use strict';
// Запуск интерфейса без Electron на поддельном сервере Яндекса (для проверок): node test/dev-server.js
const path = require('path'), fs = require('fs'), os = require('os');
const mock = require('./mock');
const { YM } = require('../src/ym'), { Store } = require('../src/store'), { createApp } = require('../src/server');
(async () => {
  const m = await mock.start(), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ymp-dev-'));
  const store = new Store(dir, null); store.save('goodTOKEN1234567890abcd');
  const app = await createApp({ ym: new YM(() => store.load(), m.url), store, webRoot: path.join(__dirname, '..', 'renderer'), login: { start: async () => {}, status: () => ({ state: 'idle' }) } }).listen(47821);
  console.log('READY http://127.0.0.1:' + app.port + '/');
})();
