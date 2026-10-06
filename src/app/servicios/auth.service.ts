import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  // Ajusta esta URL si tu backend corre en otro puerto
  private apiUrl = 'http://localhost:3000/usuarios'; 

  constructor(private http: HttpClient) {}

  registrar(usuario: any): Observable<any> {
    return this.http.post(`${this.apiUrl}/registro`, usuario);
  }

  login(credenciales: any): Observable<any> {
    return this.http.post(`${this.apiUrl}/login`, credenciales);
  }

  // Usado cuando un usuario entra por primera vez con Google y aún no ha
  // marcado el checklist de términos y protección de datos.
  aceptarTerminos(email: string): Observable<any> {
    return this.http.post(`${this.apiUrl}/aceptar-terminos`, { email });
  }

  // --- RECUPERACIÓN DE CONTRASEÑA ---

  solicitarRecuperacion(email: string): Observable<any> {
    return this.http.post(`${this.apiUrl}/olvide-password`, { email });
  }

  restablecerPassword(token: string, password: string): Observable<any> {
    return this.http.post(`${this.apiUrl}/restablecer-password`, { token, password });
  }

  // --- NUEVAS FUNCIONES PARA LEER EL TOKEN (TIPO ENTRA ID) ---

  obtenerDatosDelToken(): any {
    const token = localStorage.getItem('siref_token');
    if (!token) return null;

    try {
      // Tomamos la parte de al medio del JWT (payload) y la decodificamos
      const payload = token.split('.')[1];
      const decoded = atob(payload); // Convierte de Base64 a texto
      return JSON.parse(decoded);    // Convierte el texto a un objeto de JavaScript
    } catch (e) {
      console.error('Error al decodificar el token', e);
      return null;
    }
  }

  obtenerTipoUsuario(): string | null {
    const datos = this.obtenerDatosDelToken();
    return datos ? datos.tipo_usuario : null;
  }

  obtenerRol(): string | null {
    const datos = this.obtenerDatosDelToken();
    return datos ? datos.rol : null;
  }

  estaAutenticado(): boolean {
    return !!localStorage.getItem('siref_token');
  }

  cerrarSesion() {
    localStorage.removeItem('siref_token');
    localStorage.removeItem('siref_nombre');
  }
}