// 暗号化した1ファイルを、端末に残した鍵で開いて保存する。途中で失敗したら新しい版は入れず、今の版を使い続ける
const NAME = 'unkan-4ee50b7b950f', FONT = 'unkan-font', DATA = 'data-4ee50b7b950f.bin';
const key = () => new Promise((ok, ng) => {
  const o = indexedDB.open('unkan', 1); o.onupgradeneeded = () => o.result.createObjectStore('k'); o.onerror = () => ng(o.error);
  o.onsuccess = () => { const r = o.result.transaction('k').objectStore('k').get('key'); r.onsuccess = () => { o.result.close(); r.result ? ok(r.result) : ng(new Error('no key')); }; r.onerror = () => ng(r.error); };
});
const fill = async () => {
  const c = await caches.open(NAME); if (await c.match('.done')) return;
  try {
    const k = await key(), r = await fetch(DATA, { cache: 'no-store' }); if (!r.ok) throw new Error('net');
    const d = new Uint8Array(await r.arrayBuffer());
    if (!await crypto.subtle.verify('HMAC', k.mac, d.subarray(0, 32), d.subarray(32))) throw new Error('key');
    const p = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-CBC', iv: d.subarray(32, 48) }, k.aes, d.subarray(48)));
    const n = new DataView(p.buffer).getUint32(0), list = JSON.parse(new TextDecoder().decode(p.subarray(4, 4 + n)));
    let at = 4 + n;
    for (const f of list) { await c.put(f.p, new Response(p.slice(at, at + f.n), { headers: { 'content-type': f.t } })); at += f.n; }
    if (at !== p.length) throw new Error('size');
    await c.put('.done', new Response('1'));
  } catch (x) { await caches.delete(NAME); throw x; }
};
self.addEventListener('install', e => e.waitUntil(fill()));
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('unkan-') && k !== NAME && k !== FONT) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('message', e => {
  if (e.data === 'skip') self.skipWaiting();
  if (e.data === 'fill') e.waitUntil(fill().then(() => e.ports[0].postMessage('ok'), () => e.ports[0].postMessage('ng')));
});
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (u.hostname === 'fonts.googleapis.com' || u.hostname === 'fonts.gstatic.com')
    return e.respondWith((async () => { const c = await caches.open(FONT), h = await c.match(e.request); if (h) return h; const r = await fetch(e.request); if (r.ok || r.type === 'opaque') c.put(e.request, r.clone()); return r; })());
  if (!u.href.startsWith(self.registration.scope)) return;
  // 端末に中身があればそれを出し、なければ通信する（合言葉の画面 unlock.html は常に通信）
  e.respondWith((async () => (await caches.match(e.request, { cacheName: NAME, ignoreSearch: true, ignoreVary: true })) || fetch(e.request))());
});
