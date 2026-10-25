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
  // Ficha técnica (opcional): datos para estimar cuánto aguanta la estructura.
  material?: string | null;
  altura_m?: number | null;
  anio_construccion?: number | null;
  estado_conservacion?: string | null;
  viento_diseno_kmh?: number | null;
  descripcion_tecnica?: string | null;
  // Umbral propio (si ambos son null, la estructura usa el de su tipo).
  umbral_viento_kmh?: number | null;
  umbral_lluvia_mm?: number | null;
}

export interface SugerenciaUmbral {
  viento_max_kmh: number;
  lluvia_max_mm: number;
  justificacion: string;
  modelo: string;
}

export interface ClimaActual {
  viento_kmh: number;
  altura_viento_m: number;
  rafaga_kmh: number | null;
  lluvia_mm: number;
  elevacion_m: number | null;
}

export const MATERIALES = ['Hormigón armado', 'Acero', 'Madera', 'Albañilería', 'Mixto', 'Otro'];
export const ESTADOS_CONSERVACION = ['Bueno', 'Regular', 'Malo'];

// Observación escrita por el personal sobre una estructura.
export interface ObservacionEstructura {
  id: number;
  texto: string;
  fecha: string;
  autor: { nombre: string; rol: string | null };
}

// Lo que se envía al crear o editar: el tipo va como id.
export interface EstructuraPayload {
  nombre: string;
  tipo_estructura_id: number | null;
  latitud: number;
  longitud: number;
  estado_riesgo: string;
  empresa_id?: number | null;
  material?: string | null;
  altura_m?: number | null;
  anio_construccion?: number | null;
  estado_conservacion?: string | null;
  viento_diseno_kmh?: number | null;
  descripcion_tecnica?: string | null;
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

  // --- Observaciones del personal (solo admin, supervisor e inspector) ---
  listarObservaciones(id: number) {
    return this.http.get<ObservacionEstructura[]>(`${this.apiUrl}/${id}/observaciones`);
  }

  crearObservacion(id: number, texto: string) {
    return this.http.post<ObservacionEstructura>(`${this.apiUrl}/${id}/observaciones`, { texto });
  }

  eliminarObservacion(id: number, observacionId: number) {
    return this.http.delete(`${this.apiUrl}/${id}/observaciones/${observacionId}`);
  }

  // --- Umbral específico por estructura (solo administrador interno) ---
  fijarUmbral(id: number, viento_max_kmh: number, lluvia_max_mm: number) {
    return this.http.put<{ id: number; umbral_viento_kmh: number; umbral_lluvia_mm: number }>(
      `${this.apiUrl}/${id}/umbral`, { viento_max_kmh, lluvia_max_mm });
  }

  quitarUmbral(id: number) {
    return this.http.delete(`${this.apiUrl}/${id}/umbral`);
  }

  sugerirUmbral(id: number) {
    return this.http.post<SugerenciaUmbral>(`${this.apiUrl}/${id}/umbral/sugerir`, {});
  }

  // Clima actual en la ubicación (y a la altura) de la estructura.
  climaActual(id: number) {
    return this.http.get<ClimaActual>(`${this.apiUrl}/${id}/umbral/clima`);
  }
}
