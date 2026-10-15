import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, map } from 'rxjs';

export interface SesionUsuario {
  sub: number;
  email: string;
  rol: string | null;
  tipo_usuario: string;
  nombre: string;
}

const CLAVE_SESION = 'srife_sesion';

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

  // Checklist de términos y protección de datos (Google o cuenta que lo requiera).
  // Exige sesión: la cookie identifica a la persona, ya no se manda el correo.
  aceptarTerminos(): Observable<any> {
    return this.http.post(`${this.apiUrl}/aceptar-terminos`, {});
  }

  // --- RECUPERACIÓN DE CONTRASEÑA ---

  solicitarRecuperacion(email: string): Observable<any> {
    return this.http.post(`${this.apiUrl}/olvide-password`, { email });
  }

  restablecerPassword(token: string, password: string): Observable<any> {
    return this.http.post(`${this.apiUrl}/restablecer-password`, { token, password });
  }

  // --- SESIÓN ---
  // El JWT vive en una cookie HttpOnly que el navegador envía solo: JavaScript NO
  // puede leerlo. Para que la interfaz sepa qué mostrar (menú, guardas de ruta) se
  // guarda aparte un resumen NO sensible (id, rol, tipo, nombre). Es solo comodidad
  // visual: la seguridad real la sigue aplicando el backend en cada endpoint.

  guardarSesion(sesion: SesionUsuario) {
    try { localStorage.setItem(CLAVE_SESION, JSON.stringify(sesion)); } catch { /* sin almacenamiento */ }
  }

  // Pide al servidor los datos de la sesión actual (la cookie ya viaja sola).
  leerSesionDelServidor(): Observable<SesionUsuario> {
    return this.http.get<any>(`${this.apiUrl}/perfil`).pipe(
      map(p => ({ sub: p.id, email: p.email, rol: p.rol, tipo_usuario: p.tipo_usuario, nombre: p.nombre }))
    );
  }

  obtenerSesion(): SesionUsuario | null {
    try {
      const crudo = localStorage.getItem(CLAVE_SESION);
      return crudo ? JSON.parse(crudo) : null;
    } catch {
      return null;
    }
  }

  // Mantiene el nombre del método original para no tocar los componentes que ya lo usan.
  obtenerDatosDelToken(): any {
    return this.obtenerSesion();
  }

  obtenerNombre(): string | null {
    return this.obtenerSesion()?.nombre ?? null;
  }

  obtenerTipoUsuario(): string | null {
    return this.obtenerSesion()?.tipo_usuario ?? null;
  }

  obtenerRol(): string | null {
    return this.obtenerSesion()?.rol ?? null;
  }

  estaAutenticado(): boolean {
    return !!this.obtenerSesion();
  }

  // El servidor borra la cookie (el navegador no puede: es HttpOnly) y aquí se limpia el resumen.
  cerrarSesion() {
    this.limpiarSesionLocal();
    this.http.post(`${this.apiUrl}/logout`, {}).subscribe({ error: () => { /* ya quedó cerrada en pantalla */ } });
  }

  limpiarSesionLocal() {
    try {
      localStorage.removeItem(CLAVE_SESION);
      localStorage.removeItem('siref_token');   // restos de la versión anterior
      localStorage.removeItem('siref_nombre');
    } catch { /* sin almacenamiento */ }
  }
}
