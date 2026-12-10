import { DEMO_HOSPITALS, type DemoHospital } from './demoHospitals';
import { directoryDoctorView, directoryMapInitialViewport, type DirectoryDoctorLocation, type DirectoryMapViewport } from './directoryMap';
import type { Doctor } from './types';

export type InsuranceNetworkTab = 'doctors' | 'hospitals';

export const INSURANCE_HOSPITAL_SERVICES = ['Urgencias', 'Hospitalización', 'Laboratorio', 'Imagenología', 'Cirugía'] as const;
export type InsuranceHospitalService = typeof INSURANCE_HOSPITAL_SERVICES[number];
export type InsuranceNetworkHospital = DemoHospital & { services: readonly InsuranceHospitalService[] };
export type InsuranceDoctorFilters = { query?: string; specialty?: string };
export type InsuranceHospitalFilters = { query?: string; service?: InsuranceHospitalService | 'all' };

export const INSURANCE_NETWORK_DEMO_NOTE = 'Ubicaciones y filtros de servicios de ejemplo. Confirma la red, los servicios y la cobertura con tu aseguradora.';

// These tags exercise the demo filter; they do not represent a verified service
// directory, an insurer agreement, availability or an authorization of coverage.
const demoServices: Readonly<Record<string, readonly InsuranceHospitalService[]>> = {
  'hospital-angeles-pedregal': ['Urgencias', 'Hospitalización', 'Imagenología', 'Cirugía'],
  'hospital-medica-sur': ['Urgencias', 'Hospitalización', 'Laboratorio', 'Imagenología'],
  'hospital-abc-observatorio': ['Urgencias', 'Laboratorio', 'Imagenología', 'Cirugía'],
  'hospital-espanol': ['Urgencias', 'Hospitalización', 'Laboratorio'],
};

export const INSURANCE_NETWORK_HOSPITALS: readonly InsuranceNetworkHospital[] = DEMO_HOSPITALS.map(hospital => ({
  ...hospital,
  services: Object.hasOwn(demoServices, hospital.id) ? [...demoServices[hospital.id]] : [],
}));

/** Matching ignores accents, case and repeated whitespace, while retaining all search terms. */
export function insuranceNetworkSearchKey(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('es').trim().replace(/\s+/g, ' ');
}

function matchesQuery(value: string, query = ''): boolean {
  const search = insuranceNetworkSearchKey(value);
  return insuranceNetworkSearchKey(query).split(' ').every(term => search.includes(term));
}

/** Project only the untouched original demo address; saved doctor data is never rewritten. */
export function filterInsuranceDoctors(doctors: readonly Doctor[], filters: InsuranceDoctorFilters = {}): Doctor[] {
  const specialty = insuranceNetworkSearchKey(filters.specialty ?? '');
  return doctors.map(directoryDoctorView).filter(doctor => (
    (!specialty || specialty === 'all' || insuranceNetworkSearchKey(doctor.specialty) === specialty)
    && matchesQuery(`${doctor.name} ${doctor.specialty} ${doctor.city} ${doctor.address}`, filters.query)
  ));
}

export function insuranceDoctorSpecialties(doctors: readonly Doctor[]): string[] {
  return [...new Set(doctors.map(doctor => doctor.specialty).filter(value => !!value.trim()))]
    .sort((left, right) => left.localeCompare(right, 'es', { sensitivity: 'base' }));
}

export function filterInsuranceHospitals(hospitals: readonly InsuranceNetworkHospital[], filters: InsuranceHospitalFilters = {}): InsuranceNetworkHospital[] {
  return hospitals.filter(hospital => (
    (!filters.service || filters.service === 'all' || hospital.services.includes(filters.service))
    && matchesQuery(`${hospital.name} ${hospital.location} ${hospital.description} ${hospital.services.join(' ')}`, filters.query)
  ));
}

// Approximate illustrative points around the existing demo addresses. The guard
// prevents an edited/custom institution from inheriting another hospital's point.
const hospitalLocations: readonly (DirectoryDoctorLocation & Pick<DemoHospital, 'id' | 'name' | 'location' | 'description'>)[] = [
  { id: 'hospital-angeles-pedregal', name: 'Hospital Ángeles Pedregal', location: 'Ciudad de México', description: 'Camino de Santa Teresa 1055-S, Héroes de Padierna, Ciudad de México, C.P. 10700.', cityId: 'cdmx', latitude: 19.3004, longitude: -99.2200 },
  { id: 'hospital-medica-sur', name: 'Médica Sur', location: 'Ciudad de México', description: 'Puente de Piedra 150, Toriello Guerra, Ciudad de México.', cityId: 'cdmx', latitude: 19.2981, longitude: -99.1518 },
  { id: 'hospital-abc-observatorio', name: 'Centro Médico ABC · Observatorio', location: 'Ciudad de México', description: 'Campus Observatorio: Sur 136 No. 116, Las Américas, Álvaro Obregón, Ciudad de México, C.P. 01120.', cityId: 'cdmx', latitude: 19.4000, longitude: -99.2037 },
  { id: 'hospital-espanol', name: 'Hospital Español', location: 'Ciudad de México', description: 'Ejército Nacional 613, Granada, Miguel Hidalgo, Ciudad de México, C.P. 11520.', cityId: 'cdmx', latitude: 19.4405, longitude: -99.2016 },
];

export function getInsuranceHospitalLocation(hospital: DemoHospital): DirectoryDoctorLocation | undefined {
  const point = hospitalLocations.find(location => location.id === hospital.id
    && location.name === hospital.name && location.location === hospital.location
    && location.description === hospital.description);
  return point ? { latitude: point.latitude, longitude: point.longitude, cityId: point.cityId } : undefined;
}

/** Frame only catalog examples; this never reads or requests the patient's location. */
export function insuranceNetworkInitialViewport(tab: InsuranceNetworkTab, doctors: readonly Doctor[] = [], hospitals: readonly DemoHospital[] = INSURANCE_NETWORK_HOSPITALS): DirectoryMapViewport {
  if (tab === 'doctors') return directoryMapInitialViewport(doctors);
  const points = hospitals.map(getInsuranceHospitalLocation).filter((point): point is DirectoryDoctorLocation => !!point);
  if (!points.length) return { latitude: 19.375, longitude: -99.185, zoom: 11 };
  if (points.length === 1) return { latitude: points[0].latitude, longitude: points[0].longitude, zoom: 14 };
  const latitudes = points.map(point => point.latitude), longitudes = points.map(point => point.longitude);
  return {
    latitude: (Math.min(...latitudes) + Math.max(...latitudes)) / 2,
    longitude: (Math.min(...longitudes) + Math.max(...longitudes)) / 2,
    zoom: 11,
  };
}
