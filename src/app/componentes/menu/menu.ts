import { Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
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

  // El menú vive siempre en pantalla (también antes de iniciar sesión), por eso
  // esto es un método y no una propiedad fija: se re-evalúa con cada cambio.
  esAdminInterno(): boolean {
    return this.authService.obtenerTipoUsuario() === 'INTERNO' && this.authService.obtenerRol() === 'admin';
  }
}