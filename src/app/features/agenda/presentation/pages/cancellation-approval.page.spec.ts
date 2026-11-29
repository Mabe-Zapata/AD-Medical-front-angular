import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AppError } from '../../../../core/domain/app-error';
import {
  ApproveCancellationCommand,
  CancellationApprovalResult,
  CancellationCandidate,
} from '../../domain/entities/appointment';
import { ApproveCancellation } from '../../domain/usecases/approve-cancellation';
import { ListCancellationCandidates } from '../../domain/usecases/list-cancellation-candidates';
import { ListCancellationCandidatesFilter } from '../../domain/ports/agenda.ports';
import { CancellationApprovalPage } from './cancellation-approval.page';

class FakeApproveCancellation {
  calls: ApproveCancellationCommand[] = [];
  errorToThrow: unknown = null;

  async execute(command: ApproveCancellationCommand): Promise<CancellationApprovalResult> {
    this.calls.push(command);
    if (this.errorToThrow) {
      throw this.errorToThrow;
    }
    return {
      appointmentId: command.appointmentId,
      approved: true,
    };
  }
}

/** Mirrors the server: the registration filter is exact, and the page is capped by limit. */
class FakeListCancellationCandidates {
  items: CancellationCandidate[] = [];
  calls: ListCancellationCandidatesFilter[] = [];
  shouldFail = false;

  async execute(filter?: ListCancellationCandidatesFilter): Promise<readonly CancellationCandidate[]> {
    this.calls.push(filter ?? {});
    if (this.shouldFail) {
      throw new AppError('network', 'Network down', undefined, 0);
    }
    const registration = filter?.doctorRegistration;
    const matching = registration
      ? this.items.filter((item) => item.doctor.professionalRegistration === registration)
      : this.items;
    return matching.slice(0, filter?.limit ?? 50);
  }
}

describe('CancellationApprovalPage', () => {
  let fakeApproveCancellation: FakeApproveCancellation;
  let fakeList: FakeListCancellationCandidates;
  let fixture: ComponentFixture<CancellationApprovalPage>;
  let el: HTMLElement;

  const validUuid = '550e8400-e29b-41d4-a716-446655440000';
  const otherUuid = '660e8400-e29b-41d4-a716-446655440000';
  const sampleAppointment: CancellationCandidate = {
    id: validUuid,
    status: 'CONFIRMADA',
    startUtc: '2026-11-12T15:00:00Z',
    endUtc: '2026-11-12T15:30:00Z',
    doctor: {
      id: 'd-1',
      name: 'Carlos Gómez',
      professionalRegistration: 'TEST-MED-0001',
    },
    hasApproval: false,
  };
  const otherAppointment: CancellationCandidate = {
    id: otherUuid,
    status: 'CONFIRMADA',
    startUtc: '2026-11-12T16:00:00Z',
    endUtc: '2026-11-12T16:30:00Z',
    doctor: {
      id: 'd-2',
      name: 'Ana Mendoza',
      professionalRegistration: 'TEST-MED-0002',
    },
    hasApproval: false,
  };

  /** Zoneless: let awaited use case calls finish, then render their results. */
  async function settle(): Promise<void> {
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  beforeEach(async () => {
    // The fixtures are on 12 Nov 2026: the page hides what is before today, so today is pinned here.
    vi.setSystemTime(new Date('2026-11-10T12:00:00Z'));
    fakeApproveCancellation = new FakeApproveCancellation();
    fakeList = new FakeListCancellationCandidates();
    fakeList.items = [sampleAppointment, otherAppointment];

    await TestBed.configureTestingModule({
      imports: [CancellationApprovalPage],
      providers: [
        provideRouter([]),
        { provide: ApproveCancellation, useValue: fakeApproveCancellation },
        { provide: ListCancellationCandidates, useValue: fakeList },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(CancellationApprovalPage);
    el = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    await settle();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows the appointment selector and no search by doctor registration', () => {
    const select = el.querySelector<HTMLSelectElement>('#appointment-select');
    expect(el.querySelector('#doctor-search')).toBeNull();
    expect(el.querySelector('#appointment-id')).toBeNull();
    expect(el.textContent).not.toContain('UUID');
    expect(select).not.toBeNull();
    expect(el.querySelector('#approval-reason')).not.toBeNull();
    expect(el.querySelector('.callout')?.textContent).toContain('Flujo administrativo');
    expect(el.querySelector('button[type="submit"]')?.textContent).toContain(
      'Registrar aprobación',
    );
    expect(select?.value).toBe(validUuid);
  });

  it('loads confirmed appointments with the server maximum and no registration filter', () => {
    expect(fakeList.calls[0]).toEqual({ status: 'CONFIRMADA', doctorRegistration: null, limit: 200 });
  });

  it('summary box shows the doctor registration and never the patient or a phone', () => {
    const summary = el.querySelector('.appointment-summary-box');
    expect(summary).not.toBeNull();
    expect(summary?.textContent).toContain('Carlos Gómez');
    expect(summary?.textContent).toContain('TEST-MED-0001');
    expect(summary?.textContent).not.toContain('Paciente');
    expect(summary?.textContent).not.toContain('Tel');
  });

  it('option labels name the doctor and never the patient', () => {
    const options = [...el.querySelectorAll<HTMLOptionElement>('#appointment-select option')];
    const labels = options.map((o) => o.textContent ?? '').join(' ');
    expect(labels).toContain('TEST-MED-0001');
    expect(labels).toContain('Carlos Gómez');
    expect(labels).not.toContain('Paciente');
  });

  it('hides the appointments of days before today in branch time and keeps today onwards', () => {
    const yesterday = { ...sampleAppointment, id: '00000000-0000-4000-8000-00000000aaaa', startUtc: '2026-11-09T15:00:00Z', endUtc: '2026-11-09T15:30:00Z' };
    const today = { ...sampleAppointment, id: '00000000-0000-4000-8000-00000000bbbb', startUtc: '2026-11-10T15:00:00Z', endUtc: '2026-11-10T15:30:00Z' };
    fakeList.items = [yesterday, today];
    (fixture.componentInstance as unknown as { loadAppointments(initial?: boolean): Promise<void> }).loadAppointments();
    return settle().then(() => {
      const values = [...el.querySelectorAll<HTMLOptionElement>('#appointment-select option')].map((o) => o.value);
      expect(values).toContain(today.id);
      expect(values).not.toContain(yesterday.id);
    });
  });

  it('leaves out the appointments that already have an approval', async () => {
    const approved = { ...sampleAppointment, id: '00000000-0000-4000-8000-00000000cccc', hasApproval: true };
    fakeList.items = [approved, otherAppointment];
    (fixture.componentInstance as unknown as { loadAppointments(initial?: boolean): Promise<void> }).loadAppointments();
    await settle();

    const values = [...el.querySelectorAll<HTMLOptionElement>('#appointment-select option')].map((o) => o.value);
    expect(values).not.toContain(approved.id);
    expect(values).toContain(otherUuid);
  });

  it('warns that the list is truncated when a full page comes back', async () => {
    fakeList.items = Array.from({ length: 200 }, (_, index) => ({
      ...sampleAppointment,
      id: `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`,
    }));
    const reload = [...el.querySelectorAll<HTMLButtonElement>('button')].find(
      (b) => b.textContent?.trim() === 'Actualizar',
    )!;
    reload.click();
    await settle();

    expect(el.textContent).toContain('Se muestran las primeras 200 citas');
  });

  it('offers a retry when the list fails to load, and recovers', async () => {
    fakeList.shouldFail = true;
    [...el.querySelectorAll<HTMLButtonElement>('button')]
      .find((b) => b.textContent?.trim() === 'Actualizar')!
      .click();
    await settle();

    const retry = [...el.querySelectorAll<HTMLButtonElement>('button')].find(
      (b) => b.textContent?.trim() === 'Reintentar',
    );
    expect(retry).toBeDefined();

    fakeList.shouldFail = false;
    retry!.click();
    await settle();

    expect(el.querySelector('#appointment-select')).not.toBeNull();
    expect(el.textContent).not.toContain('Reintentar');
  });

  it('submits selected appointment with reason and shows success banner', async () => {
    const reasonInput = el.querySelector<HTMLTextAreaElement>('#approval-reason')!;
    reasonInput.value = 'Autorizado por sobrecupo justificado';
    reasonInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    const form = el.querySelector('form')!;
    form.dispatchEvent(new Event('submit'));
    await settle();

    expect(fakeApproveCancellation.calls).toEqual([
      {
        appointmentId: validUuid,
        reason: 'Autorizado por sobrecupo justificado',
      },
    ]);

    expect(el.querySelector('.banner--success')?.textContent).toContain(
      `Aprobación registrada con éxito para la cita ${validUuid}`,
    );
  });

  it('shows friendly Spanish error on 409 conflict', async () => {
    fakeApproveCancellation.errorToThrow = new AppError('conflict', 'Already approved', undefined, 409);

    const reasonInput = el.querySelector<HTMLTextAreaElement>('#approval-reason')!;
    reasonInput.value = 'Intento de segunda aprobación';
    reasonInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    const form = el.querySelector('form')!;
    form.dispatchEvent(new Event('submit'));
    await settle();

    expect(el.querySelector('.banner--danger')?.textContent).toContain(
      'Esta cita ya cuenta con una aprobación registrada o ya no puede ser cancelada.',
    );
  });

  it('shows friendly Spanish error on 404 not found', async () => {
    fakeApproveCancellation.errorToThrow = new AppError('not_found', 'Appointment not found', undefined, 404);

    const reasonInput = el.querySelector<HTMLTextAreaElement>('#approval-reason')!;
    reasonInput.value = 'Aprobación para cita inexistente';
    reasonInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    const form = el.querySelector('form')!;
    form.dispatchEvent(new Event('submit'));
    await settle();

    expect(el.querySelector('.banner--danger')?.textContent).toContain(
      'No encontramos ninguna cita con el identificador ingresado.',
    );
  });

  it('clears the reason and messages when reset is clicked', async () => {
    const reasonInput = el.querySelector<HTMLTextAreaElement>('#approval-reason')!;
    reasonInput.value = 'Texto de prueba';
    reasonInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    const resetBtn = el.querySelector<HTMLButtonElement>('.actions button[type="button"]')!;
    resetBtn.click();
    await settle();

    expect(el.querySelector<HTMLTextAreaElement>('#approval-reason')!.value).toBe('');
  });
});
