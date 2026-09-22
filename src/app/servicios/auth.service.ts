import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private http = inject(HttpClient);
  private apiUrl = 'http://localhost:3000/usuarios';

  registrar(datos: any) {
    return this.http.post(`${this.apiUrl}/registro`, datos);
  }

  // Dejamos esta función preparada para el siguiente paso del backend
  login(datos: any) {
    return this.http.post(`${this.apiUrl}/login`, datos);
  }
}