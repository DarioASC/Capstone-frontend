import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { API_URL } from '../config/api';

export interface DiagnosticoResumen {
  id: number;
  nivel_dano: string;
  validacion_manual: boolean;
  validado_por: string | null;
}

export interface InspeccionVista {
  id: number;
  fecha: string;
  tiene_imagen: boolean;
  estado_procesamiento: string;
  usuario: { id: number; nombre: string } | null;
  estructura: { id: number; nombre: string } | null;
  diagnostico: DiagnosticoResumen | null;
}

// Detalle completo de un diagnóstico (RF11): incluye la justificación de la IA,
// que el historial no trae para no sobrecargar la tabla.
export interface DiagnosticoDetalle extends DiagnosticoResumen {
  inspeccion_id: number;
  justificacion: string | null;
  modelo: string | null;
  analizado_en: string | null;
  fecha_validacion: string | null;
}

export interface ResultadoInspecciones {
  datos: InspeccionVista[];
  total: number;
  pagina: number;
  limite: number;
  total_paginas: number;
}

export interface FiltrosInspeccion {
  desde: string;            // AAAA-MM-DD (vacío = sin filtro)
  hasta: string;
  estructura_id: number | null;
  usuario_id: number | null;
  nivel_dano: string;
  estado: string;
}

export interface InspectorResumen {
  id: number;
  nombre: string;
}

// El token JWT se adjunta solo gracias a authInterceptor.
@Injectable({ providedIn: 'root' })
export class InspeccionService {
  private http = inject(HttpClient);
  private apiUrl = `${API_URL}/inspecciones`;

  listar(filtros: FiltrosInspeccion, pagina: number, limite = 10) {
    let params = new HttpParams().set('pagina', pagina).set('limite', limite);
    if (filtros.desde) params = params.set('desde', filtros.desde);
    if (filtros.hasta) params = params.set('hasta', filtros.hasta);
    if (filtros.estructura_id !== null) params = params.set('estructura_id', filtros.estructura_id);
    if (filtros.usuario_id !== null) params = params.set('usuario_id', filtros.usuario_id);
    if (filtros.nivel_dano) params = params.set('nivel_dano', filtros.nivel_dano);
    if (filtros.estado) params = params.set('estado', filtros.estado);
    return this.http.get<ResultadoInspecciones>(this.apiUrl, { params });
  }

  reintentar(id: number) {
    return this.http.post<InspeccionVista>(`${this.apiUrl}/${id}/reintentar`, {});
  }

  inspectores() {
    return this.http.get<InspectorResumen[]>(`${this.apiUrl}/inspectores`);
  }

  // Multipart: el navegador arma solo el Content-Type con su boundary.
  crear(estructuraId: number, foto: File) {
    const datos = new FormData();
    datos.append('estructura_id', String(estructuraId));
    datos.append('foto', foto);
    return this.http.post<InspeccionVista>(this.apiUrl, datos);
  }

  // Una etiqueta <img> no puede enviar el token, por eso la foto se pide como blob
  // (con el interceptor) y luego se muestra desde una URL local temporal.
  imagen(id: number) {
    return this.http.get(`${this.apiUrl}/${id}/imagen`, { responseType: 'blob' });
  }
}

// El token JWT se adjunta solo gracias a authInterceptor.
// RF11: validación manual del diagnóstico por un Supervisor/Administrador.
@Injectable({ providedIn: 'root' })
export class DiagnosticoService {
  private http = inject(HttpClient);
  private apiUrl = `${API_URL}/diagnosticos`;

  obtener(id: number) {
    return this.http.get<DiagnosticoDetalle>(`${this.apiUrl}/${id}`);
  }

  // Confirmar es lo mismo que validar mandando el mismo nivel_dano que ya tenía.
  validar(id: number, nivelDano: string) {
    return this.http.put<DiagnosticoDetalle>(`${this.apiUrl}/${id}`, { nivel_dano: nivelDano });
  }
}
