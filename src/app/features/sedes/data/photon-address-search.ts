import { Injectable } from '@angular/core';

import { AddressSearch, AddressSuggestion } from '../domain/ports/address-search';

/** Public Photon geocoder (OpenStreetMap data). Used only to search addresses for a sede. */
const PHOTON_URL = 'https://photon.komoot.io/api/';
/** Quito bounding box as minLon,minLat,maxLon,maxLat. The clinic is there, so it is searched first. */
const QUITO_BBOX = '-78.62,-0.40,-78.40,-0.10';
/** Centre of Quito, used to rank the wider search when Quito has no match. */
const BIAS = { lat: -0.2201, lon: -78.5123 };
const MIN_QUERY = 3;
const LIMIT = 5;

/**
 * Address search through Photon. It uses `fetch` on purpose: the HTTP client carries the session
 * token to the API, and that token must never reach a third-party geocoder.
 */
@Injectable()
export class PhotonAddressSearch extends AddressSearch {
  async search(query: string, signal?: AbortSignal): Promise<AddressSuggestion[]> {
    const text = query.trim();
    if (text.length < MIN_QUERY) return [];
    const inQuito = await this.request(text, signal, QUITO_BBOX);
    if (inQuito.length > 0) return inQuito;
    // Not restricted to Quito: a street from elsewhere is still a valid address for a sede.
    return this.request(text, signal);
  }

  private async request(text: string, signal?: AbortSignal, bbox?: string): Promise<AddressSuggestion[]> {
    const params = new URLSearchParams({
      q: text,
      limit: String(LIMIT),
      lat: String(BIAS.lat),
      lon: String(BIAS.lon),
    });
    if (bbox) params.set('bbox', bbox);
    const response = await fetch(`${PHOTON_URL}?${params.toString()}`, {
      signal,
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) throw new Error('address search unavailable');
    return parsePhoton(await response.json());
  }
}

interface PhotonFeature {
  geometry?: { coordinates?: unknown };
  properties?: Record<string, unknown>;
}

/** Turns a Photon response into suggestions, skipping any feature without a usable position. */
export function parsePhoton(body: unknown): AddressSuggestion[] {
  const features = (body as { features?: unknown } | null)?.features;
  if (!Array.isArray(features)) return [];
  const suggestions: AddressSuggestion[] = [];
  for (const feature of features as PhotonFeature[]) {
    const position = feature.geometry?.coordinates;
    if (!Array.isArray(position) || position.length < 2) continue;
    const [longitude, latitude] = position as [unknown, unknown];
    if (typeof longitude !== 'number' || typeof latitude !== 'number') continue;
    if (!Number.isFinite(longitude) || !Number.isFinite(latitude)) continue;
    const label = addressLabel(feature.properties ?? {});
    if (label.length === 0) continue;
    suggestions.push({ label, latitude, longitude });
  }
  return suggestions;
}

/** "Street number, neighbourhood, city, country": only the parts Photon returned, without repeats. */
function addressLabel(properties: Record<string, unknown>): string {
  const text = (key: string): string | null => {
    const value = properties[key];
    return typeof value === 'string' && value.trim().length > 0 ? value.trim() : null;
  };
  const street = text('street');
  const number = text('housenumber');
  const name = text('name');
  const parts = [
    street ? (number ? `${street} ${number}` : street) : name,
    street && name ? name : null,
    text('district'),
    text('city'),
    text('country'),
  ];
  const seen = new Set<string>();
  return parts
    .filter((part): part is string => part !== null)
    .filter((part) => {
      const key = part.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .join(', ');
}
