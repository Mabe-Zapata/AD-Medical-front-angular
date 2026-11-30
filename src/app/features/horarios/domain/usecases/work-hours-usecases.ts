import { AppError } from '../../../../core/domain/app-error';
import {
  Consultorio,
  DoctorHours,
  DoctorOption,
  GenerationResult,
  LaboratoryStaff,
  WeekProposal,
  WorkBlock,
} from '../entities/work-hours';
import { scheduleProblem, weekProblem } from '../policies/work-hours-policy';
import { ContingencyDoctorHours, WorkHoursRepository } from '../ports/work-hours.repository';

export class GetMyWorkHours {
  constructor(private readonly repository: WorkHoursRepository) {}

  execute(): Promise<DoctorHours> {
    return this.repository.getMyHours();
  }
}

export class SaveMyWorkHours {
  constructor(private readonly repository: WorkHoursRepository) {}

  execute(blocks: readonly WorkBlock[]): Promise<DoctorHours> {
    const problem = scheduleProblem(blocks);
    if (problem) throw new AppError('validation', problem);
    return this.repository.saveMyHours(blocks);
  }
}

export class SaveCurrentWeekHours {
  constructor(private readonly repository: WorkHoursRepository) {}

  execute(blocks: readonly WorkBlock[]): Promise<DoctorHours> {
    const problem = scheduleProblem(blocks);
    if (problem) throw new AppError('validation', problem);
    return this.repository.saveCurrentWeekHours(blocks);
  }
}

export class ListLaboratorists {
  constructor(private readonly repository: WorkHoursRepository) {}

  execute(): Promise<LaboratoryStaff[]> {
    return this.repository.listLaboratorists();
  }
}

export class ProposeLaboratoryWeek {
  constructor(private readonly repository: WorkHoursRepository) {}

  execute(laboratoristId: string, weekStart: string): Promise<WeekProposal> {
    const problem = weekProblem(weekStart);
    if (problem) throw new AppError('validation', problem);
    return this.repository.proposeLaboratoryWeek(laboratoristId, weekStart);
  }
}

export class GenerateLaboratoryWeek {
  constructor(private readonly repository: WorkHoursRepository) {}

  execute(
    laboratoristId: string,
    consultorioId: string,
    weekStart: string,
    startsUtc?: readonly string[],
  ): Promise<GenerationResult> {
    const problem = weekProblem(weekStart);
    if (problem) throw new AppError('validation', problem);
    if (startsUtc && startsUtc.length === 0) {
      throw new AppError('validation', 'Selecciona al menos un horario para crear.');
    }
    return this.repository.generateLaboratoryWeek(laboratoristId, consultorioId, weekStart, startsUtc);
  }
}

export class ListDoctors {
  constructor(private readonly repository: WorkHoursRepository) {}

  execute(): Promise<DoctorOption[]> {
    return this.repository.listDoctors();
  }
}

export class ListContingencySchedules {
  constructor(private readonly repository: WorkHoursRepository) {}

  execute(): Promise<ContingencyDoctorHours[]> {
    return this.repository.listContingencySchedules();
  }
}

export class GetDoctorWorkHours {
  constructor(private readonly repository: WorkHoursRepository) {}

  execute(doctorId: string): Promise<DoctorHours> {
    return this.repository.getDoctorHours(doctorId);
  }
}

export class ListConsultorios {
  constructor(private readonly repository: WorkHoursRepository) {}

  execute(): Promise<Consultorio[]> {
    return this.repository.listConsultorios();
  }
}

export class ProposeWeek {
  constructor(private readonly repository: WorkHoursRepository) {}

  execute(doctorId: string, weekStart: string): Promise<WeekProposal> {
    const problem = weekProblem(weekStart);
    if (problem) throw new AppError('validation', problem);
    return this.repository.proposeWeek(doctorId, weekStart);
  }
}

export class GenerateWeek {
  constructor(private readonly repository: WorkHoursRepository) {}

  execute(
    doctorId: string,
    consultorioId: string,
    weekStart: string,
    startsUtc?: readonly string[],
  ): Promise<GenerationResult> {
    const problem = weekProblem(weekStart);
    if (problem) throw new AppError('validation', problem);
    if (startsUtc && startsUtc.length === 0) {
      throw new AppError('validation', 'Selecciona al menos un horario para crear.');
    }
    return this.repository.generateWeek(doctorId, consultorioId, weekStart, startsUtc);
  }
}
