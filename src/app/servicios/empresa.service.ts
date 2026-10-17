import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { API_URL } from '../config/api';

export interface Empresa {
  id: number;
  rut: string | null;
  nombre: string;
  direccion: string | null;
  telefono_contacto: string | null;
  activo: boolean;
  cantidad_usuarios?: number;
  cantidad_estructuras?: number;
}

// Versión liviana para los selectores.
export interface EmpresaResumen {
  id: number;
  nombre: string;
}

export interface EmpresaDatos {
  nombre: string;
  rut?: string;
  direccion?: string;
  telefono_contacto?: string;
  activo?: boolean;
}

// El token JWT se adjunta solo gracias a authInterceptor.
@Injectable({ providedIn: 'root' })
export class EmpresaService {
  private http = inject(HttpClient);
  private apiUrl = `${API_URL}/empresas`;

  listar() { return this.http.get<Empresa[]>(this.apiUrl); }
  listarActivas() { return this.http.get<EmpresaResumen[]>(`${this.apiUrl}/activas`); }
  crear(datos: EmpresaDatos) { return this.http.post<Empresa>(this.apiUrl, datos); }
  actualizar(id: number, datos: Partial<EmpresaDatos>) { return this.http.put<Empresa>(`${this.apiUrl}/${id}`, datos); }
  desactivar(id: number) { return this.http.delete<Empresa>(`${this.apiUrl}/${id}`); }
}
