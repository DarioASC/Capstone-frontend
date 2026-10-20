import { Component, ElementRef, OnInit, ViewChild, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { UmbralService, Umbral } from '../../servicios/umbral.service';
import { EstructuraService, TipoEstructura } from '../../servicios/estructura.service';

interface FormUmbral {
  tipo_estructura_id: number | null;
  viento_max_kmh: number | null;
  lluvia_max_mm: number | null;
}

@Component({
  selector: 'app-umbrales',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './umbrales.html',
  styleUrl: './umbrales.scss'
})
export class UmbralesComponent implements OnInit {
  private umbralService = inject(UmbralService);
  private estructuraService = inject(EstructuraService);

  umbrales = signal<Umbral[]>([]);
  tipos = signal<TipoEstructura[]>([]);
  cargando = signal(true);
  guardando = signal(false);
  mensaje = signal('');
  error = signal('');
  editandoId = signal<number | null>(null);

  // Ventana emergente (<dialog> nativo) para crear y editar. Mientras está cerrada su
  // contenido no existe, y el navegador se encarga de Escape, del fondo oscuro y de
  // mantener el foco dentro de la ventana.
  @ViewChild('dialogo') dialogo?: ElementRef<HTMLDialogElement>;
  dialogoAbierto = signal(false);
  // Errores al guardar: se muestran DENTRO de la ventana (la de la página queda tapada).
  errorFormulario = signal('');

  form: FormUmbral = this.formVacio();

  ngOnInit() {
    this.estructuraService.obtenerTipos().subscribe({
      next: (datos) => this.tipos.set(datos),
      error: () => this.error.set('No se pudieron cargar los tipos de estructura.')
    });
    this.cargar();
  }

  private formVacio(): FormUmbral {
    return { tipo_estructura_id: null, viento_max_kmh: null, lluvia_max_mm: null };
  }

  private textoError(err: any, porDefecto: string): string {
    const m = err?.error?.message;
    return Array.isArray(m) ? m.join(' ') : (typeof m === 'string' ? m : porDefecto);
  }

  // Un tipo de estructura solo puede tener un umbral (regla del backend): se ofrecen
  // en el select únicamente los tipos que aún no tienen uno, salvo el que se está editando.
  get tiposDisponibles(): TipoEstructura[] {
    const usados = new Set(this.umbrales().filter(u => u.id !== this.editandoId()).map(u => u.tipo_estructura.id));
    return this.tipos().filter(t => !usados.has(t.id) || t.id === this.form.tipo_estructura_id);
  }

  // Si todos los tipos ya tienen su umbral, no hay nada nuevo que crear (solo editar).
  get hayTiposLibres(): boolean {
    const usados = new Set(this.umbrales().map(u => u.tipo_estructura.id));
    return this.tipos().some(t => !usados.has(t.id));
  }

  get editando(): boolean {
    return this.editandoId() !== null;
  }

  get formularioValido(): boolean {
    const f = this.form;
    return f.tipo_estructura_id !== null && f.viento_max_kmh !== null && f.viento_max_kmh > 0
      && f.lluvia_max_mm !== null && f.lluvia_max_mm > 0;
  }

  cargar() {
    this.cargando.set(true);
    this.umbralService.listar().subscribe({
      next: (datos) => { this.umbrales.set(datos); this.cargando.set(false); },
      error: (err) => { this.error.set(this.textoError(err, 'No se pudieron cargar los umbrales.')); this.cargando.set(false); }
    });
  }


  // --- Ventana de crear / editar ---
  nuevo() {
    this.mensaje.set('');
    this.error.set('');
    this.limpiarFormulario();
    this.abrirDialogo();
  }

  private abrirDialogo() {
    this.errorFormulario.set('');
    this.dialogoAbierto.set(true);
    this.dialogo?.nativeElement.showModal();
  }

  cerrarDialogo() {
    this.dialogo?.nativeElement.close(); // dispara (close) -> alCerrarDialogo()
  }

  // Se ejecuta SIEMPRE que la ventana se cierra: botón Cancelar, tecla Escape o tras guardar.
  alCerrarDialogo() {
    this.dialogoAbierto.set(false);
    this.limpiarFormulario();
  }

  guardar() {
    if (!this.formularioValido || this.guardando()) return;
    this.mensaje.set('');
    this.error.set('');
    this.errorFormulario.set('');
    this.guardando.set(true);

    const payload = {
      tipo_estructura_id: this.form.tipo_estructura_id as number,
      viento_max_kmh: this.form.viento_max_kmh as number,
      lluvia_max_mm: this.form.lluvia_max_mm as number
    };
    const id = this.editandoId();
    const peticion = id === null ? this.umbralService.crear(payload) : this.umbralService.actualizar(id, payload);

    peticion.subscribe({
      next: (u) => {
        this.guardando.set(false);
        this.cerrarDialogo();
        this.mensaje.set(`Umbral de "${u.tipo_estructura.nombre}" ${id === null ? 'creado' : 'actualizado'} correctamente.`);
        this.cargar();
      },
      error: (err) => {
        this.guardando.set(false);
        this.errorFormulario.set(this.textoError(err, 'No se pudo guardar el umbral.'));
      }
    });
  }

  editar(u: Umbral) {
    this.mensaje.set('');
    this.error.set('');
    this.form = { tipo_estructura_id: u.tipo_estructura.id, viento_max_kmh: u.viento_max_kmh, lluvia_max_mm: u.lluvia_max_mm };
    this.editandoId.set(u.id);
    this.abrirDialogo();
  }

  limpiarFormulario() {
    this.form = this.formVacio();
    this.editandoId.set(null);
  }

  eliminar(u: Umbral) {
    if (!confirm(`¿Eliminar el umbral de "${u.tipo_estructura.nombre}"? Esas estructuras dejarán de vigilarse climáticamente hasta que configures uno nuevo.`)) return;
    this.mensaje.set('');
    this.error.set('');
    this.umbralService.eliminar(u.id).subscribe({
      next: () => { this.mensaje.set(`Umbral de "${u.tipo_estructura.nombre}" eliminado.`); this.cargar(); },
      error: (err) => this.error.set(this.textoError(err, 'No se pudo eliminar el umbral.'))
    });
  }
}