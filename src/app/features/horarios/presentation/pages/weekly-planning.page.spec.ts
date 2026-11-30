import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { AppError } from '../../../../core/domain/app-error';
import { BackendStatusService } from '../../../../core/http/backend-status.service';
import {
  GenerateLaboratoryWeek,
  GenerateWeek,
  GetDoctorWorkHours,
  ListConsultorios,
  ListContingencySchedules,
  ListDoctors,
  ListLaboratorists,
  ProposeLaboratoryWeek,
  ProposeWeek,
} from '../../domain/usecases/work-hours-usecases';
import { WeeklyPlanningPage } from './weekly-planning.page';

const slot = (startUtc: string) => ({ startUtc, endUtc: startUtc, window: 'MANANA' as const });
const MONDAY = '2026-11-30T13:00:00Z';
const SATURDAY = '2026-12-05T13:00:00Z';
const none = { execute: async () => [] };
const NOTICE = 'datos de respaldo, pueden no estar al día';

/** Lets the page's pending promises and the effects it scheduled run. */
async function settle(fixture?: { detectChanges(): void }): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 0));
  TestBed.flushEffects();
  fixture?.detectChanges();
  await new Promise((resolve) => setTimeout(resolve, 0));
  fixture?.detectChanges();
}

describe('WeeklyPlanningPage', () => {
  it('filters the proposal by day and clears only the day on screen', async () => {
    const proposal = { confirmed: false, slots: [slot(MONDAY), slot(SATURDAY)] };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: BackendStatusService, useValue: { checks: signal({}).asReadonly() } },
        { provide: ListDoctors, useValue: none },
        { provide: ListConsultorios, useValue: none },
        { provide: ListLaboratorists, useValue: none },
        { provide: ListContingencySchedules, useValue: none },
        { provide: GetDoctorWorkHours, useValue: none },
        { provide: ProposeWeek, useValue: none },
        { provide: GenerateWeek, useValue: none },
        { provide: GenerateLaboratoryWeek, useValue: none },
        { provide: ProposeLaboratoryWeek, useValue: { execute: async () => proposal } },
      ],
    });
    const fixture = TestBed.createComponent(WeeklyPlanningPage);
    const page = fixture.componentInstance as any;
    page.chooseMode('laboratorista');
    await page.preview();

    page.chooseDay(page.proposalDays()[1]);
    page.selectAll(false);

    expect(page.filteredSlots().map((s: { startUtc: string }) => s.startUtc)).toEqual([SATURDAY]);
    expect([...page.selected()]).toEqual([MONDAY]);
  });
});

describe('WeeklyPlanningPage in contingency mode', () => {
  const checks = signal<Record<string, string>>({ sql: 'up' });
  const doctors = { execute: vi.fn(async () => [{ id: 'doc-1', name: 'Ana Pérez' }]) };
  const offices = { execute: vi.fn(async () => []) };
  const laboratorists = { execute: vi.fn(async () => []) };
  const contingency = {
    execute: vi.fn(async () => [
      {
        doctorId: 'doc-1',
        name: 'Ana Pérez',
        effectiveFrom: '2026-11-30',
        blocks: [{ dayOfWeek: 0, start: '08:00', end: '10:00' }],
      },
    ]),
  };
  const doctorHours = { execute: vi.fn(async () => ({})) };
  const writes = {
    proposeWeek: { execute: vi.fn(async () => ({ confirmed: false, slots: [] })) },
    generateWeek: { execute: vi.fn(async () => ({ created: 0, existing: 0 })) },
    proposeLaboratoryWeek: { execute: vi.fn(async () => ({ confirmed: false, slots: [] })) },
    generateLaboratoryWeek: { execute: vi.fn(async () => ({ created: 0, existing: 0 })) },
  };

  beforeEach(() => {
    checks.set({ sql: 'up' });
    for (const spy of [doctors, offices, laboratorists, contingency, doctorHours, ...Object.values(writes)]) {
      spy.execute.mockClear();
    }
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: BackendStatusService, useValue: { checks: checks.asReadonly() } },
        { provide: ListDoctors, useValue: doctors },
        { provide: ListConsultorios, useValue: offices },
        { provide: ListLaboratorists, useValue: laboratorists },
        { provide: ListContingencySchedules, useValue: contingency },
        { provide: GetDoctorWorkHours, useValue: doctorHours },
        { provide: ProposeWeek, useValue: writes.proposeWeek },
        { provide: GenerateWeek, useValue: writes.generateWeek },
        { provide: ProposeLaboratoryWeek, useValue: writes.proposeLaboratoryWeek },
        { provide: GenerateLaboratoryWeek, useValue: writes.generateLaboratoryWeek },
      ],
    });
  });

  it('reads the planning lists from the primary and shows no notice while SQL is up', async () => {
    const fixture = TestBed.createComponent(WeeklyPlanningPage);
    fixture.detectChanges();
    await settle(fixture);

    expect(doctors.execute).toHaveBeenCalledTimes(1);
    expect(contingency.execute).not.toHaveBeenCalled();
    expect(fixture.nativeElement.textContent).toContain('Elige médico y semana');
    expect(fixture.nativeElement.textContent).not.toContain(NOTICE);
  });

  it('shows the doctors work blocks read-only from the contingency endpoint while SQL is down', async () => {
    checks.set({ sql: 'down' });
    const fixture = TestBed.createComponent(WeeklyPlanningPage);
    fixture.detectChanges();
    await settle(fixture);

    const text: string = fixture.nativeElement.textContent;
    expect(contingency.execute).toHaveBeenCalledTimes(1);
    expect(doctors.execute).not.toHaveBeenCalled();
    expect(text).toContain('Ana Pérez');
    expect(text).toContain('Lunes');
    expect(text).toContain('08:00 a 10:00');
    expect(text).toContain(NOTICE);
  });

  it('renders no write action and runs no write use case in contingency mode', async () => {
    checks.set({ sql: 'down' });
    const fixture = TestBed.createComponent(WeeklyPlanningPage);
    fixture.detectChanges();
    await settle(fixture);

    const element: HTMLElement = fixture.nativeElement;
    expect(element.querySelectorAll('button, input, select, textarea, app-option-combobox')).toHaveLength(0);
    for (const spy of Object.values(writes)) expect(spy.execute).not.toHaveBeenCalled();
    expect(doctorHours.execute).not.toHaveBeenCalled();
  });

  it('switches to the read-only view when a primary read answers read_only', async () => {
    doctors.execute.mockRejectedValueOnce(new AppError('read_only', 'read only', undefined, 503, 'READ_ONLY_MODE'));
    const fixture = TestBed.createComponent(WeeklyPlanningPage);
    fixture.detectChanges();
    await settle(fixture);

    expect(contingency.execute).toHaveBeenCalledTimes(1);
    expect(fixture.nativeElement.textContent).toContain(NOTICE);
    expect(fixture.nativeElement.querySelectorAll('button, input').length).toBe(0);
  });

  it('switches back to the planning view when SQL recovers', async () => {
    checks.set({ sql: 'down' });
    const fixture = TestBed.createComponent(WeeklyPlanningPage);
    fixture.detectChanges();
    await settle(fixture);
    expect(fixture.nativeElement.textContent).toContain(NOTICE);

    checks.set({ sql: 'up' });
    await settle(fixture);

    expect(doctors.execute).toHaveBeenCalledTimes(1);
    expect(fixture.nativeElement.textContent).toContain('Elige médico y semana');
    expect(fixture.nativeElement.textContent).not.toContain(NOTICE);
  });
});
