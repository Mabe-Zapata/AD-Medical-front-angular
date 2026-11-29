import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import {
  GenerateLaboratoryWeek,
  GenerateWeek,
  GetDoctorWorkHours,
  ListConsultorios,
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

describe('WeeklyPlanningPage', () => {
  it('filters the proposal by day and clears only the day on screen', async () => {
    const proposal = { confirmed: false, slots: [slot(MONDAY), slot(SATURDAY)] };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: ListDoctors, useValue: none },
        { provide: ListConsultorios, useValue: none },
        { provide: ListLaboratorists, useValue: none },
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
