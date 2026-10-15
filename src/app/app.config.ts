import { ApplicationConfig, provideBrowserGlobalErrorListeners, provideAppInitializer, inject } from '@angular/core';
import { provideRouter } from '@angular/router';
import { provideHttpClient, withInterceptors } from '@angular/common/http'; // <--- 1. Agregas esta importación
import { authInterceptor } from './auth/auth.interceptor';

import { routes } from './app.routes';
import { AuthService } from './servicios/auth.service';
import { firstValueFrom } from 'rxjs';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(), // Mantienes lo que ya tenías
    provideRouter(routes),
    provideHttpClient(withInterceptors([authInterceptor])), // <--- 2. Agregas el proveedor para poder conectar con NestJS, con la cookie de sesión adjunta
    // Al abrir o refrescar la página se confirma con el servidor quién es REALMENTE el
    // usuario de la cookie, antes de mostrar menú o paneles (evita ver un panel de admin
    // por un resumen viejo guardado en el navegador).
    provideAppInitializer(() => firstValueFrom(inject(AuthService).verificarSesion()))
  ]
};