import { createAiSubscription } from './aiSubscription';
import type { AppState, Doctor } from "./types";

const isoDay = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
const relativeDay = (now: Date, offset: number) => {
  const date = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + offset,
    12,
  );
  return isoDay(date);
};

export const DEMO_DOCTORS: Doctor[] = [
  {
    id: "doctor-elena",
    name: "Dra. Elena Ríos",
    specialty: "Medicina general",
    city: "Ciudad de México",
    address: "Consultorio de ejemplo · Colonia Del Valle, CDMX",
    price: 650,
    rating: 4.8,
    reviewCount: 24,
    experience: 12,
    bio: "Perfil ficticio para explorar la búsqueda, la agenda y el seguimiento de consultas. No representa a una profesional real.",
    insurers: ["Aseguradora de ejemplo"],
    modalities: ["Presencial", "Teleconsulta"],
    initials: "ER",
    avatarColor: "#DDF3EF",
  },
  {
    id: "doctor-ana",
    name: "Dra. Ana Mora",
    specialty: "Dermatología",
    city: "Ciudad de México",
    address: "Consultorio de ejemplo · Colonia Roma, CDMX",
    price: 950,
    rating: 4.7,
    reviewCount: 18,
    experience: 9,
    bio: "Especialista ficticia. Disponibilidad, experiencia y honorarios son datos de demostración.",
    insurers: ["Aseguradora de ejemplo", "Protección Salud Demo"],
    modalities: ["Presencial", "Teleconsulta"],
    initials: "AM",
    avatarColor: "#E5EDFA",
  },
  {
    id: "doctor-daniel",
    name: "Dr. Daniel Vega",
    specialty: "Cardiología",
    city: "Ciudad de México",
    address: "Consultorio de ejemplo · Colonia Nápoles, CDMX",
    price: 1200,
    rating: 4.9,
    reviewCount: 31,
    experience: 15,
    bio: "Perfil de demostración para organizar citas de cardiología. Los datos no corresponden a un servicio disponible.",
    insurers: ["Protección Salud Demo"],
    modalities: ["Presencial"],
    initials: "DV",
    avatarColor: "#F4E8E6",
  },
  {
    id: "doctor-lucia",
    name: "Dra. Lucía Torres",
    specialty: "Pediatría",
    city: "Guadalajara",
    address: "Consultorio de ejemplo · Colonia Americana, Guadalajara",
    price: 800,
    rating: 4.8,
    reviewCount: 22,
    experience: 11,
    bio: "Profesional ficticia para demostrar la reserva para otra persona y la consulta de horarios.",
    insurers: ["Aseguradora de ejemplo"],
    modalities: ["Presencial", "Teleconsulta"],
    initials: "LT",
    avatarColor: "#F4EFDC",
  },
  {
    id: "doctor-mateo",
    name: "Dr. Mateo Solís",
    specialty: "Nutrición",
    city: "Monterrey",
    address: "Consultorio de ejemplo · Centro, Monterrey",
    price: 700,
    rating: 4.6,
    reviewCount: 16,
    experience: 7,
    bio: "Perfil ficticio de nutrición. Esta aplicación de demostración no proporciona recomendaciones clínicas.",
    insurers: [],
    modalities: ["Teleconsulta"],
    initials: "MS",
    avatarColor: "#E8E3F2",
  },
  {
    id: "doctor-vale",
    name: "Dra. Valeria Cruz",
    specialty: "Psicología",
    city: "Ciudad de México",
    address: "Consultorio de ejemplo · Colonia Condesa, CDMX",
    price: 850,
    rating: 4.9,
    reviewCount: 27,
    experience: 10,
    bio: "Perfil ficticio para probar la preparación de teleconsultas y el registro de seguimiento.",
    insurers: ["Protección Salud Demo"],
    modalities: ["Presencial", "Teleconsulta"],
    initials: "VC",
    avatarColor: "#E1EEF1",
  },
];

/** All identities, clinical content, ratings and insurance information are fictional. */
export function createDemoState(now: Date = new Date()): AppState {
  const createdAt = now.toISOString();
  return {
    schemaVersion: 1,
    aiSubscription: createAiSubscription(true, undefined, now.getTime()),
    profile: {
      id: "patient-sofia",
      name: "Sofía Martínez",
      birthDate: "1992-04-12",
      sex: "Femenino",
      bloodType: "O positivo",
      email: "sofia@example.com",
      phone: "+52 55 0000 0000",
      allergies: "Penicilina · dato de ejemplo",
      emergencyName: "Contacto de ejemplo",
      emergencyPhone: "+52 55 0000 0001",
    },
    doctors: DEMO_DOCTORS.map((doctor) => ({
      ...doctor,
      insurers: [...doctor.insurers],
      modalities: [...doctor.modalities],
    })),
    appointments: [
      {
        id: "appointment-demo-tele",
        doctorId: "doctor-elena",
        date: relativeDay(now, 1),
        time: "10:30",
        mode: "Teleconsulta",
        patientId: "patient-sofia",
        patientName: "Sofía Martínez",
        reason: "Revisión general de ejemplo",
        visitType: "Seguimiento",
        paymentMethod: "Particular",
        status: "scheduled",
        createdAt,
        notes:
          "Cita ficticia. La sala de demostración no conecta con un profesional.",
      },
      {
        id: "appointment-demo-presencial",
        doctorId: "doctor-ana",
        date: relativeDay(now, 3),
        time: "12:00",
        mode: "Presencial",
        patientId: "patient-sofia",
        patientName: "Sofía Martínez",
        reason: "Consulta de ejemplo",
        visitType: "Primera vez",
        paymentMethod: "Particular",
        status: "scheduled",
        createdAt,
      },
      {
        id: "appointment-demo-previous",
        doctorId: "doctor-elena",
        date: relativeDay(now, -14),
        time: "09:30",
        mode: "Presencial",
        patientId: "patient-sofia",
        patientName: "Sofía Martínez",
        reason: "Revisión general de ejemplo",
        visitType: "Primera vez",
        paymentMethod: "Particular",
        status: "completed",
        createdAt,
        notes: "Registro ficticio de consulta anterior.",
      },
    ],
    policies: [
      {
        id: "policy-demo",
        insurer: "Aseguradora de ejemplo",
        number: "DEMO-2026-001",
        holder: "Sofía Martínez",
        startDate: relativeDay(now, -30),
        endDate: relativeDay(now, 335),
        coverage:
          "Información de ejemplo. La cobertura debe confirmarse con la aseguradora y el consultorio.",
        phone: "+52 55 0000 0002",
        notes: "Póliza ficticia; no acredita cobertura ni autoriza pagos.",
      },
    ],
    claims: [
      {
        id: "claim-demo",
        policyId: "policy-demo",
        date: relativeDay(now, -7),
        amount: 650,
        concept: "Consulta de ejemplo",
        status: "draft",
        folio: "LOCAL-DEMO-001",
        notes:
          "Borrador local de demostración. No se ha enviado a una aseguradora.",
      },
    ],
    records: [
      {
        id: "record-demo-consulta",
        type: "Consulta",
        title: "Consulta general",
        date: relativeDay(now, -14),
        doctorName: "Dra. Elena Ríos · ejemplo",
        description:
          "Registro ficticio de una consulta previa. Puedes editarlo o adjuntar tu propio documento.",
      },
      {
        id: "record-demo-estudio",
        type: "Estudio",
        title: "Biometría hemática",
        date: relativeDay(now, -16),
        doctorName: "Laboratorio de ejemplo",
        description:
          "Documento de ejemplo. No contiene resultados clínicos ni interpretaciones.",
      },
      {
        id: "record-demo-receta",
        type: "Receta",
        title: "Receta de ejemplo",
        date: relativeDay(now, -14),
        doctorName: "Dra. Elena Ríos · ejemplo",
        description: "Registro de demostración; no es una prescripción válida.",
      },
      {
        id: "record-demo-vacuna",
        type: "Vacuna",
        title: "Vacuna contra influenza",
        date: relativeDay(now, -30),
        doctorName: "Añadido por ti · ejemplo",
        description:
          "Aplicación ficticia para mostrar el registro de vacunación; no acredita una dosis administrada.",
      },
    ],
    medications: [
      {
        id: "medication-demo",
        name: "Medicamento de ejemplo",
        dose: "Consulta tu receta",
        frequency: "Según indicación de tu profesional",
        startDate: relativeDay(now, -14),
        active: true,
      },
    ],
    messages: [
      {
        id: "message-demo",
        appointmentId: "appointment-demo-tele",
        author: "system",
        text: "Esta es una cita de demostración. Puedes preparar cámara y micrófono; no se conectará a un médico real.",
        createdAt,
      },
    ],
    favorites: ["doctor-elena"],
    settings: { reminders: false, biometricLock: false, meetingBaseUrl: "" },
  };
}

/** A real person's space on this phone: no examples, only what they capture. */
export function createEmptyState(ownerId: string, name: string): AppState {
  const demo = createDemoState();
  return {
    schemaVersion: 1,
    profile: { id: ownerId, name, birthDate: "", sex: "", bloodType: "", email: "", phone: "", allergies: "", emergencyName: "", emergencyPhone: "" },
    doctors: [], appointments: [], policies: [], claims: [], records: [], medications: [], messages: [], favorites: [],
    settings: demo.settings,
  };
}
