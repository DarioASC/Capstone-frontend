import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { map } from 'rxjs';
import { AuthService } from '../servicios/auth.service';

export const rolesGuard: CanActivateFn = (route, state) => {
  const authService = inject(AuthService);
  const router = inject(Router);

  // El tipo y el rol que se comparan abajo deben ser los REALES del servidor, no
  // un resumen viejo guardado en el navegador: primero se verifica la sesión
  // (una vez por carga de página y tras cualquier cambio de sesión).
  return authService.verificarSesion().pipe(
    map(valida => {
      // 1. Verificamos si al menos inició sesión
      if (!valida) {
        router.navigate(['/login']);
        return false;
      }

      const tipoUsuario = authService.obtenerTipoUsuario();

      // 2. Qué "tipo" de usuario exige esta ruta (configurado en app.routes.ts)
      const tiposPermitidos = route.data['tiposPermitidos'] as Array<string>;
      if (tiposPermitidos && !tiposPermitidos.includes(tipoUsuario!)) {
        alert('Acceso Denegado: No tienes los privilegios corporativos necesarios para ver esta sección.');
        router.navigate(['/inicio']);
        return false;
      }

      // 3. Si la ruta exige un rol concreto (ej: 'admin') y el usuario no lo tiene, se bloquea.
      // Los clientes externos no tienen rol (null), así que nunca pasan una ruta que pida rol.
      const rolesPermitidos = route.data['rolesPermitidos'] as Array<string> | undefined;
      const rol = authService.obtenerRol();
      if (rolesPermitidos && (!rol || !rolesPermitidos.includes(rol))) {
        alert('Acceso Denegado: Tu rol no tiene permiso para ver esta sección.');
        router.navigate(['/inicio']);
        return false;
      }

      return true;
    })
  );
};
