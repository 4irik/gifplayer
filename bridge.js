// Isolated-world bridge: MAIN-world scripts have no extension APIs, so GIF
// fetches are relayed through here. Talks to content.js via window.postMessage.
// Page scripts can see these messages, so requests are limited to http(s) and
// data:image/gif, and only image/* responses are handed back — the bridge must
// not become a CORS bypass for arbitrary URLs.
const api = globalThis.browser ?? globalThis.chrome;

function allowedUrl(url) {
  return typeof url === 'string' &&
    (/^https?:\/\//i.test(url) || /^data:image\/gif/i.test(url));
}

window.addEventListener('message', (e) => {
  const d = e.data;
  if (!d || d.__gifp !== 'fetch-req') return;
  const reply = (payload) => window.postMessage({ __gifp: 'fetch-res', id: d.id, ...payload }, '*');
  if (!allowedUrl(d.url)) {
    reply({ ok: false, error: 'URL not allowed' });
    return;
  }
  api.runtime.sendMessage({ type: 'gifplayer:fetch', url: d.url })
    .then((res) => {
      const type = (res && res.type) || '';
      if (res && res.ok && type && !type.startsWith('image/')) {
        reply({ ok: false, error: 'not an image (content-type: ' + type + ')' });
      } else {
        reply(res && res.ok
          ? { ok: true, b64: res.b64 }
          : { ok: false, error: (res && res.error) || 'fetch failed' });
      }
    })
    .catch((err) => reply({ ok: false, error: String(err) }));
});
