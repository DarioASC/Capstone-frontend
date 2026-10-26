import { Routes } from '@angular/router';
import { HomeComponent } from './componentes/home/home'; // <--- Import del componente Home
import { EstructurasComponent } from './componentes/estructuras/estructuras';
import { InicioComponent } from './componentes/inicio/inicio';
import { LoginComponent } from './componentes/login/login'; 
import { RestablecerPasswordComponent } from './componentes/restablecer-password/restablecer-password';
import { PerfilComponent } from './componentes/perfil/perfil';
import { EmpresasComponent } from './componentes/empresas/empresas';
import { UsuariosComponent } from './componentes/usuarios/usuarios';
import { InspeccionesComponent } from './componentes/inspecciones/inspecciones';
import { UmbralesComponent } from './componentes/umbrales/umbrales';
import { ConfiguracionComponent } from './componentes/configuracion/configuracion';
import { AlertasComponent } from './componentes/alertas/alertas';
import { rolesGuard } from './auth/roles-guard';

export const routes: Routes = [
  // 1. Ruta pública inicial (Landing Page)
  { path: 'home', component: HomeComponent },

  // 2. Rutas públicas de Login y Recuperación
  { path: 'login', component: LoginComponent }, 
  { path: 'restablecer-password', component: RestablecerPasswordComponent },
  
  // 3. Rutas protegidas tras iniciar sesión
  { 
    path: 'inicio', 
    component: InicioComponent,
    canActivate: [rolesGuard] 
  },
  { 
    path: 'estructuras', 
    component: EstructurasComponent,
    canActivate: [rolesGuard],
    data: { tiposPermitidos: ['INTERNO', 'EXTERNO_CLIENTE'] }
  },
  {
    path: 'inspecciones',
    component: InspeccionesComponent,
    canActivate: [rolesGuard]
  },
  { 
    path: 'perfil', 
    component: PerfilComponent, 
    canActivate: [rolesGuard] 
  },
  {
    path: 'usuarios',
    component: UsuariosComponent,
    canActivate: [rolesGuard],
    data: { tiposPermitidos: ['INTERNO'], rolesPermitidos: ['admin'] }
  },
  {
    path: 'empresas',
    component: EmpresasComponent,
    canActivate: [rolesGuard],
    data: { tiposPermitidos: ['INTERNO'], rolesPermitidos: ['admin'] }
  },
  {
    path: 'umbrales',
    component: UmbralesComponent,
    canActivate: [rolesGuard],
    data: { tiposPermitidos: ['INTERNO'], rolesPermitidos: ['admin'] }
  },
  {
    path: 'configuracion',
    component: ConfiguracionComponent,
    canActivate: [rolesGuard],
    data: { tiposPermitidos: ['INTERNO'], rolesPermitidos: ['admin'] }
  },
  {
    path: 'alertas',
    component: AlertasComponent,
    canActivate: [rolesGuard],
    data: { tiposPermitidos: ['INTERNO'], rolesPermitidos: ['admin'] }
  },

  // Al entrar a la app redirige a /home
  { path: '', redirectTo: '/home', pathMatch: 'full' },
  { path: '**', redirectTo: '/home' }
];