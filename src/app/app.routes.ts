import { Routes } from '@angular/router';
import { EstructurasComponent } from './componentes/estructuras/estructuras';
import { InicioComponent } from './componentes/inicio/inicio';
import { LoginComponent } from './componentes/login/login'; 
import { UsuariosComponent } from './componentes/usuarios/usuarios';
import { rolesGuard } from './auth/roles-guard'; // <--- 1. Importamos el guardián que acabas de crear

export const routes: Routes = [
  { path: 'login', component: LoginComponent }, 
  
  // 2. Protegemos el Inicio: Cualquier usuario logueado puede entrar.
  { 
    path: 'inicio', 
    component: InicioComponent,
    canActivate: [rolesGuard] 
  },
  
  // 3. Protegemos las Estructuras: Aquí aplicamos el "Efecto Entra ID". 
  // Solo los internos (tu equipo) o el cliente que contrató el sistema pueden ver esto.
  // Los invitados transitorios (EXTERNO_INVITADO) serán bloqueados por el guardián.
  { 
    path: 'estructuras', 
    component: EstructurasComponent,
    canActivate: [rolesGuard],
    data: { tiposPermitidos: ['INTERNO', 'EXTERNO_CLIENTE'] } // <--- Le pasamos las reglas al guardián
  },
  
  // 4. Gestión de Usuarios y Roles (RF07): solo INTERNOS con rol admin.
  // (El backend vuelve a exigirlo en cada endpoint: esto es solo la puerta de la pantalla.)
  {
    path: 'usuarios',
    component: UsuariosComponent,
    canActivate: [rolesGuard],
    data: { tiposPermitidos: ['INTERNO'], rolesPermitidos: ['admin'] }
  },

  { path: '', redirectTo: '/login', pathMatch: 'full' }
];