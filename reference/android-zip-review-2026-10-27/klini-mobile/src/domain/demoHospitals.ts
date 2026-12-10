export type HospitalLogoKey = 'angeles' | 'medica-sur' | 'abc' | 'espanol';

export type DemoHospital = {
  id: string;
  name: string;
  location: string;
  description: string;
  website: string;
  logoKey: HospitalLogoKey;
};

// Real institutions used as demo references; inclusion does not establish coverage.
export const DEMO_HOSPITALS: readonly DemoHospital[] = [
  {
    id: 'hospital-angeles-pedregal',
    name: 'Hospital Ángeles Pedregal',
    location: 'Ciudad de México',
    description: 'Camino de Santa Teresa 1055-S, Héroes de Padierna, Ciudad de México, C.P. 10700.',
    website: 'https://hospitalangeles.com/hospital/pedregal',
    logoKey: 'angeles',
  },
  {
    id: 'hospital-medica-sur',
    name: 'Médica Sur',
    location: 'Ciudad de México',
    description: 'Puente de Piedra 150, Toriello Guerra, Ciudad de México.',
    website: 'https://www.medicasur.com.mx/contacto/',
    logoKey: 'medica-sur',
  },
  {
    id: 'hospital-abc-observatorio',
    name: 'Centro Médico ABC · Observatorio',
    location: 'Ciudad de México',
    description: 'Campus Observatorio: Sur 136 No. 116, Las Américas, Álvaro Obregón, Ciudad de México, C.P. 01120.',
    website: 'https://centromedicoabc.com/nuestras-ubicaciones/observatorio/',
    logoKey: 'abc',
  },
  {
    id: 'hospital-espanol',
    name: 'Hospital Español',
    location: 'Ciudad de México',
    description: 'Ejército Nacional 613, Granada, Miguel Hidalgo, Ciudad de México, C.P. 11520.',
    website: 'https://www.hespanol.com/',
    logoKey: 'espanol',
  },
];
