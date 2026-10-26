import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ConfiguracionService, AjusteApi } from '../../servicios/configuracion.service';

@Component({
  selector: 'app-configuracion',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './configuracion.html',
  styleUrl: './configuracion.scss'
})
export class ConfiguracionComponent implements OnInit {
  private servicio = inject(ConfiguracionService);

  ajustes = signal<AjusteApi[]>([]);
  cargando = signal(true);
  guardando = signal(false);
  probando = signal(false);
  mensaje = signal('');
  error = signal('');
  resultadoPrueba = signal<{ ok: boolean; mensaje: string } | null>(null);

  // Lo que el administrador escribe. Un campo vacío significa "no cambiar".
  // Para borrar un ajuste del panel se usa el botón "Quitar".
  nuevos: Record<string, string> = {};

  readonly grupos: Array<'Gemini' | 'Clima' | 'Sismos'> = ['Gemini', 'Clima', 'Sismos'];

  ngOnInit() {
    this.cargar();
  }

  private textoError(err: any, porDefecto: string): string {
    const m = err?.error?.message;
    return Array.isArray(m) ? m.join(' ') : (typeof m === 'string' ? m : porDefecto);
  }

  de(grupo: string): AjusteApi[] {
    return this.ajustes().filter(a => a.grupo === grupo);
  }

  textoOrigen(a: AjusteApi): string {
    return a.origen === 'panel' ? 'Definido en este panel' : a.origen === 'entorno' ? 'Viene del archivo .env del servidor' : 'Sin configurar (se usa el valor por defecto)';
  }

  get hayCambios(): boolean {
    return Object.values(this.nuevos).some(v => v.trim() !== '');
  }

  cargar() {
    this.cargando.set(true);
    this.servicio.listar().subscribe({
      next: (a) => { this.ajustes.set(a); this.cargando.set(false); },
      error: (err) => { this.error.set(this.textoError(err, 'No se pudo cargar la configuración.')); this.cargando.set(false); }
    });
  }

  guardar() {
    if (!this.hayCambios || this.guardando()) return;
    this.mensaje.set('');
    this.error.set('');
    const cambios: Record<string, string> = {};
    for (const [k, v] of Object.entries(this.nuevos)) if (v.trim() !== '') cambios[k] = v.trim();
    this.guardando.set(true);
    this.servicio.guardar(cambios).subscribe({
      next: (a) => {
        this.ajustes.set(a);
        this.nuevos = {};
        this.guardando.set(false);
        this.resultadoPrueba.set(null);
        this.mensaje.set('Configuración guardada. Ya está en uso, no hace falta reiniciar el servidor.');
      },
      error: (err) => {
        this.guardando.set(false);
        this.error.set(this.textoError(err, 'No se pudo guardar la configuración.'));
      }
    });
  }

  quitar(a: AjusteApi) {
    if (!confirm(`¿Quitar "${a.etiqueta}" del panel? Se volverá a usar el valor del .env o el valor por defecto.`)) return;
    this.mensaje.set('');
    this.error.set('');
    this.servicio.guardar({ [a.clave]: '' }).subscribe({
      next: (lista) => { this.ajustes.set(lista); this.resultadoPrueba.set(null); this.mensaje.set(`"${a.etiqueta}" quitado del panel.`); },
      error: (err) => this.error.set(this.textoError(err, 'No se pudo quitar el ajuste.'))
    });
  }

  probarGemini() {
    if (this.probando()) return;
    this.probando.set(true);
    this.resultadoPrueba.set(null);
    // Prueba la clave escrita en el formulario; si está vacía, la que está en uso.
    this.servicio.probarGemini(this.nuevos['GEMINI_API_KEY'] ?? '').subscribe({
      next: (r) => { this.resultadoPrueba.set(r); this.probando.set(false); },
      error: (err) => {
        this.resultadoPrueba.set({ ok: false, mensaje: this.textoError(err, 'No se pudo hacer la prueba.') });
        this.probando.set(false);
      }
    });
  }
}
