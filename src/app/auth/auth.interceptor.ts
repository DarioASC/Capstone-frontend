import { inject } from '@angular/core';
import { HttpInterceptorFn } from '@angular/common/http';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { AuthService } from '../servicios/auth.service';

// El JWT viaja en una cookie HttpOnly. Para que el navegador la envíe (y acepte
// la que responde el backend) cada petición debe llevar withCredentials.
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const router = inject(Router);
  const authService = inject(AuthService);

  return next(req.clone({ withCredentials: true })).pipe(
    catchError((error) => {
      // Un 401 significa que la cookie venció, falta o fue rechazada por el backend:
      // se limpia el resumen de sesión y se vuelve al login.
      if (error.status === 401) {
        authService.limpiarSesionLocal();
        router.navigate(['/login']);
      }
      return throwError(() => error);
    })
  );
};
