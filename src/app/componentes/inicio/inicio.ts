import { Component, OnInit, inject } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '../../servicios/auth.service';

@Component({
  selector: 'app-inicio',
  standalone: true,
  templateUrl: './inicio.html'
})
export class InicioComponent implements OnInit {
  private authService = inject(AuthService);
  private router = inject(Router);

  // 1. Declarar las propiedades que pide el HTML
  nombreUsuario: string = '';
  tipo: string | null = '';
  rol: string | null = '';

  // 2. Inicializar las propiedades al cargar el componente
  ngOnInit() {
    this.nombreUsuario = localStorage.getItem('siref_nombre') || 'Usuario';
    this.tipo = this.authService.obtenerTipoUsuario();
    this.rol = this.authService.obtenerRol();
  }

  // 3. Declarar la función que pide el botón en el HTML
  cerrarSesion() {
    this.authService.cerrarSesion();
    this.router.navigate(['/login']);
  }
}