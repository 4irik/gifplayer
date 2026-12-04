// DOM-free GIF decode/composite engine. Requires omggif.js (GifReader) loaded first.
// Usage: const core = new GifCore(gifReader); core.drawNext(); core.renderTo(n);
function GifCore(gif, composite) {
  this.gif = gif;
  this.W = gif.width;
  this.H = gif.height;
  this.numFrames = gif.numFrames();
  // Caller may pass a page-realm buffer (e.g. ImageData.data) — required in
  // Firefox, where putImageData rejects sandbox-realm typed arrays.
  this.composite = composite || new Uint8ClampedArray(this.W * this.H * 4);
  this.saved = null; // snapshot for disposal method 3
  this.cur = -1;     // index of frame currently held in `composite`, -1 = blank
}

GifCore.prototype.applyDisposal = function (info) {
  if (info.disposal === 2) {
    // shortcut: restores to transparent instead of the GIF background color;
    // upgrade by resolving the background palette index if artifacts show up.
    for (let row = 0; row < info.height; row++) {
      const start = ((info.y + row) * this.W + info.x) * 4;
      this.composite.fill(0, start, start + info.width * 4);
    }
  } else if (info.disposal === 3 && this.saved) {
    const s = this.saved;
    for (let row = 0; row < s.h; row++) {
      const dst = ((s.y + row) * this.W + s.x) * 4;
      this.composite.set(s.data.subarray(row * s.w * 4, (row + 1) * s.w * 4), dst);
    }
    this.saved = null;
  }
};

GifCore.prototype.snapshotRect = function (info) {
  const { x, y, width: w, height: h } = info;
  const data = new Uint8ClampedArray(w * h * 4);
  for (let row = 0; row < h; row++) {
    const src = ((y + row) * this.W + x) * 4;
    data.set(this.composite.subarray(src, src + w * 4), row * w * 4);
  }
  return { x, y, w, h, data };
};

// Draws frame cur+1 over the composite. `composite` must hold the displayed
// state of frame `cur` (its disposal not yet applied). Returns false at end.
GifCore.prototype.drawNext = function () {
  const next = this.cur + 1;
  if (next >= this.numFrames) return false;
  if (this.cur >= 0) this.applyDisposal(this.gif.frameInfo(this.cur));
  const info = this.gif.frameInfo(next);
  if (info.disposal === 3) this.saved = this.snapshotRect(info);
  this.gif.decodeAndBlitFrameRGBA(next, this.composite);
  this.cur = next;
  return true;
};

GifCore.prototype.renderTo = function (n) {
  this.reset();
  while (this.cur < n && this.drawNext()) {}
};

GifCore.prototype.reset = function () {
  this.cur = -1;
  this.composite.fill(0);
  this.saved = null;
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { GifCore };
}
