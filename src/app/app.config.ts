import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http'; // <--- 1. Agregas esta importación

import { routes } from './app.routes';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(), // Mantienes lo que ya tenías
    provideRouter(routes),
    provideHttpClient() // <--- 2. Agregas el proveedor para poder conectar con NestJS
  ]
};