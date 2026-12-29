import type { ProfessionalProfileDescriptor } from './types';

export type DoctorHomeIconKey = 'calendar' | 'patients' | 'teleconsult' | 'follow-up' | 'office' | 'insurers' | 'hospitals' | 'fees';
export type DoctorHomeShortcut = Readonly<{
  id: string;
  label: string;
  section: string;
  iconKey: DoctorHomeIconKey;
  description: string;
}>;

/** Only an active, explicitly classified physician changes the home carousel. */
export function isDoctorHomeProfile(profile: ProfessionalProfileDescriptor | null | undefined): boolean {
  return !!profile && (profile.professionalType === 'doctor' || profile.professionalType === undefined && profile.profession === 'Médico/a');
}

// Separate from the patient shortcuts and Tu espacio's professional-service menu.
export const DOCTOR_TODAY_SHORTCUTS = [
  { id: 'professional-agenda', label: 'Agenda', section: 'professional-agenda', iconKey: 'calendar', description: 'Agenda de atención del médico.' },
  { id: 'professional-patients', label: 'Pacientes y\nrecetas', section: 'professional-patients', iconKey: 'patients', description: 'Pacientes y recetas del consultorio médico.' },
  { id: 'professional-teleconsult', label: 'Teleconsulta', section: 'professional-teleconsult', iconKey: 'teleconsult', description: 'Atención a distancia del médico.' },
  { id: 'professional-follow-up', label: 'Seguimiento', section: 'professional-follow-up', iconKey: 'follow-up', description: 'Seguimiento de la atención de los pacientes.' },
] as const satisfies readonly DoctorHomeShortcut[];

export const DOCTOR_ARCHIVE_SHORTCUTS = [
  { id: 'professional-office', label: 'Mi consultorio', section: 'professional-office', iconKey: 'office', description: 'Organización del consultorio médico.' },
  { id: 'professional-hospitals', label: 'Hospitales', section: 'professional-hospitals', iconKey: 'hospitals', description: 'Hospitales de ejemplo del perfil médico.' },
  { id: 'professional-insurers', label: 'Aseguradoras', section: 'professional-insurers', iconKey: 'insurers', description: 'Gestión de aseguradoras desde el perfil médico.' },
  { id: 'professional-fees', label: 'Honorarios\nmédicos', section: 'professional-fees', iconKey: 'fees', description: 'Organización de honorarios del médico.' },
] as const satisfies readonly DoctorHomeShortcut[];

export const DOCTOR_HOME_SHORTCUTS = [...DOCTOR_TODAY_SHORTCUTS, ...DOCTOR_ARCHIVE_SHORTCUTS] as const;
export type DoctorHomeSection = typeof DOCTOR_HOME_SHORTCUTS[number]['section'];

export function doctorHomeModule(section: string | undefined): DoctorHomeShortcut | undefined {
  return DOCTOR_HOME_SHORTCUTS.find(item => item.section === section);
}
