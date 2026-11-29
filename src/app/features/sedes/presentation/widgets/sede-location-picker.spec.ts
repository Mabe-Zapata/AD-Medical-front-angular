import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AddressSearch } from '../../domain/ports/address-search';
import { SedeLocationPicker } from './sede-location-picker';

/** The picker's public behaviour, driven through its handlers: what it reports, not how it draws. */
describe('SedeLocationPicker', () => {
  let fixture: ReturnType<typeof TestBed.createComponent<SedeLocationPicker>>;
  let addresses: string[];
  let positions: unknown[];

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [SedeLocationPicker],
      providers: [
        provideZonelessChangeDetection(),
        { provide: AddressSearch, useValue: { search: vi.fn(async () => []) } },
      ],
    });
    fixture = TestBed.createComponent(SedeLocationPicker);
    fixture.componentRef.setInput('inputId', 'sede-address');
    addresses = [];
    positions = [];
    fixture.componentInstance.addressChange.subscribe((value) => addresses.push(value));
    fixture.componentInstance.positionChange.subscribe((value) => positions.push(value));
  });

  afterEach(() => TestBed.resetTestingModule());

  it('reports the picked address and its position, rounded to the six decimals the backend stores', () => {
    const picker = fixture.componentInstance as unknown as {
      choose: (suggestion: { label: string; latitude: number; longitude: number }) => void;
    };

    picker.choose({ label: 'Av. del Parque 480, Quito', latitude: -0.22012345678, longitude: -78.5123 });

    expect(addresses).toEqual(['Av. del Parque 480, Quito']);
    expect(positions).toEqual([{ latitude: -0.220123, longitude: -78.5123 }]);
  });

  it('removes the position without changing the address text', () => {
    const picker = fixture.componentInstance as unknown as { clear: () => void };

    picker.clear();

    expect(positions).toEqual([null]);
    expect(addresses).toEqual([]);
  });
});
