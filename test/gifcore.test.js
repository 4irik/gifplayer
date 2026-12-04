// Node smoke test for gifcore.js: node test/gifcore.test.js
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { GifReader } = require('../omggif.js');
const { GifCore } = require('../gifcore.js');

function checkFile(name) {
  const buf = fs.readFileSync(path.join(__dirname, 'fixtures', name));
  const gif = new GifReader(buf);
  const n = gif.numFrames();
  assert(n > 1, `${name}: expected multi-frame gif`);

  // Sequential playback reaches the last frame and stops.
  const seq = new GifCore(gif);
  while (seq.drawNext()) {}
  assert.strictEqual(seq.cur, n - 1);
  assert.strictEqual(seq.drawNext(), false);
  assert(seq.composite.some((v, i) => i % 4 === 3 && v > 0), `${name}: composite is blank`);

  // renderTo(n) must produce the same composite as sequential decoding to n.
  for (const target of [0, 1, Math.floor(n / 2), n - 1]) {
    const a = new GifCore(gif);
    while (a.cur < target) a.drawNext();
    const b = new GifCore(gif);
    b.renderTo(target);
    assert.deepStrictEqual([...b.composite], [...a.composite], `${name}: renderTo(${target}) mismatch`);
  }

  // Loop wrap path: reset + redraw from frame 0.
  seq.reset();
  assert(seq.drawNext());
  assert.strictEqual(seq.cur, 0);
  console.log(`ok: ${name} ${n} frames, ${gif.width}x${gif.height}, loop=${gif.loopCount()}`);
}

for (const f of ['test.gif', 'test-d2.gif', 'test-d3.gif']) checkFile(f);
