import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter } from '@angular/router';
import { provideHttpClient, withInterceptors } from '@angular/common/http'; // <--- 1. Agregas esta importación
import { authInterceptor } from './auth/auth.interceptor';

import { routes } from './app.routes';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(), // Mantienes lo que ya tenías
    provideRouter(routes),
    provideHttpClient(withInterceptors([authInterceptor])) // <--- 2. Agregas el proveedor para poder conectar con NestJS, con el token JWT adjunto
  ]
};