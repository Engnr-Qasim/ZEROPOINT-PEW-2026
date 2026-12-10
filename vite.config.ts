import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({ plugins: [react(), tailwindcss(), {
  name: 'zeropoint-offline-shell',
  apply: 'build',
  generateBundle: {
    order: 'post',
    handler(_options, bundle) {
      const files = Object.keys(bundle).filter(name => name.startsWith('assets/')).sort()
      this.emitFile({ type: 'asset', fileName: 'offline.js', source: `
        const prefix = 'zeropoint-shell:' + self.registration.scope + ':';
        const assets = ${JSON.stringify(files)};
        const key = prefix + assets.join('|');
        const root = new URL('./', self.registration.scope).href;
        const page = new URL('index.html', root).href;
        const base = new URL(root);
        const entryPath = new URL(page).pathname;
        const shell = new Set(assets.map(name => new URL(name, root).href));
        self.addEventListener('install', event => {
          event.waitUntil(caches.open(key).then(cache => cache.addAll([page, ...shell])));
        });
        self.addEventListener('activate', event => {
          event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(name => name.startsWith(prefix) && name !== key).map(name => caches.delete(name)))).then(() => self.clients.claim()));
        });
        self.addEventListener('fetch', event => {
          if (event.request.method !== 'GET') return;
          const url = new URL(event.request.url);
          if (event.request.mode === 'navigate' && url.origin === base.origin &&
            (url.pathname === base.pathname || url.pathname === entryPath)) {
            event.respondWith(fetch(event.request).catch(() => caches.open(key).then(cache => cache.match(page))));
          } else if (shell.has(url.href)) {
            event.respondWith(caches.open(key).then(cache => cache.match(url.href, { ignoreVary: true })).then(response => response || fetch(event.request)));
          }
        });
      ` })
    },
  },
}] })
