import { Component, ElementRef, OnInit, ViewChild, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { EmpresaService, Empresa } from '../../servicios/empresa.service';

interface FormEmpresa {
  nombre: string;
  rut: string;
  direccion: string;
  telefono_contacto: string;
}

@Component({
  selector: 'app-empresas',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './empresas.html',
  styleUrl: './empresas.scss'
})
export class EmpresasComponent implements OnInit {
  private empresaService = inject(EmpresaService);

  // Estado que cambia dentro de callbacks HTTP: signals (la app no usa zone.js).
  empresas = signal<Empresa[]>([]);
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

  form: FormEmpresa = this.formVacio();

  ngOnInit() { this.cargar(); }

  private formVacio(): FormEmpresa {
    return { nombre: '', rut: '', direccion: '', telefono_contacto: '' };
  }

  private textoError(err: any, porDefecto: string): string {
    const m = err?.error?.message;
    return Array.isArray(m) ? m.join(' ') : (m || porDefecto);
  }

  get editando(): boolean { return this.editandoId() !== null; }
  get formularioValido(): boolean { return !!this.form.nombre.trim(); }

  cargar() {
    this.empresaService.listar().subscribe({
      next: (datos) => { this.empresas.set(datos); this.cargando.set(false); },
      error: (err) => {
        this.error.set(this.textoError(err, 'No se pudo cargar la lista de empresas.'));
        this.cargando.set(false);
      }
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

    const datos = {
      nombre: this.form.nombre.trim(),
      rut: this.form.rut.trim(),
      direccion: this.form.direccion.trim(),
      telefono_contacto: this.form.telefono_contacto.trim()
    };
    const id = this.editandoId();
    const peticion = id === null
      ? this.empresaService.crear(datos)
      : this.empresaService.actualizar(id, datos);

    peticion.subscribe({
      next: (e) => {
        this.guardando.set(false);
        this.cerrarDialogo();
        this.mensaje.set(`Empresa ${e.nombre} ${id === null ? 'creada' : 'actualizada'} correctamente.`);
        this.cargar();
      },
      error: (err) => {
        this.guardando.set(false);
        this.errorFormulario.set(this.textoError(err, 'No se pudo guardar la empresa.'));
      }
    });
  }

  editar(e: Empresa) {
    this.mensaje.set('');
    this.error.set('');
    this.form = {
      nombre: e.nombre,
      rut: e.rut ?? '',
      direccion: e.direccion ?? '',
      telefono_contacto: e.telefono_contacto ?? ''
    };
    this.editandoId.set(e.id);
    this.abrirDialogo();
  }

  limpiarFormulario() {
    this.form = this.formVacio();
    this.editandoId.set(null);
  }

  desactivar(e: Empresa) {
    const aviso = (e.cantidad_usuarios ?? 0) > 0
      ? ` Tiene ${e.cantidad_usuarios} usuario(s) asignado(s); conservarán la asignación pero no se podrá asignar a nuevos.`
      : '';
    if (!confirm(`¿Desactivar la empresa ${e.nombre}?${aviso}`)) return;
    this.mensaje.set('');
    this.error.set('');
    this.empresaService.desactivar(e.id).subscribe({
      next: () => { this.mensaje.set(`Empresa ${e.nombre} desactivada.`); this.cargar(); },
      error: (err) => this.error.set(this.textoError(err, 'No se pudo desactivar la empresa.'))
    });
  }

  reactivar(e: Empresa) {
    this.mensaje.set('');
    this.error.set('');
    this.empresaService.actualizar(e.id, { activo: true }).subscribe({
      next: () => { this.mensaje.set(`Empresa ${e.nombre} reactivada.`); this.cargar(); },
      error: (err) => this.error.set(this.textoError(err, 'No se pudo reactivar la empresa.'))
    });
  }
}
