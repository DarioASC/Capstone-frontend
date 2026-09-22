import { Component, inject, OnInit, ChangeDetectorRef } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { EstructuraService, Estructura } from '../../servicios/estructura.service';

@Component({
  selector: 'app-estructuras',
  standalone: true,
  imports: [FormsModule], // <--- Agregamos FormsModule aquí
  templateUrl: './estructuras.html',
  styleUrl: './estructuras.scss'
})
export class EstructurasComponent implements OnInit {
  private estructuraService = inject(EstructuraService);
  private cdr = inject(ChangeDetectorRef); // <--- Inyectamos el detector de cambios

  listaEstructuras: Estructura[] = [];
  estructuraActual: Estructura = { nombre: '', tipo: '', latitud: 0, longitud: 0, estado_riesgo: 'Sin Riesgo' };
  editando = false;

  ngOnInit() {
    this.cargarEstructuras();
  }

  cargarEstructuras() {
    this.estructuraService.obtenerEstructuras().subscribe({
      next: (datos) => {
        this.listaEstructuras = datos;
        // Obligamos a Angular a repintar la pantalla inmediatamente
        this.cdr.detectChanges(); 
      },
      error: (err) => console.error('Error al cargar datos:', err)
    });
  }

  // ... (deja el resto de tus funciones guardar, editar y eliminar tal como están)

  guardar(event?: Event) {
    if (event) {
      event.preventDefault(); // Evita recargas del navegador
    }

    if (this.editando && this.estructuraActual.id) {
      const id = this.estructuraActual.id;
      this.estructuraService.actualizarEstructura(id, this.estructuraActual).subscribe({
        next: () => {
          this.limpiarFormulario();
          // Una vez que el backend confirme que se actualizó, pedimos la lista fresca
          this.cargarEstructuras(); 
        },
        error: (err) => console.error('Error al actualizar:', err)
      });
    } else {
      this.estructuraService.crearEstructura(this.estructuraActual).subscribe({
        next: () => {
          this.limpiarFormulario();
          // Una vez que el backend confirme que se guardó, pedimos la lista fresca
          this.cargarEstructuras(); 
        },
        error: (err) => console.error('Error al crear:', err)
      });
    }
  }

  editar(est: Estructura) {
    this.estructuraActual = { ...est };
    this.editando = true;
  }

  eliminar(id: number | undefined) {
    if (id && confirm('¿Estás seguro de eliminar esta estructura?')) {
      this.estructuraService.eliminarEstructura(id).subscribe({
        next: () => {
          // Filtramos la tabla localmente para quitar la fila borrada
          this.listaEstructuras = this.listaEstructuras.filter(e => e.id !== id);
        },
        error: (err) => console.error('Error al eliminar en el backend:', err)
      });
    }
  }

  limpiarFormulario() {
    this.estructuraActual = { nombre: '', tipo: '', latitud: 0, longitud: 0, estado_riesgo: 'Sin Riesgo' };
    this.editando = false;
  }
}