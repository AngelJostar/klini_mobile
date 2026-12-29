import type { PublicFacility } from './publicFacilities';

type HospitalContact = { address: string; phone?: string };

// CLUES identifies the unit even when hospitals in the same area share a name.
// First published line, with area code 55 added to local eight-digit numbers.
// https://sersalud.cdmx.gob.mx/hospitales.php
// https://salud.cdmx.gob.mx/ver-mas/unidades/hospitales (Ticomán, Legaria, Ajusco Medio)
// https://salud.cdmx.gob.mx/ver-mas/unidades/clinicas (both toxicology hospitals)
const cdmxByClues: Readonly<Record<string, { phone: string; address?: string }>> = {
  DFIMB000026: { phone: '55 8976 5745' }, // Pediátrico Azcapotzalco
  DFIMB000031: { phone: '55 5394 0575' }, // Dr. Nicolás M. Cedillo
  DFIMB000183: { phone: '55 5554 1664' }, // Pediátrico Coyoacán
  DFIMB000410: { phone: '55 5551 0003' }, // Pediátrico San Juan de Aragón
  DFIMB000422: { phone: '55 5577 6707' }, // Pediátrico Villa
  DFIMB000434: { phone: '55 5306 2190' }, // Materno Infantil Cuautepec
  DFIMB000446: { phone: '55 5038 1700' }, // General de Ticomán
  DFIMB000451: { phone: '55 5577 8867' }, // General Villa
  DFIMB000760: { phone: '55 5650 2406' }, // Pediátrico Iztacalco
  DFIMB000830: { phone: '55 5685 3677' }, // Pediátrico Iztapalapa
  DFIMB000842: { phone: '55 5429 3460' }, // General Iztapalapa
  DFIMB001064: { phone: '55 5683 5108' }, // Materno Infantil Magdalena Contreras
  DFIMB001151: { phone: '55 5844 0649' }, // General Milpa Alta
  DFIMB001385: { phone: '55 5842 3602' }, // Materno Infantil Tláhuac
  DFIMB001694: { phone: '55 5676 2767' }, // Toxicológico Xochimilco
  DFIMB001706: { phone: '55 5676 0555' }, // Materno Pediátrico Xochimilco
  DFIMB001822: { phone: '55 5688 9131' }, // General Xoco
  DFIMB001921: { phone: '55 5782 9448' }, // Pediátrico Peralvillo
  DFIMB001933: { phone: '55 5702 0346' }, // Dr. Gregorio Salas Flores
  DFIMB002003: { phone: '55 5515 7920' }, // Pediátrico Tacubaya
  DFIMB002015: { phone: '55 5082 7642' }, // Pediátrico Legaria
  DFIMB002020: { phone: '55 5341 2601' }, // Dr. Rubén Leñero
  DFIMB002085: { phone: '55 5756 1259' }, // Toxicológico Venustiano Carranza
  DFIMB002090: { phone: '55 5795 6764' }, // Inguarán
  DFIMB002102: { phone: '55 5571 4057' }, // Pediátrico Moctezuma
  DFIMB002114: { phone: '55 5552 0844', address: 'Cecilio Robelo y Sur 103, Aeronáutica Militar' }, // General Balbuena
  DFIMB002266: { phone: '55 5850 0042' }, // Dr. Belisario Domínguez
  DFIMB002341: { phone: '55 5848 0870' }, // General Topilejo
  DFIMB002575: { phone: '55 1285 7104' }, // Dr. Enrique Cabrera
  DFIMB002650: { phone: '55 2635 3671' }, // Emiliano Zapata
  DFIMB002662: { phone: '55 5850 1011' }, // General Tláhuac
  DFIMB002674: { phone: '55 5446 7966' }, // General Ajusco Medio
};

export function getHospitalContact(facility: PublicFacility): HospitalContact {
  const contact = facility.kind === 'hospital' && facility.state === 'Ciudad de México'
    ? cdmxByClues[facility.id]
    : undefined;
  return { address: facility.address, ...contact };
}

export function publicHospitalMapContact(facility: PublicFacility): HospitalContact {
  const { address, phone } = getHospitalContact(facility);
  const [street, ...area] = address.split(', ');
  const district = [...new Set([...area, facility.municipality])].join(', ');
  return { address: [street, district, 'C.P. ' + facility.postalCode + ' · ' + facility.state].join('\n'), phone };
}
