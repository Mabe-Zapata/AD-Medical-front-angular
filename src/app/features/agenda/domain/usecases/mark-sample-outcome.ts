import { AgendaRepository } from '../ports/agenda.ports';

/** Attendance to a sample collection of the laboratory's own day. No diagnosis is recorded. */
export class MarkSampleOutcome {
  constructor(private readonly repository: AgendaRepository) {}

  async execute(appointmentId: string, asistio: boolean): Promise<void> {
    return this.repository.markSampleOutcome(appointmentId, asistio);
  }
}
