import type { Shortcut } from '@/features/home/home-screen';

/** Patient home. Only Klini data is shown; sections without a service say they are not available yet. */
export function patientPages(signedIn: boolean): { title: string; shortcuts: Shortcut[] }[] {
  const real = (path: string) => (signedIn ? path : '/sign-in');
  const none = (name: string) => `/section/${name}`;
  return [
    { title: 'atención', shortcuts: [
      { id: 'agenda', label: 'Agenda', icon: 'calendar', path: real('/patient/appointments') },
      { id: 'directory', label: 'Directorio\nmédico', icon: 'patients', path: none('directory') },
      { id: 'teleconsult', label: 'Teleconsulta', icon: 'teleconsult', path: none('teleconsult') },
      { id: 'insurance', label: 'Seguro\nmédico', icon: 'insurance', path: real('/patient/insurance') },
    ] },
    { title: 'archivo', shortcuts: [
      { id: 'history', label: 'Expediente\nClínico', icon: 'office', path: real('/patient/clinical-records') },
      { id: 'prescriptions', label: 'Recetas', icon: 'hospitals', path: real('/patient/prescriptions') },
      { id: 'notices', label: 'Avisos', icon: 'notices', path: real('/patient/notifications') },
      { id: 'parameters', label: 'Parámetros\ncorporales', icon: 'fees', path: real('/parameters') },
    ] },
  ];
}
