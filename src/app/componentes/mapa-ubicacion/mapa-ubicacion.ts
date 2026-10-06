import {
  Component, ElementRef, Input, OnChanges, OnDestroy, SimpleChanges, ViewChild, AfterViewInit
} from '@angular/core';
import * as L from 'leaflet';

// Arregla un problema conocido de Leaflet con bundlers (Angular/esbuild incluido):
// las rutas de los íconos por defecto se calculan mal y el marcador no se ve.
// Se apunta a los mismos archivos que ya vienen en la dependencia, servidos por
// un CDN público, para no pelear con el manejo de assets del bundler.
const ICONO_DEFECTO = L.icon({
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41],
});

const ZOOM_CON_UBICACION = 15;
const ZOOM_SIN_UBICACION = 2; // vista mundial cuando aún no hay coordenadas válidas

// Vista previa de ubicación (lat/long) en un mapa, estilo Google Maps, usando
// Leaflet + OpenStreetMap (gratis, sin API key). Es de solo lectura: ante
// cualquier duda de alcance se optó por mostrar el punto, no por dejar
// seleccionarlo haciendo clic, para no interferir con la carga manual de datos.
@Component({
  selector: 'app-mapa-ubicacion',
  standalone: true,
  template: `<div #contenedor class="mapa-ubicacion" role="img" [attr.aria-label]="etiquetaAccesible"></div>`,
  styleUrl: './mapa-ubicacion.scss',
})
export class MapaUbicacionComponent implements AfterViewInit, OnChanges, OnDestroy {
  @Input() latitud: number | null = null;
  @Input() longitud: number | null = null;
  // Texto a mostrar en el popup del marcador (ej: el nombre de la estructura).
  @Input() etiqueta = 'Ubicación';

  @ViewChild('contenedor', { static: true }) contenedorRef!: ElementRef<HTMLDivElement>;

  private mapa?: L.Map;
  private marcador?: L.Marker;
  private listo = false;

  get etiquetaAccesible(): string {
    return this.tieneCoordenadasValidas
      ? `Mapa con la ubicación de ${this.etiqueta}, latitud ${this.latitud}, longitud ${this.longitud}`
      : 'Mapa sin ubicación: ingresa latitud y longitud válidas para verla';
  }

  private get tieneCoordenadasValidas(): boolean {
    return typeof this.latitud === 'number' && typeof this.longitud === 'number'
      && Number.isFinite(this.latitud) && Number.isFinite(this.longitud)
      && this.latitud >= -90 && this.latitud <= 90 && this.longitud >= -180 && this.longitud <= 180;
  }

  ngAfterViewInit() {
    this.mapa = L.map(this.contenedorRef.nativeElement, { attributionControl: true })
      .setView([0, 0], ZOOM_SIN_UBICACION);

    // OpenStreetMap: gratuito y sin API key, a diferencia de Google Maps.
    // La atribución visible es obligatoria según su política de uso.
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(this.mapa);

    this.listo = true;
    this.actualizarVista();
  }

  ngOnChanges(_: SimpleChanges) {
    if (this.listo) this.actualizarVista();
  }

  ngOnDestroy() {
    this.mapa?.remove();
  }

  private actualizarVista() {
    if (!this.mapa) return;

    if (!this.tieneCoordenadasValidas) {
      if (this.marcador) { this.mapa.removeLayer(this.marcador); this.marcador = undefined; }
      this.mapa.setView([0, 0], ZOOM_SIN_UBICACION);
      return;
    }

    const posicion: L.LatLngExpression = [this.latitud as number, this.longitud as number];
    if (!this.marcador) {
      this.marcador = L.marker(posicion, { icon: ICONO_DEFECTO }).addTo(this.mapa);
    } else {
      this.marcador.setLatLng(posicion);
    }
    this.marcador.bindPopup(this.etiqueta);
    this.mapa.setView(posicion, ZOOM_CON_UBICACION);

    // El contenedor puede haber estado oculto (ej: dentro de un @if) al crear
    // el mapa, lo que deja a Leaflet con medidas erróneas. Se corrige apenas
    // hay una ubicación real que mostrar.
    setTimeout(() => this.mapa?.invalidateSize(), 0);
  }
}