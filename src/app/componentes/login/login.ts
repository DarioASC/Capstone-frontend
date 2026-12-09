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
  mensajeEsError = signal(false);

  // --- Validación del formulario (mismas reglas que el backend: auth/validaciones.ts) ---
  mostrarPassword = signal(false);
  intentoEnvio = signal(false);
  enviando = signal(false);
  private tocado = signal({ nombre: false, email: false, password: false });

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
        this.avisar('Tu cuenta está desactivada. Contacta a un administrador.', true);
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
          error: () => this.avisar('No pudimos iniciar tu sesión con Google. Intenta nuevamente.', true)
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

  // ---------- Validaciones ----------
  private static readonly REGEX_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

  errorNombre(): string | null {
    const n = this.usuario.nombre.trim();
    if (n.length < 2) return 'Ingresa tu nombre completo (mínimo 2 caracteres).';
    if (n.length > 100) return 'El nombre no puede superar los 100 caracteres.';
    if (!/\p{L}/u.test(n)) return 'El nombre debe incluir letras.';
    return null;
  }

  errorEmail(): string | null {
    const e = this.usuario.email.trim();
    if (!e) return 'Ingresa tu correo electrónico.';
    if (e.length > 254 || !LoginComponent.REGEX_EMAIL.test(e)) {
      return 'Ingresa un correo válido, por ejemplo nombre@empresa.cl.';
    }
    return null;
  }

  // Al iniciar sesión solo se exige que haya algo escrito: las cuentas antiguas pueden tener
  // contraseñas que no cumplen las reglas nuevas, y no hay que impedirles entrar.
  errorPassword(): string | null {
    if (!this.usuario.password) return 'Ingresa tu contraseña.';
    if (!this.modoRegistro) return null;
    return this.reglasPassword().every(r => r.ok) ? null : 'La contraseña no cumple los requisitos.';
  }

  reglasPassword() {
    const p = this.usuario.password;
    return [
      { texto: 'Al menos 8 caracteres', ok: p.length >= 8 },
      { texto: 'Al menos una letra', ok: /\p{L}/u.test(p) },
      { texto: 'Al menos un número', ok: /\d/.test(p) },
    ];
  }

  tocar(campo: 'nombre' | 'email' | 'password') {
    this.tocado.update(t => ({ ...t, [campo]: true }));
  }

  // Se muestra el error cuando la persona ya salió del campo o intentó enviar.
  verError(campo: 'nombre' | 'email' | 'password'): string | null {
    if (!this.tocado()[campo] && !this.intentoEnvio()) return null;
    if (campo === 'nombre') return this.modoRegistro ? this.errorNombre() : null;
    return campo === 'email' ? this.errorEmail() : this.errorPassword();
  }

  private formularioValido(): boolean {
    if (this.errorEmail() || this.errorPassword()) return false;
    if (this.modoRegistro && (this.errorNombre() || !this.usuario.acepta_terminos)) return false;
    return true;
  }

  private reiniciarValidacion() {
    this.intentoEnvio.set(false);
    this.tocado.set({ nombre: false, email: false, password: false });
    this.mostrarPassword.set(false);
  }

  private avisar(texto: string, esError: boolean) {
    this.mensajeEsError.set(esError);
    this.mensaje.set(texto);
  }

  // Lee el motivo que devuelve el backend (texto o lista) o describe el problema de red.
  private motivo(err: any, porDefecto: string): string {
    if (err?.status === 0) return 'No hay conexión con el servidor. Revisa tu internet e intenta de nuevo.';
    const m = err?.error?.message;
    if (Array.isArray(m) && m.length) return String(m[0]);
    return typeof m === 'string' && m ? m : porDefecto;
  }

  cambiarModo() {
    this.modoRegistro = !this.modoRegistro;
    this.avisar('', false);
    this.reiniciarValidacion();
  }

  seleccionarModo(esRegistro: boolean) {
    this.modoRegistro = esRegistro;
    this.avisar('', false);
    this.reiniciarValidacion();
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
    if (this.enviando()) return;
    this.intentoEnvio.set(true);
    if (!this.formularioValido()) {
      this.avisar('Revisa los campos marcados antes de continuar.', true);
      return;
    }
    this.avisar('', false);
    this.enviando.set(true);

    if (this.modoRegistro) {
      const datos = {
        nombre: this.usuario.nombre.trim(),
        email: this.usuario.email.trim().toLowerCase(),
        password: this.usuario.password,
        acepta_terminos: this.usuario.acepta_terminos,
      };
      this.authService.registrar(datos).subscribe({
        next: () => {
          this.enviando.set(false);
          this.usuario.password = '';
          this.usuario.acepta_terminos = false;
          this.modoRegistro = false;
          this.reiniciarValidacion();
          this.avisar('¡Registro exitoso! Ahora puedes iniciar sesión.', false);
        },
        error: (err) => {
          this.enviando.set(false);
          this.avisar(
            err?.status === 409
              ? 'Ya existe una cuenta con ese correo. Inicia sesión o recupera tu contraseña.'
              : this.motivo(err, 'No pudimos crear tu cuenta. Intenta nuevamente.'),
            true,
          );
        }
      });
    } else {
      const credenciales = { email: this.usuario.email.trim(), password: this.usuario.password };

      this.authService.login(credenciales).subscribe({
        next: (respuesta: any) => {
          this.enviando.set(false);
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
          this.enviando.set(false);
          const msg = err?.error?.message;
          if (err?.status === 0) {
            this.avisar(this.motivo(err, ''), true);
          } else if (typeof msg === 'string' && msg.includes('desactivada')) {
            this.avisar(msg, true);
          } else if (err?.status === 400) {
            this.avisar(this.motivo(err, 'Revisa tu correo y contraseña.'), true);
          } else {
            this.avisar('Correo o contraseña incorrectos.', true);
          }
        }
      });
    }
  }
}
