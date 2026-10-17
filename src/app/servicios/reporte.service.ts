import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams, HttpResponse } from '@angular/common/http';
import { Observable, tap } from 'rxjs';
import { API_URL } from '../config/api';

export type FormatoReporte = 'pdf' | 'json';

// RF05: reporte ejecutivo descargable. El token viaja en la cookie (authInterceptor).
// El archivo se pide como "blob" y se entrega al navegador como una descarga normal.
@Injectable({ providedIn: 'root' })
export class ReporteService {
  private http = inject(HttpClient);
  private apiUrl = `${API_URL}/reportes`;

  descargarEstructura(id: number, formato: FormatoReporte): Observable<HttpResponse<Blob>> {
    return this.pedir(`${this.apiUrl}/estructuras/${id}`, formato, `reporte-estructura-${id}.${formato}`);
  }

  descargarGeneral(formato: FormatoReporte): Observable<HttpResponse<Blob>> {
    return this.pedir(`${this.apiUrl}/general`, formato, `reporte-general.${formato}`);
  }

  private pedir(url: string, formato: FormatoReporte, nombreRespaldo: string) {
    const params = new HttpParams().set('formato', formato);
    return this.http.get(url, { params, responseType: 'blob', observe: 'response' }).pipe(
      tap(resp => this.guardar(resp, nombreRespaldo))
    );
  }

  private guardar(resp: HttpResponse<Blob>, nombreRespaldo: string) {
    const cabecera = resp.headers.get('Content-Disposition') ?? '';
    const nombre = /filename="?([^";]+)"?/.exec(cabecera)?.[1] ?? nombreRespaldo;
    const enlace = document.createElement('a');
    const urlTemporal = URL.createObjectURL(resp.body as Blob);
    enlace.href = urlTemporal;
    enlace.download = nombre;
    document.body.appendChild(enlace);
    enlace.click();
    enlace.remove();
    setTimeout(() => URL.revokeObjectURL(urlTemporal), 1000);
  }
}
