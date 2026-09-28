import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../servicios/auth.service'; // <-- Verifica que esta ruta coincida con la ubicación de tu servicio

export const rolesGuard: CanActivateFn = (route, state) => {
  const authService = inject(AuthService);
  const router = inject(Router);

  // 1. Verificamos si al menos inició sesión
  if (!authService.estaAutenticado()) {
    router.navigate(['/login']);
    return false; // Bloquea el paso
  }

  const tipoUsuario = authService.obtenerTipoUsuario();

  // 2. Leemos qué "tipo" de usuario exige esta ruta específica (configurado en app.routes.ts)
  const tiposPermitidos = route.data['tiposPermitidos'] as Array<string>;

  // 3. Si la ruta exige un tipo corporativo y el usuario actual no lo tiene, lo bloqueamos
  if (tiposPermitidos && !tiposPermitidos.includes(tipoUsuario!)) {
    alert('Acceso Denegado: No tienes los privilegios corporativos necesarios para ver esta sección.');
    router.navigate(['/inicio']);
    return false; // Bloquea el paso
  }

  // 4. Si la ruta exige un rol concreto (ej: 'admin') y el usuario no lo tiene, también se bloquea.
  // Los clientes externos no tienen rol (null), así que nunca pasan una ruta que pida rol.
  const rolesPermitidos = route.data['rolesPermitidos'] as Array<string> | undefined;
  const rol = authService.obtenerRol();
  if (rolesPermitidos && (!rol || !rolesPermitidos.includes(rol))) {
    alert('Acceso Denegado: Tu rol no tiene permiso para ver esta sección.');
    router.navigate(['/inicio']);
    return false;
  }

  // Si pasó todas las pruebas, le abrimos la puerta
  return true;
};