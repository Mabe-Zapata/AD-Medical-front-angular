import { PERMISSIONS } from '../features/auth/domain/policies/staff-access';

/** One area of the staff system, and who may see it. */
export interface AppModule {
  readonly title: string;
  readonly description: string;
  /** Route of the module, or null while the area is not built yet. */
  readonly link: string | null;
  /** The module is visible to someone who holds at least one of these permissions. */
  readonly anyOf: readonly string[];
  /** Optional role restrictions. When provided, caller must match at least one role. */
  readonly roles?: readonly string[];
  /** Why a visible module cannot be opened yet. */
  readonly pendingNote: string | null;
}

export const APP_MODULES: readonly AppModule[] = [
  {
    title: 'Agenda de muestras',
    description: 'Marcar la asistencia a las tomas de muestras de tu jornada.',
    link: '/agenda',
    anyOf: [],
    roles: ['LABORATORISTA'],
    pendingNote: null,
  },
  {
    title: 'Agenda del médico',
    description: 'Consultar las citas programadas de los pacientes.',
    link: '/agenda',
    anyOf: [
      PERMISSIONS.consultationsOpen,
      PERMISSIONS.appointmentsDoctorCancel,
      PERMISSIONS.ordersCreate,
    ],
    roles: ['MEDICO'],
    pendingNote: null,
  },
  {
    title: 'Aprobación de cancelaciones',
    description: 'Autorizar cancelaciones de citas médicas fuera de cupo o plazo.',
    link: '/agenda/aprobaciones',
    anyOf: [PERMISSIONS.cancellationApprovalsReview],
    pendingNote: null,
  },
  {
    title: 'Conocimiento clínico',
    description: 'Analitos, rangos de referencia y reglas del motor de propuestas.',
    link: '/conocimiento',
    anyOf: [PERMISSIONS.knowledgeRead],
    pendingNote: null,
  },
  {
    title: 'Órdenes y resultados',
    description: 'Registrar resultados, subir informes PDF y revisar propuestas.',
    link: '/ordenes',
    anyOf: [
      PERMISSIONS.ordersCreate,
      PERMISSIONS.resultsRecord,
      PERMISSIONS.resultsReadWithAccess,
      PERMISSIONS.reviewsRecord,
    ],
    pendingNote: null,
  },
  {
    title: 'Mi horario de atención',
    description: 'Los días y horas en que atiendes. Aplica desde la próxima semana.',
    link: '/mi-horario',
    anyOf: [PERMISSIONS.hoursDeclare],
    pendingNote: null,
  },
  {
    title: 'Planificación semanal',
    description: 'Crear las citas de una semana a partir del horario de cada médico.',
    link: '/planificacion',
    anyOf: [PERMISSIONS.slotsGenerate],
    pendingNote: null,
  },
  {
    title: 'Sucursales y consultorios',
    description: 'Crear sucursales, sus consultorios y activarlos o desactivarlos.',
    link: '/sedes',
    anyOf: [PERMISSIONS.sedesAdmin],
    pendingNote: null,
  },
  {
    title: 'Historia clínica',
    description: 'Ver y registrar las alergias, antecedentes, medicación, vacunas y signos de tus pacientes.',
    link: '/historia',
    anyOf: [PERMISSIONS.historyRead, PERMISSIONS.historyRegister],
    roles: ['MEDICO'],
    pendingNote: null,
  },
  {
    title: 'Reportes',
    description: 'Cifras de citas, órdenes, pagos y tratamientos por periodo.',
    link: '/reportes',
    anyOf: [PERMISSIONS.reportsRead],
    pendingNote: null,
  },
  {
    title: 'Monitoreo',
    description: 'Estado de la base principal y de la replicación a los respaldos.',
    link: '/monitoreo',
    anyOf: [PERMISSIONS.monitoringRead],
    pendingNote: null,
  },
  {
    title: 'Usuarios y roles',
    description: 'Ver las cuentas y crear las del personal y de pacientes.',
    link: '/usuarios',
    anyOf: [PERMISSIONS.usersAdmin],
    pendingNote: null,
  },
];

/**
 * Modules the signed-in person may see. What a role cannot use is not shown at all, not even as
 * "coming soon": the navigation must not hint at areas that belong to someone else.
 * The backend still decides every request; this only keeps the interface honest.
 */
export function visibleModules(
  can: (permission: string) => boolean,
  hasRole?: (role: string) => boolean,
): AppModule[] {
  return APP_MODULES.filter((module) => {
    if (module.roles && module.roles.length > 0 && hasRole) {
      return module.roles.some(hasRole);
    }
    return module.anyOf.some(can);
  });
}
