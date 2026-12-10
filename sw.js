// 오프라인 동작을 위한 서비스 워커.
// 앱 파일과 학습 자료: 인터넷이 되면 새 것을 받고, 안 되면 저장해 둔 것을 쓴다.
// 음성 파일: 한 번 받은 것은 저장해 두고 그대로 쓴다.
const APP = 'haru-app-v6';
const AUDIO = 'haru-audio-v1';
const IMG = 'haru-img-v3';   // 그림을 다시 그리면 이 숫자를 올린다

const SHELL = [
  './',
  'index.html',
  'css/app.css',
  'manifest.webmanifest',
  'icons/icon.svg',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'vendor/ts-fsrs.js',
  'js/main.js',
  'js/util.js',
  'js/store.js',
  'js/content.js',
  'js/audio.js',
  'js/srs.js',
  'js/logic.js',
  'js/tick.js',
  'js/nav.js',
  'js/export.js',
  'js/views/home.js',
  'js/views/words.js',
  'js/views/sentence.js',
  'js/views/diag.js',
  'js/views/me.js',
  'js/views/grammar.js',
  'js/views/speak.js',
  'js/views/quiz.js',
  'js/views/listen.js',
  'js/views/scenes.js',
  'data/index.json',
  'data/diagnostic.json',
  'data/diagnostic-b.json',
  'data/listen.json',
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(APP);
    await cache.addAll(SHELL);
    // 단어와 문장 자료도 미리 받아 둔다
    try {
      const idx = await (await fetch('data/index.json', { cache: 'no-cache' })).json();
      const files = [
        ...(idx.words || []).map((f) => `data/words/${f}`),
        ...(idx.sentences || []).map((f) => `data/sentences/${f}`),
        ...(idx.comics || []).map((m) => `data/comics/${m.id}.json`),
        ...(idx.speak || []).map((m) => `data/speak/${m.id}.json`),
      ];
      await Promise.all(files.map((f) => cache.add(f).catch(() => {})));
    } catch { /* 다음에 열 때 다시 받는다 */ }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter((n) => n.startsWith('haru-') && n !== APP && n !== AUDIO && n !== IMG).map((n) => caches.delete(n)));
    await self.clients.claim();
  })());
});

async function audioFirst(request, name = AUDIO) {
  const cache = await caches.open(name);
  const hit = await cache.match(request.url);
  if (hit) return hit;
  // 일부만 달라는 요청(Range)은 저장할 수 없으므로 전체를 받아 저장한다
  const res = await fetch(request.url);
  if (res.ok && res.status === 200) cache.put(request.url, res.clone()).catch(() => {});
  return res;
}

async function networkFirst(request) {
  const cache = await caches.open(APP);
  try {
    const res = await Promise.race([
      fetch(request),
      new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 5000)),
    ]);
    if (res.ok) cache.put(request, res.clone()).catch(() => {});
    return res;
  } catch (e) {
    const hit = (await cache.match(request, { ignoreSearch: true })) ||
      (request.mode === 'navigate' ? await cache.match('index.html') : null);
    if (hit) return hit;
    throw e;
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.includes('/audio/') || url.pathname.includes('/img/')) {
    event.respondWith(audioFirst(request, url.pathname.includes('/img/') ? IMG : AUDIO));
    return;
  }
  event.respondWith(networkFirst(request));
});
