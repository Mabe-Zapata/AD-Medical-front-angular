import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { DoctorHours, WorkBlock } from '../../domain/entities/work-hours';
import {
  GetMyWorkHours,
  SaveCurrentWeekHours,
  SaveMyWorkHours,
} from '../../domain/usecases/work-hours-usecases';
import { MyWorkHoursPage } from './my-work-hours.page';

const BLOCK: WorkBlock = { dayOfWeek: 0, start: '08:00', end: '10:00' };

/** Plain stub (not vi.fn), as the other page specs do. */
class FakeGetMyWorkHours {
  constructor(private readonly hours: DoctorHours) {}
  async execute(): Promise<DoctorHours> {
    return this.hours;
  }
}

const CUTOFF = '2026-11-25T17:30:00.000Z';

function hoursWith(
  next: readonly WorkBlock[],
  nextConfirmed: boolean,
  current: readonly WorkBlock[] = [],
): DoctorHours {
  return { effectiveFrom: '2026-11-30', current, next, nextConfirmed, currentWeekCutoff: CUTOFF };
}

function setup(hours: DoctorHours) {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: GetMyWorkHours, useValue: new FakeGetMyWorkHours(hours) },
      { provide: SaveMyWorkHours, useValue: { execute: async () => hours } },
      { provide: SaveCurrentWeekHours, useValue: { execute: async () => hours } },
    ],
  });
  const fixture = TestBed.createComponent(MyWorkHoursPage);
  fixture.detectChanges();
  return { fixture, el: fixture.nativeElement as HTMLElement };
}

async function settle(fixture: { whenStable(): Promise<unknown>; detectChanges(): void }) {
  await fixture.whenStable();
  fixture.detectChanges();
}

describe('MyWorkHoursPage', () => {
  it('offers the schedule to set when the doctor has none yet', async () => {
    const { fixture, el } = setup(hoursWith([], false));
    await settle(fixture);

    expect(el.querySelector('h2')!.textContent).toContain('Horario que vas a tener');
    expect(el.textContent).toContain('+ Agregar bloque');
  });

  it('shows a saved schedule as pending confirmation, still editable', async () => {
    const { fixture, el } = setup(hoursWith([BLOCK], false));
    await settle(fixture);

    expect(el.querySelector('h2')!.textContent).toContain('Horario por confirmar');
    expect(el.querySelector('select#start-0')).not.toBeNull();
    expect(el.textContent).toContain('+ Agregar bloque');
  });

  it('shows a confirmed schedule read-only, with Modificar bloque to change it', async () => {
    const { fixture, el } = setup(hoursWith([BLOCK], true));
    await settle(fixture);

    expect(el.querySelector('h2')!.textContent).toContain('Horario confirmado');
    expect(el.querySelector('select#start-0')).toBeNull();
    expect(el.textContent).toContain('08:00 a 10:00');
    expect(el.textContent).not.toContain('+ Agregar bloque');

    const modify = [...el.querySelectorAll<HTMLButtonElement>('button')].find((b) =>
      b.textContent?.includes('Modificar bloque'),
    )!;
    modify.click();
    fixture.detectChanges();

    expect(el.querySelector('select#start-0')).not.toBeNull();
    expect(el.textContent).toContain('Guardar horario');
  });

  it('opens the week in progress for editing, with the cutoff in branch time', async () => {
    const { fixture, el } = setup(hoursWith([], false, [BLOCK]));
    await settle(fixture);

    const modify = [...el.querySelectorAll<HTMLButtonElement>('button')].find((b) =>
      b.textContent?.includes('Modificar esta semana'),
    )!;
    modify.click();
    fixture.detectChanges();

    expect(el.querySelector('h2')!.textContent).toContain('Esta semana');
    expect(el.querySelector('select#start-0')).not.toBeNull();
    expect(el.textContent).toContain('después de las 12:30');
  });
});
