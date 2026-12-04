# GIF Player

A browser extension that turns GIFs into something you can actually watch: click a GIF and it opens a player with pause, frame-by-frame stepping, and seeking — like a video.

## Features

- Click any `<img>` GIF on any page to open the player
- Play/pause, stop, step one frame back/forward
- Seek by a configurable number of frames (default ±10)
- Frame counter (`current / total`), honors GIF loop count
- Keyboard controls: `Space` play/pause, `←`/`→` step frame, `Shift+←`/`Shift+→` seek by step, `[`/`]` adjust seek step, `Esc` close
- No build step, no dependencies — plain JavaScript

## How it works

The player decodes GIFs itself using a vendored copy of `omggif.js` and composites frames in a canvas (`gifcore.js`). The content script runs in the page's MAIN world; GIF bytes are fetched through the extension's background service worker via `bridge.js`, which bypasses page CORS but is restricted to `http(s)` and `data:image/gif` URLs returning `image/*` responses.

## Installation

### Chrome / Chromium / Edge

1. Open `chrome://extensions` (or `edge://extensions`)
2. Enable **Developer mode**
3. Click **Load unpacked** and select this directory

### Firefox

Firefox needs a signed extension even for temporary use via `about:debugging`, so the easiest path is [`web-ext`](https://extensionworkshop.com/documentation/develop/web-ext-command-reference/):

```sh
npm install -g web-ext
web-ext run --source-dir .
```

Or load it temporarily without signing: `about:debugging` → **This Firefox** → **Load Temporary Add-on** → select `manifest.json`. Temporary add-ons are removed when Firefox restarts.

## Usage

Once installed, click any GIF on any page. The player replaces the image with a canvas and shows a control bar on hover. Click the image to play/pause, use the buttons or keyboard shortcuts above, `✕` or `Esc` to close and restore the original image.

## Development

```sh
# Run the Node smoke test for the decode/composite engine
node test/gifcore.test.js
```

Test fixtures live in `test/fixtures/`.

## File layout

| File | Purpose |
|---|---|
| `manifest.json` | WebExtension manifest (MV3) |
| `background.js` | Fetch proxy service worker |
| `bridge.js` | Isolated-world bridge that relays fetches for the MAIN-world script |
| `content.js` | Player UI, transport, keyboard shortcuts |
| `gifcore.js` | DOM-free GIF decode/composite engine |
| `omggif.js` | Vendored GIF decoder (GifReader) |
| `test/` | Node smoke tests and GIF fixtures |

---

# GIF Player (RU)

Расширение для браузера, которое превращает GIF в то, что можно действительно смотреть: кликните по GIF — и он откроется в плеере с паузой, покадровым шагом и перемоткой, как видео.

## Возможности

- Клик по любому `<img>`-GIF на любой странице открывает плеер
- Воспроизведение/пауза, стоп, шаг по одному кадру вперёд/назад
- Перемотка на настраиваемое число кадров (по умолчанию ±10)
- Счётчик кадров (`текущий / всего`), учитывается число повторов GIF
- Горячие клавиши: `Space` — play/pause, `←`/`→` — шаг по кадру, `Shift+←`/`Shift+→` — перемотка на шаг, `[`/`]` — изменение шага, `Esc` — закрыть
- Без сборки и зависимостей — чистый JavaScript

## Как это работает

Плеер сам декодирует GIF с помощью vendored-копии `omggif.js` и компонует кадры на canvas (`gifcore.js`). Контент-скрипт работает в MAIN-мире страницы; байты GIF запрашиваются через фоновый service worker расширения через `bridge.js`, что обходит CORS страницы, но ограничено `http(s)`- и `data:image/gif`-URL с ответами `image/*`.

## Установка

### Chrome / Chromium / Edge

1. Откройте `chrome://extensions` (или `edge://extensions`)
2. Включите **Режим разработчика**
3. Нажмите **Загрузить распакованное расширение** и выберите эту директорию

### Firefox

Firefox требует подписанное расширение даже для временной загрузки через `about:debugging`, поэтому проще всего использовать [`web-ext`](https://extensionworkshop.com/documentation/develop/web-ext-command-reference/):

```sh
npm install -g web-ext
web-ext run --source-dir .
```

Или загрузите временно без подписи: `about:debugging` → **Этот Firefox** → **Загрузить временное дополнение** → выберите `manifest.json`. Временные дополнения удаляются при перезапуске Firefox.

## Использование

После установки кликните по любому GIF на любой странице. Плеер заменит изображение на canvas и покажет панель управления при наведении. Клик по изображению — play/pause, кнопки или горячие клавиши выше, `✕` или `Esc` — закрыть и вернуть исходную картинку.

## Разработка

```sh
# Прогнать smoke-тест движка декодирования/composite
node test/gifcore.test.js
```

Тестовые фикстуры лежат в `test/fixtures/`.

## Структура файлов

| Файл | Назначение |
|---|---|
| `manifest.json` | Манифест WebExtension (MV3) |
| `background.js` | Service worker — прокси для fetch |
| `bridge.js` | Мост между изолированным миром и MAIN-миром для fetch |
| `content.js` | UI плеера, транспорт, горячие клавиши |
| `gifcore.js` | DOM-независимый движок декодирования/composite GIF |
| `omggif.js` | Vendored-декодер GIF (GifReader) |
| `test/` | Node smoke-тесты и GIF-фикстуры |
