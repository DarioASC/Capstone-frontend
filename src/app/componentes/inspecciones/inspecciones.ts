import { Component, ElementRef, OnDestroy, OnInit, ViewChild, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../servicios/auth.service';
import { EstructuraService, Estructura } from '../../servicios/estructura.service';
import {
  InspeccionService, InspeccionVista, ResultadoInspecciones, FiltrosInspeccion, InspectorResumen
} from '../../servicios/inspeccion.service';

const TIPOS_PERMITIDOS = ['image/jpeg', 'image/png', 'image/webp'];
const TAMANO_MAXIMO = 10 * 1024 * 1024; // 10 MB (el backend aplica el mismo límite)
const ROLES_QUE_SUBEN = ['inspector', 'admin'];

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
}