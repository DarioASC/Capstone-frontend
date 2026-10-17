import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { API_URL } from '../config/api';

export interface TipoEstructura {
  id: number;
  nombre: string;
}

// Forma en que el backend devuelve una estructura (el tipo viene como objeto).
export interface Estructura {
  id?: number;
  nombre: string;
  tipo_estructura: TipoEstructura | null;
  latitud: number;
  longitud: number;
  estado_riesgo: string;
  empresa?: { id: number; nombre: string } | null;
}

// Lo que se envía al crear o editar: el tipo va como id.
export interface EstructuraPayload {
  nombre: string;
  tipo_estructura_id: number | null;
  latitud: number;
  longitud: number;
  estado_riesgo: string;
  empresa_id?: number | null;
}

// El token JWT se adjunta solo gracias a authInterceptor.
@Injectable({ providedIn: 'root' })
export class EstructuraService {
  private http = inject(HttpClient);
  private apiUrl = `${API_URL}/estructuras`;
  private tiposUrl = `${API_URL}/tipos-estructura`;

  obtenerEstructuras() {
    return this.http.get<Estructura[]>(this.apiUrl);
  }

  obtenerTipos() {
    return this.http.get<TipoEstructura[]>(this.tiposUrl);
  }

  crearEstructura(estructura: EstructuraPayload) {
    return this.http.post<Estructura>(this.apiUrl, estructura);
  }

  actualizarEstructura(id: number, estructura: EstructuraPayload) {
    return this.http.put<Estructura>(`${this.apiUrl}/${id}`, estructura);
  }

  // Baja lógica: el backend la marca como inactiva, no borra la fila.
  eliminarEstructura(id: number) {
    return this.http.delete(`${this.apiUrl}/${id}`);
  }
}