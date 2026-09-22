import { Routes } from '@angular/router';
import { EstructurasComponent } from './componentes/estructuras/estructuras';
import { InicioComponent } from './componentes/inicio/inicio';
import { LoginComponent } from './componentes/login/login'; // <--- Importamos el login

export const routes: Routes = [
  { path: 'login', component: LoginComponent }, // <--- Agregamos la ruta
  { path: 'inicio', component: InicioComponent },
  { path: 'estructuras', component: EstructurasComponent },
  { path: '', redirectTo: '/login', pathMatch: 'full' } // <--- Ahora redirigimos al login por defecto
];