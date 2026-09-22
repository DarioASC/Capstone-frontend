import { Routes } from '@angular/router';
import { EstructurasComponent } from './componentes/estructuras/estructuras';
import { InicioComponent } from './componentes/inicio/inicio'; // <--- Importamos el nuevo inicio

export const routes: Routes = [
  { path: 'inicio', component: InicioComponent },
  { path: 'estructuras', component: EstructurasComponent },
  { path: '', redirectTo: '/inicio', pathMatch: 'full' } // <--- Ahora redirige a inicio
];