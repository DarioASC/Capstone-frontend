import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';

export interface Estructura {
  id?: number;
  nombre: string;
  tipo: string;
  latitud: number;
  longitud: number;
  estado_riesgo: string;
}

@Injectable({ providedIn: 'root' })
export class EstructuraService {
  private http = inject(HttpClient);
  private apiUrl = 'http://localhost:3000/estructuras';

  obtenerEstructuras() {
    return this.http.get<Estructura[]>(this.apiUrl);
  }

  // NUEVAS FUNCIONES CRUD:
  crearEstructura(estructura: Estructura) {
    return this.http.post<Estructura>(this.apiUrl, estructura);
  }

  actualizarEstructura(id: number, estructura: Estructura) {
    return this.http.put<Estructura>(`${this.apiUrl}/${id}`, estructura);
  }

  eliminarEstructura(id: number) {
    return this.http.delete(`${this.apiUrl}/${id}`);
  }
}