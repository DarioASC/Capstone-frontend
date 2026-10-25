import { Component, OnInit, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AlertaService, ResultadoAlertas } from '../../servicios/alerta.service';
import { EstructuraService, Estructura } from '../../servicios/estructura.service';
import { RiesgoService } from '../../servicios/riesgo.service';

@Component({
  selector: 'app-alertas',
  standalone: true,
  imports: [FormsModule, DatePipe],
  templateUrl: './alertas.html',
  styleUrl: './alertas.scss'
})
export class AlertasComponent implements OnInit {
  private alertaService = inject(AlertaService);
  private estructuraService = inject(EstructuraService);
  private riesgoService = inject(RiesgoService);

  estructuras = signal<Estructura[]>([]);
  resultado = signal<ResultadoAlertas>({ datos: [], total: 0, pagina: 1, limite: 10, total_paginas: 1 });
  cargando = signal(true);
  evaluando = signal(false);
  mensaje = signal('');
  error = signal('');

  estructuraFiltro: number | null = null;
  tipoFiltro: string | null = null;

  ngOnInit() {
    this.estructuraService.obtenerEstructuras().subscribe({ next: (d) => this.estructuras.set(d) });
    this.cargar(1);
  }

  private textoError(err: any, porDefecto: string): string {
    const m = err?.error?.message;
    return Array.isArray(m) ? m.join(' ') : (typeof m === 'string' ? m : porDefecto);
  }

  cargar(pagina: number) {
    this.cargando.set(true);
    this.alertaService.listar(pagina, this.estructuraFiltro, 10, this.tipoFiltro).subscribe({
      next: (res) => { this.resultado.set(res); this.cargando.set(false); },
      error: (err) => { this.error.set(this.textoError(err, 'No se pudieron cargar las alertas.')); this.cargando.set(false); }
    });
  }

  filtrar() {
    this.cargar(1);
  }

  irAPagina(pagina: number) {
    const total = this.resultado().total_paginas;
    if (pagina < 1 || pagina > total) return;
    this.cargar(pagina);
  }

  // Dispara ahora mismo el ciclo que normalmente corre solo en el backend
  // (RF01/RF02): útil para demostrar el flujo sin esperar al intervalo automático.
  evaluarAhora() {
    this.mensaje.set('');
    this.error.set('');
    this.evaluando.set(true);
    this.riesgoService.evaluarAhora().subscribe({
      next: (r) => {
        this.evaluando.set(false);
        this.mensaje.set(
          `Evaluación completa: ${r.estructuras_evaluadas} estructura(s) revisada(s), ${r.alertas_generadas} alerta(s) climática(s) y ${r.alertas_sismicas} sísmica(s) nueva(s), ` +
          `${r.vueltas_a_la_normalidad} volvieron a la normalidad.` +
          (r.sin_umbral_configurado > 0 ? ` ${r.sin_umbral_configurado} sin umbral configurado.` : '') +
          (r.errores.length > 0 ? ` ${r.errores.length} con error (clima o sismos).` : '')
        );
        this.cargar(1);
      },
      error: (err) => {
        this.evaluando.set(false);
        this.error.set(this.textoError(err, 'No se pudo ejecutar la evaluación.'));
      }
    });
  }
}