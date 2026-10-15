import { Routes } from '@angular/router';
import { EstructurasComponent } from './componentes/estructuras/estructuras';
import { InicioComponent } from './componentes/inicio/inicio';
import { LoginComponent } from './componentes/login/login'; 
import { RestablecerPasswordComponent } from './componentes/restablecer-password/restablecer-password';
import { PerfilComponent } from './componentes/perfil/perfil';
import { EmpresasComponent } from './componentes/empresas/empresas';
import { UsuariosComponent } from './componentes/usuarios/usuarios';
import { InspeccionesComponent } from './componentes/inspecciones/inspecciones';
import { UmbralesComponent } from './componentes/umbrales/umbrales';
import { AlertasComponent } from './componentes/alertas/alertas';
import { rolesGuard } from './auth/roles-guard'; // <--- 1. Importamos el guardián que acabas de crear

export const routes: Routes = [
  { path: 'login', component: LoginComponent }, 
  // Pública, igual que 'login': a esta URL llega el enlace del correo de recuperación.
  { path: 'restablecer-password', component: RestablecerPasswordComponent },
  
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
  
  // 5. Inspecciones (RF03 subir foto, RF10 historial): cualquier usuario con sesión.
  // Los clientes externos entran en solo lectura y solo ven las de SU empresa (lo filtra el
  // backend); subir fotos y validar siguen reservados a los roles operativos dentro de la pantalla.
  {
    path: 'inspecciones',
    component: InspeccionesComponent,
    canActivate: [rolesGuard]
  },

  // Mi perfil: cualquier usuario con sesión (sin restricción de tipo ni rol).
  { path: 'perfil', component: PerfilComponent, canActivate: [rolesGuard] },

  // 4. Gestión de Usuarios y Roles (RF07): solo INTERNOS con rol admin.
  // (El backend vuelve a exigirlo en cada endpoint: esto es solo la puerta de la pantalla.)
  {
    path: 'usuarios',
    component: UsuariosComponent,
    canActivate: [rolesGuard],
    data: { tiposPermitidos: ['INTERNO'], rolesPermitidos: ['admin'] }
  },

  // 4b. Gestión de Empresas clientes: solo INTERNOS con rol admin (igual que el backend).
  {
    path: 'empresas',
    component: EmpresasComponent,
    canActivate: [rolesGuard],
    data: { tiposPermitidos: ['INTERNO'], rolesPermitidos: ['admin'] }
  },

  // 6. Umbrales (RF09) y Alertas (RF01): solo Administrador interno, igual
  // que lo exige el backend en cada endpoint (@SoloAdminInterno).
  {
    path: 'umbrales',
    component: UmbralesComponent,
    canActivate: [rolesGuard],
    data: { tiposPermitidos: ['INTERNO'], rolesPermitidos: ['admin'] }
  },
  {
    path: 'alertas',
    component: AlertasComponent,
    canActivate: [rolesGuard],
    data: { tiposPermitidos: ['INTERNO'], rolesPermitidos: ['admin'] }
  },

  { path: '', redirectTo: '/login', pathMatch: 'full' }
];