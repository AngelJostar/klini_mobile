import { DoctorListCard, DoctorPage, goDoctor } from '@/features/doctor/doctor-ui';

export default function MixturesScreen() { return <DoctorPage title="Solicitudes clínicas" subtitle="Selecciona el flujo que necesitas."><DoctorListCard title="Nutrición parenteral" detail="UCI Pediátrica · selecciona el hospital antes de capturar" onPress={() => goDoctor('/doctor/uci?service=npt')} /><DoctorListCard title="Mezcla oncológica" detail="Medicamentos, dosis, diluyente, vía y fecha de entrega" onPress={() => goDoctor('/doctor/patients')} /></DoctorPage>; }
