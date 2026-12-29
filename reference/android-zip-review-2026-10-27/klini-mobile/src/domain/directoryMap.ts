import type { Doctor } from './types';

export type DirectoryMapCity = 'cdmx' | 'guadalajara';
export type DirectoryMapViewport = { latitude: number; longitude: number; zoom: number };
export type DirectoryDoctorLocation = { latitude: number; longitude: number; cityId: DirectoryMapCity };

export const DIRECTORY_MAP_CITIES: readonly (DirectoryMapViewport & { id: DirectoryMapCity; label: string })[] = [
  { id: 'cdmx', label: 'Ciudad de México', latitude: 19.405, longitude: -99.168, zoom: 13 },
  { id: 'guadalajara', label: 'Guadalajara', latitude: 20.6763, longitude: -103.363, zoom: 14 },
];

const oldMateoAddress = 'Consultorio de ejemplo · Centro, Monterrey';
const mateoAddress = 'Consultorio de ejemplo · Centro, Guadalajara';

/** Project the original demo location without migrating or writing a saved doctor. */
export function directoryDoctorView(doctor: Doctor): Doctor {
  return doctor.id === 'doctor-mateo' && doctor.name === 'Dr. Mateo Solís'
    && doctor.city === 'Monterrey' && doctor.address === oldMateoAddress
    ? { ...doctor, city: 'Guadalajara', address: mateoAddress }
    : doctor;
}

// Illustrative locations only, tied to the exact demo identities and addresses.
// Edited or custom practices must not inherit a coordinate from another identity.
const locations: Readonly<Record<string, DirectoryDoctorLocation & { name: string; city: string; address: string }>> = {
  'doctor-elena': { name: 'Dra. Elena Ríos', city: 'Ciudad de México', address: 'Consultorio de ejemplo · Colonia Del Valle, CDMX', cityId: 'cdmx', latitude: 19.3868, longitude: -99.1679 },
  'doctor-ana': { name: 'Dra. Ana Mora', city: 'Ciudad de México', address: 'Consultorio de ejemplo · Colonia Roma, CDMX', cityId: 'cdmx', latitude: 19.4195, longitude: -99.1608 },
  'doctor-daniel': { name: 'Dr. Daniel Vega', city: 'Ciudad de México', address: 'Consultorio de ejemplo · Colonia Nápoles, CDMX', cityId: 'cdmx', latitude: 19.3954, longitude: -99.1748 },
  'doctor-lucia': { name: 'Dra. Lucía Torres', city: 'Guadalajara', address: 'Consultorio de ejemplo · Colonia Americana, Guadalajara', cityId: 'guadalajara', latitude: 20.6734, longitude: -103.3689 },
  'doctor-mateo': { name: 'Dr. Mateo Solís', city: 'Guadalajara', address: mateoAddress, cityId: 'guadalajara', latitude: 20.6792, longitude: -103.3570 },
  'doctor-vale': { name: 'Dra. Valeria Cruz', city: 'Ciudad de México', address: 'Consultorio de ejemplo · Colonia Condesa, CDMX', cityId: 'cdmx', latitude: 19.4113, longitude: -99.175 },
};

export function getDirectoryDoctorLocation(doctor: Doctor): DirectoryDoctorLocation | undefined {
  const view = directoryDoctorView(doctor), location = locations[view.id];
  if (!location || location.name !== view.name || location.city !== view.city || location.address !== view.address) return undefined;
  return { latitude: location.latitude, longitude: location.longitude, cityId: location.cityId };
}

// Only the unmodified demo identities have illustrative contact data.
const demoPractices: Readonly<Record<string, { street: string; phone: string }>> = {
  'doctor-elena': { street: 'Av. Coyoacán 104, consultorio 201', phone: '55 0000 0101' },
  'doctor-ana': { street: 'Calle de Colima 125, consultorio 302', phone: '55 0000 0102' },
  'doctor-daniel': { street: 'Calle Dakota 52, consultorio 403', phone: '55 0000 0103' },
  'doctor-lucia': { street: 'Av. Chapultepec 212, consultorio 104', phone: '33 0000 0104' },
  'doctor-mateo': { street: 'Av. Juárez 320, consultorio 205', phone: '33 0000 0105' },
  'doctor-vale': { street: 'Av. Veracruz 48, consultorio 106', phone: '55 0000 0106' },
};

export function getDoctorMapContact(doctor: Doctor) {
  const practice = getDirectoryDoctorLocation(doctor) && demoPractices[doctor.id];
  if (!practice) return { address: doctor.address };
  const area = directoryDoctorView(doctor).address.replace('Consultorio de ejemplo · ', '');
  return { address: practice.street + '\n' + area, phone: practice.phone };
}

/** Choose a demo city from the filtered results; no location permission or tracking. */
export function directoryMapInitialViewport(doctors: readonly Doctor[]): DirectoryMapViewport {
  const location = doctors.map(getDirectoryDoctorLocation).find(item => !!item);
  const city = DIRECTORY_MAP_CITIES.find(item => item.id === location?.cityId) ?? DIRECTORY_MAP_CITIES[0];
  return { latitude: city.latitude, longitude: city.longitude, zoom: city.zoom };
}
