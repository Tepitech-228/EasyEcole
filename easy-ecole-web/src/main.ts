import { enableProdMode } from '@angular/core';
import { platformBrowserDynamic } from '@angular/platform-browser-dynamic';
import Quill from 'quill';

import { AppModule } from './app/app.module';
import { environment } from './environments/environment';

// quill-image-resize-module reads Quill from window when the lazy cours module loads.
(window as Window & { Quill?: typeof Quill }).Quill = Quill;

if (environment.production) {
  enableProdMode();
}

platformBrowserDynamic().bootstrapModule(AppModule)
  .catch(err => console.error(err));
