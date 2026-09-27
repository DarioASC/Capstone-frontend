import { Component, OnInit, inject } from '@angular/core';
import { AuthService } from '../../servicios/auth.service';
import { Router } from '@angular/router';

@Component({
  selector: 'app-inicio',
  standalone: true,
  templateUrl: './inicio.html',
})
export class InicioComponent implements OnInit {
  private authService = inject(AuthService);
  private router = inject(Router);

  nombreUsuario: string = '';
  tipo: string | null = '';
  rol: string | null = '';

  ngOnInit() {
    this.nombreUsuario = localStorage.getItem('siref_nombre') || 'Usuario';
    this.tipo = this.authService.obtenerTipoUsuario();
    this.rol = this.authService.obtenerRol();
  }

  cerrarSesion() {
    this.authService.cerrarSesion();
    this.router.navigate(['/login']);
  }
}