import { AgendaRepository } from '../ports/agenda.ports';

/** Marks a confirmed appointment whose slot has started as a no-show. Final: the backend closes it. */
export class MarkNoShow {
  constructor(private readonly repository: AgendaRepository) {}

  async execute(appointmentId: string): Promise<void> {
    return this.repository.markNoShow(appointmentId);
  }
}
