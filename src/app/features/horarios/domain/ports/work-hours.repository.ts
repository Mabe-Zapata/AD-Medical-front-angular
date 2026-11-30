import {
  Consultorio,
  DoctorHours,
  DoctorOption,
  GenerationResult,
  LaboratoryStaff,
  ProposedSlot,
  WeekProposal,
  WorkBlock,
} from '../entities/work-hours';

/** A doctor's work blocks in force today, read from the replica during an outage (read only). */
export interface ContingencyDoctorHours {
  readonly doctorId: string;
  readonly name: string;
  /** ISO date (YYYY-MM-DD) from which these blocks apply. */
  readonly effectiveFrom: string;
  readonly blocks: readonly WorkBlock[];
}

/** Port to the work-hours API. Implementations throw `AppError`. */
export abstract class WorkHoursRepository {
  /** The signed-in doctor's hours: this week's and the ones from next week on. */
  abstract getMyHours(): Promise<DoctorHours>;
  /** Replaces the doctor's whole weekly schedule, from next week on. */
  abstract saveMyHours(blocks: readonly WorkBlock[]): Promise<DoctorHours>;
  /** Changes the hours of the week in progress; hours starting before the cutoff stay as they are. */
  abstract saveCurrentWeekHours(blocks: readonly WorkBlock[]): Promise<DoctorHours>;
  abstract listDoctors(): Promise<DoctorOption[]>;
  /** The doctors' work blocks in force today, from the read replicas. Read only, used while Azure SQL is down. */
  abstract listContingencySchedules(): Promise<ContingencyDoctorHours[]>;
  /** What a doctor declared, for the administrator to plan from. */
  abstract getDoctorHours(doctorId: string): Promise<DoctorHours>;
  abstract listConsultorios(): Promise<Consultorio[]>;
  /** The slots a week would create. Writes nothing. */
  abstract proposeWeek(doctorId: string, weekStart: string): Promise<WeekProposal>;
  /** The laboratory staff members who can be in charge of a week. */
  abstract listLaboratorists(): Promise<LaboratoryStaff[]>;
  /** The sample-collection slots of the week for the laboratory staff member in charge. */
  abstract proposeLaboratoryWeek(laboratoristId: string, weekStart: string): Promise<WeekProposal>;
  abstract generateLaboratoryWeek(
    laboratoristId: string,
    consultorioId: string,
    weekStart: string,
    startsUtc?: readonly string[],
  ): Promise<GenerationResult>;
  /** Creates the proposed slots of the week; `startsUtc` keeps only the selected ones. */
  abstract generateWeek(
    doctorId: string,
    consultorioId: string,
    weekStart: string,
    startsUtc?: readonly string[],
  ): Promise<GenerationResult>;
}
