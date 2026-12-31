import type { DoctorShortcutIconName } from '@/features/doctor/shortcut-icon';

export type DoctorShortcut = { id: string; label: string; icon: DoctorShortcutIconName; path: string };

/** The two pages of the doctor home. Sections without a Klini service say they are not available yet. */
export const todayShortcuts: DoctorShortcut[] = [
  { id: 'agenda', label: 'Agenda', icon: 'calendar', path: '/doctor/appointments' },
  { id: 'patients', label: 'Pacientes y\nrecetas', icon: 'patients', path: '/doctor/section/patients' },
  { id: 'teleconsult', label: 'Teleconsulta', icon: 'teleconsult', path: '/doctor/section/teleconsult' },
  { id: 'follow-up', label: 'Seguimiento', icon: 'follow-up', path: '/doctor/requests' },
];
export const orderShortcuts: DoctorShortcut[] = [
  { id: 'office', label: 'Mi consultorio', icon: 'office', path: '/doctor/section/office' },
  { id: 'hospitals', label: 'Hospitales', icon: 'hospitals', path: '/doctor/uci' },
  { id: 'insurers', label: 'Aseguradoras', icon: 'insurers', path: '/doctor/section/insurers' },
  { id: 'fees', label: 'Honorarios\nmédicos', icon: 'fees', path: '/doctor/section/fees' },
];
