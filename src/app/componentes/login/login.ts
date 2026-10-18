import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, ActivatedRoute } from '@angular/router';
import { AuthService, SesionUsuario } from '../../servicios/auth.service';
import { API_URL } from '../../config/api';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './login.html',
  styleUrl: './login.scss'
})
export class LoginComponent implements OnInit {
  private authService = inject(AuthService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);

  modoRegistro = false; 
  usuario = { nombre: '', email: '', password: '', acepta_terminos: false };
  mensaje = signal('');

  // --- Recuperación de contraseña ---
  modoRecuperar = signal(false);
  emailRecuperar = '';
  enviandoRecuperacion = signal(false);

  // --- Estado para exigir el checklist de términos ---
  esperandoConsentimientoGoogle = signal(false);
  private sesionPendiente: SesionUsuario | null = null;

  ngOnInit() {
    this.route.queryParams.subscribe((params: any) => {
      if (params['error'] === 'cuenta-desactivada') {
        this.mensaje.set('Tu cuenta está desactivada. Contacta a un administrador.');
        return;
      }

      if (params['google'] === 'ok') {
        this.authService.leerSesionDelServidor().subscribe({
          next: (sesion) => {
            if (params['requiereTerminos'] === 'true') {
              this.authService.limpiarSesionLocal();
              this.sesionPendiente = sesion;
              this.esperandoConsentimientoGoogle.set(true);
              return;
            }
            this.authService.guardarSesion(sesion);
            this.router.navigate(['/inicio']);
          },
          error: () => this.mensaje.set('No pudimos iniciar tu sesión con Google. Intenta nuevamente.')
        });
      }
    });
  }

  // --- Navegación a Landing Page ---
  irAHome() {
    this.router.navigate(['/home']);
  }

  aceptarTerminosGoogle() {
    this.authService.aceptarTerminos().subscribe({
      next: () => {
        if (this.sesionPendiente) this.authService.guardarSesion(this.sesionPendiente);
        this.sesionPendiente = null;
        this.esperandoConsentimientoGoogle.set(false);
        this.router.navigate(['/inicio']);
      },
      error: () => {
        this.mensaje.set('No pudimos registrar tu aceptación de términos. Intenta nuevamente.');
      }
    });
  }

  cancelarConsentimientoGoogle() {
    this.sesionPendiente = null;
    this.authService.cerrarSesion();
    this.esperandoConsentimientoGoogle.set(false);
    this.router.navigate(['/login']);
  }

  loginConGoogle() {
    window.location.href = `${API_URL}/auth/google`;
  }

  cambiarModo() {
    this.modoRegistro = !this.modoRegistro;
    this.mensaje.set('');
  }

  seleccionarModo(esRegistro: boolean) {
    this.modoRegistro = esRegistro;
    this.mensaje.set('');
  }

  mostrarRecuperar() {
    this.modoRecuperar.set(true);
    this.emailRecuperar = this.usuario.email;
    this.mensaje.set('');
  }

  cancelarRecuperar() {
    this.modoRecuperar.set(false);
    this.mensaje.set('');
  }

  enviarRecuperacion() {
    if (!this.emailRecuperar.trim() || this.enviandoRecuperacion()) return;
    this.enviandoRecuperacion.set(true);
    this.authService.solicitarRecuperacion(this.emailRecuperar.trim()).subscribe({
      next: (r: any) => {
        this.enviandoRecuperacion.set(false);
        this.mensaje.set(r?.mensaje || 'Si el correo está registrado, te enviamos un enlace para restablecer tu contraseña.');
      },
      error: () => {
        this.enviandoRecuperacion.set(false);
        this.mensaje.set('No pudimos procesar la solicitud. Intenta nuevamente en unos minutos.');
      }
    });
  }

  enviar() {
    if (this.modoRegistro) {
      this.authService.registrar(this.usuario).subscribe({
        next: () => {
          this.mensaje.set('¡Registro exitoso! Ahora puedes iniciar sesión.');
          this.modoRegistro = false;
        },
        error: (err) => {
          console.error('Error:', err);
          this.mensaje.set('Error al registrar. Revisa que el correo no exista ya.');
        }
      });
    } else {
      const credenciales = { email: this.usuario.email, password: this.usuario.password };
      
      this.authService.login(credenciales).subscribe({
        next: (respuesta: any) => {
          if (respuesta.requiere_terminos) {
            this.authService.limpiarSesionLocal();
            this.sesionPendiente = respuesta.sesion;
            this.usuario.acepta_terminos = false;
            this.usuario.password = '';
            this.esperandoConsentimientoGoogle.set(true);
            return;
          }
          this.authService.guardarSesion(respuesta.sesion);
          this.router.navigate(['/inicio']);
        },
        error: (err) => {
          console.error('Error de login:', err);
          const msg = err?.error?.message;
          this.mensaje.set(
            typeof msg === 'string' && msg.includes('desactivada')
              ? msg
              : 'Correo o contraseña incorrectos.'
          );
        }
      });
    }
  }
}