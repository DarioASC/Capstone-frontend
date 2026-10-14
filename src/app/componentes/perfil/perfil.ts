import { Component, OnInit, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { Router } from '@angular/router';
import { UsuarioService, UsuarioAdmin } from '../../servicios/usuario.service';
import { AuthService } from '../../servicios/auth.service';

@Component({
  selector: 'app-perfil',
  standalone: true,
  imports: [DatePipe],
  templateUrl: './perfil.html',
  styleUrl: './perfil.scss'
})
export class PerfilComponent implements OnInit {
  private usuarioService = inject(UsuarioService);
  private authService = inject(AuthService);
  private router = inject(Router);

  perfil = signal<UsuarioAdmin | null>(null);
  cargando = signal(true);
  revocando = signal(false);
  error = signal('');

  ngOnInit() {
    this.usuarioService.miPerfil().subscribe({
      next: (p) => { this.perfil.set(p); this.cargando.set(false); },
      error: () => { this.error.set('No se pudo cargar tu perfil.'); this.cargando.set(false); }
    });
  }

  etiquetaTipo(tipo: string): string {
    switch (tipo) {
      case 'INTERNO': return 'Interno (equipo propio)';
      case 'EXTERNO_CLIENTE': return 'Cliente externo';
      case 'EXTERNO_INVITADO': return 'Invitado externo';
      default: return tipo;
    }
  }

  acceso(p: UsuarioAdmin): string {
    return [p.con_password ? 'Contraseña' : '', p.con_google ? 'Google' : ''].filter(Boolean).join(' + ') || '—';
  }

  // Desmarcar la casilla = revocar el consentimiento. Se vuelve a marcar la casilla
  // en pantalla hasta que el servidor confirme, y al confirmar se cierra la sesión.
  alCambiarConsentimiento(evento: Event) {
    const casilla = evento.target as HTMLInputElement;
    if (casilla.checked || this.revocando()) return;
    casilla.checked = true;

    const ok = confirm(
      'Si retiras tu autorización se ELIMINARÁN tus datos personales (nombre, correo, empresa y rol) y se cerrará tu sesión. Esta acción es irreversible: para volver deberás registrarte de nuevo. ¿Continuar?'
    );
    if (!ok) return;

    this.error.set('');
    this.revocando.set(true);
    this.usuarioService.revocarTerminos().subscribe({
      next: () => {
        this.authService.cerrarSesion();
        this.router.navigate(['/login']);
      },
      error: () => {
        this.revocando.set(false);
        this.error.set('No se pudo retirar la autorización. Intenta nuevamente.');
      }
    });
  }
}
