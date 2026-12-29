export type Mode = "Presencial" | "Teleconsulta";
export type AppointmentStatus = "scheduled" | "completed" | "cancelled";
export interface Patient {
  id: string;
  name: string;
  birthDate: string;
  sex: string;
  bloodType: string;
  email: string;
  phone: string;
  allergies: string;
  emergencyName: string;
  emergencyPhone: string;
}
export interface Doctor {
  id: string;
  name: string;
  specialty: string;
  city: string;
  address: string;
  price: number;
  rating: number;
  reviewCount: number;
  experience: number;
  bio: string;
  insurers: string[];
  modalities: Mode[];
  initials: string;
  avatarColor: string;
}
export interface Appointment {
  id: string;
  doctorId: string;
  date: string;
  time: string;
  mode: Mode;
  patientName: string;
  patientId?: string;
  reason: string;
  visitType: "Primera vez" | "Seguimiento";
  paymentMethod: "Particular" | "Seguro";
  insuranceId?: string;
  status: AppointmentStatus;
  createdAt: string;
  notes?: string;
  meetingUrl?: string;
  reminderId?: string;
}
export interface Policy {
  id: string;
  insurer: string;
  number: string;
  holder: string;
  startDate: string;
  endDate: string;
  coverage: string;
  phone: string;
  notes: string;
}
export interface Claim {
  id: string;
  policyId: string;
  date: string;
  amount: number;
  concept: string;
  status: "draft" | "submitted" | "review" | "resolved";
  folio: string;
  notes?: string;
}
export interface Attachment {
  uri: string;
  name: string;
  mimeType: string;
}
export const clinicalRecordTypes = [
  "Consulta", "Receta", "Medicamento", "Laboratorio", "Parámetro corporal", "Documento",
  "Estudio de imagen", "Vacuna", "Nota de evolución", "Procedimiento", "Hospitalización",
  // Retained for stored records and existing entry points.
  "Estudio", "Nota", "Alergia", "Antecedente",
] as const;
export interface ClinicalRecord {
  id: string;
  type: typeof clinicalRecordTypes[number];
  title: string;
  date: string;
  doctorName: string;
  time?: string;
  specialty?: string;
  institution?: string;
  reason?: string;
  /** Primary manual association, also used by older records. */
  condition?: string;
  /** All manual associations, primary first. */
  conditions?: string[];
  pinned?: boolean;
  description: string;
  attachment?: Attachment;
}
export interface Medication {
  id: string;
  name: string;
  dose: string;
  frequency: string;
  startDate: string;
  endDate?: string;
  active: boolean;
}
export interface Message {
  id: string;
  appointmentId: string;
  author: "patient" | "doctor" | "system";
  text: string;
  createdAt: string;
}
export interface Settings {
  appleHealth?: import('./appleHealth').AppleHealthPreferences;
  reminders: boolean;
  biometricLock: boolean;
  meetingBaseUrl: string;
}
export interface AppState {
  integralServiceRequests?: import('./integralServices').IntegralServiceRequest[];
  parameterSources?: import('./parameterSources').ParameterSourceSelections;
  heartRateSource?: import('./heartRateSource').HeartRateSourceSelection;
  linkedHealthDevices?: import('./linkedHealthDevices').LinkedHealthDevice[];
  subscriptionPlan?: import('./subscriptionPlan').SubscriptionPlan;
  pharmacy?: import('./pharmacy').PharmacyState;
  medicationReminderDemoVersion?: 1;
  medicationCare?: import('./medicationCare').MedicationCare;
  aiSubscription?: import('./aiSubscription').AiSubscription;
  family?: { ownerId: string; profiles: Record<string, ProfileScope> };
  wallet?: import('./wallet').Wallet;
  schemaVersion: 1;
  profile: Patient;
  doctors: Doctor[];
  appointments: Appointment[];
  policies: Policy[];
  claims: Claim[];
  records: ClinicalRecord[];
  medications: Medication[];
  messages: Message[];
  favorites: string[];
  settings: Settings;
}
export type ProfessionalProfileDescriptor =
  | Readonly<Omit<import('./managedProfiles').ManagedDoctorProfile, 'verification'>>
  | Readonly<Omit<import('./managedProfiles').ManagedLicensedProfile, 'verification'>>
  | Readonly<Omit<import('./managedProfiles').LegacyManagedProfessionalProfile, 'verification'>>;
export type ProfileScope = Pick<AppState, 'profile' | 'appointments' | 'policies' | 'claims' | 'records' | 'medications' | 'messages' | 'favorites' | 'aiSubscription' | 'medicationCare' | 'pharmacy' | 'linkedHealthDevices' | 'heartRateSource' | 'parameterSources' | 'integralServiceRequests'> & { kind: string; professional?: ProfessionalProfileDescriptor };
export type NewAppointment = Omit<Appointment, "id" | "createdAt">;
export interface StoreContext {
  addIntegralServiceRequestPersisted: (input: import('./integralServices').IntegralServiceRequestInput) => Promise<import('./integralServices').IntegralServiceRequest>;
  setParameterSourcePersisted: (kind: import('./bodyParameters').BodyParameterKind, selection: import('./parameterSources').ParameterSourceSelection, targetProfileId?: string) => Promise<void>;
  setHeartRateSourcePersisted: (selection: import('./heartRateSource').HeartRateSourceSelection, targetProfileId?: string) => Promise<void>;
  linkHealthDevicePersisted: (device: import('./linkedHealthDevices').LinkedHealthDevice, targetProfileId?: string) => Promise<void>;
  unlinkHealthDevicePersisted: (id: string, targetProfileId?: string) => Promise<void>;
  setPharmacyCartPersisted: (cart: import('./pharmacy').CartLine[]) => Promise<void>;
  createPharmacyDemoOrderPersisted: (input: import('./pharmacy').PharmacyDemoOrderInput) => Promise<string>;
  requestPharmacyProgramPersisted: (programId: string) => Promise<void>;
  cancelPharmacyDemoOrderPersisted: (id: string) => Promise<void>;
  togglePharmacyFavoritePersisted: (id: string) => Promise<void>;
  ownerProfile: Patient;
  /** Runtime generation; never serialized into patient data. */
  sessionEpoch: number;
  profileKind: string;
  professionalProfile?: ProfessionalProfileDescriptor;
  selectProfile: (profile?: import('../state/managedProfiles').ManagedProfile) => Promise<void>;
  editFamilyProfile: (id: string, patch: Partial<Patient> & { kind?: string }) => Promise<void>;
  rechargeWallet: (amount: number) => Promise<void>;
  setAiSubscription: (active: boolean) => Promise<void>;
  upgradeSubscription: (quote: import('./subscriptionPlan').SubscriptionUpgradeQuote) => Promise<void>;
  state: AppState;
  ready: boolean;
  storageError: string | null;
  updateProfile: (p: Partial<Patient>) => void;
  addAppointment: (a: NewAppointment) => string;
  updateAppointment: (id: string, p: Partial<Appointment>) => void;
  addPolicy: (p: Omit<Policy, "id">) => string;
  updatePolicy: (id: string, p: Partial<Policy>) => void;
  deletePolicy: (id: string) => void;
  addClaim: (c: Omit<Claim, "id" | "folio">) => string;
  updateClaim: (id: string, p: Partial<Claim>) => void;
  deleteClaim: (id: string) => void;
  addRecord: (r: Omit<ClinicalRecord, "id">) => string;
  addRecordPersisted: (r: Omit<ClinicalRecord, "id">) => Promise<string>;
  setRecordPinnedPersisted: (id: string, pinned: boolean) => Promise<void>;
  updateRecord: (id: string, p: Partial<ClinicalRecord>) => void;
  deleteRecord: (id: string) => void;
  addMedication: (m: Omit<Medication, "id">) => string;
  addMedicationPersisted: (m: Omit<Medication, "id">) => Promise<string>;
  updateMedication: (id: string, p: Partial<Medication>) => void;
  deleteMedication: (id: string) => void;
  updateMedicationPersisted: (id: string, p: Partial<Medication>) => Promise<void>;
  deleteMedicationPersisted: (id: string) => Promise<void>;
  saveMedicationTreatment: (input: Omit<import('./medicationCare').MedicationTreatment, 'id'>, id?: string) => Promise<string>;
  saveMedicationTreatmentWithMedication: (input: Omit<import('./medicationCare').MedicationTreatment, 'id'>, medication: Omit<Medication, 'id'>, treatmentId?: string) => Promise<string>;
  saveMedicationTake: (input: Omit<import('./medicationCare').MedicationTake, 'id'>, id?: string) => Promise<string>;
  saveMedicationAlert: (input: Omit<import('./medicationCare').MedicationAlert, 'id'>, id?: string) => Promise<string>;
  deleteMedicationTake: (id: string) => Promise<void>;
  deleteMedicationAlert: (id: string) => Promise<void>;
  setMedicationTreatmentAlertsEnabled: (treatmentId: string, enabled: boolean) => Promise<void>;
  acknowledgeMedicationReminder: (alertId: string, date: string, time: string, status: 'taken' | 'skipped', occurrenceKey?: string) => Promise<void>;
  addMessage: (m: Omit<Message, "id" | "createdAt">) => void;
  toggleFavorite: (id: string) => void;
  updateSettings: (s: Partial<Settings>) => void;
  resetDemo: () => Promise<void>;
}
