<div align="center">

<img src="assets/logo.svg" width="128" height="128" alt="Nocturne">

# Nocturne

**Тёмный, быстрый и красивый плеер для Яндекс Музыки**<br>
Своё окно на Electron. Без Edge и Chrome, без лишних вкладок.

[![Release](https://img.shields.io/github/v/release/MolodoyFame1/nocturne?style=for-the-badge&color=ff7eb3&labelColor=140f1f)](https://github.com/MolodoyFame1/nocturne/releases/latest)
[![Downloads](https://img.shields.io/github/downloads/MolodoyFame1/nocturne/total?style=for-the-badge&color=b9a4ff&labelColor=140f1f)](https://github.com/MolodoyFame1/nocturne/releases)
[![CI](https://img.shields.io/github/actions/workflow/status/MolodoyFame1/nocturne/ci.yml?style=for-the-badge&label=tests&labelColor=140f1f)](https://github.com/MolodoyFame1/nocturne/actions/workflows/ci.yml)
![Platform](https://img.shields.io/badge/Windows-x64-5865F2?style=for-the-badge&labelColor=140f1f)

[**Скачать**](https://github.com/MolodoyFame1/nocturne/releases/latest) · [Возможности](#-возможности) · [Из исходников](#-запуск-из-исходников) · [Безопасность](#-безопасность) · [Выпуск версии](#-выпуск-новой-версии)

</div>

<br>

<!--
Скриншоты: положи картинки в docs/screenshots и раскомментируй блок.

<div align="center">
  <img src="docs/screenshots/home.png" width="49%" alt="Главная">
  <img src="docs/screenshots/lyrics.png" width="49%" alt="Тексты песен">
</div>
-->

## ✨ Возможности

| | |
|---|---|
| 🎧 **Вся музыка из Яндекса** | Главная, «Моя волна», чарты, новинки, жанры, настроение, занятия и эпохи, профили артистов, коллекция, поиск |
| 🔐 **Вход одним окном** | Токен хранится только в зашифрованном виде (Windows DPAPI) |
| 🎤 **Тексты песен** | Строгий подбор текстов, чтобы не попадались чужие |
| 🎚️ **Эквалайзер на 10 полос** | Звук идёт через встроенный прокси приложения |
| 💬 **Статус в Discord** | Друзья видят, что ты слушаешь. Работает без настройки |
| 📥 **Импорт плейлистов** | Из Deezer, Spotify или обычного списка текстом |
| 🌙 **Таймер сна** | Музыка выключится сама |
| 🔄 **Автообновление** | Новые версии скачиваются сами. В настройках видно список изменений и можно вернуться к старой версии |

## 📦 Установка

1. Открой страницу [**Releases**](https://github.com/MolodoyFame1/nocturne/releases/latest).
2. Скачай `Nocturne-Setup-<версия>.exe` и запусти его. Можно выбрать папку установки и создать ярлыки.
3. Войди в аккаунт Яндекса в открывшемся окне. Дальше приложение обновляется само.

> [!NOTE]
> Установщик не подписан, поэтому при первом запуске Windows SmartScreen может показать предупреждение. Нажми «Подробнее» → «Выполнить в любом случае».

## 💬 Discord-статус

В Discord включи «Показывать текущую активность» (Настройки → Конфиденциальность активности). Больше ничего делать не нужно: пока играет трек, в профиле показываются название, исполнитель, обложка и время. Включить и выключить статус можно в настройках Nocturne, раздел Discord. Если хочешь своё название в статусе, создай приложение на [discord.com/developers](https://discord.com/developers/applications) и вставь его Application ID в то же место.

## 🛠 Запуск из исходников

Нужен [Node.js](https://nodejs.org) LTS.

```bash
git clone https://github.com/MolodoyFame1/nocturne.git
cd nocturne
npm install

npm start       # запустить приложение
npm test        # автотесты на поддельном сервере Яндекса
npm run dist    # собрать установщик в папку dist/
```

На Windows достаточно дважды щёлкнуть `start.bat` (запуск) или `build.bat` (сборка установщика).

<details>
<summary><b>Устройство проекта</b></summary>

<br>

```text
nocturne/
├─ main.js            окно Electron, окно входа в Яндекс, шифрование токена
├─ src/               внутренний сервер на Node
│  ├─ ym.js           API Яндекс Музыки
│  ├─ login.js        вход в аккаунт
│  ├─ lyrics.js       тексты песен
│  ├─ discord.js      Discord Rich Presence
│  ├─ importer.js     импорт плейлистов
│  ├─ updater.js      автообновление через GitHub Releases
│  └─ store.js        хранение токена
├─ renderer/          интерфейс (HTML, CSS, JS)
├─ test/              автотесты (node --test)
├─ scripts/           вспомогательные скрипты для релиза
└─ .github/           CI и сборка релизов
```

</details>

## 🔒 Безопасность

- Токен лежит только в зашифрованном виде (`token.dat` в `%APPDATA%\Nocturne`). Если шифрование недоступно, токен живёт только в памяти.
- Внутренний сервер слушает только `127.0.0.1` и отклоняет запросы с чужих сайтов.
- Никому не показывай свой токен Яндекса и не публикуй его в issues и коммитах.

## 🚀 Выпуск новой версии

Релизы собирает GitHub Actions ([release.yml](.github/workflows/release.yml)).

1. Увеличь `version` в `package.json`, например `1.0.2` → `1.0.3`.
2. Добавь сверху в `CHANGELOG.md` раздел `## 1.0.3 — 2026-12-10` с описанием. Он станет текстом релиза и покажется в настройках приложения.
3. Закоммить и отправь тег:

   ```bash
   git commit -am "Release 1.0.3"
   git tag v1.0.3
   git push origin main --tags
   ```

Action прогонит тесты, проверит, что тег совпадает с версией, соберёт установщик и опубликует релиз с файлами `Nocturne-Setup-*.exe`, `.blockmap` и `latest.yml`. Последние два нужны для автообновления.

<details>
<summary><b>Если сборка не удалась</b></summary>

<br>

- «Cannot create symbolic link»: включи в Windows «Режим разработчика» или запусти `build.bat` от имени администратора.
- Антивирус ругается на неподписанный exe: для раздачи нужен сертификат подписи кода (`package.json`, раздел `build.win`).
- Вход не срабатывает: вставь токен вручную в «Настройки».

</details>

## ⚠️ Важно

Приложение использует неофициальный API Яндекс Музыки и никак не связано с Яндексом. Не используй название и логотип «Яндекс» в публикациях и учти условия сервиса Яндекса.

<div align="center">
<br>
<sub>Сделано с любовью к хорошей музыке 🌙</sub>
</div>
