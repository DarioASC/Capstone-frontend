import { Injectable, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, map, of, catchError } from 'rxjs';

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

  constructor(private http: HttpClient) {
    this.iniciarSincronizacionEntrePestanas();
  }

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

  // Señal con la sesión: el menú y las pantallas se actualizan solas cuando cambia.
  private sesion = signal<SesionUsuario | null>(this.leerAlmacenada());
  private verificada = false;

  private leerAlmacenada(): SesionUsuario | null {
    try {
      const crudo = localStorage.getItem(CLAVE_SESION);
      return crudo ? JSON.parse(crudo) : null;
    } catch {
      return null;
    }
  }

  private iniciarSincronizacionEntrePestanas() {
    // Si en OTRA pestaña se inicia o cierra sesión (con otro usuario, por ejemplo),
    // esta pestaña lo sabe al instante, en vez de seguir mostrando al usuario anterior.
    window.addEventListener('storage', (e) => {
      if (e.key === CLAVE_SESION || e.key === null) {
        this.sesion.set(this.leerAlmacenada());
        this.verificada = false;
      }
    });
  }

  guardarSesion(sesion: SesionUsuario) {
    this.sesion.set(sesion);
    this.verificada = true;
    try { localStorage.setItem(CLAVE_SESION, JSON.stringify(sesion)); } catch { /* sin almacenamiento */ }
  }

  // Pide al servidor los datos de la sesión actual (la cookie ya viaja sola).
  leerSesionDelServidor(): Observable<SesionUsuario> {
    return this.http.get<any>(`${this.apiUrl}/perfil`).pipe(
      map(p => ({ sub: p.id, email: p.email, rol: p.rol, tipo_usuario: p.tipo_usuario, nombre: p.nombre }))
    );
  }

  // El resumen guardado en el navegador es solo comodidad visual y puede estar
  // desactualizado (otra pestaña, otro usuario). Antes de decidir qué se puede ver
  // se confirma con el servidor, que lee la cookie real: SU respuesta manda.
  verificarSesion(): Observable<boolean> {
    if (this.verificada) return of(this.estaAutenticado());
    if (!this.sesion()) return of(false);
    return this.leerSesionDelServidor().pipe(
      map(real => { this.guardarSesion(real); return true; }),
      catchError(() => { this.limpiarSesionLocal(); return of(false); })
    );
  }

  obtenerSesion(): SesionUsuario | null {
    return this.sesion();
  }

  // Mantiene el nombre del método original para no tocar los componentes que ya lo usan.
  obtenerDatosDelToken(): any {
    return this.sesion();
  }

  obtenerNombre(): string | null {
    return this.sesion()?.nombre ?? null;
  }

  obtenerTipoUsuario(): string | null {
    return this.sesion()?.tipo_usuario ?? null;
  }

  obtenerRol(): string | null {
    return this.sesion()?.rol ?? null;
  }

  estaAutenticado(): boolean {
    return !!this.sesion();
  }

  // El servidor borra la cookie (el navegador no puede: es HttpOnly) y aquí se limpia el resumen.
  cerrarSesion() {
    this.limpiarSesionLocal();
    this.http.post(`${this.apiUrl}/logout`, {}).subscribe({ error: () => { /* ya quedó cerrada en pantalla */ } });
  }

  limpiarSesionLocal() {
    this.sesion.set(null);
    this.verificada = false;
    try {
      localStorage.removeItem(CLAVE_SESION);
      localStorage.removeItem('siref_token');   // restos de la versión anterior
      localStorage.removeItem('siref_nombre');
    } catch { /* sin almacenamiento */ }
  }
}
