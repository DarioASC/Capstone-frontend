import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { API_URL } from '../config/api';

export interface ResumenEvaluacion {
  estructuras_evaluadas: number;
  sin_umbral_configurado: number;
  alertas_generadas: number;
  alertas_sismicas: number;
  vueltas_a_la_normalidad: number;
  errores: { estructura_id: number; motivo: string }[];
}

// RF01/RF02: disparo manual del ciclo de vigilancia climática (el automático
// corre solo cada cierto tiempo en el backend). Solo para el Administrador.
@Injectable({ providedIn: 'root' })
export class RiesgoService {
  private http = inject(HttpClient);

  evaluarAhora() {
    return this.http.post<ResumenEvaluacion>(`${API_URL}/riesgos/evaluar`, {});
  }
}