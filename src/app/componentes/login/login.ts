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

  // ESTO ATRAPA A GOOGLE CUANDO VUELVE
  ngOnInit() {
    // Solución al TS7006 y TS2571 agregando explícitamente (params: any)
    this.route.queryParams.subscribe((params: any) => {
      if (params['token']) {
        localStorage.setItem('siref_token', params['token']);
        localStorage.setItem('siref_nombre', params['nombre'] || 'Usuario Google');
        this.router.navigate(['/inicio']);
      }
    });
  }

  // ESTA FUNCIÓN INICIA EL VIAJE
  loginConGoogle() {
    window.location.href = 'http://localhost:3000/usuarios/google';
  }

  cambiarModo() {
    this.modoRegistro = !this.modoRegistro;
    this.mensaje.set('');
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
          // 1. Guardamos el Token seguro y el nombre en el navegador
          localStorage.setItem('siref_token', respuesta.access_token);
          localStorage.setItem('siref_nombre', respuesta.nombre);
          
          // 2. Redirigimos al usuario directamente al Dashboard
          this.router.navigate(['/inicio']);
        },
        error: (err) => {
          console.error('Error de login:', err);
          this.mensaje.set('Correo o contraseña incorrectos.');
        }
      });
    }
  }
}