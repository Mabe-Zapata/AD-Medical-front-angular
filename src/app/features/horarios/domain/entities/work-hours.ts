/** One block of work on a weekday: `start` and `end` are 'HH:MM' in branch time. */
export interface WorkBlock {
  /** 0 = Monday ... 6 = Sunday, as the backend numbers them. */
  readonly dayOfWeek: number;
  readonly start: string;
  readonly end: string;
}

/** The hours a doctor declared: this week's, and from next week on (the ones they edit). */
export interface DoctorHours {
  /** ISO date (YYYY-MM-DD) from which a change applies: the next Monday. */
  readonly effectiveFrom: string;
  readonly current: readonly WorkBlock[];
  readonly next: readonly WorkBlock[];
  /** Whether the administrator already generated the slots of next week (the hours are confirmed). */
  readonly nextConfirmed: boolean;
  /** ISO instant before which hours cannot change in the week in progress (now + two hours). */
  readonly currentWeekCutoff: string;
}

/** The proposal of one week, and whether the administrator already generated it. */
export interface WeekProposal {
  readonly slots: ProposedSlot[];
  readonly confirmed: boolean;
}

/** One-hour appointment slot the administrator can create. `window` says who it serves. */
export interface ProposedSlot {
  readonly startUtc: string;
  readonly endUtc: string;
  /** MANANA: sample collection (until 12:00). TARDE: consultations (from 12:00). */
  readonly window: 'MANANA' | 'TARDE';
}

/** A laboratory staff member who can be in charge of the sample collections of a week. */
export interface LaboratoryStaff {
  readonly id: string;
  readonly name: string;
}

export interface Consultorio {
  readonly id: string;
  readonly name: string;
  readonly office: string;
}

export interface DoctorOption {
  readonly id: string;
  readonly name: string;
}

export interface GenerationResult {
  readonly created: number;
  readonly existing: number;
}

export const DAY_NAMES: readonly string[] = [
  'Lunes',
  'Martes',
  'Miércoles',
  'Jueves',
  'Viernes',
  'Sábado',
  'Domingo',
];
