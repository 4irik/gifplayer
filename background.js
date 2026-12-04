// Fetch proxy: content scripts are bound by page CORS, the extension is not.
// Chrome runtime messages are JSON-only, so the payload goes as base64.
const api = globalThis.browser ?? globalThis.chrome;

api.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (!msg || msg.type !== 'gifplayer:fetch') return false;
  fetch(msg.url)
    .then(async (res) => {
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const type = res.headers.get('content-type') || '';
      const bytes = new Uint8Array(await res.arrayBuffer());
      let bin = '';
      for (let i = 0; i < bytes.length; i += 0x8000) {
        bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
      }
      sendResponse({ ok: true, b64: btoa(bin), type });
    })
    .catch((err) => sendResponse({ ok: false, error: String(err) }));
  return true;
});
