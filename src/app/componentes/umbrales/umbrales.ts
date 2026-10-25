import { Component, ElementRef, OnInit, ViewChild, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { EstructuraService, Estructura, SugerenciaUmbral, ClimaActual } from '../../servicios/estructura.service';

@Component({
  selector: 'app-umbrales',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './umbrales.html',
  styleUrl: './umbrales.scss'
})
export class UmbralesComponent implements OnInit {
  private estructuraService = inject(EstructuraService);

  estructuras = signal<Estructura[]>([]);
  cargando = signal(true);
  guardando = signal(false);
  mensaje = signal('');
  error = signal('');

  // Ventana emergente (<dialog> nativo) para definir/editar el umbral de una estructura.
  @ViewChild('dialogoEst') dialogoEst?: ElementRef<HTMLDialogElement>;
  dialogoEstAbierto = signal(false);
  estructuraId: number | null = null;
  editandoEstructura = signal(false);
  formEst = { viento: null as number | null, lluvia: null as number | null };
  sugiriendo = signal(false);
  sugerencia = signal<SugerenciaUmbral | null>(null);
  errorEst = signal('');
  clima = signal<ClimaActual | null>(null);
  climaError = signal('');
  cargandoClima = signal(false);

  ngOnInit() {
    this.cargarEstructuras();
  }

  private textoError(err: any, porDefecto: string): string {
    const m = err?.error?.message;
    return Array.isArray(m) ? m.join(' ') : (typeof m === 'string' ? m : porDefecto);
  }

  cargarEstructuras() {
    this.estructuraService.obtenerEstructuras().subscribe({
      next: (datos) => { this.estructuras.set(datos); this.cargando.set(false); },
      error: () => { this.error.set('No se pudieron cargar las estructuras.'); this.cargando.set(false); }
    });
  }

  tienePropio(e: Estructura): boolean {
    return e.umbral_viento_kmh != null && e.umbral_lluvia_mm != null;
  }


  get estructuraElegida(): Estructura | undefined {
    return this.estructuras().find(e => e.id === this.estructuraId);
  }

  get fichaVacia(): boolean {
    const e = this.estructuraElegida;
    return !e || [e.material, e.altura_m, e.anio_construccion, e.estado_conservacion, e.viento_diseno_kmh, e.descripcion_tecnica]
      .every(v => v === null || v === undefined || v === '');
  }

  get formEstValido(): boolean {
    return this.estructuraId !== null && !!this.formEst.viento && this.formEst.viento > 0 && !!this.formEst.lluvia && this.formEst.lluvia > 0;
  }

  editarEst(e: Estructura) {
    this.mensaje.set('');
    this.error.set('');
    this.prepararEst(e);
    this.abrirDialogoEst();
  }

  private prepararEst(e: Estructura | null) {
    this.estructuraId = e?.id ?? null;
    this.editandoEstructura.set(e !== null);
    this.formEst = { viento: e?.umbral_viento_kmh ?? null, lluvia: e?.umbral_lluvia_mm ?? null };
    this.sugerencia.set(null);
    this.errorEst.set('');
    this.cargarClima();
  }

  private abrirDialogoEst() {
    this.dialogoEstAbierto.set(true);
    this.dialogoEst?.nativeElement.showModal();
  }

  cerrarDialogoEst() {
    this.dialogoEst?.nativeElement.close();
  }

  alCerrarDialogoEst() {
    this.dialogoEstAbierto.set(false);
    this.prepararEst(null);
  }

  // Clima real del lugar: ayuda a decidir qué umbral tiene sentido para esa ubicación.
  cargarClima() {
    this.clima.set(null);
    this.climaError.set('');
    const id = this.estructuraId;
    if (id === null) return;
    this.cargandoClima.set(true);
    this.estructuraService.climaActual(id).subscribe({
      next: (c) => { if (id === this.estructuraId) { this.clima.set(c); } this.cargandoClima.set(false); },
      error: () => { if (id === this.estructuraId) { this.climaError.set('No se pudo consultar el clima ahora.'); } this.cargandoClima.set(false); }
    });
  }

  alCambiarEstructura() {
    // Al cambiar de estructura, una sugerencia anterior ya no corresponde.
    this.sugerencia.set(null);
    this.errorEst.set('');
  }

  sugerirConIA() {
    if (this.estructuraId === null || this.sugiriendo()) return;
    this.errorEst.set('');
    this.sugerencia.set(null);
    this.sugiriendo.set(true);
    const id = this.estructuraId;
    this.estructuraService.sugerirUmbral(id).subscribe({
      next: (s) => {
        this.sugiriendo.set(false);
        if (id !== this.estructuraId) return; // cambió de estructura mientras esperaba
        this.sugerencia.set(s);
        this.formEst = { viento: s.viento_max_kmh, lluvia: s.lluvia_max_mm };
      },
      error: (err) => {
        this.sugiriendo.set(false);
        this.errorEst.set(this.textoError(err, 'No se pudo obtener la sugerencia.'));
      }
    });
  }

  guardarEst() {
    if (!this.formEstValido || this.guardando()) return;
    this.guardando.set(true);
    this.errorEst.set('');
    const e = this.estructuraElegida;
    this.estructuraService.fijarUmbral(this.estructuraId as number, this.formEst.viento as number, this.formEst.lluvia as number).subscribe({
      next: () => {
        this.guardando.set(false);
        this.cerrarDialogoEst();
        this.mensaje.set(`Umbral de "${e?.nombre}" guardado.`);
        this.cargarEstructuras();
      },
      error: (err) => {
        this.guardando.set(false);
        this.errorEst.set(this.textoError(err, 'No se pudo guardar el umbral.'));
      }
    });
  }

  quitarEst(e: Estructura) {
    if (!confirm(`¿Quitar el umbral de "${e.nombre}"? La estructura dejará de vigilarse climáticamente hasta que le definas uno nuevo.`)) return;
    this.mensaje.set('');
    this.error.set('');
    this.estructuraService.quitarUmbral(e.id as number).subscribe({
      next: () => { this.mensaje.set(`Se quitó el umbral de "${e.nombre}"; ya no se vigila.`); this.cargarEstructuras(); },
      error: (err) => this.error.set(this.textoError(err, 'No se pudo quitar el umbral.'))
    });
  }
}
