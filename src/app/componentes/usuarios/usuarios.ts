import { Component, ElementRef, OnInit, ViewChild, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { UsuarioService, UsuarioAdmin, UsuarioCambios } from '../../servicios/usuario.service';
import { EmpresaService, EmpresaResumen } from '../../servicios/empresa.service';
import { AuthService } from '../../servicios/auth.service';

interface FormUsuario {
  nombre: string;
  email: string;
  password: string;
  tipo_usuario: string;
  rol: string;
  empresa_id: number | null;
}

@Component({
  selector: 'app-usuarios',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './usuarios.html',
  styleUrl: './usuarios.scss'
})
export class UsuariosComponent implements OnInit {
  private usuarioService = inject(UsuarioService);
  private authService = inject(AuthService);
  private empresaService = inject(EmpresaService);

  // Roles disponibles según el tipo de cuenta (igual que valida el backend).
  readonly ROLES_POR_TIPO: Record<string, string[]> = {
    INTERNO: ['admin', 'supervisor', 'inspector'],
    EXTERNO_INVITADO: ['inspector'],
    EXTERNO_CLIENTE: []
  };

  get rolesDisponibles(): string[] {
    return this.ROLES_POR_TIPO[this.form.tipo_usuario] ?? [];
  }

  // Estado que cambia dentro de callbacks HTTP: va en signals para que la
  // pantalla se actualice al instante (la app no usa zone.js).
  usuarios = signal<UsuarioAdmin[]>([]);
  empresas = signal<EmpresaResumen[]>([]);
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

  form: FormUsuario = this.formVacio();

  // Id del admin logueado: se usa para no ofrecerle desactivarse a sí mismo.
  miId: number | null = this.authService.obtenerDatosDelToken()?.sub ?? null;

  ngOnInit() {
    this.cargar();
    this.cargarEmpresas();
  }

  // Solo empresas activas: son las que se pueden asignar.
  cargarEmpresas() {
    this.empresaService.listarActivas().subscribe({
      next: (e) => this.empresas.set(e),
      error: () => this.empresas.set([])
    });
  }

  private formVacio(): FormUsuario {
    return { nombre: '', email: '', password: '', tipo_usuario: 'INTERNO', rol: 'inspector', empresa_id: null };
  }

  private textoError(err: any, porDefecto: string): string {
    const m = err?.error?.message;
    return Array.isArray(m) ? m.join(' ') : (m || porDefecto);
  }

  cargar() {
    this.usuarioService.listar().subscribe({
      next: (datos) => {
        this.usuarios.set(datos);
        this.cargando.set(false);
      },
      error: (err) => {
        this.error.set(this.textoError(err, 'No se pudo cargar la lista de usuarios.'));
        this.cargando.set(false);
      }
    });
  }

  etiquetaTipo(tipo: string): string {
    switch (tipo) {
      case 'INTERNO': return 'Interno';
      case 'EXTERNO_CLIENTE': return 'Cliente externo';
      case 'EXTERNO_INVITADO': return 'Invitado externo';
      default: return tipo;
    }
  }

  get esCliente(): boolean {
    return this.form.tipo_usuario === 'EXTERNO_CLIENTE';
  }

  get editando(): boolean {
    return this.editandoId() !== null;
  }

  // El formulario es válido según el modo (crear / editar).
  get formularioValido(): boolean {
    const f = this.form;
    if (!f.nombre.trim()) return false;
    if (!this.esCliente && !f.rol) return false;
    if (!this.editando) {
      return !!f.email.trim() && f.password.length >= 8;
    }
    return !f.password || f.password.length >= 8; // en edición la contraseña es opcional
  }

  alCambiarTipo() {
    // Regla Entra ID: el cliente externo va sin rol.
    if (this.esCliente) {
      this.form.rol = '';
    } else if (!this.rolesDisponibles.includes(this.form.rol)) {
      // El rol elegido no existe para este tipo (ej: admin en un invitado): se reemplaza.
      this.form.rol = 'inspector';
    }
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

    const id = this.editandoId();
    if (id === null) {
      this.usuarioService.crear({
        nombre: this.form.nombre.trim(),
        email: this.form.email.trim(),
        password: this.form.password,
        tipo_usuario: this.form.tipo_usuario,
        rol: this.form.rol,
        empresa_id: this.form.empresa_id
      }).subscribe({
        next: (u) => this.terminar(`Usuario ${u.nombre} creado correctamente.`),
        error: (err) => this.fallar(err, 'No se pudo crear el usuario.')
      });
    } else {
      const cambios: UsuarioCambios = {
        nombre: this.form.nombre.trim(),
        tipo_usuario: this.form.tipo_usuario,
        rol: this.esCliente ? null : this.form.rol,
        empresa_id: this.form.empresa_id
      };
      if (this.form.password) cambios.password = this.form.password;

      this.usuarioService.actualizar(id, cambios).subscribe({
        next: (u) => this.terminar(`Usuario ${u.nombre} actualizado correctamente.`),
        error: (err) => this.fallar(err, 'No se pudo actualizar el usuario.')
      });
    }
  }

  private terminar(msg: string) {
    this.cerrarDialogo();
    this.guardando.set(false);
    this.mensaje.set(msg);
    this.cargar();
  }

  private fallar(err: any, porDefecto: string) {
    this.guardando.set(false);
    this.errorFormulario.set(this.textoError(err, porDefecto));
  }

  editar(u: UsuarioAdmin) {
    this.mensaje.set('');
    this.error.set('');
    // Si su empresa fue desactivada no está en el selector: la mostramos igual
    // para no perder la asignación sin querer.
    const emp = u.empresa;
    if (emp && !this.empresas().some(e => e.id === emp.id)) {
      this.empresas.update(lista => [...lista, { id: emp.id, nombre: `${emp.nombre} (desactivada)` }]);
    }
    this.form = { nombre: u.nombre, email: u.email, password: '', tipo_usuario: u.tipo_usuario, rol: u.rol ?? '', empresa_id: emp?.id ?? null };
    this.editandoId.set(u.id);
    this.abrirDialogo();
  }

  limpiarFormulario() {
    this.form = this.formVacio();
    this.editandoId.set(null);
    this.cargarEmpresas(); // quita la empresa desactivada que se agregó solo para editar
  }

  desactivar(u: UsuarioAdmin) {
    if (!confirm(`¿Desactivar la cuenta de ${u.nombre}? No podrá iniciar sesión hasta que la reactives.`)) return;
    this.mensaje.set('');
    this.error.set('');
    this.usuarioService.desactivar(u.id).subscribe({
      next: () => { this.mensaje.set(`Cuenta de ${u.nombre} desactivada.`); this.cargar(); },
      error: (err) => this.error.set(this.textoError(err, 'No se pudo desactivar la cuenta.'))
    });
  }

  reactivar(u: UsuarioAdmin) {
    this.mensaje.set('');
    this.error.set('');
    this.usuarioService.actualizar(u.id, { activo: true }).subscribe({
      next: () => { this.mensaje.set(`Cuenta de ${u.nombre} reactivada.`); this.cargar(); },
      error: (err) => this.error.set(this.textoError(err, 'No se pudo reactivar la cuenta.'))
    });
  }
}