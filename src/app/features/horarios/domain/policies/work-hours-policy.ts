import { DAY_NAMES, WorkBlock } from '../entities/work-hours';

/** Clinic opening hours and the rules the backend also enforces; the form checks them before sending. */
export const CLINIC_OPENS = '08:00';
export const CLINIC_CLOSES = '22:00';
export const STEP_MINUTES = 15;
export const MAX_WEEKS_AHEAD = 12;

/** Codes the backend sends when it refuses a change to the week in progress. */
export const FIXED_HOURS_CODE = 'FUERA_DEL_MARGEN';
export const HOURS_WITH_APPOINTMENTS_CODE = 'HORARIO_CON_CITAS';

/** The message for a refused schedule change, or null when the code is not one of ours. */
export function scheduleRefusalMessage(code: string | undefined): string | null {
  if (code === FIXED_HOURS_CODE) {
    return 'Solo puedes cambiar las horas que empiezan después de dos horas desde ahora. Las anteriores se mantienen como están.';
  }
  if (code === HOURS_WITH_APPOINTMENTS_CODE) {
    return 'Hay pacientes con cita en una de las horas que quieres quitar. Esa cita debe cancelarse o moverse antes de cambiar el horario.';
  }
  return null;
}

export function toMinutes(time: string): number {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

function toClock(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

/** Every 15-minute mark from the opening to the closing hour, as 'HH:MM'. */
export function timeOptions(): string[] {
  const options: string[] = [];
  for (let minute = toMinutes(CLINIC_OPENS); minute <= toMinutes(CLINIC_CLOSES); minute += STEP_MINUTES) {
    options.push(toClock(minute));
  }
  return options;
}

/**
 * One problem per block, in the same order as `blocks`, or null when that block is fine.
 * Each message names what to change, so the form can show it right where the mistake is.
 */
export function blockIssues(blocks: readonly WorkBlock[]): (string | null)[] {
  return blocks.map((block, index) => {
    const start = toMinutes(block.start);
    const end = toMinutes(block.end);
    if (start >= end) return 'Debe terminar después de que empieza.';
    if (start < toMinutes(CLINIC_OPENS) || end > toMinutes(CLINIC_CLOSES)) {
      return `Debe estar entre ${CLINIC_OPENS} y ${CLINIC_CLOSES}.`;
    }
    if (start % STEP_MINUTES !== 0 || end % STEP_MINUTES !== 0) {
      return 'Usa intervalos de 15 minutos.';
    }
    const sameDay = blocks.map((other, position) => ({ other, position })).filter(
      ({ other, position }) => other.dayOfWeek === block.dayOfWeek && position !== index,
    );
    const overlaps = sameDay.some(
      ({ other }) => start < toMinutes(other.end) && toMinutes(other.start) < end,
    );
    if (overlaps) return 'Se solapa con otro bloque de este día.';
    return null;
  });
}

/** The first problem with a weekly schedule, in Spanish, or null when it can be saved. */
export function scheduleProblem(blocks: readonly WorkBlock[]): string | null {
  const perDay = new Map<number, WorkBlock[]>();
  for (const block of blocks) {
    if (toMinutes(block.start) >= toMinutes(block.end)) {
      return 'Cada bloque debe terminar después de que empieza.';
    }
    if (toMinutes(block.start) < toMinutes(CLINIC_OPENS) || toMinutes(block.end) > toMinutes(CLINIC_CLOSES)) {
      return `El horario debe estar entre ${CLINIC_OPENS} y ${CLINIC_CLOSES}.`;
    }
    if (toMinutes(block.start) % STEP_MINUTES !== 0 || toMinutes(block.end) % STEP_MINUTES !== 0) {
      return 'Los bloques empiezan y terminan en intervalos de 15 minutos.';
    }
    perDay.set(block.dayOfWeek, [...(perDay.get(block.dayOfWeek) ?? []), block]);
  }
  for (const [day, dayBlocks] of perDay) {
    const ordered = [...dayBlocks].sort((a, b) => toMinutes(a.start) - toMinutes(b.start));
    for (let index = 1; index < ordered.length; index++) {
      if (toMinutes(ordered[index].start) < toMinutes(ordered[index - 1].end)) {
        return `Los bloques de ${DAY_NAMES[day] ?? 'ese día'} no pueden solaparse.`;
      }
    }
  }
  return null;
}

function toIsoDate(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

/** Monday on or before `date`, as YYYY-MM-DD, in local time (the day the user sees). */
export function mondayOf(date: Date): string {
  const day = startOfDay(date);
  day.setDate(day.getDate() - ((day.getDay() + 6) % 7));
  return toIsoDate(day);
}

/** The Monday after `today`: where a change to the hours starts to apply. */
export function nextMonday(today: Date): string {
  const day = startOfDay(today);
  day.setDate(day.getDate() + (7 - ((day.getDay() + 6) % 7)));
  return toIsoDate(day);
}

export function isMonday(isoDate: string): boolean {
  const [year, month, day] = isoDate.split('-').map(Number);
  return new Date(year, month - 1, day).getDay() === 1;
}

/** Null when a week can be planned; otherwise why not. Weeks start on Monday, are not over, and are near. */
export function weekProblem(isoDate: string, today: Date = new Date()): string | null {
  if (!isMonday(isoDate)) return 'Elige un lunes para empezar la semana.';
  if (isoDate < mondayOf(today)) return 'Esa semana ya pasó.';
  const limit = startOfDay(today);
  limit.setDate(limit.getDate() + MAX_WEEKS_AHEAD * 7);
  if (isoDate > toIsoDate(limit)) return `Solo se planea hasta ${MAX_WEEKS_AHEAD} semanas adelante.`;
  return null;
}
