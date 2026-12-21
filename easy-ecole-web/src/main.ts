import { enableProdMode } from '@angular/core';
import { platformBrowserDynamic } from '@angular/platform-browser-dynamic';
import Quill from 'quill';

import { AppModule } from './app/app.module';
import { environment } from './environments/environment';

const CHUNK_LOAD_ERROR = /ChunkLoadError|Loading chunk \d+ failed|Failed to fetch dynamically imported module/i;
const CHUNK_RELOAD_KEY = 'easy-ecole:chunk-reload-at';
const CHUNK_RELOAD_COOLDOWN_MS = 60_000;

window.addEventListener('unhandledrejection', (event: PromiseRejectionEvent) => {
  const reason = event.reason;
  const message = reason instanceof Error ? `${reason.name}: ${reason.message}` : String(reason);
  if (!CHUNK_LOAD_ERROR.test(message)) return;

  try {
    const lastReload = Number(sessionStorage.getItem(CHUNK_RELOAD_KEY) || 0);
    if (Date.now() - lastReload < CHUNK_RELOAD_COOLDOWN_MS) return;
    sessionStorage.setItem(CHUNK_RELOAD_KEY, String(Date.now()));
  } catch {
    return;
  }

  window.location.reload();
});

// quill-image-resize-module reads Quill from window when the lazy cours module loads.
(window as Window & { Quill?: typeof Quill }).Quill = Quill;

if (environment.production) {
  enableProdMode();
}

platformBrowserDynamic().bootstrapModule(AppModule)
  .catch(err => console.error(err));
