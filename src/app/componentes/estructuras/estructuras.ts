import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { EstructuraService, Estructura, TipoEstructura } from '../../servicios/estructura.service';
import { MapaUbicacionComponent } from '../mapa-ubicacion/mapa-ubicacion';

interface FormEstructura {
  nombre: string;
  tipo_estructura_id: number | null;
  latitud: number | null;
  longitud: number | null;
  estado_riesgo: string;
}

@Component({
  selector: 'app-estructuras',
  standalone: true,
  imports: [FormsModule, MapaUbicacionComponent],
  templateUrl: './estructuras.html',
  styleUrl: './estructuras.scss'
})
export class EstructurasComponent implements OnInit {
  private estructuraService = inject(EstructuraService);

  // Estado que cambia dentro de callbacks HTTP: va en signals para que la
  // pantalla se actualice al instante (la app no usa zone.js).
  listaEstructuras = signal<Estructura[]>([]);
  tipos = signal<TipoEstructura[]>([]);
  mensaje = signal('');
  error = signal('');
  guardando = signal(false);
  editandoId = signal<number | null>(null);

  // Qué fila de la tabla tiene su mapa de ubicación desplegado (null = ninguna).
  filaMapaAbierta = signal<number | null>(null);

  form: FormEstructura = this.formVacio();

  ngOnInit() {
    this.cargarTipos();
    this.cargarEstructuras();
  }

  private formVacio(): FormEstructura {
    return { nombre: '', tipo_estructura_id: null, latitud: null, longitud: null, estado_riesgo: 'Sin Riesgo' };
  }

  private textoError(err: any, porDefecto: string): string {
    const m = err?.error?.message;
    return Array.isArray(m) ? m.join(' ') : (m || porDefecto);
  }

  get editando(): boolean {
    return this.editandoId() !== null;
  }

  get formularioValido(): boolean {
    const f = this.form;
    return !!f.nombre.trim() && f.tipo_estructura_id !== null && f.latitud !== null && f.longitud !== null;
  }

  cargarTipos() {
    this.estructuraService.obtenerTipos().subscribe({
      next: (datos) => this.tipos.set(datos),
      error: (err) => this.error.set(this.textoError(err, 'No se pudieron cargar los tipos de estructura.'))
    });
  }

  cargarEstructuras() {
    this.estructuraService.obtenerEstructuras().subscribe({
      next: (datos) => this.listaEstructuras.set(datos),
      error: (err) => this.error.set(this.textoError(err, 'No se pudieron cargar las estructuras.'))
    });
  }

  guardar() {
    if (!this.formularioValido || this.guardando()) return;
    this.mensaje.set('');
    this.error.set('');
    this.guardando.set(true);

    const payload = {
      nombre: this.form.nombre.trim(),
      tipo_estructura_id: this.form.tipo_estructura_id,
      latitud: this.form.latitud as number,
      longitud: this.form.longitud as number,
      estado_riesgo: this.form.estado_riesgo
    };

    const id = this.editandoId();
    const peticion = id === null
      ? this.estructuraService.crearEstructura(payload)
      : this.estructuraService.actualizarEstructura(id, payload);

    peticion.subscribe({
      next: (e) => {
        this.mensaje.set(id === null ? `Estructura "${e.nombre}" creada.` : `Estructura "${e.nombre}" actualizada.`);
        this.limpiarFormulario();
        this.guardando.set(false);
        this.cargarEstructuras();
      },
      error: (err) => {
        this.guardando.set(false);
        this.error.set(this.textoError(err, id === null ? 'No se pudo crear la estructura.' : 'No se pudo actualizar la estructura.'));
      }
    });
  }

  editar(est: Estructura) {
    this.mensaje.set('');
    this.error.set('');
    this.form = {
      nombre: est.nombre,
      tipo_estructura_id: est.tipo_estructura?.id ?? null,
      latitud: est.latitud,
      longitud: est.longitud,
      estado_riesgo: est.estado_riesgo
    };
    this.editandoId.set(est.id ?? null);
  }

  eliminar(est: Estructura) {
    if (!est.id) return;
    if (!confirm(`¿Dar de baja "${est.nombre}"? Dejará de mostrarse, pero su historial de inspecciones y alertas se conserva.`)) return;
    this.mensaje.set('');
    this.error.set('');
    this.estructuraService.eliminarEstructura(est.id).subscribe({
      next: () => {
        this.mensaje.set(`Estructura "${est.nombre}" dada de baja.`);
        // Si justo se estaba editando la que se dio de baja, limpiamos el formulario.
        if (this.editandoId() === est.id) this.limpiarFormulario();
        this.cargarEstructuras();
      },
      error: (err) => this.error.set(this.textoError(err, 'No se pudo dar de baja la estructura.'))
    });
  }

  limpiarFormulario() {
    this.form = this.formVacio();
    this.editandoId.set(null);
  }

  alternarMapaFila(est: Estructura) {
    if (!est.id) return;
    this.filaMapaAbierta.set(this.filaMapaAbierta() === est.id ? null : est.id);
  }
}