import type { DoctorDemoItem } from './doctorDemo';

export const OFFICE_TEAM_ROLES = [
  { id: 'medical', label: 'Asistente médico' },
  { id: 'administrative', label: 'Asistente administrativo' },
  { id: 'accounting', label: 'Contabilidad' },
] as const;
export type OfficeRoleId = typeof OFFICE_TEAM_ROLES[number]['id'];

/** Fictitious people available only in the office design proposal. */
export const OFFICE_TEAM_USERS = [
  { id: 'ana-ruiz', name: 'Ana Ruiz', description: 'Apoyo en consulta' },
  { id: 'luis-vega', name: 'Luis Vega', description: 'Atención al paciente' },
  { id: 'sofia-leon', name: 'Sofía León', description: 'Recepción y agenda' },
  { id: 'carlos-mora', name: 'Carlos Mora', description: 'Administración y contabilidad' },
  { id: 'marta-cruz', name: 'Marta Cruz', description: 'Coordinación del consultorio' },
  { id: 'jorge-rios', name: 'Jorge Ríos', description: 'Apoyo administrativo' },
] as const;

export const OFFICE_TEAM_PERMISSIONS = [
  { id: 'agenda', label: 'Agenda y horarios', description: 'Consultar y organizar las citas.' },
  { id: 'records', label: 'Expedientes', description: 'Consultar la información de atención.' },
  { id: 'billing', label: 'Cobros y facturación', description: 'Revisar cobros y comprobantes.' },
  { id: 'reports', label: 'Reportes', description: 'Consultar los resúmenes del consultorio.' },
] as const;
export type OfficePermissionId = typeof OFFICE_TEAM_PERMISSIONS[number]['id'];

/** UI preferences in memory. These flags do not grant account or clinical access. */
export type OfficeTeamState = {
  assignments: Record<OfficeRoleId, string[]>;
  permissions: Record<OfficeRoleId, Record<OfficePermissionId, boolean>>;
};

export const OFFICE_ADMIN_SECTIONS = [
  { id: 'team', label: 'Administrar equipo' },
  { id: 'schedule', label: 'Agenda y horarios' },
  { id: 'services', label: 'Servicios y tarifas' },
  { id: 'billing', label: 'Cobros y facturación' },
  { id: 'expenses', label: 'Gastos' },
  { id: 'inventory', label: 'Inventario' },
  { id: 'reports', label: 'Reportes' },
  { id: 'details', label: 'Datos del consultorio' },
] as const;
export type OfficeAdminSectionId = typeof OFFICE_ADMIN_SECTIONS[number]['id'];
export type OfficeSectionRow = Readonly<{ id: string; label: string; value: string; detail?: string }>;
export type OfficeSectionFields = Readonly<{ title: string; rows: readonly OfficeSectionRow[] }>;

/** Every opening receives independent arrays and permission objects. */
export function createOfficeTeamState(officeId = 'demo-office-roma'): OfficeTeamState {
  const assignments: OfficeTeamState['assignments'] = { medical: [], administrative: [], accounting: [] };
  if (officeId === 'demo-office-roma') {
    assignments.medical = ['ana-ruiz', 'luis-vega'];
    assignments.administrative = ['sofia-leon'];
  } else if (officeId === 'demo-office-valle') {
    assignments.medical = ['luis-vega'];
    assignments.administrative = ['marta-cruz'];
    assignments.accounting = ['carlos-mora'];
  } else if (officeId === 'demo-office-virtual') {
    assignments.administrative = ['jorge-rios'];
  }
  return {
    assignments,
    permissions: {
      medical: { agenda: true, records: true, billing: false, reports: false },
      administrative: { agenda: true, records: false, billing: true, reports: false },
      accounting: { agenda: false, records: false, billing: true, reports: true },
    },
  };
}

/** Selecting one person never replaces the other people assigned to that role. */
export function toggleOfficeTeamUser(state: OfficeTeamState, role: OfficeRoleId, userId: string): OfficeTeamState {
  if (!OFFICE_TEAM_ROLES.some(item => item.id === role) || !OFFICE_TEAM_USERS.some(user => user.id === userId)) return state;
  const current = state.assignments[role];
  const selected = current.includes(userId);
  const next = [...new Set(current.filter(id => OFFICE_TEAM_USERS.some(user => user.id === id) && (!selected || id !== userId)))];
  if (!selected) next.push(userId);
  return { ...state, assignments: { ...state.assignments, [role]: next } };
}

export function setOfficeRolePermission(state: OfficeTeamState, role: OfficeRoleId, permission: OfficePermissionId, enabled: boolean): OfficeTeamState {
  if (!OFFICE_TEAM_ROLES.some(item => item.id === role) || !OFFICE_TEAM_PERMISSIONS.some(item => item.id === permission) || typeof enabled !== 'boolean') return state;
  if (state.permissions[role][permission] === enabled) return state;
  return { ...state, permissions: { ...state.permissions, [role]: { ...state.permissions[role], [permission]: enabled } } };
}

/** Read-only examples for the other administrative menus; no provider is contacted. */
export function officeSectionFields(office: DoctorDemoItem, section: Exclude<OfficeAdminSectionId, 'team'>): OfficeSectionFields {
  const field = (label: string, fallback: string) => office.details.find(detail => detail.label === label)?.value ?? fallback;
  const title = OFFICE_ADMIN_SECTIONS.find(item => item.id === section)!.label;
  switch (section) {
    case 'schedule': return { title, rows: [
      { id: 'days', label: 'Días de atención', value: field('Días de atención', 'Lunes a viernes') },
      { id: 'hours', label: 'Horario', value: field('Horario', '15:00–18:00') },
      { id: 'duration', label: 'Duración de consulta', value: field('Duración', '30 minutos') },
      { id: 'mode', label: 'Modalidad', value: field('Modalidad', office.category) },
    ] };
    case 'services': return { title, rows: [
      { id: 'first-visit', label: 'Primera consulta', value: '$950 MXN', detail: '45 minutos · tarifa de ejemplo' },
      { id: 'follow-up', label: 'Consulta de seguimiento', value: '$700 MXN', detail: '30 minutos · tarifa de ejemplo' },
      { id: 'teleconsult', label: 'Teleconsulta', value: '$850 MXN', detail: '30 minutos · tarifa de ejemplo' },
    ] };
    case 'billing': return { title, rows: [
      { id: 'pending', label: 'Por cobrar', value: '$2,450 MXN', detail: '3 consultas de ejemplo' },
      { id: 'received', label: 'Cobrado esta semana', value: '$8,250 MXN', detail: 'Importe de demostración' },
      { id: 'invoices', label: 'Facturas pendientes', value: '2', detail: 'Comprobantes de ejemplo' },
    ] };
    case 'expenses': return { title, rows: [
      { id: 'rent', label: 'Renta del espacio', value: '$9,500 MXN', detail: 'Mensual · ejemplo' },
      { id: 'utilities', label: 'Servicios', value: '$1,250 MXN', detail: 'Mensual · ejemplo' },
      { id: 'supplies', label: 'Insumos', value: '$850 MXN', detail: 'Última compra de ejemplo' },
    ] };
    case 'inventory': return { title, rows: office.category === 'Teleconsulta' ? [
      { id: 'camera', label: 'Equipo de videollamada', value: '1 equipo', detail: 'Inventario de ejemplo' },
      { id: 'room', label: 'Sala virtual', value: '1 cuenta', detail: 'Inventario de ejemplo' },
    ] : [
      { id: 'gloves', label: 'Guantes', value: '40 pares', detail: 'Existencias de ejemplo' },
      { id: 'masks', label: 'Cubrebocas', value: '80 piezas', detail: 'Existencias de ejemplo' },
      { id: 'gauze', label: 'Gasas', value: '24 paquetes', detail: 'Existencias de ejemplo' },
    ] };
    case 'reports': return { title, rows: [
      { id: 'appointments', label: 'Consultas del mes', value: '24', detail: 'Resumen de ejemplo' },
      { id: 'patients', label: 'Pacientes atendidos', value: '18', detail: 'Resumen de ejemplo' },
      { id: 'occupancy', label: 'Ocupación de agenda', value: '75 %', detail: 'Resumen de ejemplo' },
    ] };
    case 'details': return { title, rows: office.details.map((detail, index) => ({ id: `office-field-${index}`, label: detail.label, value: detail.value })) };
  }
}
