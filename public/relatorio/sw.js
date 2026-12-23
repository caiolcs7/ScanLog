/* Só para o celular oferecer "Instalar app". Não guarda nada: tudo vem da rede, como antes. */
self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (e) { e.waitUntil(self.clients.claim()); });
self.addEventListener('fetch', function () {});
