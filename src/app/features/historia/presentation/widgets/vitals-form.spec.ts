import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';

import { VitalsFormComponent } from './vitals-form';

const APPOINTMENT = { id: 'cita-1', startsAt: '2026-11-20T14:00:00Z', status: 'COMPLETADA' };

function setup() {
  TestBed.configureTestingModule({
    imports: [VitalsFormComponent],
    providers: [provideZonelessChangeDetection()],
  });
  const fixture = TestBed.createComponent(VitalsFormComponent);
  fixture.componentRef.setInput('appointments', [APPOINTMENT]);
  fixture.detectChanges();
  return fixture;
}

describe('VitalsFormComponent', () => {
  it('offers the patient appointments in a list and records the vitals at the chosen one', () => {
    const fixture = setup();
    const el: HTMLElement = fixture.nativeElement;
    const select = el.querySelector<HTMLSelectElement>('select[name="appointment"]')!;
    expect([...select.options].map((o) => o.value)).toEqual(['', 'cita-1']);

    const emitted: unknown[] = [];
    fixture.componentInstance.submitRecord.subscribe((value) => emitted.push(value));

    select.value = 'cita-1';
    select.dispatchEvent(new Event('change'));
    const weight = el.querySelector<HTMLInputElement>('input[name="weight"]')!;
    weight.value = '70';
    weight.dispatchEvent(new Event('input'));
    el.querySelector('form')!.dispatchEvent(new Event('submit'));

    expect(emitted).toHaveLength(1);
    expect((emitted[0] as { appointmentId: string }).appointmentId).toBe('cita-1');
  });

  it('keeps an exponent out of the weight field', () => {
    const fixture = setup();
    const weight = fixture.nativeElement.querySelector('input[name="weight"]') as HTMLInputElement;
    weight.value = '7e1';
    weight.dispatchEvent(new Event('input'));
    expect(weight.value).toBe('71');
  });
});
