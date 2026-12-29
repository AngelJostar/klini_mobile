import type { DoctorDemoItem } from './doctorDemo';

export type HospitalAffiliationInvitationStatus = 'pending' | 'accepted' | 'declined';
export type HospitalAffiliationInvitation = Readonly<{
  id: string;
  hospital: DoctorDemoItem;
  status: HospitalAffiliationInvitationStatus;
}>;
export type HospitalAffiliationDemoState = Readonly<{
  affiliated: DoctorDemoItem[];
  invitations: HospitalAffiliationInvitation[];
}>;
export type HospitalAffiliationDecision = 'accept' | 'decline';

const examples = [
  {
    id: 'demo-hospital-invitation-san-rafael', hospitalId: 'demo-hospital-san-rafael',
    name: 'Hospital San Rafael', zone: 'Polanco', city: 'Ciudad de México',
  },
  {
    id: 'demo-hospital-invitation-santa-maria', hospitalId: 'demo-hospital-santa-maria',
    name: 'Hospital Santa María', zone: 'Lomas', city: 'Ciudad de México',
  },
] as const;

function copyHospital(hospital: DoctorDemoItem): DoctorDemoItem {
  return {
    ...hospital,
    ...(hospital.appointment && { appointment: { ...hospital.appointment } }),
    details: hospital.details.map(detail => ({ ...detail })),
  };
}

/** Local presentation state only. These invitations never contact a hospital or grant real access. */
export function createHospitalAffiliationDemoState(initialHospitals: readonly DoctorDemoItem[]): HospitalAffiliationDemoState {
  const affiliated = initialHospitals.map(copyHospital);
  const invitations: HospitalAffiliationInvitation[] = examples
    .filter(example => !affiliated.some(hospital => hospital.id === example.hospitalId))
    .map(example => ({
      id: example.id,
      status: 'pending',
      hospital: {
        id: example.hospitalId,
        title: example.name,
        subtitle: `${example.zone} · ${example.city}`,
        meta: 'Vinculación de ejemplo',
        icon: 'business-outline',
        category: 'Servicios integrales',
        status: 'Ejemplo',
        statusTone: 'muted',
        details: [
          { label: 'Hospital', value: example.name },
          { label: 'Ciudad', value: example.city },
          { label: 'Zona', value: example.zone },
          { label: 'Servicios de ejemplo', value: 'Consulta externa · Servicios integrales' },
          { label: 'Vinculación', value: 'Datos de demostración; no acredita afiliación al hospital' },
          { label: 'Disponibilidad', value: 'Sin conexión a la agenda o los servicios del hospital' },
        ],
      },
    }));
  return { affiliated, invitations };
}

/** Decide an incoming demo invitation once; accepting cannot duplicate an affiliated hospital. */
export function respondToHospitalInvitation(
  state: HospitalAffiliationDemoState,
  invitationId: string,
  decision: HospitalAffiliationDecision,
): HospitalAffiliationDemoState {
  if (decision !== 'accept' && decision !== 'decline') return state;
  const invitation = state.invitations.find(item => item.id === invitationId);
  if (!invitation || invitation.status !== 'pending') return state;
  const addHospital = decision === 'accept' && !state.affiliated.some(hospital => hospital.id === invitation.hospital.id);
  return {
    affiliated: addHospital ? [...state.affiliated, copyHospital(invitation.hospital)] : state.affiliated,
    invitations: state.invitations.map(item => item.id === invitationId
      ? { ...item, status: decision === 'accept' ? 'accepted' : 'declined' }
      : item),
  };
}
