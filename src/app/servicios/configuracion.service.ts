import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { API_URL } from '../config/api';

export interface AjusteApi {
  clave: string;
  etiqueta: string;
  grupo: 'Gemini' | 'Clima' | 'Sismos';
  secreto: boolean;
  tipo: 'texto' | 'numero';
  ayuda: string | null;
  origen: 'panel' | 'entorno' | 'sin configurar';
  valor: string | null; // los secretos llegan siempre enmascarados
}

// Solo administrador interno. El token JWT se adjunta solo (authInterceptor).
@Injectable({ providedIn: 'root' })
export class ConfiguracionService {
  private http = inject(HttpClient);
  private apiUrl = `${API_URL}/configuracion`;

  listar() {
    return this.http.get<AjusteApi[]>(this.apiUrl);
  }

  // Texto vacío = quitar el ajuste del panel (vuelve al .env o al valor por defecto).
  guardar(cambios: Record<string, string>) {
    return this.http.put<AjusteApi[]>(this.apiUrl, cambios);
  }

  probarGemini(apiKey?: string) {
    return this.http.post<{ ok: boolean; mensaje: string }>(`${this.apiUrl}/probar-gemini`, { api_key: apiKey ?? '' });
  }
}
