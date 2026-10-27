import { Component, ElementRef, ViewChild, inject, OnInit, signal, computed } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { EstructuraService, Estructura, TipoEstructura, ObservacionEstructura, MATERIALES, ESTADOS_CONSERVACION } from '../../servicios/estructura.service';
import { EmpresaService, EmpresaResumen } from '../../servicios/empresa.service';
import { AuthService } from '../../servicios/auth.service';
import { ReporteService, FormatoReporte } from '../../servicios/reporte.service';
import { MapaUbicacionComponent } from '../mapa-ubicacion/mapa-ubicacion';

interface FormEstructura {
  nombre: string;
  tipo_estructura_id: number | null;
  latitud: number | null;
  longitud: number | null;
  estado_riesgo: string;
  empresa_id: number | null;
  material: string;
  altura_m: number | null;
  anio_construccion: number | null;
  estado_conservacion: string;
  viento_diseno_kmh: number | null;
  descripcion_tecnica: string;
}

@Component({
  selector: 'app-estructuras',
  standalone: true,
  imports: [FormsModule, MapaUbicacionComponent, DatePipe, DecimalPipe],
  templateUrl: './estructuras.html',
  styleUrl: './estructuras.scss'
})
export class EstructurasComponent implements OnInit {
  private estructuraService = inject(EstructuraService);
  private empresaService = inject(EmpresaService);
  private authService = inject(AuthService);
  private reporteService = inject(ReporteService);

  // Qué reporte se está generando ahora (para deshabilitar el botón y avisar): '' = ninguno.
  generandoReporte = signal('');

  // Solo el administrador interno crea, edita y da de baja estructuras. Todos los demás
  // (clientes, invitados, supervisores, inspectores) las ven en solo lectura, y cada
  // usuario externo ve únicamente las de su propia empresa (lo filtra el backend).
  readonly materiales = MATERIALES;
  readonly estadosConservacion = ESTADOS_CONSERVACION;

  // Las observaciones las ven y escriben quienes tienen un rol operativo; los clientes externos no.
  readonly puedeObservar = ['admin', 'supervisor', 'inspector'].includes(this.authService.obtenerRol() ?? '');

  // Ventana de "Ficha y observaciones" de una estructura.
  @ViewChild('dialogoDetalle') dialogoDetalle?: ElementRef<HTMLDialogElement>;
  detalle = signal<Estructura | null>(null);
  observaciones = signal<ObservacionEstructura[]>([]);
  cargandoObservaciones = signal(false);
  guardandoObservacion = signal(false);
  errorObservaciones = signal('');
  textoObservacion = signal('');

  readonly esAdmin = this.authService.obtenerTipoUsuario() === 'INTERNO' && this.authService.obtenerRol() === 'admin';
  empresas = signal<EmpresaResumen[]>([]);

  // Estado que cambia dentro de callbacks HTTP: va en signals para que la
  // pantalla se actualice al instante (la app no usa zone.js).
  listaEstructuras = signal<Estructura[]>([]);

  // Búsqueda y filtro por estado sobre la lista ya cargada (no vuelve a pedir nada al servidor).
  busqueda = signal('');
  filtroEstado = signal('');
  estructurasFiltradas = computed(() => {
    const texto = this.busqueda().trim().toLowerCase();
    const estado = this.filtroEstado();
    return this.listaEstructuras().filter(e =>
      (!estado || e.estado_riesgo === estado) &&
      (!texto || [e.nombre, e.tipo_estructura?.nombre, e.empresa?.nombre].some(v => (v ?? '').toLowerCase().includes(texto)))
    );
  });
  tipos = signal<TipoEstructura[]>([]);
  mensaje = signal('');
  error = signal('');
  guardando = signal(false);
  editandoId = signal<number | null>(null);

  // Ventana emergente (<dialog> nativo) para crear y editar. Mientras está cerrada su
  // contenido no existe (ni siquiera el mapa), y el navegador se encarga de Escape,
  // del fondo oscuro y de mantener el foco dentro de la ventana.
  @ViewChild('dialogo') dialogo?: ElementRef<HTMLDialogElement>;
  dialogoAbierto = signal(false);
  // Errores al guardar: se muestran DENTRO de la ventana (la de la página queda tapada).
  errorFormulario = signal('');

  // Qué fila de la tabla tiene su mapa de ubicación desplegado (null = ninguna).
  filaMapaAbierta = signal<number | null>(null);

  form: FormEstructura = this.formVacio();

  ngOnInit() {
    this.cargarEstructuras();
    if (this.esAdmin) {
      this.cargarTipos();
      this.empresaService.listarActivas().subscribe({ next: (e) => this.empresas.set(e), error: () => this.empresas.set([]) });
    }
  }

  private formVacio(): FormEstructura {
    return { nombre: '', tipo_estructura_id: null, latitud: null, longitud: null, estado_riesgo: 'Sin Riesgo', empresa_id: null,
      material: '', altura_m: null, anio_construccion: null, estado_conservacion: '', viento_diseno_kmh: null, descripcion_tecnica: '' };
  }

  private textoError(err: any, porDefecto: string): string {
    const m = err?.error?.message;
    return Array.isArray(m) ? m.join(' ') : (m || porDefecto);
  }

  // Color del estado de riesgo (se aplica con data-estado en el select y en la tabla).
  claseEstado(estado: string): string {
    switch (estado) {
      case 'Sin Riesgo': return 'sin';
      case 'Precaucion': return 'precaucion';
      case 'Peligro': return 'peligro';
      case 'En Riesgo': return 'enriesgo';   // lo pone solo la vigilancia climática
      default: return 'sin';
    }
  }

  // Mismo nombre que ve el usuario en el dashboard ("Peligro Crítico"); el valor guardado no cambia.
  etiquetaEstado(estado: string): string {
    switch (estado) {
      case 'Precaucion': return 'Precaución';
      case 'Peligro': return 'Peligro crítico';
      default: return estado;
    }
  }

  alBuscar(evento: Event) {
    this.busqueda.set((evento.target as HTMLInputElement).value);
  }

  alFiltrarEstado(evento: Event) {
    this.filtroEstado.set((evento.target as HTMLSelectElement).value);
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
      nombre: this.form.nombre.trim(),
      tipo_estructura_id: this.form.tipo_estructura_id,
      latitud: this.form.latitud as number,
      longitud: this.form.longitud as number,
      estado_riesgo: this.form.estado_riesgo,
      empresa_id: this.form.empresa_id,
      // Ficha técnica: vacío se envía como null para poder borrar un dato.
      material: this.form.material || null,
      altura_m: this.form.altura_m,
      anio_construccion: this.form.anio_construccion,
      estado_conservacion: this.form.estado_conservacion || null,
      viento_diseno_kmh: this.form.viento_diseno_kmh,
      descripcion_tecnica: this.form.descripcion_tecnica.trim() || null
    };

    const id = this.editandoId();
    const peticion = id === null
      ? this.estructuraService.crearEstructura(payload)
      : this.estructuraService.actualizarEstructura(id, payload);

    peticion.subscribe({
      next: (e) => {
        this.mensaje.set(id === null ? `Estructura "${e.nombre}" creada.` : `Estructura "${e.nombre}" actualizada.`);
        this.guardando.set(false);
        this.cerrarDialogo();
        this.cargarEstructuras();
      },
      error: (err) => {
        this.guardando.set(false);
        this.errorFormulario.set(this.textoError(err, id === null ? 'No se pudo crear la estructura.' : 'No se pudo actualizar la estructura.'));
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
      estado_riesgo: est.estado_riesgo,
      empresa_id: est.empresa?.id ?? null,
      material: est.material ?? '',
      altura_m: est.altura_m ?? null,
      anio_construccion: est.anio_construccion ?? null,
      estado_conservacion: est.estado_conservacion ?? '',
      viento_diseno_kmh: est.viento_diseno_kmh ?? null,
      descripcion_tecnica: est.descripcion_tecnica ?? ''
    };
    // Si su empresa fue desactivada no está en el selector: se agrega solo para no perder la asignación.
    const emp = est.empresa;
    if (emp && !this.empresas().some(e => e.id === emp.id)) {
      this.empresas.update(l => [...l, { id: emp.id, nombre: `${emp.nombre} (desactivada)` }]);
    }
    this.editandoId.set(est.id ?? null);
    this.abrirDialogo();
  }

  eliminar(est: Estructura) {
    if (!est.id) return;
    if (!confirm(`¿Dar de baja "${est.nombre}"? Dejará de mostrarse, pero su historial de inspecciones y alertas se conserva.`)) return;
    this.mensaje.set('');
    this.error.set('');
    this.estructuraService.eliminarEstructura(est.id).subscribe({
      next: () => {
        this.mensaje.set(`Estructura "${est.nombre}" dada de baja.`);
        this.cargarEstructuras();
      },
      error: (err) => this.error.set(this.textoError(err, 'No se pudo dar de baja la estructura.'))
    });
  }

  // RF05: descarga el reporte ejecutivo de una estructura (o el general si no se indica).
  descargarReporte(formato: FormatoReporte, est?: Estructura) {
    if (this.generandoReporte()) return;
    this.mensaje.set('');
    this.error.set('');
    const clave = `${est?.id ?? 'general'}-${formato}`;
    this.generandoReporte.set(clave);
    const peticion = est?.id
      ? this.reporteService.descargarEstructura(est.id, formato)
      : this.reporteService.descargarGeneral(formato);
    peticion.subscribe({
      next: () => {
        this.generandoReporte.set('');
        this.mensaje.set(est ? `Reporte de "${est.nombre}" descargado.` : 'Reporte general descargado.');
      },
      error: () => {
        this.generandoReporte.set('');
        this.error.set('No se pudo generar el reporte. Intenta nuevamente.');
      }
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

  // --- Ventana "Ficha y observaciones" ---
  abrirDetalle(est: Estructura) {
    this.detalle.set(est);
    this.observaciones.set([]);
    this.errorObservaciones.set('');
    this.textoObservacion.set('');
    this.dialogoDetalle?.nativeElement.showModal();
    if (this.puedeObservar && est.id) this.cargarObservaciones(est.id);
  }

  cerrarDetalle() {
    this.dialogoDetalle?.nativeElement.close();
  }

  alCerrarDetalle() {
    this.detalle.set(null);
  }

  private cargarObservaciones(id: number) {
    this.cargandoObservaciones.set(true);
    this.estructuraService.listarObservaciones(id).subscribe({
      next: (lista) => { this.observaciones.set(lista); this.cargandoObservaciones.set(false); },
      error: (err) => {
        this.cargandoObservaciones.set(false);
        this.errorObservaciones.set(this.textoError(err, 'No se pudieron cargar las observaciones.'));
      }
    });
  }

  alEscribirObservacion(evento: Event) {
    this.textoObservacion.set((evento.target as HTMLTextAreaElement).value);
  }

  agregarObservacion() {
    const est = this.detalle();
    const texto = this.textoObservacion().trim();
    if (!est?.id || !texto || this.guardandoObservacion()) return;
    this.guardandoObservacion.set(true);
    this.errorObservaciones.set('');
    this.estructuraService.crearObservacion(est.id, texto).subscribe({
      next: (o) => {
        this.observaciones.update(l => [o, ...l]);
        this.textoObservacion.set('');
        this.guardandoObservacion.set(false);
      },
      error: (err) => {
        this.guardandoObservacion.set(false);
        this.errorObservaciones.set(this.textoError(err, 'No se pudo guardar la observación.'));
      }
    });
  }

  eliminarObservacion(o: ObservacionEstructura) {
    const est = this.detalle();
    if (!est?.id || !confirm('¿Eliminar esta observación? Esta acción no se puede deshacer.')) return;
    this.estructuraService.eliminarObservacion(est.id, o.id).subscribe({
      next: () => this.observaciones.update(l => l.filter(x => x.id !== o.id)),
      error: (err) => this.errorObservaciones.set(this.textoError(err, 'No se pudo eliminar la observación.'))
    });
  }
}
