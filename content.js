// GIF player, MAIN world (page realm — no Xray issues with typed arrays).
// Runs alongside bridge.js, which proxies fetches through the extension.
(() => {
  'use strict';

  // Frames jumped by the +/-N seek buttons and Shift+Arrow keys. [ and ] adjust it.
  let seekStep = 10;
  const SEEK_STEP_MIN = 1;
  const SEEK_STEP_MAX = 120;

  const STYLE = `
    img.gifp { cursor: pointer; }
    .gifp-wrap { position: relative; display: inline-block; line-height: 0; max-width: 100%; vertical-align: bottom; }
    .gifp-wrap > img { display: block; visibility: hidden; }
    .gifp-canvas { position: absolute; left: 0; top: 0; right: 0; bottom: 34px; width: 100%; height: 100%; object-fit: contain; cursor: pointer; }
    .gifp-bar {
      position: absolute; left: 0; right: 0; bottom: 0; height: 34px;
      display: flex; align-items: center; gap: 2px; padding: 0 6px;
      background: rgba(0, 0, 0, .65); color: #fff;
      font: 12px/1 system-ui, sans-serif;
      opacity: 0; transition: opacity .15s;
    }
    .gifp-wrap:hover .gifp-bar,
    .gifp-wrap:focus-within .gifp-bar,
    .gifp-paused .gifp-bar { opacity: 1; }
    .gifp-bar button {
      background: none; border: 0; color: #fff; font: inherit;
      cursor: pointer; padding: 5px 6px; border-radius: 3px; white-space: nowrap;
    }
    .gifp-bar button:hover { background: rgba(255, 255, 255, .22); }
    .gifp-info { flex: 1; text-align: center; opacity: .85; overflow: hidden; text-overflow: ellipsis; }
    .gifp-err { padding: 8px 12px; color: #f88; font: 12px system-ui, sans-serif; }
  `;

  const styleEl = document.createElement('style');
  styleEl.textContent = STYLE;
  (document.head || document.documentElement).appendChild(styleEl);

  function gifSrc(img) {
    const src = img.currentSrc || img.src;
    if (!src || src.startsWith('blob:')) return null;
    if (/^data:image\/gif/i.test(src)) return src;
    try {
      const u = new URL(src, location.href);
      return u.pathname.toLowerCase().endsWith('.gif') ? src : null;
    } catch {
      return null;
    }
  }

  function markGif(img) {
    if (img instanceof HTMLImageElement && gifSrc(img)) img.classList.add('gifp');
  }

  document.addEventListener('click', (e) => {
    if (!(e.target instanceof Element)) return;
    if (e.target.classList?.contains('gifp-canvas') && active?.gif) {
      e.preventDefault(); // the wrap can sit inside an <a>
      active.playing ? pause() : play();
      return;
    }
    const img = e.target.closest('img');
    if (!img || !gifSrc(img)) return;
    e.preventDefault();
    openPlayer(img);
  });

  new MutationObserver((muts) => {
    for (const m of muts) {
      for (const n of m.addedNodes) {
        if (n.nodeType !== 1) continue;
        if (n instanceof HTMLImageElement) markGif(n);
        n.querySelectorAll?.('img').forEach(markGif);
      }
    }
  }).observe(document.documentElement, { childList: true, subtree: true });
  document.querySelectorAll('img').forEach(markGif);

  // ---------- player ----------

  let active = null; // { wrap, canvas, ctx, imgData, gif, composite, saved, cur, numFrames, playing, timer, playsLeft, infoEl, stepEls, playBtn }

  function openPlayer(img) {
    if (active) closePlayer();

    const url = gifSrc(img);
    const wrap = document.createElement('div');
    wrap.className = 'gifp-wrap';
    const canvas = document.createElement('canvas');
    canvas.className = 'gifp-canvas';
    const err = document.createElement('div');
    err.className = 'gifp-err';
    err.hidden = true;
    const bar = buildBar();
    wrap.append(canvas, err, bar);
    img.replaceWith(wrap);
    wrap.appendChild(img);

    active = {
      img, wrap, canvas, ctx: canvas.getContext('2d'), err, bar, src: url,
      gif: null, core: null, imgData: null,
      playing: false, timer: null, playsLeft: 0,
      infoEl: bar.querySelector('.gifp-info'),
      stepEls: [...bar.querySelectorAll('[data-step]')],
      playBtn: bar.querySelector('[data-act="play"]'),
    };
    showLoading();

    fetchGif(url)
      .then((b64) => {
        if (!active || active.img !== img) return;
        const bytes = b64ToBytes(b64);
        const gif = new GifReader(bytes);
        if (!gif.numFrames()) throw new Error('no frames');
        initPlayback(gif);
      })
      .catch((e2) => {
        if (!active || active.img !== img) return;
        err.textContent = 'Could not load GIF: ' + e2.message;
        err.hidden = false;
        canvas.remove();
      });
  }

  function showLoading() {
    const d = document.createElement('div');
    d.className = 'gifp-err';
    d.textContent = 'Loading…';
    active.wrap.insertBefore(d, active.canvas);
    active.loadingEl = d;
  }

  function initPlayback(gif) {
    const p = active;
    p.loadingEl?.remove();
    p.gif = gif;
    p.canvas.width = gif.width;
    p.canvas.height = gif.height;
    // createImageData gives a page-realm buffer; composite into it directly so
    // Firefox's putImageData security check accepts it.
    p.imgData = p.ctx.createImageData(gif.width, gif.height);
    p.core = new GifCore(gif, p.imgData.data);
    const lc = gif.loopCount();
    p.playsLeft = lc === null ? 1 : lc === 0 ? Infinity : lc + 1;
    renderTo(0);
    play();
    document.addEventListener('keydown', onKey, true);
  }

  function closePlayer() {
    const p = active;
    if (!p) return;
    active = null;
    if (p.timer) clearTimeout(p.timer);
    document.removeEventListener('keydown', onKey, true);
    p.wrap.replaceWith(p.img);
    p.img.style.visibility = '';
  }

  // ---------- decoding / compositing (state lives in p.core, see gifcore.js) ----------

  function drawNext() {
    const r = active.core.drawNext();
    if (r) present();
    return r;
  }

  function renderTo(n) {
    active.core.renderTo(n);
    present();
  }

  function present() {
    const p = active;
    p.ctx.putImageData(p.imgData, 0, 0);
    p.infoEl.textContent = `${p.core.cur + 1} / ${p.core.numFrames}`;
  }

  // ---------- transport ----------

  function play() {
    const p = active;
    if (!p || !p.core || p.playing) return;
    if (p.core.cur < 0 || p.core.cur >= p.core.numFrames - 1) {
      p.core.reset();
      drawNext();
    }
    p.playing = true;
    p.wrap.classList.remove('gifp-paused');
    p.playBtn.textContent = '❚❚';
    arm();
  }

  function pause() {
    const p = active;
    if (!p || !p.playing) return;
    p.playing = false;
    if (p.timer) { clearTimeout(p.timer); p.timer = null; }
    p.wrap.classList.add('gifp-paused');
    p.playBtn.textContent = '▶';
  }

  function stop() {
    pause();
    renderTo(0);
  }

  function arm() {
    const p = active;
    if (!p || !p.playing) return;
    const d = p.gif.frameInfo(Math.max(p.core.cur, 0)).delay;
    p.timer = setTimeout(tick, d > 0 ? d * 10 : 100);
  }

  function tick() {
    const p = active;
    p.timer = null;
    if (!p || !p.playing) return;
    if (p.core.cur + 1 >= p.core.numFrames) {
      if (--p.playsLeft <= 0) { pause(); return; }
      p.core.reset();
    }
    drawNext();
    arm();
  }

  function goTo(n) {
    const p = active;
    if (!p || !p.core || !Number.isFinite(n)) return;
    n = Math.max(0, Math.min(p.core.numFrames - 1, n));
    if (n === p.core.cur) return;
    pause();
    if (n === p.core.cur + 1) {
      if (drawNext()) return; // composite is already in a valid sequential state
    }
    renderTo(n);
  }

  function seekBy(frames) {
    goTo(active.core.cur + frames);
  }

  function adjustStep(delta) {
    seekStep = Math.max(SEEK_STEP_MIN, Math.min(SEEK_STEP_MAX, seekStep + delta));
    active.stepEls.forEach((el) => { el.textContent = el.dataset.fmt.replace('%d', seekStep); });
  }

  // ---------- UI ----------

  function buildBar() {
    const bar = document.createElement('div');
    bar.className = 'gifp-bar';
    const mk = (label, act, title, cls) => {
      const b = document.createElement('button');
      b.textContent = label;
      b.dataset.act = act;
      b.title = title;
      if (cls) b.className = cls;
      bar.appendChild(b);
      return b;
    };
    mk('−1', 'frame-back', 'Previous frame (←)');
    mk(`−${seekStep}`, 'seek-back', 'Back N frames (Shift+←)').dataset.fmt = '−%d';
    mk('▶', 'play', 'Play/Pause (Space)');
    mk('■', 'stop', 'Stop (back to first frame)');
    mk(`+${seekStep}`, 'seek-fwd', 'Forward N frames (Shift+→)').dataset.fmt = '+%d';
    mk('+1', 'frame-fwd', 'Next frame (→)');
    const info = document.createElement('span');
    info.className = 'gifp-info';
    bar.appendChild(info);
    mk('↗', 'open', 'Open original');
    mk('✕', 'close', 'Close (Esc)');
    bar.addEventListener('click', (e) => {
      e.preventDefault(); // the wrap can sit inside an <a>
      const b = e.target.closest('button');
      if (!b || !active) return;
      const act = b.dataset.act;
      if (act === 'play') active.playing ? pause() : play();
      else if (act === 'stop') stop();
      else if (act === 'frame-back') goTo(active.core.cur - 1);
      else if (act === 'frame-fwd') goTo(active.core.cur + 1);
      else if (act === 'seek-back') seekBy(-seekStep);
      else if (act === 'seek-fwd') seekBy(seekStep);
      else if (act === 'open') window.open(active.src, '_blank');
      else if (act === 'close') closePlayer();
    });
    return bar;
  }

  function onKey(e) {
    const p = active;
    if (!p) return;
    if (e.target instanceof Element && e.target.closest('input, textarea, [contenteditable]')) return;
    const k = e.key;
    if (k === 'Escape') { closePlayer(); e.preventDefault(); }
    else if (k === ' ') { active.playing ? pause() : play(); e.preventDefault(); }
    else if (k === 'ArrowLeft') { goTo(p.core.cur + (e.shiftKey ? -seekStep : -1)); e.preventDefault(); }
    else if (k === 'ArrowRight') { goTo(p.core.cur + (e.shiftKey ? seekStep : 1)); e.preventDefault(); }
    else if (k === '[') { adjustStep(-1); e.preventDefault(); }
    else if (k === ']') { adjustStep(1); e.preventDefault(); }
  }

  // ---------- fetch bridge (isolated world does the actual fetch) ----------

  let fetchSeq = 0;

  function fetchGif(url) {
    return new Promise((resolve, reject) => {
      const id = ++fetchSeq;
      const onMsg = (e) => {
        const d = e.data;
        if (!d || d.__gifp !== 'fetch-res' || d.id !== id) return;
        window.removeEventListener('message', onMsg);
        if (d.ok) resolve(d.b64);
        else reject(new Error(d.error || 'fetch failed'));
      };
      window.addEventListener('message', onMsg);
      window.postMessage({ __gifp: 'fetch-req', id, url }, '*');
    });
  }

  function b64ToBytes(b64) {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  }
})();
