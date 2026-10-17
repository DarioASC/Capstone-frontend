import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { API_URL } from '../config/api';

export interface Umbral {
  id: number;
  tipo_estructura: { id: number; nombre: string };
  viento_max_kmh: number;
  lluvia_max_mm: number;
}

export interface UmbralPayload {
  tipo_estructura_id: number;
  viento_max_kmh: number;
  lluvia_max_mm: number;
}

// RF09: solo un Administrador interno los usa (el backend lo vuelve a exigir).
// El token JWT se adjunta solo gracias a authInterceptor.
@Injectable({ providedIn: 'root' })
export class UmbralService {
  private http = inject(HttpClient);
  private apiUrl = `${API_URL}/umbrales`;

  listar() {
    return this.http.get<Umbral[]>(this.apiUrl);
  }

  crear(datos: UmbralPayload) {
    return this.http.post<Umbral>(this.apiUrl, datos);
  }

  actualizar(id: number, datos: Partial<UmbralPayload>) {
    return this.http.put<Umbral>(`${this.apiUrl}/${id}`, datos);
  }

  eliminar(id: number) {
    return this.http.delete(`${this.apiUrl}/${id}`);
  }
}