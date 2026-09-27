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

  // Si pasó todas las pruebas, le abrimos la puerta
  return true;
};