import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { API_URL } from '../config/api';

// Forma en que el backend devuelve un usuario al panel admin
// (nunca incluye contraseña ni id de Google, solo si tiene esos métodos de acceso).
export interface UsuarioAdmin {
  id: number;
  nombre: string;
  email: string;
  tipo_usuario: 'INTERNO' | 'EXTERNO_CLIENTE' | 'EXTERNO_INVITADO';
  rol: string | null;
  empresa: { id: number; nombre: string } | null;
  activo: boolean;
  acepta_terminos: boolean;
  fecha_aceptacion_terminos: string | null;
  fecha_creacion: string;
  con_password: boolean;
  con_google: boolean;
}

export interface UsuarioNuevo {
  nombre: string;
  email: string;
  password: string;
  tipo_usuario: string;
  rol: string | null;
  empresa_id?: number | null;
}

export interface UsuarioCambios {
  nombre?: string;
  tipo_usuario?: string;
  rol?: string | null;
  empresa_id?: number | null;
  activo?: boolean;
  password?: string;
}

// El token JWT se adjunta solo gracias a authInterceptor.
@Injectable({ providedIn: 'root' })
export class UsuarioService {
  private http = inject(HttpClient);
  private apiUrl = `${API_URL}/usuarios`;

  // --- Mi perfil (cualquier usuario con sesión) ---
  miPerfil() {
    return this.http.get<UsuarioAdmin>(`${this.apiUrl}/perfil`);
  }

  revocarTerminos() {
    return this.http.post<{ anonimizado: boolean }>(`${this.apiUrl}/perfil/revocar-terminos`, {});
  }

  listar() {
    return this.http.get<UsuarioAdmin[]>(this.apiUrl);
  }

  crear(usuario: UsuarioNuevo) {
    return this.http.post<UsuarioAdmin>(`${this.apiUrl}/corporativo`, usuario);
  }

  actualizar(id: number, cambios: UsuarioCambios) {
    return this.http.put<UsuarioAdmin>(`${this.apiUrl}/${id}`, cambios);
  }

  desactivar(id: number) {
    return this.http.delete<UsuarioAdmin>(`${this.apiUrl}/${id}`);
  }
}