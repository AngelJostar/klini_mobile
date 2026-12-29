import { getInsuranceHospitalLocation, type InsuranceNetworkHospital } from './insuranceNetwork';

type InsuranceHospitalContact = { address: string; phone?: string };

// General switchboards for the specific campuses, not emergency or appointment lines.
const contacts: Readonly<Record<string, InsuranceHospitalContact>> = {
  // https://hospitalangeles.com/hospital/pedregal
  // https://hospitalangeles.com/aviso-de-privacidad
  'hospital-angeles-pedregal': {
    address: 'Camino de Santa Teresa 1055-S,\nHéroes de Padierna, La Magdalena Contreras,\nC.P. 10700, Ciudad de México',
    phone: '55 5449 5500',
  },
  // https://www.medicasur.com.mx/contacto/
  // https://www.medicasur.com.mx/ms-intl/formulario-de-contacto.html
  'hospital-medica-sur': {
    address: 'Puente de Piedra 150,\nToriello Guerra, Tlalpan,\nC.P. 14050, Ciudad de México',
    phone: '55 5424 7200',
  },
  // https://centromedicoabc.com/nuestras-ubicaciones/observatorio/
  'hospital-abc-observatorio': {
    address: 'Sur 136 No. 116,\nLas Américas, Álvaro Obregón,\nC.P. 01120, Ciudad de México',
    phone: '55 5230 8000',
  },
  // https://www.hespanol.com/
  'hospital-espanol': {
    address: 'Ejército Nacional 613,\nGranada, Miguel Hidalgo,\nC.P. 11520, Ciudad de México',
    phone: '55 5255 9600',
  },
};

export function getInsuranceHospitalContact(hospital: InsuranceNetworkHospital): InsuranceHospitalContact {
  // Reuse the map's identity check so edits cannot inherit a different campus's contact.
  const contact = getInsuranceHospitalLocation(hospital) && contacts[hospital.id];
  return contact ? { ...contact } : { address: hospital.description };
}
