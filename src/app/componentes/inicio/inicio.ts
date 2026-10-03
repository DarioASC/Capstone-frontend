import { Component, OnInit, inject, signal, computed } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../servicios/auth.service';
import { EstructuraService, Estructura } from '../../servicios/estructura.service';
import { AlertaService, Alerta } from '../../servicios/alerta.service';

// Mismo valor que usa el backend (riesgos.service.ts) para marcar el estado
// que pone la vigilancia climática automática.
const ESTADO_EN_RIESGO = 'En Riesgo';

@Component({
  selector: 'app-inicio',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './inicio.html'
})
export class InicioComponent implements OnInit {
  private authService = inject(AuthService);
  private estructuraService = inject(EstructuraService);
  private alertaService = inject(AlertaService);
  private router = inject(Router);

  nombreUsuario: string = '';
  tipo: string | null = '';
  rol: string | null = '';

  // RF12: mapa de riesgos del dashboard. Se arma con los datos reales de
  // /estructuras (su estado_riesgo ya lo mantiene solo RiesgosService) y
  // /alertas (solo para el Administrador, que es quien puede verlas).
  estructuras = signal<Estructura[]>([]);
  alertasRecientes = signal<Alerta[]>([]);
  cargando = signal(true);
  error = signal('');

  readonly esAdmin = () => this.tipo === 'INTERNO' && this.rol === 'admin';

  enRiesgo = computed(() => this.estructuras().filter(e => e.estado_riesgo === ESTADO_EN_RIESGO));
  enPrecaucion = computed(() => this.estructuras().filter(e => e.estado_riesgo === 'Precaucion'));
  enPeligro = computed(() => this.estructuras().filter(e => e.estado_riesgo === 'Peligro'));
  sinRiesgo = computed(() =>
    this.estructuras().filter(e => !['En Riesgo', 'Precaucion', 'Peligro'].includes(e.estado_riesgo))
  );

  ngOnInit() {
    this.nombreUsuario = localStorage.getItem('siref_nombre') || 'Usuario';
    this.tipo = this.authService.obtenerTipoUsuario();
    this.rol = this.authService.obtenerRol();

    this.estructuraService.obtenerEstructuras().subscribe({
      next: (datos) => { this.estructuras.set(datos); this.cargando.set(false); },
      error: () => { this.error.set('No se pudo cargar el estado de las estructuras.'); this.cargando.set(false); }
    });

    // Las alertas son solo del Administrador: para otros roles, el backend
    // respondería 403, así que ni se pide.
    if (this.esAdmin()) {
      this.alertaService.listar(1, null, 5).subscribe({
        next: (res) => this.alertasRecientes.set(res.datos),
        error: () => { /* el resto del dashboard sigue funcionando sin esto */ }
      });
    }
  }

  cerrarSesion() {
    this.authService.cerrarSesion();
    this.router.navigate(['/login']);
  }
}