import { Component } from '@angular/core';

@Component({
  selector: 'app-inicio',
  standalone: true,
  template: `
    <div style="color: white;">
      <h1>Bienvenido al Panel SRIFE</h1>
      <p>Selecciona una opción en el menú lateral para comenzar a gestionar el sistema.</p>
    </div>
  `
})
export class InicioComponent {}