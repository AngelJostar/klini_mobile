import { addDays, dateLabel, toISO } from './dates';
import type { DoctorHomeSection } from './doctorHome';

export type DoctorDemoStatusTone = 'teal' | 'muted' | 'amber';
export type DoctorDemoDetail = Readonly<{ label: string; value: string }>;
export type DoctorDemoAppointment = Readonly<{
  date: string;
  time: string;
  durationMinutes: number;
  mode: 'Presencial' | 'Teleconsulta';
  status: 'scheduled' | 'completed' | 'cancelled';
  confirmed: boolean;
}>;
export type DoctorDemoItem = Readonly<{
  id: string;
  title: string;
  subtitle: string;
  meta: string;
  icon: string;
  initials?: string;
  value?: string;
  status?: string;
  statusTone?: DoctorDemoStatusTone;
  appointment?: DoctorDemoAppointment;
  category: string;
  details: readonly DoctorDemoDetail[];
}>;
export type DoctorDemoMetric = Readonly<{ label: string; value: string }>;
export type DoctorDemoModule = Readonly<{
  intro: string;
  searchPlaceholder: string;
  categories: readonly string[];
  metrics: readonly DoctorDemoMetric[];
  items: readonly DoctorDemoItem[];
}>;

function pesos(amountCents: number): string {
  return new Intl.NumberFormat('es-MX', {
    style: 'currency', currency: 'MXN', maximumFractionDigits: 0,
  }).format(amountCents / 100) + ' MXN';
}

/** Read-only design fixtures. Never creates appointments, prescriptions, payments or patient records. */
export function createDoctorDemoModules(anchor = new Date()): Readonly<Record<DoctorHomeSection, DoctorDemoModule>> {
  const today = toISO(anchor);
  const date = (offset: number) => dateLabel(addDays(today, offset));
  const when = (offset: number, time: string) => `${offset === 0 ? 'Hoy' : offset === 1 ? 'Mañana' : date(offset)} · ${time}`;
  const patients = [
    { id: 'elena', name: 'Elena Campos', initials: 'EC', age: 43, file: 'EXP-1042', firstVisit: false },
    { id: 'mateo', name: 'Mateo Ruiz', initials: 'MR', age: 36, file: 'EXP-1043', firstVisit: true },
    { id: 'lucia', name: 'Lucía Herrera', initials: 'LH', age: 29, file: 'EXP-1044', firstVisit: false },
    { id: 'diego', name: 'Diego Salas', initials: 'DS', age: 52, file: 'EXP-1045', firstVisit: false },
    { id: 'valeria', name: 'Valeria Santos', initials: 'VS', age: 41, file: 'EXP-1046', firstVisit: true },
    { id: 'andres', name: 'Andrés Navarro', initials: 'AN', age: 65, file: 'EXP-1047', firstVisit: false },
  ] as const;
  const appointments = [
    { patient: patients[0], offset: -2, time: '09:00', durationMinutes: 45, mode: 'Presencial', reason: 'Consulta de seguimiento', status: 'completed', confirmed: true },
    { patient: patients[1], offset: 0, time: '09:45', durationMinutes: 45, mode: 'Presencial', reason: 'Primera consulta', status: 'scheduled', confirmed: true },
    { patient: patients[2], offset: 0, time: '11:00', durationMinutes: 30, mode: 'Teleconsulta', reason: 'Revisión de documentos', status: 'scheduled', confirmed: true },
    { patient: patients[3], offset: -1, time: '12:00', durationMinutes: 45, mode: 'Presencial', reason: 'Consulta de revisión', status: 'cancelled', confirmed: false },
    { patient: patients[4], offset: 1, time: '09:00', durationMinutes: 45, mode: 'Presencial', reason: 'Primera consulta', status: 'scheduled', confirmed: true },
    { patient: patients[5], offset: 1, time: '10:30', durationMinutes: 30, mode: 'Teleconsulta', reason: 'Consulta de seguimiento', status: 'scheduled', confirmed: false },
  ] as const;
  const teleconsultations = [
    appointments[2],
    { patient: patients[0], offset: -3, time: '15:30', durationMinutes: 30, mode: 'Teleconsulta', status: 'completed', confirmed: true },
    appointments[5],
    { patient: patients[3], offset: -1, time: '12:00', durationMinutes: 30, mode: 'Teleconsulta', status: 'cancelled', confirmed: false },
  ] as const;
  const appointmentStatus = (entry: Pick<DoctorDemoAppointment, 'status' | 'confirmed'>) => entry.status === 'completed'
    ? 'Atendida' : entry.status === 'cancelled' ? 'Cancelada' : entry.confirmed ? 'Confirmada' : 'Por confirmar';
  const fees = [
    { patient: patients[0], amountCents: 85000, offset: -1, paid: true, method: 'Tarjeta · ejemplo' },
    { patient: patients[1], amountCents: 120000, offset: -1, paid: true, method: 'Transferencia · ejemplo' },
    { patient: patients[2], amountCents: 65000, offset: 0, paid: false, method: 'Por definir' },
    { patient: patients[3], amountCents: 90000, offset: -2, paid: true, method: 'Tarjeta · ejemplo' },
    { patient: patients[4], amountCents: 85000, offset: 1, paid: false, method: 'Por definir' },
  ] as const;

  return {
    'professional-agenda': {
      intro: 'Tus consultas y su historial', searchPlaceholder: 'Buscar paciente o consulta',
      categories: ['Presencial', 'Teleconsulta'],
      metrics: [{ label: 'Citas', value: '6' }, { label: 'Próximas', value: '4' }, { label: 'Anteriores', value: '2' }],
      items: appointments.map((entry, index) => ({
        id: `demo-agenda-${index + 1}`, title: entry.patient.name, subtitle: entry.reason,
        meta: `${when(entry.offset, entry.time)} · ${entry.mode}`, icon: entry.mode === 'Presencial' ? 'calendar-outline' : 'videocam-outline',
        initials: entry.patient.initials, category: entry.mode,
        status: appointmentStatus(entry), statusTone: entry.status === 'cancelled' ? 'muted' : entry.confirmed ? 'teal' : 'amber',
        appointment: { date: addDays(today, entry.offset), time: entry.time, durationMinutes: entry.durationMinutes, mode: entry.mode, status: entry.status, confirmed: entry.confirmed },
        details: [
          { label: 'Paciente', value: entry.patient.name }, { label: 'Expediente', value: entry.patient.file },
          { label: 'Fecha', value: date(entry.offset) }, { label: 'Hora', value: `${entry.time} · ${entry.durationMinutes} min` },
          { label: 'Modalidad', value: entry.mode },
          { label: 'Estado', value: appointmentStatus(entry) },
          { label: 'Lugar', value: entry.mode === 'Presencial' ? 'Consultorio Roma · 302' : 'Consultorio virtual de ejemplo' },
          { label: 'Motivo', value: entry.reason },
        ],
      })),
    },
    'professional-patients': {
      intro: 'Pacientes de tu consultorio', searchPlaceholder: 'Buscar paciente o expediente',
      categories: ['En seguimiento', 'Primera visita'],
      metrics: [{ label: 'Pacientes', value: '6' }, { label: 'Seguimiento', value: '4' }, { label: 'Nuevos', value: '2' }],
      items: patients.map((patient, index) => ({
        id: `demo-patient-${patient.id}`, title: patient.name, subtitle: `${patient.age} años · ${patient.file}`,
        meta: patient.firstVisit ? `Primera visita · ${date(index === 1 ? 0 : 1)}` : `Última consulta · ${date(-index - 2)}`,
        icon: 'person-outline', initials: patient.initials,
        status: patient.firstVisit ? 'Primera visita' : 'En seguimiento', statusTone: patient.firstVisit ? 'muted' : 'teal',
        category: patient.firstVisit ? 'Primera visita' : 'En seguimiento',
        details: [
          { label: 'Paciente', value: patient.name }, { label: 'Edad', value: `${patient.age} años` },
          { label: 'Expediente', value: patient.file },
          { label: 'Atención', value: patient.firstVisit ? 'Primera visita' : 'Seguimiento en consulta' },
          { label: 'Próxima consulta', value: when(index > 3 ? 1 : 0, appointments[index].time) },
          { label: 'Documentos', value: patient.firstVisit ? '1 documento de ejemplo' : '3 documentos de ejemplo' },
          { label: 'Notas', value: 'Ficha ficticia disponible para trabajar el diseño del expediente.' },
        ],
      })),
    },
    'professional-teleconsult': {
      intro: 'Tu atención a distancia', searchPlaceholder: 'Buscar teleconsulta',
      categories: ['Próximas', 'Anteriores'],
      metrics: [{ label: 'Consultas', value: '4' }, { label: 'Próximas', value: '2' }, { label: 'Anteriores', value: '2' }],
      items: teleconsultations.map((entry, index) => ({
        id: `demo-teleconsult-${index + 1}`, title: entry.patient.name, subtitle: 'Consulta por videollamada',
        meta: when(entry.offset, entry.time), icon: 'videocam-outline', initials: entry.patient.initials,
        category: entry.status === 'scheduled' ? 'Próximas' : 'Anteriores', status: appointmentStatus(entry),
        statusTone: entry.status === 'cancelled' ? 'muted' : entry.confirmed ? 'teal' : 'amber',
        appointment: { date: addDays(today, entry.offset), time: entry.time, durationMinutes: entry.durationMinutes, mode: entry.mode, status: entry.status, confirmed: entry.confirmed },
        details: [
          { label: 'Paciente', value: entry.patient.name }, { label: 'Expediente', value: entry.patient.file },
          { label: 'Fecha', value: date(entry.offset) }, { label: 'Hora', value: `${entry.time} · ${entry.durationMinutes} min` },
          { label: 'Modalidad', value: 'Teleconsulta' }, { label: 'Sala', value: 'Sala de ejemplo' },
          { label: 'Estado', value: appointmentStatus(entry) },
          { label: 'Documentos', value: '2 documentos de ejemplo para revisar' },
        ],
      })),
    },
    'professional-follow-up': {
      intro: 'El seguimiento de tus pacientes', searchPlaceholder: 'Buscar paciente o seguimiento',
      categories: ['Pendiente', 'Al día'],
      metrics: [{ label: 'Seguimientos', value: '4' }, { label: 'Pendientes', value: '2' }, { label: 'Al día', value: '2' }],
      items: [
        { patient: patients[0], title: 'Revisión de documentos', offset: 0, pending: true, note: 'Documentos de ejemplo listos para revisar en consulta.' },
        { patient: patients[2], title: 'Confirmar próxima consulta', offset: 1, pending: true, note: 'La siguiente consulta de ejemplo está programada para mañana.' },
        { patient: patients[3], title: 'Expediente actualizado', offset: -1, pending: false, note: 'La ficha de demostración contiene los documentos de la última consulta.' },
        { patient: patients[5], title: 'Revisión registrada', offset: -2, pending: false, note: 'Actividad ficticia para mostrar el historial de seguimiento.' },
      ].map((entry, index) => ({
        id: `demo-follow-up-${index + 1}`, title: entry.patient.name, subtitle: entry.title,
        meta: `${date(entry.offset)} · ${entry.patient.file}`, icon: 'trending-up-outline', initials: entry.patient.initials,
        category: entry.pending ? 'Pendiente' : 'Al día', status: entry.pending ? 'Pendiente' : 'Al día', statusTone: entry.pending ? 'amber' : 'teal',
        details: [
          { label: 'Paciente', value: entry.patient.name }, { label: 'Expediente', value: entry.patient.file },
          { label: 'Actividad', value: entry.title }, { label: 'Fecha', value: date(entry.offset) },
          { label: 'Estado', value: entry.pending ? 'Pendiente de revisión' : 'Al día' },
          { label: 'Nota de ejemplo', value: entry.note },
        ],
      })),
    },
    'professional-office': {
      intro: 'Tus espacios de atención', searchPlaceholder: 'Buscar consultorio',
      categories: ['Presencial', 'Teleconsulta'],
      metrics: [{ label: 'Consultorios', value: '2' }, { label: 'Sala virtual', value: '1' }, { label: 'Modalidades', value: '2' }],
      items: [
        {
          id: 'demo-office-roma', title: 'Consultorio Roma', subtitle: 'Roma Norte · Ciudad de México',
          meta: 'Consultorio 302 · Piso 3', icon: 'business-outline', value: '09:00–14:00', status: 'Principal', statusTone: 'teal', category: 'Presencial',
          details: [
            { label: 'Nombre', value: 'Consultorio Roma' }, { label: 'Modalidad', value: 'Presencial' },
            { label: 'Ubicación', value: 'Roma Norte · Ciudad de México' }, { label: 'Espacio', value: 'Consultorio 302 · Piso 3' },
            { label: 'Días de atención', value: 'Lunes, miércoles y viernes' }, { label: 'Horario', value: '09:00–14:00' },
            { label: 'Servicios', value: 'Primera consulta y seguimiento · ejemplo' },
          ],
        },
        {
          id: 'demo-office-valle', title: 'Consultorio Del Valle', subtitle: 'Del Valle · Ciudad de México',
          meta: 'Consultorio 105 · Piso 1', icon: 'business-outline', value: '15:00–18:00', status: 'Secundario', statusTone: 'muted', category: 'Presencial',
          details: [
            { label: 'Nombre', value: 'Consultorio Del Valle' }, { label: 'Modalidad', value: 'Presencial' },
            { label: 'Ubicación', value: 'Del Valle · Ciudad de México' }, { label: 'Espacio', value: 'Consultorio 105 · Piso 1' },
            { label: 'Días de atención', value: 'Martes y jueves' }, { label: 'Horario', value: '15:00–18:00' },
            { label: 'Servicios', value: 'Consulta de revisión · ejemplo' },
          ],
        },
        {
          id: 'demo-office-virtual', title: 'Consultorio virtual', subtitle: 'Atención por videollamada',
          meta: 'Sala de demostración', icon: 'videocam-outline', value: '30 min', status: 'Ejemplo', statusTone: 'muted', category: 'Teleconsulta',
          details: [
            { label: 'Nombre', value: 'Consultorio virtual' }, { label: 'Modalidad', value: 'Teleconsulta' },
            { label: 'Duración', value: '30 minutos por consulta' }, { label: 'Horario', value: 'Lunes a viernes · 15:00–18:00' },
            { label: 'Sala', value: 'Sin enlace real en esta demostración' },
          ],
        },
      ],
    },
    'professional-insurers': {
      intro: 'Aseguradoras de tu consultorio', searchPlaceholder: 'Buscar aseguradora',
      categories: ['Registradas', 'En revisión'],
      metrics: [{ label: 'Aseguradoras', value: '4' }, { label: 'Registradas', value: '3' }, { label: 'En revisión', value: '1' }],
      items: [
        { name: 'AXA', initials: 'AX', plan: 'Gastos médicos mayores', pending: false },
        { name: 'GNP Seguros', initials: 'GN', plan: 'Gastos médicos mayores', pending: false },
        { name: 'MetLife', initials: 'ML', plan: 'Seguro de gastos médicos', pending: false },
        { name: 'Seguros Monterrey New York Life', initials: 'SM', plan: 'Gastos médicos mayores', pending: true },
      ].map((insurer, index) => ({
        id: `demo-insurer-${index + 1}`, title: insurer.name, subtitle: insurer.plan,
        meta: `Registro de ejemplo · ASE-00${index + 1}`, icon: 'shield-checkmark-outline', initials: insurer.initials,
        category: insurer.pending ? 'En revisión' : 'Registradas', status: insurer.pending ? 'En revisión' : 'Registrada', statusTone: insurer.pending ? 'amber' : 'teal',
        details: [
          { label: 'Aseguradora', value: insurer.name }, { label: 'Tipo de seguro', value: insurer.plan },
          { label: 'Referencia', value: `ASE-00${index + 1} · ejemplo` },
          { label: 'Estado de muestra', value: insurer.pending ? 'En revisión' : 'Registrada' },
          { label: 'Convenio', value: 'Sin validación real de convenio o cobertura' },
          { label: 'Documentos', value: '2 documentos de ejemplo' },
        ],
      })),
    },
    'professional-hospitals': {
      intro: 'Hospitales de tu perfil · datos de ejemplo', searchPlaceholder: 'Buscar hospital',
      categories: ['Consulta externa', 'Hospitalización'],
      metrics: [{ label: 'Hospitales', value: '4' }, { label: 'Consulta externa', value: '2' }, { label: 'Hospitalización', value: '2' }],
      items: [
        { name: 'Hospital San Gabriel', location: 'Roma Norte', city: 'Ciudad de México', area: 'Consulta externa' },
        { name: 'Hospital del Valle', location: 'Del Valle', city: 'Ciudad de México', area: 'Hospitalización' },
        { name: 'Hospital Santa Elena', location: 'Santa Fe', city: 'Ciudad de México', area: 'Consulta externa' },
        { name: 'Hospital Las Lomas', location: 'Interlomas', city: 'Estado de México', area: 'Hospitalización' },
      ].map((hospital, index) => ({
        id: `demo-hospital-${index + 1}`, title: hospital.name, subtitle: `${hospital.location} · ${hospital.city}`,
        meta: `Vinculación de ejemplo · HOS-00${index + 1}`, icon: 'business-outline',
        category: hospital.area, status: 'Ejemplo', statusTone: 'muted',
        details: [
          { label: 'Servicios de ejemplo', value: 'Consulta externa · Hospitalización · Estudios y laboratorio' },
          { label: 'Hospital', value: hospital.name }, { label: 'Ciudad', value: hospital.city },
          { label: 'Zona', value: hospital.location },
          { label: 'Área de muestra', value: `${hospital.area} · ejemplo` },
          { label: 'Referencia', value: `HOS-00${index + 1} · ejemplo` },
          { label: 'Vinculación', value: 'Datos de demostración; no acredita afiliación al hospital' },
          { label: 'Documentos', value: '2 documentos de ejemplo' },
          { label: 'Disponibilidad', value: 'Sin conexión a la agenda o los servicios del hospital' },
        ],
      })),
    },
    'professional-fees': {
      intro: 'El resumen de tus consultas', searchPlaceholder: 'Buscar paciente u honorario',
      categories: ['Pagados', 'Pendientes'],
      metrics: [
        { label: 'Cobrado', value: pesos(fees.reduce((sum, entry) => sum + (entry.paid ? entry.amountCents : 0), 0)) },
        { label: 'Pendiente', value: pesos(fees.reduce((sum, entry) => sum + (entry.paid ? 0 : entry.amountCents), 0)) },
        { label: 'Consultas', value: String(fees.length) },
      ],
      items: fees.map((entry, index) => ({
        id: `demo-fee-${index + 1}`, title: entry.patient.name, subtitle: index === 1 ? 'Primera consulta' : 'Consulta de seguimiento',
        meta: `${date(entry.offset)} · HON-00${index + 1}`, icon: 'receipt-outline', value: pesos(entry.amountCents),
        category: entry.paid ? 'Pagados' : 'Pendientes', status: entry.paid ? 'Pagado' : 'Pendiente', statusTone: entry.paid ? 'teal' : 'amber',
        details: [
          { label: 'Paciente', value: entry.patient.name }, { label: 'Referencia', value: `HON-00${index + 1} · ejemplo` },
          { label: 'Fecha de consulta', value: date(entry.offset) }, { label: 'Honorarios', value: pesos(entry.amountCents) },
          { label: 'Estado de muestra', value: entry.paid ? 'Pagado' : 'Pendiente' }, { label: 'Forma de pago de muestra', value: entry.method },
          { label: 'Operación', value: 'Registro ficticio; no genera un cobro ni un comprobante fiscal' },
        ],
      })),
    },
  };
}
