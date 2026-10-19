import { Component, HostListener, inject, signal } from '@angular/core';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';
import { AuthService } from '../../servicios/auth.service';

@Component({
  selector: 'app-menu',
  standalone: true,
  imports: [RouterLink, RouterLinkActive],
  templateUrl: './menu.html',
  styleUrl: './menu.scss'
})
export class MenuComponent {
  private authService = inject(AuthService);
  private router = inject(Router);

  // Solo importa en pantallas chicas: ahí el menú lateral queda escondido hasta que se abre.
  abierto = signal(false);

  alternar() { this.abierto.update(v => !v); }
  cerrar() { this.abierto.set(false); }

  // Escape cierra el menú (accesibilidad con teclado).
  @HostListener('document:keydown.escape')
  alEscape() { this.cerrar(); }

  estaAutenticado(): boolean {
    return this.authService.estaAutenticado();
  }

  nombre(): string {
    return this.authService.obtenerNombre() || 'Mi perfil';
  }

  inicial(): string {
    return this.nombre().trim().charAt(0).toUpperCase() || '?';
  }

  cerrarSesion() {
    this.cerrar();
    this.authService.cerrarSesion();
    this.router.navigate(['/login']);
  }

  esAdminInterno(): boolean {
    return this.authService.obtenerTipoUsuario() === 'INTERNO' && this.authService.obtenerRol() === 'admin';
  }

  // --- Oculta "Estructuras Físicas" si es EXTERNO_INVITADO ---
  puedeVerEstructuras(): boolean {
    return this.authService.obtenerTipoUsuario() !== 'EXTERNO_INVITADO';
  }

  tieneRolOperativo(): boolean {
    return ['admin', 'supervisor', 'inspector'].includes(this.authService.obtenerRol() ?? '');
  }
}