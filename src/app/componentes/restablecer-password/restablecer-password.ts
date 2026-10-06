import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { AuthService } from '../../servicios/auth.service';

const LARGO_MIN_PASSWORD = 8; // mismo mínimo que exige el backend (usuarios.service.ts)

// Pantalla a la que llega el enlace del correo de recuperación
// (".../restablecer-password?token=..."). Pide la nueva contraseña dos veces
// y la envía junto al token; el backend valida que no haya expirado (1 hora)
// y que sea de un solo uso.
@Component({
  selector: 'app-restablecer-password',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './restablecer-password.html',
  styleUrl: './restablecer-password.scss'
})
export class RestablecerPasswordComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private authService = inject(AuthService);

  token = '';
  password = '';
  confirmarPassword = '';

  tokenPresente = signal(true);
  enviando = signal(false);
  exito = signal(false);
  mensaje = signal('');
  error = signal('');

  get formularioValido(): boolean {
    return this.password.length >= LARGO_MIN_PASSWORD && this.password === this.confirmarPassword;
  }

  get noCoinciden(): boolean {
    return this.confirmarPassword.length > 0 && this.password !== this.confirmarPassword;
  }

  ngOnInit() {
    const token = this.route.snapshot.queryParamMap.get('token');
    if (!token) {
      // Alguien llegó a esta URL sin pasar por el enlace del correo.
      this.tokenPresente.set(false);
      return;
    }
    this.token = token;
  }

  enviar() {
    if (!this.formularioValido || this.enviando()) return;
    this.error.set('');
    this.enviando.set(true);

    this.authService.restablecerPassword(this.token, this.password).subscribe({
      next: (r: any) => {
        this.enviando.set(false);
        this.exito.set(true);
        this.mensaje.set(r?.mensaje || 'Contraseña actualizada correctamente.');
      },
      error: (err) => {
        this.enviando.set(false);
        // El backend responde 400 con el mismo mensaje tanto si el token expiró
        // como si ya se usó antes (es de un solo uso): no hay nada más que
        // distinguir aquí, solo mostrarlo y ofrecer pedir uno nuevo.
        this.error.set(err?.error?.message || 'No se pudo restablecer la contraseña. Solicita un enlace nuevo.');
      }
    });
  }

  irALogin() {
    this.router.navigate(['/login']);
  }
}