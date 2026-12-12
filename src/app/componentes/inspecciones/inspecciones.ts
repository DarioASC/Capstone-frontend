import { Component, ElementRef, OnDestroy, OnInit, ViewChild, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { from, of, concatMap, map, catchError } from 'rxjs';
import { AuthService } from '../../servicios/auth.service';
import { EstructuraService, Estructura } from '../../servicios/estructura.service';
import {
  InspeccionService, InspeccionVista, ResultadoInspecciones, FiltrosInspeccion, InspectorResumen,
  DiagnosticoService, DiagnosticoDetalle
} from '../../servicios/inspeccion.service';

const TIPOS_PERMITIDOS = ['image/jpeg', 'image/png', 'image/webp'];
const TAMANO_MAXIMO = 10 * 1024 * 1024; // 10 MB por foto (el backend aplica el mismo límite)
// Cada foto crea su propia inspección y se analiza con IA: se limita el lote para no saturar la cuota de Gemini.
const MAX_FOTOS_POR_ENVIO = 10;
// Mientras haya inspecciones pendientes o procesando, el historial se actualiza solo cada pocos segundos.
const INTERVALO_ACTUALIZACION_MS = 3000;
const MAX_ACTUALIZACIONES = 100; // ~5 minutos: si algo quedó trabado, se deja de consultar

interface FotoElegida { archivo: File; url: string }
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
  // true mientras el historial se refresca solo porque hay análisis en curso.
  actualizandoSolo = signal(false);
  subiendo = signal(false);
  mensaje = signal('');
  error = signal('');

  // --- Formulario de subida (RF03) ---
  estructuraSubida: number | null = null;
  readonly maxFotos = MAX_FOTOS_POR_ENVIO;
  // Varias fotos a la vez: cada una con su vista previa. Elegir más archivos las AGREGA (no reemplaza).
  fotosElegidas = signal<FotoElegida[]>([]);
  progresoSubida = signal<{ hechas: number; total: number } | null>(null);

  // --- Filtros del historial (RF10) ---
  filtros: FiltrosInspeccion = this.filtrosVacios();
  // Filtros que realmente se aplicaron en la última búsqueda (los del formulario pueden estar a medio editar).
  private filtrosAplicados: FiltrosInspeccion = this.filtrosVacios();
  private temporizador: ReturnType<typeof setInterval> | null = null;
  private consultando = false;
  private actualizaciones = 0;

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
    this.detenerActualizacion();
    // Liberamos la memoria de las URL locales (vista previa y fotos descargadas).
    this.fotosElegidas().forEach(f => URL.revokeObjectURL(f.url));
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

  // ---------- Subida de fotos (una o varias) ----------

  alElegirArchivos(evento: Event) {
    const input = evento.target as HTMLInputElement;
    const elegidos = Array.from(input.files ?? []);
    input.value = ''; // permite volver a elegir el mismo archivo después de quitarlo
    this.error.set('');
    if (elegidos.length === 0) return;

    const actuales = this.fotosElegidas();
    const nuevas: FotoElegida[] = [];
    const problemas: string[] = [];
    for (const archivo of elegidos) {
      const repetida = [...actuales, ...nuevas].some(f =>
        f.archivo.name === archivo.name && f.archivo.size === archivo.size && f.archivo.lastModified === archivo.lastModified);
      if (repetida) continue;
      if (!TIPOS_PERMITIDOS.includes(archivo.type)) { problemas.push(`"${archivo.name}" no es JPG, PNG ni WebP`); continue; }
      if (archivo.size > TAMANO_MAXIMO) { problemas.push(`"${archivo.name}" supera los 10 MB`); continue; }
      if (actuales.length + nuevas.length >= MAX_FOTOS_POR_ENVIO) {
        problemas.push(`solo se pueden subir ${MAX_FOTOS_POR_ENVIO} fotos por envío`);
        break;
      }
      nuevas.push({ archivo, url: URL.createObjectURL(archivo) });
    }
    if (nuevas.length) this.fotosElegidas.set([...actuales, ...nuevas]);
    if (problemas.length) this.error.set(`No se agregaron algunas fotos: ${problemas.join('; ')}.`);
  }

  quitarFoto(foto: FotoElegida) {
    URL.revokeObjectURL(foto.url);
    this.fotosElegidas.update(lista => lista.filter(f => f !== foto));
  }

  get puedeEnviar(): boolean {
    return this.estructuraSubida !== null && this.fotosElegidas().length > 0 && !this.subiendo();
  }

  subir() {
    const estructuraId = this.estructuraSubida;
    const fotos = this.fotosElegidas();
    if (!this.puedeEnviar || estructuraId === null) return;
    this.mensaje.set('');
    this.error.set('');
    this.subiendo.set(true);
    this.progresoSubida.set({ hechas: 0, total: fotos.length });

    const fallidas: { foto: FotoElegida; motivo: string }[] = [];
    let correctas = 0;
    // Una por una (no en paralelo): cada foto crea su propia inspección y se encola para el análisis de IA.
    from(fotos).pipe(
      concatMap(foto => this.inspeccionService.crear(estructuraId, foto.archivo).pipe(
        map(() => ({ foto, motivo: '' })),
        catchError(err => of({
          foto,
          motivo: err?.status === 413 ? 'supera el máximo de 10 MB' : this.textoError(err, 'no se pudo registrar')
        }))
      ))
    ).subscribe({
      next: r => {
        if (r.motivo) fallidas.push({ foto: r.foto, motivo: r.motivo }); else correctas++;
        this.progresoSubida.set({ hechas: correctas + fallidas.length, total: fotos.length });
      },
      complete: () => {
        this.subiendo.set(false);
        this.progresoSubida.set(null);
        const nombre = this.estructuras().find(e => e.id === estructuraId)?.nombre ?? 'la estructura';
        // Las que se subieron bien salen de la lista; las que fallaron quedan para poder reintentar.
        const falladas = new Set(fallidas.map(f => f.foto));
        fotos.filter(f => !falladas.has(f)).forEach(f => URL.revokeObjectURL(f.url));
        this.fotosElegidas.set(fotos.filter(f => falladas.has(f)));

        if (correctas > 0) {
          this.mensaje.set(correctas === 1
            ? `Inspección registrada en "${nombre}". Queda pendiente de análisis.`
            : `${correctas} inspecciones registradas en "${nombre}". Quedan pendientes de análisis.`);
          this.cargar(1);
        }
        if (fallidas.length > 0) {
          this.error.set(`No se pudieron subir ${fallidas.length} foto(s): `
            + fallidas.map(f => `${f.foto.archivo.name} (${f.motivo})`).join('; ')
            + '. Siguen en la lista para reintentar.');
        } else {
          this.estructuraSubida = null;
        }
      }
    });
  }

  // ---------- Historial ----------

  // ---------- Actualización automática del estado ----------
  // El análisis de IA ocurre en segundo plano: la inspección nace PENDIENTE y pasa a PROCESANDO y
  // COMPLETADO (o ERROR) sin que la persona haga nada. Mientras haya filas en curso, se consulta el
  // mismo listado cada pocos segundos y se reemplaza sin parpadeo; al terminar todas, se detiene.

  private hayEnCurso(): boolean {
    return this.resultado().datos.some(i =>
      i.estado_procesamiento === 'PENDIENTE' || i.estado_procesamiento === 'PROCESANDO');
  }

  private programarActualizacion() {
    if (this.temporizador !== null || !this.hayEnCurso()) {
      if (!this.hayEnCurso()) this.detenerActualizacion();
      return;
    }
    this.actualizandoSolo.set(true);
    this.temporizador = setInterval(() => this.actualizarEnSegundoPlano(), INTERVALO_ACTUALIZACION_MS);
  }

  private detenerActualizacion() {
    if (this.temporizador !== null) clearInterval(this.temporizador);
    this.temporizador = null;
    this.actualizandoSolo.set(false);
  }

  private actualizarEnSegundoPlano() {
    // Con la pestaña oculta no se consulta (se retoma al volver); y nunca dos consultas a la vez.
    if (this.consultando || (typeof document !== 'undefined' && document.hidden)) return;
    if (!this.hayEnCurso() || ++this.actualizaciones > MAX_ACTUALIZACIONES) {
      this.detenerActualizacion();
      return;
    }
    this.consultando = true;
    this.inspeccionService.listar(this.filtrosAplicados, this.resultado().pagina).subscribe({
      next: (res) => {
        this.consultando = false;
        this.resultado.set(res);
        if (!this.hayEnCurso()) this.detenerActualizacion();
      },
      error: () => { this.consultando = false; } // un fallo puntual no interrumpe: se reintenta en el siguiente ciclo
    });
  }

  cargar(pagina: number) {
    this.cargando.set(true);
    this.filtrosAplicados = { ...this.filtros };
    this.actualizaciones = 0;
    this.inspeccionService.listar(this.filtrosAplicados, pagina).subscribe({
      next: (res) => {
        this.resultado.set(res);
        this.cargando.set(false);
        this.programarActualizacion();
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
