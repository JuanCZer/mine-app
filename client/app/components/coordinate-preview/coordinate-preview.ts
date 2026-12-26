import {
  AfterViewInit,
  Component,
  ElementRef,
  OnDestroy,
  ViewChild,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import type mapboxgl from 'mapbox-gl';
import { MAPBOX_TOKEN } from '../../core/config/mapbox.config';
import { I18nService } from '../../core/i18n/i18n.service';
import { observeMapResize } from '../../shared/map-resize';

export interface PreviewCoordinates {
  latitude: number;
  longitude: number;
}

@Component({
  selector: 'app-coordinate-preview',
  templateUrl: './coordinate-preview.html',
  styleUrl: './coordinate-preview.less',
})
export class CoordinatePreview implements AfterViewInit, OnDestroy {
  readonly coordinates = input<PreviewCoordinates | null>(null);
  readonly i18n = inject(I18nService);
  readonly loading = signal(false);
  readonly error = this.i18n.message();
  private readonly ready = signal(false);
  @ViewChild('mapContainer') private mapContainer?: ElementRef<HTMLDivElement>;
  private sdk?: typeof mapboxgl;
  private map?: mapboxgl.Map;
  private marker?: mapboxgl.Marker;
  private stopResizeObservation?: () => void;
  private initializing = false;
  private destroyed = false;

  get dictionary() {
    return this.i18n.dictionary();
  }

  constructor() {
    effect(() => {
      const coordinates = this.coordinates();
      if (this.ready()) untracked(() => this.showCoordinates(coordinates));
    });
    effect(() => {
      this.i18n.language();
      untracked(() => this.updateLabels());
    });
  }

  ngAfterViewInit() {
    this.ready.set(true);
  }

  retry() {
    this.removeMap();
    this.showCoordinates(this.coordinates());
  }

  private showCoordinates(coordinates: PreviewCoordinates | null) {
    if (!coordinates) {
      this.marker?.remove();
      this.marker = undefined;
      return;
    }
    if (!this.map || !this.sdk) {
      void this.initializeMap();
      return;
    }
    const center: [number, number] = [coordinates.longitude, coordinates.latitude];
    this.marker ??= new this.sdk.Marker();
    this.marker.setLngLat(center).addTo(this.map);
    this.map.jumpTo({ center, zoom: 14 });
    this.map.resize();
    this.updateLabels();
  }

  private async initializeMap() {
    if (this.initializing || this.destroyed || !this.mapContainer) return;
    this.initializing = true;
    this.loading.set(true);
    this.error.set('');
    try {
      // Load the SDK only when there is a complete coordinate pair to preview.
      this.sdk = (await import('mapbox-gl/dist/mapbox-gl-csp.js')).default;
      const coordinates = this.coordinates();
      if (this.destroyed || !coordinates) return;
      this.sdk.accessToken = MAPBOX_TOKEN;
      // Same-origin CSP worker, copied by angular.json for development and production.
      const workerUrl = new URL('assets/mapbox/mapbox-gl-csp-worker.js', document.baseURI);
      workerUrl.searchParams.set('v', this.sdk.version);
      this.sdk.workerUrl = workerUrl.href;
      const d = this.dictionary.map;
      const map = new this.sdk.Map({
        container: this.mapContainer.nativeElement,
        style: 'mapbox://styles/mapbox/dark-v11',
        center: [coordinates.longitude, coordinates.latitude],
        zoom: 14,
        scrollZoom: false,
        locale: {
          'Map.Title': d.coordinatePreview.heading,
          'NavigationControl.ZoomIn': d.zoomIn,
          'NavigationControl.ZoomOut': d.zoomOut,
          'NavigationControl.ResetBearing': d.resetBearing,
          'AttributionControl.ToggleAttribution': d.toggleAttribution,
          'LogoControl.Title': d.mapboxHome,
        },
      });
      this.map = map;
      map.addControl(new this.sdk.NavigationControl(), 'top-right');
      this.stopResizeObservation = observeMapResize(this.mapContainer.nativeElement, () =>
        map.resize(),
      );
      map.on('load', () => {
        if (this.map !== map) return;
        this.loading.set(false);
        this.updateLabels();
      });
      map.on('error', () => {
        if (this.map !== map) return;
        this.loading.set(false);
        this.error.set({ key: 'map.mapLoadFailed' });
      });
      this.showCoordinates(coordinates);
    } catch {
      if (!this.destroyed) {
        this.removeMap();
        this.error.set({ key: 'map.mapInitFailed' });
      }
    } finally {
      this.initializing = false;
      if (!this.map) this.loading.set(false);
    }
  }

  private updateLabels() {
    const d = this.dictionary.map;
    const labels: Record<string, string> = {
      '.mapboxgl-canvas': d.coordinatePreview.heading,
      '.mapboxgl-ctrl-zoom-in': d.zoomIn,
      '.mapboxgl-ctrl-zoom-out': d.zoomOut,
      '.mapboxgl-ctrl-compass': d.resetBearing,
      '.mapboxgl-ctrl-attrib-button': d.toggleAttribution,
      '.mapboxgl-ctrl-logo': d.mapboxHome,
    };
    for (const [selector, text] of Object.entries(labels)) {
      for (const element of this.mapContainer?.nativeElement.querySelectorAll(selector) ?? []) {
        element.setAttribute('aria-label', text);
        element.setAttribute('title', text);
        element.querySelector('[title]')?.setAttribute('title', text);
      }
    }
    const marker = this.marker?.getElement();
    marker?.setAttribute('role', 'img');
    marker?.setAttribute('aria-label', d.coordinatePreview.marker);
  }

  private removeMap() {
    this.stopResizeObservation?.();
    this.stopResizeObservation = undefined;
    this.marker?.remove();
    this.marker = undefined;
    const map = this.map;
    this.map = undefined;
    map?.remove();
  }

  ngOnDestroy() {
    this.destroyed = true;
    this.removeMap();
  }
}
