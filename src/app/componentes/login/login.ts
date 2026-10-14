import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, ActivatedRoute } from '@angular/router';
import { AuthService } from '../../servicios/auth.service';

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
  private route = inject(ActivatedRoute); // <-- Nos permite leer la URL (?token=...)

  modoRegistro = false; 
  usuario = { nombre: '', email: '', password: '', acepta_terminos: false };
  mensaje = signal('');

  // --- Recuperación de contraseña ("¿olvidaste tu contraseña?") ---
  modoRecuperar = signal(false);
  emailRecuperar = '';
  enviandoRecuperacion = signal(false);

  // --- Estado para exigir el checklist de términos también a usuarios de Google ---
  esperandoConsentimientoGoogle = signal(false);
  private tokenPendienteGoogle = '';
  private nombrePendienteGoogle = '';
  private emailPendienteGoogle = '';

  // ESTO ATRAPA A GOOGLE CUANDO VUELVE
  ngOnInit() {
    // Solución al TS7006 y TS2571 agregando explícitamente (params: any)
    this.route.queryParams.subscribe((params: any) => {
      // Google nos devuelve este aviso si un administrador desactivó la cuenta.
      if (params['error'] === 'cuenta-desactivada') {
        this.mensaje.set('Tu cuenta está desactivada. Contacta a un administrador.');
        return;
      }

      if (params['token']) {
        // Si el usuario (nuevo o antiguo) todavía no ha aceptado los términos,
        // no lo dejamos entrar directo: primero debe marcar el checklist.
        if (params['requiereTerminos'] === 'true') {
          this.tokenPendienteGoogle = params['token'];
          this.nombrePendienteGoogle = params['nombre'] || 'Usuario Google';
          this.emailPendienteGoogle = params['email'] || '';
          this.esperandoConsentimientoGoogle.set(true);
          return;
        }

        localStorage.setItem('siref_token', params['token']);
        localStorage.setItem('siref_nombre', params['nombre'] || 'Usuario Google');
        this.router.navigate(['/inicio']);
      }
    });
  }

  // El usuario de Google marca el checklist y confirma
  aceptarTerminosGoogle() {
    this.authService.aceptarTerminos(this.emailPendienteGoogle).subscribe({
      next: () => {
        localStorage.setItem('siref_token', this.tokenPendienteGoogle);
        localStorage.setItem('siref_nombre', this.nombrePendienteGoogle);
        this.esperandoConsentimientoGoogle.set(false);
        this.router.navigate(['/inicio']);
      },
      error: () => {
        this.mensaje.set('No pudimos registrar tu aceptación de términos. Intenta nuevamente.');
      }
    });
  }

  // El usuario de Google rechaza: no se le deja entrar y se descarta el token pendiente
  cancelarConsentimientoGoogle() {
    this.tokenPendienteGoogle = '';
    this.nombrePendienteGoogle = '';
    this.emailPendienteGoogle = '';
    this.esperandoConsentimientoGoogle.set(false);
    this.router.navigate(['/login']);
  }

  // ESTA FUNCIÓN INICIA EL VIAJE
  loginConGoogle() {
    window.location.href = 'http://localhost:3000/usuarios/google';
  }

  cambiarModo() {
    this.modoRegistro = !this.modoRegistro;
    this.mensaje.set('');
  }

  mostrarRecuperar() {
    this.modoRecuperar.set(true);
    this.emailRecuperar = this.usuario.email; // si ya escribió su correo, se lo precargamos
    this.mensaje.set('');
  }

  cancelarRecuperar() {
    this.modoRecuperar.set(false);
    this.mensaje.set('');
  }

  // El backend SIEMPRE responde el mismo mensaje genérico (exista o no el correo),
  // para no revelarle a un desconocido si una cuenta está registrada. Por eso aquí
  // no hay rama de "error": cualquier respuesta exitosa muestra ese mismo texto.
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
      // FLUJO DE REGISTRO
      this.authService.registrar(this.usuario).subscribe({
        next: () => {
          this.mensaje.set('¡Registro exitoso! Ahora puedes iniciar sesión.');
          this.modoRegistro = false; // Vuelve a la pantalla de login
        },
        error: (err) => {
          console.error('Error:', err);
          this.mensaje.set('Error al registrar. Revisa que el correo no exista ya.');
        }
      });
    } else {
      // FLUJO DE LOGIN DEFINITIVO
      const credenciales = { email: this.usuario.email, password: this.usuario.password };
      
      this.authService.login(credenciales).subscribe({
        next: (respuesta: any) => {
          // Si revocó su consentimiento desde el perfil, debe aceptar de nuevo antes de entrar.
          if (respuesta.requiere_terminos) {
            this.tokenPendienteGoogle = respuesta.access_token;
            this.nombrePendienteGoogle = respuesta.nombre;
            this.emailPendienteGoogle = credenciales.email;
            this.usuario.acepta_terminos = false;
            this.usuario.password = '';
            this.esperandoConsentimientoGoogle.set(true);
            return;
          }
          // 1. Guardamos el Token seguro y el nombre en el navegador
          localStorage.setItem('siref_token', respuesta.access_token);
          localStorage.setItem('siref_nombre', respuesta.nombre);
          
          // 2. Redirigimos al usuario directamente al Dashboard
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