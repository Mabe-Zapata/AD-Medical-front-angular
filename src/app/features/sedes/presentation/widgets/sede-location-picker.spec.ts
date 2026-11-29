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

  it('lists the addresses the search finds, and places the sede when one is clicked', async () => {
    vi.useFakeTimers();
    const search = TestBed.inject(AddressSearch) as unknown as { search: () => Promise<unknown> };
    search.search = vi.fn(async () => [{ label: 'Av. Amazonas, Quito', latitude: -0.18, longitude: -78.48 }]);
    const picker = fixture.componentInstance as unknown as {
      onType: (event: Event) => void;
    };

    picker.onType({ target: { value: 'Amazonas' } } as unknown as Event);
    await vi.advanceTimersByTimeAsync(400);
    fixture.detectChanges();

    const options = Array.from(fixture.nativeElement.querySelectorAll('[role="option"]')) as HTMLButtonElement[];
    expect(options.map((option) => option.textContent?.trim())).toEqual(['Av. Amazonas, Quito']);

    options[0]?.click();

    expect(addresses).toEqual(['Amazonas', 'Av. Amazonas, Quito']);
    expect(positions).toEqual([{ latitude: -0.18, longitude: -78.48 }]);
    vi.useRealTimers();
  });

  it('removes the position without changing the address text', () => {
    const picker = fixture.componentInstance as unknown as { clear: () => void };

    picker.clear();

    expect(positions).toEqual([null]);
    expect(addresses).toEqual([]);
  });
});
