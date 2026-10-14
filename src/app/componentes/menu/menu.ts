import { Component, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';
import { AuthService } from '../../servicios/auth.service';

@Component({
  selector: 'app-menu',
  standalone: true,
  imports: [RouterLink, RouterLinkActive], // <-- Agregamos RouterLinkActive aquí
  templateUrl: './menu.html',
  styleUrl: './menu.scss'
})
export class MenuComponent {
  private authService = inject(AuthService);
  private router = inject(Router);

  estaAutenticado(): boolean {
    return this.authService.estaAutenticado();
  }

  nombre(): string {
    try { return localStorage.getItem('siref_nombre') || 'Mi perfil'; } catch { return 'Mi perfil'; }
  }

  inicial(): string {
    return this.nombre().trim().charAt(0).toUpperCase() || '?';
  }

  cerrarSesion() {
    this.authService.cerrarSesion();
    this.router.navigate(['/login']);
  }

  // El menú vive siempre en pantalla (también antes de iniciar sesión), por eso
  // esto es un método y no una propiedad fija: se re-evalúa con cada cambio.
  esAdminInterno(): boolean {
    return this.authService.obtenerTipoUsuario() === 'INTERNO' && this.authService.obtenerRol() === 'admin';
  }

  // Inspecciones: solo quien tiene un rol operativo (los clientes externos no tienen rol).
  tieneRolOperativo(): boolean {
    return ['admin', 'supervisor', 'inspector'].includes(this.authService.obtenerRol() ?? '');
  }
}