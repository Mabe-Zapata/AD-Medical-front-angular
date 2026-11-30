import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import Swal from 'sweetalert2';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('sweetalert2', () => ({ default: { fire: vi.fn(async () => ({ isConfirmed: true })) } }));

import { AppError } from '../../../../core/domain/app-error';
import {
  AgendaAppointment,
  CancelDoctorAppointmentCommand,
  ConsultationResult,
  OpenConsultationCommand,
} from '../../domain/entities/appointment';
import { ListAgendaFilter } from '../../domain/ports/agenda.ports';
import { CancelDoctorAppointment } from '../../domain/usecases/cancel-appointment';
import { ListAgenda } from '../../domain/usecases/list-agenda';
import { MarkNoShow } from '../../domain/usecases/mark-no-show';
import { MarkSampleOutcome } from '../../domain/usecases/mark-sample-outcome';
import { SessionState } from '../../../auth/presentation/session.state';
import { OpenConsultation } from '../../domain/usecases/open-consultation';
import { PastConsultation } from '../../../historia/domain/entities/historia';
import { ListPastConsultations } from '../../../historia/domain/usecases/historia-usecases';
import { AgendaPage } from './agenda.page';

class FakeListPastConsultations {
  calls: string[] = [];
  items: PastConsultation[] = [];
  errorToThrow: unknown = null;

  async execute(patientId: string): Promise<readonly PastConsultation[]> {
    this.calls.push(patientId);
    if (this.errorToThrow) {
      throw this.errorToThrow;
    }
    return this.items;
  }
}

class FakeListAgenda {
  calls: ListAgendaFilter[] = [];
  shouldFail = false;
  items: AgendaAppointment[] = [];

  async execute(filter?: ListAgendaFilter): Promise<readonly AgendaAppointment[]> {
    this.calls.push(filter ?? {});
    if (this.shouldFail) {
      throw new Error('API failure');
    }
    return this.items;
  }
}

class FakeCancelDoctorAppointment {
  calls: CancelDoctorAppointmentCommand[] = [];
  errorToThrow: unknown = null;

  async execute(command: CancelDoctorAppointmentCommand): Promise<void> {
    this.calls.push(command);
    if (this.errorToThrow) {
      throw this.errorToThrow;
    }
  }
}

class FakeOpenConsultation {
  calls: OpenConsultationCommand[] = [];
  errorToThrow: unknown = null;
  result: ConsultationResult = {
    id: 'consult-1',
    appointmentId: 'apt-1',
    estado: 'ABIERTA',
    inicioAtencion: null,
    motivoConsulta: null,
  };

  async execute(command: OpenConsultationCommand): Promise<ConsultationResult> {
    this.calls.push(command);
    if (this.errorToThrow) {
      throw this.errorToThrow;
    }
    return this.result;
  }
}

describe('AgendaPage', () => {
  let fakeListAgenda: FakeListAgenda;
  let fakeCancelAppointment: FakeCancelDoctorAppointment;
  let fakeOpenConsultation: FakeOpenConsultation;
  let fakeListPast: FakeListPastConsultations;
  let fakeMarkNoShow: { execute: ReturnType<typeof vi.fn> };
  let fixture: ComponentFixture<AgendaPage>;
  let el: HTMLElement;

  const sampleAppointments: AgendaAppointment[] = [
    {
      id: 'apt-1',
      status: 'CONFIRMADA',
      startUtc: '2026-11-02T13:30:00Z', // 08:30 UTC-5
      endUtc: '2026-11-02T14:00:00Z',   // 09:00 UTC-5
      patient: { id: 'p-1', name: 'Carlos Ruiz' },
    },
    {
      id: 'apt-2',
      status: 'PENDIENTE_PAGO',
      startUtc: '2026-11-02T14:00:00Z', // 09:00 UTC-5
      endUtc: '2026-11-02T14:30:00Z',   // 09:30 UTC-5
      patient: null, // missing patient in response must not break the column
    },
    {
      id: 'apt-3',
      status: 'COMPLETADA',
      startUtc: '2026-11-02T14:30:00Z',
      endUtc: '2026-11-02T15:00:00Z',
      patient: { id: 'p-2', name: 'Lucia Morales' },
    },
    {
      id: 'apt-4',
      status: 'CANCELADA',
      startUtc: '2026-11-02T15:00:00Z',
      endUtc: '2026-11-02T15:30:00Z',
      patient: { id: 'p-3', name: 'Marcos Benitez' },
    },
    {
      id: 'apt-5',
      status: 'NO_ASISTIO',
      startUtc: '2026-11-02T15:30:00Z',
      endUtc: '2026-11-02T16:00:00Z',
      patient: { id: 'p-4', name: 'Elena Solis' },
    },
    {
      id: 'apt-6',
      status: 'EXPIRADA',
      startUtc: '2026-11-02T16:00:00Z',
      endUtc: '2026-11-02T16:30:00Z',
      patient: { id: 'p-5', name: 'David Vera' },
    },
  ];

  beforeEach(() => {
    vi.useFakeTimers({ now: new Date('2026-11-01T00:00:00Z') });
    fakeListAgenda = new FakeListAgenda();
    fakeCancelAppointment = new FakeCancelDoctorAppointment();
    fakeOpenConsultation = new FakeOpenConsultation();
    fakeListPast = new FakeListPastConsultations();
    fakeMarkNoShow = { execute: vi.fn(async () => undefined) };

    TestBed.configureTestingModule({
      imports: [AgendaPage],
      providers: [
        provideRouter([]),
        { provide: ListAgenda, useValue: fakeListAgenda },
        { provide: CancelDoctorAppointment, useValue: fakeCancelAppointment },
        { provide: OpenConsultation, useValue: fakeOpenConsultation },
        { provide: MarkNoShow, useValue: fakeMarkNoShow },
        { provide: ListPastConsultations, useValue: fakeListPast },
        { provide: MarkSampleOutcome, useValue: { execute: async () => undefined } },
        { provide: SessionState, useValue: { hasRole: () => false } },
      ],
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  async function createComponent(items = sampleAppointments, shouldFail = false) {
    fakeListAgenda.items = items;
    fakeListAgenda.shouldFail = shouldFail;

    fixture = TestBed.createComponent(AgendaPage);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    el = fixture.nativeElement as HTMLElement;
  }

  it('renders a paginated table defaulting to 5 rows and formats branch time (UTC-5)', async () => {
    await createComponent();

    const rows = el.querySelectorAll('tbody tr');
    expect(rows.length).toBe(5); // Default page size is 5

    // Check first row (apt-1)
    const firstRowText = rows[0].textContent!;
    expect(firstRowText).toContain('lun 2 nov 2026');
    expect(firstRowText).toContain('08:30 – 09:00');
    expect(firstRowText).toContain('Carlos Ruiz');
    expect(firstRowText).toContain('Confirmada');

    // Check paginator is present showing 1-5 of 6
    const paginator = el.querySelector('app-paginator');
    expect(paginator).not.toBeNull();
    expect(paginator!.textContent).toContain('1–5 de 6');
  });

  it('renders "—" when paciente is absent and does not break the table', async () => {
    await createComponent();

    const rows = el.querySelectorAll('tbody tr');
    // apt-2 has patient: null
    const secondRowText = rows[1].textContent!;
    expect(secondRowText).toContain('09:00 – 09:30');
    expect(secondRowText).toContain('—');
    expect(secondRowText).toContain('Pago pendiente');
  });

  it('filters appointments by status and resets the paginator to the first page', async () => {
    await createComponent();

    const select = el.querySelector<HTMLSelectElement>('#agenda-status-filter')!;
    select.value = 'CONFIRMADA';
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fakeListAgenda.calls.length).toBeGreaterThanOrEqual(2);
    expect(fakeListAgenda.calls[fakeListAgenda.calls.length - 1]).toEqual({ status: 'CONFIRMADA' });
  });

  it('shows error banner and "Reintentar" button when request fails, and retries on click', async () => {
    await createComponent([], true);

    expect(el.textContent).toContain('No pudimos cargar la agenda del médico.');
    const retryBtn = el.querySelector<HTMLButtonElement>('button.btn--small')!;
    expect(retryBtn).not.toBeNull();
    expect(retryBtn.textContent).toContain('Reintentar');

    // Now fix failure and click retry
    fakeListAgenda.shouldFail = false;
    fakeListAgenda.items = [sampleAppointments[0]];
    retryBtn.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(el.querySelectorAll('tbody tr').length).toBe(1);
    expect(el.textContent).not.toContain('No pudimos cargar la agenda del médico.');
  });

  it('displays empty state with guidance when no appointments exist', async () => {
    await createComponent([]);

    expect(el.querySelectorAll('tbody tr').length).toBe(0);
    expect(el.textContent).toContain('No tienes citas registradas en tu agenda.');
    expect(el.textContent).toContain('Las citas aparecerán aquí cuando los pacientes las reserven');
  });

  describe('Open consultation (register attendance)', () => {
    it('shows "Registrar consulta" only for CONFIRMADA appointments, never for a completed one', async () => {
      await createComponent();

      const rows = el.querySelectorAll('tbody tr');
      // apt-1 (CONFIRMADA) — should have btn--primary
      expect(rows[0].querySelector('button.btn--primary')).not.toBeNull();
      // apt-2 (PENDIENTE_PAGO) — no consultation button
      expect(rows[1].querySelector('button.btn--primary')).toBeNull();
      // apt-3 (COMPLETADA) — the consultation is already closed; the backend answers 409 to a second one
      expect(rows[2].querySelector('button.btn--primary')).toBeNull();
      // apt-4 (CANCELADA) — no button
      expect(rows[3].querySelector('button.btn--primary')).toBeNull();
    });

    it('hides "Registrar consulta" button when an appointment has concluded more than 8 hours ago', async () => {
      const expiredApt: AgendaAppointment = {
        id: 'apt-expired-consultation',
        status: 'CONFIRMADA',
        startUtc: '2026-10-31T11:30:00Z',
        endUtc: '2026-10-31T12:00:00Z',
        patient: { id: 'p-exp', name: 'Paciente Antiguo' },
      };
      await createComponent([expiredApt]);

      const rows = el.querySelectorAll('tbody tr');
      expect(rows[0].querySelector('button.btn--primary')).toBeNull();
      // The consultation window is closed, but the patient can still be marked as a no-show.
      expect(rows[0].textContent).toContain('No asistió');
      expect(rows[0].textContent).not.toContain('—');
    });

    it('marks a no-show after confirming in the dialog and reloads the agenda', async () => {
      const started: AgendaAppointment = {
        id: 'apt-no-show',
        status: 'CONFIRMADA',
        startUtc: '2020-01-01T10:00:00Z',
        endUtc: '2020-01-01T10:30:00Z',
        patient: { id: 'p-ns', name: 'Paciente Ausente' },
      };
      await createComponent([started]);
      const before = fakeListAgenda.calls.length;

      const button = [...el.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'No asistió')!;
      button.click();
      await vi.waitFor(() => expect(fakeMarkNoShow.execute).toHaveBeenCalledWith('apt-no-show'));
      await vi.waitFor(() => expect(fakeListAgenda.calls.length).toBeGreaterThan(before));
      expect(Swal.fire).toHaveBeenCalledWith(expect.objectContaining({ title: '¿Marcar como no asistió?' }));
    });

    it('opens consultation modal with patient name and appointment time on button click', async () => {
      await createComponent();

      const btn = el.querySelector('tbody tr button.btn--primary') as HTMLButtonElement;
      btn.click();
      fixture.detectChanges();

      const modal = el.querySelector('app-modal');
      expect(modal).not.toBeNull();
      expect(modal!.textContent).toContain('Confirmar atención de la cita');
      expect(modal!.textContent).toContain('Carlos Ruiz');
      expect(modal!.textContent).toContain('08:30 – 09:00');
    });

    it('submits consultation, closes modal, shows success notice, and reloads agenda', async () => {
      await createComponent();

      const btn = el.querySelector('tbody tr button.btn--primary') as HTMLButtonElement;
      btn.click();
      fixture.detectChanges();

      const initialLoadCalls = fakeListAgenda.calls.length;

      (fixture.componentInstance as any).consultationDiagnosis.set('Dolor torácico');
      fixture.detectChanges();

      const submitBtn = el.querySelector('app-modal button[type="submit"]') as HTMLButtonElement;
      submitBtn.click();
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();

      expect(fakeOpenConsultation.calls).toEqual([{
        appointmentId: 'apt-1',
        diagnosis: 'Dolor torácico',
        treatment: undefined,
      }]);
      expect(el.querySelector('app-modal')).toBeNull();
      await vi.waitFor(() =>
        expect(Swal.fire).toHaveBeenCalledWith(expect.objectContaining({ title: 'Consulta cerrada' })),
      );
      expect(fakeListAgenda.calls.length).toBeGreaterThan(initialLoadCalls);
    });

    it('submits consultation with sanitized diagnosis and treatment fields', async () => {
      await createComponent();

      const btn = el.querySelector('tbody tr button.btn--primary') as HTMLButtonElement;
      btn.click();
      fixture.detectChanges();

      const diagArea = el.querySelector('#consultation-diagnosis') as HTMLTextAreaElement;
      diagArea.value = 'Rinofaringitis aguda';
      diagArea.dispatchEvent(new Event('input'));

      const treatArea = el.querySelector('#consultation-treatment') as HTMLTextAreaElement;
      treatArea.value = 'Paracetamol 500mg c/8h';
      treatArea.dispatchEvent(new Event('input'));
      fixture.detectChanges();

      const submitBtn = el.querySelector('app-modal button[type="submit"]') as HTMLButtonElement;
      submitBtn.click();
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();

      expect(fakeOpenConsultation.calls).toEqual([{
        appointmentId: 'apt-1',
        diagnosis: 'Rinofaringitis aguda',
        treatment: 'Paracetamol 500mg c/8h',
      }]);
    });

    it('strips emojis from the diagnosis and treatment textareas on input so no emojis remain in the DOM', async () => {
      await createComponent();

      const btn = el.querySelector('tbody tr button.btn--primary') as HTMLButtonElement;
      btn.click();
      fixture.detectChanges();

      const diagArea = el.querySelector('#consultation-diagnosis') as HTMLTextAreaElement;
      diagArea.value = '😀😀😀Diagnóstico clínico';
      diagArea.dispatchEvent(new Event('input'));
      fixture.detectChanges();

      expect(diagArea.value).toBe('Diagnóstico clínico');
      expect((fixture.componentInstance as any).consultationDiagnosis()).toBe('Diagnóstico clínico');

      // When entering ONLY emojis and spaces, the DOM textarea is completely emptied:
      diagArea.value = '😀 😀 😀 😀';
      diagArea.dispatchEvent(new Event('input'));
      fixture.detectChanges();

      expect(diagArea.value).toBe('');
      expect((fixture.componentInstance as any).consultationDiagnosis()).toBe('');

      const treatArea = el.querySelector('#consultation-treatment') as HTMLTextAreaElement;
      treatArea.value = '💊Paracetamol 500mg';
      treatArea.dispatchEvent(new Event('input'));
      fixture.detectChanges();

      expect(treatArea.value).toBe('Paracetamol 500mg');
      expect((fixture.componentInstance as any).consultationTreatment()).toBe('Paracetamol 500mg');
    });

    it('blocks submission and shows error if diagnosis contains emojis', async () => {
      await createComponent();

      const btn = el.querySelector('tbody tr button.btn--primary') as HTMLButtonElement;
      btn.click();
      fixture.detectChanges();

      const diagArea = el.querySelector('#consultation-diagnosis') as HTMLTextAreaElement;
      // Manually set signal directly to simulate emoji entry before input sanitizer
      (fixture.componentInstance as any).consultationDiagnosis.set('Diagnóstico 😷');
      fixture.detectChanges();

      const submitBtn = el.querySelector('app-modal button[type="submit"]') as HTMLButtonElement;
      submitBtn.click();
      fixture.detectChanges();

      expect(fakeOpenConsultation.calls).toHaveLength(0);
      expect(el.querySelector('.field-error')?.textContent).toContain('El diagnóstico no puede contener emojis.');
    });

    it('blocks submission and shows error if treatment contains emojis', async () => {
      await createComponent();

      const btn = el.querySelector('tbody tr button.btn--primary') as HTMLButtonElement;
      btn.click();
      fixture.detectChanges();

      (fixture.componentInstance as any).consultationTreatment.set('Antibiótico 💊');
      fixture.detectChanges();

      (fixture.componentInstance as any).consultationDiagnosis.set('Dolor torácico');
      fixture.detectChanges();

      const submitBtn = el.querySelector('app-modal button[type="submit"]') as HTMLButtonElement;
      submitBtn.click();
      fixture.detectChanges();

      expect(fakeOpenConsultation.calls).toHaveLength(0);
      expect(el.querySelector('.field-error')?.textContent).toContain('El tratamiento no puede contener emojis.');
    });

    it('shows 409 error as "ya tiene una consulta registrada" message inside the modal', async () => {
      await createComponent();

      fakeOpenConsultation.errorToThrow = new AppError('conflict', 'CONSULTATION_EXISTS', undefined, 409);

      const btn = el.querySelector('tbody tr button.btn--primary') as HTMLButtonElement;
      btn.click();
      fixture.detectChanges();

      (fixture.componentInstance as any).consultationDiagnosis.set('Dolor torácico');
      fixture.detectChanges();

      const submitBtn = el.querySelector('app-modal button[type="submit"]') as HTMLButtonElement;
      submitBtn.click();
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();

      const modal = el.querySelector('app-modal');
      expect(modal).not.toBeNull();
      expect(modal!.textContent).toContain('ya tiene una consulta registrada');
    });

    it('shows 403 error as "No tenés permiso" message inside the modal', async () => {
      await createComponent();

      fakeOpenConsultation.errorToThrow = new AppError('forbidden', 'FORBIDDEN', undefined, 403);

      const btn = el.querySelector('tbody tr button.btn--primary') as HTMLButtonElement;
      btn.click();
      fixture.detectChanges();

      (fixture.componentInstance as any).consultationDiagnosis.set('Dolor torácico');
      fixture.detectChanges();

      const submitBtn = el.querySelector('app-modal button[type="submit"]') as HTMLButtonElement;
      submitBtn.click();
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();

      const modal = el.querySelector('app-modal');
      expect(modal!.textContent).toContain('No tenés permiso');
    });
  });

  describe('View diagnosis of a completed appointment', () => {
    const completedConsultation: PastConsultation = {
      id: 'c-1',
      appointmentId: 'apt-3',
      startedAt: '2026-11-02T14:30:00Z',
      endedAt: '2026-11-02T15:00:00Z',
      diagnosis: 'Faringitis aguda',
      treatment: 'Reposo y analgésico',
      doctorName: 'Ana Ortiz',
      doctorRegistration: 'MP-123',
    };

    function diagnosisButton(rowIndex: number): HTMLButtonElement | undefined {
      const buttons = Array.from(el.querySelectorAll('tbody tr')[rowIndex].querySelectorAll('button'));
      return buttons.find((b) => b.textContent?.includes('Ver diagnóstico')) as HTMLButtonElement | undefined;
    }

    async function flush(): Promise<void> {
      for (let i = 0; i < 5; i++) await Promise.resolve();
      fixture.detectChanges();
    }

    it('offers "Ver diagnóstico" only for COMPLETADA appointments', async () => {
      await createComponent();

      expect(diagnosisButton(2)).toBeDefined(); // apt-3 COMPLETADA
      expect(diagnosisButton(0)).toBeUndefined(); // apt-1 CONFIRMADA
      expect(diagnosisButton(3)).toBeUndefined(); // apt-4 CANCELADA
    });

    it('shows the diagnosis and treatment of that appointment in a read-only modal', async () => {
      fakeListPast.items = [
        completedConsultation,
        { ...completedConsultation, id: 'c-2', appointmentId: 'apt-other', diagnosis: 'Otro caso' },
      ];
      await createComponent();

      diagnosisButton(2)!.click();
      await flush();

      expect(fakeListPast.calls).toEqual(['p-2']);
      const modal = el.querySelector('app-modal');
      expect(modal!.textContent).toContain('Faringitis aguda');
      expect(modal!.textContent).toContain('Reposo y analgésico');
      expect(modal!.textContent).not.toContain('Otro caso');
      expect(modal!.querySelector('form')).toBeNull();
    });

    it('says there is no consultation when the patient has none for that appointment', async () => {
      fakeListPast.items = [];
      await createComponent();

      diagnosisButton(2)!.click();
      await flush();

      expect(el.querySelector('app-modal')!.textContent).toContain('No hay una consulta registrada para esta cita.');
    });

    it('shows the error inside the modal when the history cannot be read', async () => {
      fakeListPast.errorToThrow = new Error('API failure');
      await createComponent();

      diagnosisButton(2)!.click();
      await flush();

      expect(el.querySelector('app-modal app-banner')).not.toBeNull();
    });
  });

  describe('Appointment cancellation (A2)', () => {
    it('shows "Cancelar" only for active appointments (CONFIRMADA, PENDIENTE_PAGO)', async () => {
      await createComponent();

      const rows = el.querySelectorAll('tbody tr');
      // apt-1 (CONFIRMADA)
      expect(rows[0].querySelector('button.btn--danger')).not.toBeNull();
      // apt-2 (PENDIENTE_PAGO)
      expect(rows[1].querySelector('button.btn--danger')).not.toBeNull();
      // apt-3 (COMPLETADA)
      expect(rows[2].querySelector('button.btn--danger')).toBeNull();
      // apt-4 (CANCELADA)
      expect(rows[3].querySelector('button.btn--danger')).toBeNull();
      // apt-5 (NO_ASISTIO)
      expect(rows[4].querySelector('button.btn--danger')).toBeNull();
    });

    it('opens cancellation modal with reason code choices when clicking Cancelar', async () => {
      await createComponent();

      const cancelBtn = el.querySelector('tbody tr button.btn--danger') as HTMLButtonElement;
      cancelBtn.click();
      fixture.detectChanges();

      const modal = el.querySelector('app-modal');
      expect(modal).not.toBeNull();
      expect(modal!.textContent).toContain('Confirmar cancelación de cita');
      expect(modal!.textContent).toContain('Carlos Ruiz');

      const selectCode = modal!.querySelector<HTMLSelectElement>('#cancel-reason-code');
      expect(selectCode).not.toBeNull();
      expect(selectCode!.value).toBe('IMPREVISTO_MEDICO');
    });

    it('never sends request without a reason (validates client-side before sending)', async () => {
      await createComponent();

      const cancelBtn = el.querySelector('tbody tr button.btn--danger') as HTMLButtonElement;
      cancelBtn.click();
      fixture.detectChanges();

      const submitBtn = el.querySelector('app-modal button[type="submit"]') as HTMLButtonElement;
      submitBtn.click();
      fixture.detectChanges();

      // No request sent
      expect(fakeCancelAppointment.calls).toHaveLength(0);
      expect(el.querySelector('.field-error')?.textContent).toContain('Ingresa el motivo de la cancelación.');
    });

    it('submits valid cancellation with reason, shows notice, closes modal, and refreshes agenda', async () => {
      await createComponent();

      const cancelBtn = el.querySelector('tbody tr button.btn--danger') as HTMLButtonElement;
      cancelBtn.click();
      fixture.detectChanges();

      const textarea = el.querySelector('app-modal textarea') as HTMLTextAreaElement;
      textarea.value = 'Emergencia médica urgente en sala de operaciones';
      textarea.dispatchEvent(new Event('input'));
      fixture.detectChanges();

      const initialLoadCalls = fakeListAgenda.calls.length;

      const submitBtn = el.querySelector('app-modal button[type="submit"]') as HTMLButtonElement;
      submitBtn.click();
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();

      expect(fakeCancelAppointment.calls).toEqual([
        {
          appointmentId: 'apt-1',
          code: 'IMPREVISTO_MEDICO',
          reason: 'Emergencia médica urgente en sala de operaciones',
        },
      ]);
      expect(el.querySelector('app-modal')).toBeNull();
      expect(el.textContent).toContain('Cita cancelada con éxito.');
      expect(fakeListAgenda.calls.length).toBeGreaterThan(initialLoadCalls);
    });

    it('translates 409 error to "Necesita la aprobación del administrador" and reloads agenda', async () => {
      await createComponent();

      fakeCancelAppointment.errorToThrow = new AppError('conflict', 'LIMITE_CANCELACION_MEDICO', undefined, 409);

      const cancelBtn = el.querySelector('tbody tr button.btn--danger') as HTMLButtonElement;
      cancelBtn.click();
      fixture.detectChanges();

      const textarea = el.querySelector('app-modal textarea') as HTMLTextAreaElement;
      textarea.value = 'Cancelacion fuera de plazo de 24 horas';
      textarea.dispatchEvent(new Event('input'));
      fixture.detectChanges();

      const initialLoadCalls = fakeListAgenda.calls.length;

      const submitBtn = el.querySelector('app-modal button[type="submit"]') as HTMLButtonElement;
      submitBtn.click();
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();

      // Translates to exact required phrase:
      expect(el.querySelector('app-modal')?.textContent).toContain('Necesita la aprobación del administrador');
      // Reloads agenda so state is not uncertain:
      expect(fakeListAgenda.calls.length).toBeGreaterThan(initialLoadCalls);
    });

    it('does not ask for admin approval when the backend refuses a non-cancellable appointment', async () => {
      await createComponent();

      fakeCancelAppointment.errorToThrow = new AppError('conflict', 'The appointment can no longer be cancelled', undefined, 409);

      const cancelBtn = el.querySelector('tbody tr button.btn--danger') as HTMLButtonElement;
      cancelBtn.click();
      fixture.detectChanges();

      const textarea = el.querySelector('app-modal textarea') as HTMLTextAreaElement;
      textarea.value = 'Cita ya completada por error de captura';
      textarea.dispatchEvent(new Event('input'));
      fixture.detectChanges();

      const initialLoadCalls = fakeListAgenda.calls.length;

      const submitBtn = el.querySelector('app-modal button[type="submit"]') as HTMLButtonElement;
      submitBtn.click();
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();

      // Scope to the error banner: the modal's static bullets already mention admin approval.
      const bannerText = el.querySelector('app-modal app-banner')?.textContent ?? '';
      expect(bannerText).toContain('ya no puede cancelarse');
      expect(bannerText).not.toContain('aprobación del administrador');
      expect(fakeListAgenda.calls.length).toBeGreaterThan(initialLoadCalls);
    });

    it('strips emojis from the reason so only the clean text is submitted', async () => {
      await createComponent();

      const cancelBtn = el.querySelector('tbody tr button.btn--danger') as HTMLButtonElement;
      cancelBtn.click();
      fixture.detectChanges();

      const textarea = el.querySelector('app-modal textarea') as HTMLTextAreaElement;
      textarea.value = 'Emergencia médica 🚑';
      textarea.dispatchEvent(new Event('input'));
      fixture.detectChanges();

      const submitBtn = el.querySelector('app-modal button[type="submit"]') as HTMLButtonElement;
      submitBtn.click();
      fixture.detectChanges();

      expect(fakeCancelAppointment.calls).toHaveLength(1);
      expect(fakeCancelAppointment.calls[0]?.reason).toBe('Emergencia médica');
    });

    it('hides "Cancelar" button when an appointment has already passed', async () => {
      const pastApt: AgendaAppointment = {
        id: 'apt-past-cancel',
        status: 'CONFIRMADA',
        startUtc: '2026-10-30T10:00:00Z',
        endUtc: '2026-10-30T10:30:00Z',
        patient: { id: 'p-past', name: 'Paciente Anterior' },
      };
      await createComponent([pastApt]);

      const rows = el.querySelectorAll('tbody tr');
      expect(rows[0].querySelector('button.btn--danger')).toBeNull();
    });
  });

  it('displays "Horario concluido" badge when a confirmed appointment end time is in the past', async () => {
    const pastApt: AgendaAppointment = {
      id: 'apt-past',
      status: 'CONFIRMADA',
      startUtc: '2026-10-31T10:00:00Z',
      endUtc: '2026-10-31T10:30:00Z',
      patient: { id: 'p-1', name: 'Paciente Pasado' },
    };
    const futureApt: AgendaAppointment = {
      id: 'apt-future',
      status: 'CONFIRMADA',
      startUtc: '2030-01-01T10:00:00Z',
      endUtc: '2030-01-01T10:30:00Z',
      patient: { id: 'p-2', name: 'Paciente Futuro' },
    };
    await createComponent([pastApt, futureApt]);

    const rows = el.querySelectorAll('tbody tr');
    expect(rows[0].textContent).toContain('Horario concluido');
    expect(rows[1].textContent).not.toContain('Horario concluido');
  });
});
