'use strict';
const { logf } = require('./util');
// Сохраняет токен (в зашифрованном виде) и проверяет его запросом аккаунта; негодный токен удаляется.
async function acceptToken(ym, store, tok) {
  store.save(tok); ym.reset();
  try {
    const { login } = await ym.account();
    logf('вход выполнен:', login);
    return login;
  } catch (e) { store.remove(); ym.reset(); throw e; }
}
module.exports = { acceptToken };
