import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import * as L from 'leaflet';

import { AddressSearch, AddressSuggestion } from '../../domain/ports/address-search';
import { SedePosition, roundCoordinate } from '../../domain/policies/sede-position';

const QUITO: SedePosition = { latitude: -0.2201, longitude: -78.5123 };
const DEBOUNCE_MS = 350;
const MIN_QUERY = 3;

/**
 * Address field with a suggestions list and a map. The person types a street; the first results appear
 * in a datalist, and picking one places the marker. The marker can be dragged or set with a click for a
 * more exact spot. The address text and the position are reported separately, so the form decides what
 * to save.
 */
@Component({
  selector: 'app-sede-location-picker',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: grid;
      gap: 8px;
    }
    .hint {
      margin: 0;
      font-size: 13px;
      color: var(--muted, #475569);
    }
    .map {
      height: 220px;
      border-radius: 12px;
      border: 1px solid var(--border, #dbe3f0);
      overflow: hidden;
    }
    .row {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      align-items: center;
      justify-content: space-between;
    }
    .results {
      list-style: none;
      margin: 0;
      padding: 4px;
      display: grid;
      gap: 2px;
      border: 1px solid var(--border, #dbe3f0);
      border-radius: 12px;
      background: #fff;
    }
    .result {
      width: 100%;
      text-align: left;
      padding: 8px 10px;
      border: 0;
      border-radius: 8px;
      background: transparent;
      color: inherit;
      font: inherit;
      cursor: pointer;
    }
    .result:hover,
    .result:focus-visible {
      background: var(--blue-tint, #eef4ff);
      outline: 2px solid var(--blue, #1e56a0);
      outline-offset: -2px;
    }
  `,
  template: `
    <input
      class="input"
      type="text"
      autocomplete="off"
      maxlength="300"
      placeholder="ej. Av. del Parque 480"
      role="combobox"
      aria-autocomplete="list"
      [attr.aria-expanded]="suggestions().length > 0"
      [attr.aria-controls]="resultsId"
      [attr.id]="inputId()"
      [attr.name]="inputId()"
      [value]="address()"
      (input)="onType($event)"
    />
    @if (suggestions().length > 0) {
      <ul class="results" [attr.id]="resultsId" role="listbox" aria-label="Direcciones encontradas">
        @for (suggestion of suggestions(); track suggestion.label + suggestion.latitude) {
          <li role="none">
            <button type="button" class="result" role="option" [attr.aria-selected]="false" (click)="choose(suggestion)">
              {{ suggestion.label }}
            </button>
          </li>
        }
      </ul>
    }
    @if (searchFailed()) {
      <p class="hint" role="status">
        No pudimos buscar direcciones. Escribe la dirección y ubícala en el mapa.
      </p>
    } @else if (searched() && suggestions().length === 0) {
      <p class="hint" role="status">
        No encontramos esa dirección. Prueba con otra calle o ubícala en el mapa.
      </p>
    }
    <div class="row">
      <p class="hint" aria-live="polite">
        @if (latitude() !== null && longitude() !== null) {
          Ubicación marcada en el mapa. Arrastra el marcador o haz clic para afinarla.
        } @else {
          Sin ubicación en el mapa. Busca la dirección o haz clic en el mapa.
        }
      </p>
      @if (latitude() !== null && longitude() !== null) {
        <button type="button" class="btn btn--ghost btn--small" (click)="clear()">Quitar ubicación</button>
      }
    </div>
    <div class="map" #mapHost role="application" aria-label="Mapa para ubicar la sucursal"></div>
  `,
})
export class SedeLocationPicker {
  readonly inputId = input.required<string>();
  protected readonly resultsId = 'sede-address-results';
  readonly address = input<string>('');
  readonly latitude = input<number | null>(null);
  readonly longitude = input<number | null>(null);

  readonly addressChange = output<string>();
  readonly positionChange = output<SedePosition | null>();

  /** The first results of the last search, offered in the datalist. */
  protected readonly suggestions = signal<AddressSuggestion[]>([]);
  protected readonly searched = signal(false);
  protected readonly searchFailed = signal(false);

  private readonly mapHost = viewChild<ElementRef<HTMLElement>>('mapHost');
  private readonly search = inject(AddressSearch);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);

  private map: L.Map | null = null;
  private marker: L.Marker | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private controller: AbortController | undefined;

  constructor() {
    afterNextRender(() => this.createMap(), { injector: this.injector });
    // The form owns the position: when it changes from outside (a pick, a reset), the map follows.
    effect(() => {
      const latitude = this.latitude();
      const longitude = this.longitude();
      untracked(() => this.showPosition(latitude, longitude));
    });
    this.destroyRef.onDestroy(() => {
      clearTimeout(this.timer);
      this.controller?.abort();
      this.map?.remove();
      this.map = null;
    });
  }

  protected onType(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.addressChange.emit(value);
    clearTimeout(this.timer);
    this.controller?.abort();
    if (value.trim().length < MIN_QUERY) {
      this.reset();
      return;
    }
    this.timer = setTimeout(() => void this.runSearch(value), DEBOUNCE_MS);
  }

  protected choose(suggestion: AddressSuggestion): void {
    this.addressChange.emit(suggestion.label);
    this.positionChange.emit({
      latitude: roundCoordinate(suggestion.latitude),
      longitude: roundCoordinate(suggestion.longitude),
    });
    this.reset();
  }

  protected clear(): void {
    this.positionChange.emit(null);
  }

  private reset(): void {
    this.suggestions.set([]);
    this.searched.set(false);
    this.searchFailed.set(false);
  }

  private async runSearch(query: string): Promise<void> {
    this.controller = new AbortController();
    try {
      const results = await this.search.search(query, this.controller.signal);
      this.suggestions.set(results.slice(0, 5));
      this.searchFailed.set(false);
    } catch (error) {
      if ((error as Error).name === 'AbortError') return;
      this.suggestions.set([]);
      this.searchFailed.set(true);
    }
    this.searched.set(true);
  }

  private createMap(): void {
    const host = this.mapHost()?.nativeElement;
    if (!host || this.map) return;
    this.map = L.map(host, { scrollWheelZoom: false }).setView(
      [QUITO.latitude, QUITO.longitude],
      13,
    );
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap',
    }).addTo(this.map);
    this.map.on('click', (event: L.LeafletMouseEvent) => {
      this.positionChange.emit({
        latitude: roundCoordinate(event.latlng.lat),
        longitude: roundCoordinate(event.latlng.lng),
      });
    });
    this.showPosition(this.latitude(), this.longitude());
    // The map is drawn inside a modal that may still be animating: recompute its size once it is in place,
    // or clicks land on the wrong spot and the tiles stay blank.
    setTimeout(() => this.map?.invalidateSize(), 0);
  }

  private showPosition(latitude: number | null, longitude: number | null): void {
    if (!this.map) return;
    if (latitude === null || longitude === null) {
      this.marker?.remove();
      this.marker = null;
      return;
    }
    const point: L.LatLngExpression = [latitude, longitude];
    if (!this.marker) {
      // Inline icon: Leaflet's default PNG marker does not survive the Angular bundle (it shows as a broken image).
      const icon = L.divIcon({
        className: '',
        iconSize: [22, 22],
        iconAnchor: [11, 11],
        html: '<span style="display:block;width:22px;height:22px;border-radius:50%;background:#c2410c;border:3px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.4)"></span>',
      });
      this.marker = L.marker(point, { draggable: true, icon }).addTo(this.map);
      this.marker.on('dragend', () => {
        const at = this.marker?.getLatLng();
        if (at) {
          this.positionChange.emit({
            latitude: roundCoordinate(at.lat),
            longitude: roundCoordinate(at.lng),
          });
        }
      });
    } else {
      this.marker.setLatLng(point);
    }
    this.map.setView(point, Math.max(this.map.getZoom(), 16));
  }
}
