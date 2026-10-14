import { Component, ElementRef, OnDestroy, OnInit, ViewChild, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../servicios/auth.service';
import { EstructuraService, Estructura } from '../../servicios/estructura.service';
import {
  InspeccionService, InspeccionVista, ResultadoInspecciones, FiltrosInspeccion, InspectorResumen,
  DiagnosticoService, DiagnosticoDetalle
} from '../../servicios/inspeccion.service';

const TIPOS_PERMITIDOS = ['image/jpeg', 'image/png', 'image/webp'];
const TAMANO_MAXIMO = 10 * 1024 * 1024; // 10 MB (el backend aplica el mismo límite)
const ROLES_QUE_SUBEN = ['inspector', 'admin'];
const ROLES_QUE_VALIDAN = ['supervisor', 'admin']; // RF11: el inspector no valida su propio trabajo

@Component({
  selector: 'app-inspecciones',
  standalone: true,
  imports: [FormsModule, DatePipe],
  templateUrl: './inspecciones.html',
  styleUrl: './inspecciones.scss'
})
export class InspeccionesComponent implements OnInit, OnDestroy {
  private inspeccionService = inject(InspeccionService);
  private estructuraService = inject(EstructuraService);
  private diagnosticoService = inject(DiagnosticoService);
  private authService = inject(AuthService);

  @ViewChild('inputFoto') inputFoto?: ElementRef<HTMLInputElement>;

  readonly NIVELES = [
    { valor: 'SIN_DANO', texto: 'Sin daño' },
    { valor: 'DANO_MODERADO', texto: 'Daño moderado' },
    { valor: 'DANO_CRITICO', texto: 'Daño crítico' }
  ];
  readonly ESTADOS = [
    { valor: 'PENDIENTE', texto: 'Pendiente' },
    { valor: 'PROCESANDO', texto: 'Procesando' },
    { valor: 'COMPLETADO', texto: 'Completado' },
    { valor: 'ERROR', texto: 'Con error' }
  ];

  // Solo Inspector y Administrador pueden subir; Supervisor solo consulta.
  readonly puedeSubir = ROLES_QUE_SUBEN.includes(this.authService.obtenerRol() ?? '');
  // RF11: solo Supervisor y Administrador pueden confirmar o corregir el diagnóstico de la IA.
  readonly puedeValidar = ROLES_QUE_VALIDAN.includes(this.authService.obtenerRol() ?? '');

  // Estado que cambia dentro de callbacks HTTP: signals (la app no usa zone.js).
  estructuras = signal<Estructura[]>([]);
  inspectores = signal<InspectorResumen[]>([]);
  resultado = signal<ResultadoInspecciones>({ datos: [], total: 0, pagina: 1, limite: 10, total_paginas: 1 });
  cargando = signal(true);
  subiendo = signal(false);
  mensaje = signal('');
  error = signal('');

  // --- Formulario de subida (RF03) ---
  estructuraSubida: number | null = null;
  fotoElegida = signal<File | null>(null);
  vistaPrevia = signal<string | null>(null);

  // --- Filtros del historial (RF10) ---
  filtros: FiltrosInspeccion = this.filtrosVacios();

  // --- Fotos del historial: se piden bajo demanda y se guardan como URL local ---
  fotos = signal<Record<number, string>>({});
  fotosAbiertas = signal<number[]>([]);
  cargandoFoto = signal<number | null>(null);

  // --- Validación manual del diagnóstico (RF11) ---
  // Id de la INSPECCIÓN cuyo panel de validación está abierto (no del diagnóstico:
  // así se puede cruzar directo con la fila de la tabla sin buscar otro id).
  validandoInspeccionId = signal<number | null>(null);
  nivelSeleccionado = '';
  guardandoValidacion = signal(false);
  detalleDiagnostico = signal<DiagnosticoDetalle | null>(null);
  cargandoDetalle = signal(false);

  ngOnInit() {
    this.estructuraService.obtenerEstructuras().subscribe({
      next: (datos) => this.estructuras.set(datos),
      error: () => this.error.set('No se pudieron cargar las estructuras.')
    });
    this.inspeccionService.inspectores().subscribe({
      next: (datos) => this.inspectores.set(datos),
      error: () => { /* el filtro por inspector queda vacío, el resto sigue funcionando */ }
    });
    this.cargar(1);
  }

  ngOnDestroy() {
    // Liberamos la memoria de las URL locales (vista previa y fotos descargadas).
    const previa = this.vistaPrevia();
    if (previa) URL.revokeObjectURL(previa);
    Object.values(this.fotos()).forEach(url => URL.revokeObjectURL(url));
  }

  private filtrosVacios(): FiltrosInspeccion {
    return { desde: '', hasta: '', estructura_id: null, usuario_id: null, nivel_dano: '', estado: '' };
  }

  private textoError(err: any, porDefecto: string): string {
    const m = err?.error?.message;
    return Array.isArray(m) ? m.join(' ') : (typeof m === 'string' ? m : porDefecto);
  }

  etiquetaNivel(valor: string | undefined): string {
    return this.NIVELES.find(n => n.valor === valor)?.texto ?? 'Sin diagnóstico';
  }

  reintentar(i: { id: number }) {
    this.mensaje.set('');
    this.error.set('');
    this.inspeccionService.reintentar(i.id).subscribe({
      next: () => {
        this.mensaje.set(`Se volvió a enviar la inspección ${i.id} al análisis de IA.`);
        this.cargar(this.resultado().pagina);
      },
      error: (err) => this.error.set(this.textoError(err, 'No se pudo reintentar el análisis.'))
    });
  }

  etiquetaEstado(valor: string): string {
    return this.ESTADOS.find(e => e.valor === valor)?.texto ?? valor;
  }

  // ---------- Subida de foto ----------

  alElegirArchivo(evento: Event) {
    const input = evento.target as HTMLInputElement;
    const archivo = input.files?.[0] ?? null;
    this.error.set('');
    this.limpiarVistaPrevia();

    if (!archivo) {
      this.fotoElegida.set(null);
      return;
    }
    if (!TIPOS_PERMITIDOS.includes(archivo.type)) {
      this.fotoElegida.set(null);
      input.value = '';
      this.error.set('El archivo debe ser una imagen JPG, PNG o WebP.');
      return;
    }
    if (archivo.size > TAMANO_MAXIMO) {
      this.fotoElegida.set(null);
      input.value = '';
      this.error.set('La foto supera el máximo de 10 MB.');
      return;
    }
    this.fotoElegida.set(archivo);
    this.vistaPrevia.set(URL.createObjectURL(archivo));
  }

  private limpiarVistaPrevia() {
    const previa = this.vistaPrevia();
    if (previa) URL.revokeObjectURL(previa);
    this.vistaPrevia.set(null);
  }

  get puedeEnviar(): boolean {
    return this.estructuraSubida !== null && this.fotoElegida() !== null && !this.subiendo();
  }

  subir() {
    const foto = this.fotoElegida();
    if (!this.puedeEnviar || this.estructuraSubida === null || !foto) return;
    this.mensaje.set('');
    this.error.set('');
    this.subiendo.set(true);

    this.inspeccionService.crear(this.estructuraSubida, foto).subscribe({
      next: (insp) => {
        this.subiendo.set(false);
        this.mensaje.set(`Inspección #${insp.id} registrada en "${insp.estructura?.nombre}". Queda pendiente de análisis.`);
        this.estructuraSubida = null;
        this.fotoElegida.set(null);
        this.limpiarVistaPrevia();
        if (this.inputFoto) this.inputFoto.nativeElement.value = '';
        this.cargar(1);
      },
      error: (err) => {
        this.subiendo.set(false);
        this.error.set(
          err?.status === 413
            ? 'La foto supera el máximo de 10 MB.'
            : this.textoError(err, 'No se pudo registrar la inspección.')
        );
      }
    });
  }

  // ---------- Historial ----------

  cargar(pagina: number) {
    this.cargando.set(true);
    this.inspeccionService.listar(this.filtros, pagina).subscribe({
      next: (res) => {
        this.resultado.set(res);
        this.cargando.set(false);
      },
      error: (err) => {
        this.error.set(this.textoError(err, 'No se pudo cargar el historial.'));
        this.cargando.set(false);
      }
    });
  }

  aplicarFiltros() {
    this.error.set('');
    this.cargar(1);
  }

  limpiarFiltros() {
    this.filtros = this.filtrosVacios();
    this.error.set('');
    this.cargar(1);
  }

  irAPagina(pagina: number) {
    const total = this.resultado().total_paginas;
    if (pagina < 1 || pagina > total) return;
    this.cargar(pagina);
  }

  // ---------- Ver foto (bajo demanda) ----------

  estaAbierta(id: number): boolean {
    return this.fotosAbiertas().includes(id);
  }

  alternarFoto(insp: InspeccionVista) {
    if (this.estaAbierta(insp.id)) {
      this.fotosAbiertas.update(ids => ids.filter(x => x !== insp.id));
      return;
    }
    if (this.fotos()[insp.id]) {
      this.fotosAbiertas.update(ids => [...ids, insp.id]);
      return;
    }
    this.cargandoFoto.set(insp.id);
    this.inspeccionService.imagen(insp.id).subscribe({
      next: (blob) => {
        const url = URL.createObjectURL(blob);
        this.fotos.update(f => ({ ...f, [insp.id]: url }));
        this.fotosAbiertas.update(ids => [...ids, insp.id]);
        this.cargandoFoto.set(null);
      },
      error: () => {
        this.cargandoFoto.set(null);
        this.error.set(`No se pudo cargar la foto de la inspección #${insp.id}.`);
      }
    });
  }

  // ---------- Validación manual del diagnóstico (RF11) ----------

  estaValidando(id: number): boolean {
    return this.validandoInspeccionId() === id;
  }

  abrirValidacion(insp: InspeccionVista) {
    if (!insp.diagnostico) return;
    this.mensaje.set('');
    this.error.set('');
    this.validandoInspeccionId.set(insp.id);
    this.nivelSeleccionado = insp.diagnostico.nivel_dano;
    this.detalleDiagnostico.set(null);
    this.cargandoDetalle.set(true);

    // El historial solo trae nivel_dano y validacion_manual; la justificación de
    // la IA se pide aparte para no sobrecargar la tabla con texto largo.
    this.diagnosticoService.obtener(insp.diagnostico.id).subscribe({
      next: (detalle) => {
        this.detalleDiagnostico.set(detalle);
        this.cargandoDetalle.set(false);
      },
      error: (err) => {
        this.cargandoDetalle.set(false);
        this.error.set(this.textoError(err, 'No se pudo cargar el detalle del diagnóstico.'));
      }
    });
  }

  cerrarValidacion() {
    this.validandoInspeccionId.set(null);
    this.detalleDiagnostico.set(null);
  }

  confirmarDiagnostico(insp: InspeccionVista) {
    if (!insp.diagnostico) return;
    // "Confirmar" es un caso particular de "validar": se manda el mismo nivel que ya tenía.
    this.guardarValidacion(insp, insp.diagnostico.nivel_dano);
  }

  guardarValidacionDesdeForm(insp: InspeccionVista) {
    this.guardarValidacion(insp, this.nivelSeleccionado);
  }

  private guardarValidacion(insp: InspeccionVista, nivel: string) {
    if (!insp.diagnostico || this.guardandoValidacion()) return;
    this.mensaje.set('');
    this.error.set('');
    this.guardandoValidacion.set(true);

    this.diagnosticoService.validar(insp.diagnostico.id, nivel).subscribe({
      next: () => {
        this.guardandoValidacion.set(false);
        this.mensaje.set(`Diagnóstico de la inspección #${insp.id} validado correctamente.`);
        this.cerrarValidacion();
        // Se recarga la página actual para reflejar el nuevo nivel y el "Validado por".
        this.cargar(this.resultado().pagina);
      },
      error: (err) => {
        this.guardandoValidacion.set(false);
        this.error.set(this.textoError(err, 'No se pudo guardar la validación.'));
      }
    });
  }
}
