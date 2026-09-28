import { inject } from '@angular/core';
import { HttpInterceptorFn } from '@angular/common/http';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';

// Ahora que el backend exige un JWT válido (AuthGuard('jwt')) en endpoints
// como /estructuras, el frontend tiene que enviarlo. Sin este interceptor,
// cada petición saldría sin cabecera Authorization y el backend respondería
// 401 aunque el usuario esté logueado.
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const router = inject(Router);
  const token = localStorage.getItem('siref_token');

  // Las rutas públicas (login, registro, google, aceptar-terminos) no
  // necesitan token: si lo mandáramos igual no rompe nada, pero no hace
  // falta condicionar por URL, basta con adjuntarlo cuando exista.
  const reqFinal = token
    ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } })
    : req;

  return next(reqFinal).pipe(
    catchError((error) => {
      // Un 401 aquí significa que el JwtStrategy rechazó el token (vencido,
      // manipulado, o simplemente no se envió). rolesGuard solo revisa que
      // el token EXISTA al navegar, no que siga siendo válido; este es el
      // punto real donde se detecta la expiración, en cada llamada al backend.
      if (error.status === 401) {
        localStorage.removeItem('siref_token');
        localStorage.removeItem('siref_nombre');
        router.navigate(['/login']);
      }
      return throwError(() => error);
    })
  );
};