import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { API_URL } from '../config/api';

export interface Alerta {
  id: number;
  estructura: { id: number; nombre: string } | null;
  fecha_emision: string;
  descripcion: string;
  notificada: boolean;
  tipo: 'CLIMA' | 'SISMO';
}

export interface ResultadoAlertas {
  datos: Alerta[];
  total: number;
  pagina: number;
  limite: number;
  total_paginas: number;
}

// RF01: panel de alertas climáticas, solo para el Administrador.
// El token JWT se adjunta solo gracias a authInterceptor.
@Injectable({ providedIn: 'root' })
export class AlertaService {
  private http = inject(HttpClient);
  private apiUrl = `${API_URL}/alertas`;

  listar(pagina: number, estructuraId: number | null, limite = 10, tipo: string | null = null) {
    let params = new HttpParams().set('pagina', pagina).set('limite', limite);
    if (estructuraId !== null) params = params.set('estructura_id', estructuraId);
    if (tipo) params = params.set('tipo', tipo);
    return this.http.get<ResultadoAlertas>(this.apiUrl, { params });
  }
}