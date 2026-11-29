import { afterEach, describe, expect, it, vi } from 'vitest';

import { PhotonAddressSearch, parsePhoton } from './photon-address-search';

const feature = (properties: Record<string, unknown>, coordinates: unknown = [-78.5123, -0.2201]) => ({
  geometry: { type: 'Point', coordinates },
  properties,
});

describe('parsePhoton', () => {
  it('reads GeoJSON coordinates as longitude, latitude and labels the street, city and country', () => {
    const suggestions = parsePhoton({
      features: [
        feature({ name: 'Parque', street: 'Av. del Parque', housenumber: '480', city: 'Quito', country: 'Ecuador' }),
      ],
    });

    expect(suggestions).toEqual([
      { label: 'Av. del Parque 480, Parque, Quito, Ecuador', latitude: -0.2201, longitude: -78.5123 },
    ]);
  });

  it('skips a feature without a usable position or without any label', () => {
    const suggestions = parsePhoton({
      features: [
        feature({ street: 'Sin posición' }, null),
        feature({ street: 'Texto' }, ['x', 'y']),
        feature({}),
        feature({ city: 'Quito' }),
      ],
    });

    expect(suggestions.map((s) => s.label)).toEqual(['Quito']);
  });

  it('answers an empty list for a body without features', () => {
    expect(parsePhoton({})).toEqual([]);
    expect(parsePhoton(null)).toEqual([]);
  });
});

describe('PhotonAddressSearch', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('does not call the geocoder for a query shorter than three characters', async () => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);

    expect(await new PhotonAddressSearch().search(' ab ')).toEqual([]);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('asks Photon without a language it does not support, with no session token, and turns the answer into suggestions', async () => {
    const fetch = vi.fn(async () =>
      new Response(JSON.stringify({ features: [feature({ street: 'Av. 10 de Agosto', city: 'Quito' })] }), {
        status: 200,
      }),
    );
    vi.stubGlobal('fetch', fetch);

    const suggestions = await new PhotonAddressSearch().search('10 de agosto');

    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toContain('https://photon.komoot.io/api/?');
    expect(url).toContain('q=10+de+agosto');
    // Photon rejects lang=es with 400 (supported: default, de, en, fr), so the parameter must not be sent.
    expect(url).not.toContain('lang=');
    expect(init.headers).not.toHaveProperty('Authorization');
    expect(suggestions[0]?.label).toBe('Av. 10 de Agosto, Quito');
  });

  it('looks inside Quito first, so the streets of the clinic city come before other countries', async () => {
    const fetch = vi.fn(async () =>
      new Response(JSON.stringify({ features: [feature({ street: 'Avenida Amazonas', city: 'Quito' })] }), {
        status: 200,
      }),
    );
    vi.stubGlobal('fetch', fetch);

    await new PhotonAddressSearch().search('Amazonas');

    expect(fetch).toHaveBeenCalledTimes(1);
    const [url] = fetch.mock.calls[0] as unknown as [string];
    expect(url).toContain('bbox=-78.62%2C-0.40%2C-78.40%2C-0.10');
  });

  it('falls back to the whole map when Quito has no match, and keeps the answer from that search', async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ features: [] }), { status: 200 }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ features: [feature({ street: 'Av. Guachi', city: 'Colima' })] }), {
          status: 200,
        }),
      );
    vi.stubGlobal('fetch', fetch);

    const suggestions = await new PhotonAddressSearch().search('Av. Guachi');

    expect(fetch).toHaveBeenCalledTimes(2);
    const [second] = fetch.mock.calls[1] as unknown as [string];
    expect(second).not.toContain('bbox=');
    expect(suggestions[0]?.label).toBe('Av. Guachi, Colima');
  });

  it('reports a failed answer so the form can say the search is unavailable', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 503 })));

    await expect(new PhotonAddressSearch().search('Quito centro')).rejects.toThrow(
      'address search unavailable',
    );
  });
});
