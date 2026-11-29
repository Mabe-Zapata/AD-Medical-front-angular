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

/**
 * Address field with a search and a map. The person types a street, picks a result, and the marker
 * lands on it; the marker can be dragged or placed with a click for a more exact spot. The address
 * text and the position are reported separately, so the form decides what to save.
 */
@Component({
  selector: 'app-sede-location-picker',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: grid;
      gap: 8px;
    }
    .search {
      position: relative;
    }
    .results {
      position: absolute;
      z-index: 20;
      inset-inline: 0;
      top: calc(100% + 4px);
      margin: 0;
      padding: 4px;
      list-style: none;
      border: 1px solid var(--border, #dbe3f0);
      border-radius: 10px;
      background: var(--surface, #ffffff);
      box-shadow: 0 8px 24px rgb(15 23 42 / 14%);
      max-height: 240px;
      overflow: auto;
    }
    .results button {
      width: 100%;
      text-align: start;
      border: 0;
      background: none;
      padding: 8px 10px;
      border-radius: 8px;
      font: inherit;
      cursor: pointer;
    }
    .results button:hover,
    .results button:focus-visible {
      background: var(--surface-subtle, #f1f5f9);
      outline: 2px solid var(--blue, #2563eb);
      outline-offset: -2px;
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
  `,
  template: `
    <div class="search">
      <input
        class="input"
        type="text"
        role="combobox"
        autocomplete="off"
        maxlength="300"
        placeholder="ej. Av. del Parque 480"
        [attr.id]="inputId()"
        [attr.name]="inputId()"
        aria-autocomplete="list"
        [attr.aria-expanded]="open()"
        aria-controls="sede-address-results"
        [value]="address()"
        (input)="onType($event)"
        (keydown.escape)="close()"
      />
      @if (open()) {
        <ul id="sede-address-results" class="results" role="listbox" aria-label="Resultados de direcciones">
          @for (suggestion of suggestions(); track suggestion.label + suggestion.latitude) {
            <li role="option" [attr.aria-selected]="false">
              <button type="button" (click)="choose(suggestion)">{{ suggestion.label }}</button>
            </li>
          } @empty {
            <li class="hint" role="status">
              @if (searchFailed()) {
                No pudimos buscar direcciones. Escribe la dirección y ubícala en el mapa.
              } @else {
                No encontramos esa dirección. Prueba con otra calle o ubícala en el mapa.
              }
            </li>
          }
        </ul>
      }
    </div>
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
  readonly address = input<string>('');
  readonly latitude = input<number | null>(null);
  readonly longitude = input<number | null>(null);

  readonly addressChange = output<string>();
  readonly positionChange = output<SedePosition | null>();

  protected readonly suggestions = signal<AddressSuggestion[]>([]);
  protected readonly open = signal(false);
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
    if (value.trim().length < 3) {
      this.close();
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
    this.close();
  }

  protected clear(): void {
    this.positionChange.emit(null);
  }

  protected close(): void {
    this.open.set(false);
    this.suggestions.set([]);
    this.searchFailed.set(false);
  }

  private async runSearch(query: string): Promise<void> {
    this.controller = new AbortController();
    try {
      const results = await this.search.search(query, this.controller.signal);
      this.suggestions.set(results);
      this.searchFailed.set(false);
    } catch (error) {
      if ((error as Error).name === 'AbortError') return;
      this.suggestions.set([]);
      this.searchFailed.set(true);
    }
    this.open.set(true);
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
      this.marker = L.marker(point, { draggable: true }).addTo(this.map);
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
