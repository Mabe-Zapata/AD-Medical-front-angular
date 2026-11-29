/** A consultorio (room) inside a sede. */
export interface Consultorio {
  readonly id: string;
  readonly name: string;
  readonly active: boolean;
}

/**
 * A sede (branch) with its consultorios. Every sede uses the single clinic timezone (UTC-5).
 * The map position is optional: both coordinates are set, or both are null.
 */
export interface Sede {
  readonly id: string;
  readonly name: string;
  readonly address: string | null;
  readonly active: boolean;
  readonly offices: readonly Consultorio[];
  readonly latitude: number | null;
  readonly longitude: number | null;
}

export interface NewSede {
  readonly name: string;
  readonly address: string | null;
  readonly latitude?: number | null;
  readonly longitude?: number | null;
}

/** Only the fields present change. A `null` address clears it; a `null` pair clears the position. */
export interface SedeChanges {
  readonly name?: string;
  readonly address?: string | null;
  readonly active?: boolean;
  readonly latitude?: number | null;
  readonly longitude?: number | null;
}

/** Only the fields present change. */
export interface OfficeChanges {
  readonly name?: string;
  readonly active?: boolean;
}
