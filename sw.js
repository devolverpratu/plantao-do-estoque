// Guarda as telas para abrirem sem internet. Com internet, sempre pega a versão nova.
const CAIXA = 'validade-v1';
const SDK = 'https://www.gstatic.com/firebasejs/13.5.1/firebase-';
const ARQUIVOS = [
  'entrar.html', 'entrar.js', 'registrar.html', 'registrar.js', 'registrar.css', 'hoje.html', 'hoje.js',
  'calculos.js', 'voz.js', 'registro.js', 'sincronia.js', 'nuvem.js', 'firebase-config.js', 'leitor.js', 'zxing.min.js',
  SDK + 'app-compat.js', SDK + 'auth-compat.js', SDK + 'firestore-compat.js',
];

self.addEventListener('install', (evento) => {
  evento.waitUntil(caches.open(CAIXA).then((caixa) => Promise.all(ARQUIVOS.map(async (url) => {
    const resposta = await fetch(url, url.startsWith('https:') ? { mode: 'cors' } : { cache: 'reload' });
    if (resposta.ok) await caixa.put(url, resposta);
  }))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (evento) => evento.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (evento) => {
  const url = new URL(evento.request.url);
  // Só as telas, o programa do Firebase e as letras. Os dados do banco não passam por aqui.
  const nossa = url.origin === location.origin || url.href.startsWith(SDK) || url.hostname.startsWith('fonts.g');
  if (evento.request.method !== 'GET' || !nossa) return;
  evento.respondWith(fetch(evento.request).then((resposta) => {
    if (resposta.ok || resposta.type === 'opaque') {
      const copia = resposta.clone();
      evento.waitUntil(caches.open(CAIXA).then((caixa) => caixa.put(evento.request, copia)));
    }
    return resposta;
  }).catch(async () => (await caches.match(evento.request, { ignoreSearch: true })) || Response.error()));
});
