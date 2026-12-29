/** Public facility locations from the Secretaría de Salud's CLUES snapshot. */
export const PUBLIC_FACILITIES_SOURCE = 'https://www.dgis.salud.gob.mx/contenidos/intercambio/clues_gobmx.html';
export const PUBLIC_FACILITIES_DATE = 'Septiembre de 2026';

export type PublicFacility = {
  id: string;
  kind: 'hospital' | 'clinic';
  name: string;
  state: string;
  municipality: string;
  address: string;
  postalCode: string;
  latitude: number;
  longitude: number;
};

type FacilityRow = [string, PublicFacility['kind'], string, string, string, string, string, number, number];
let facilities: readonly PublicFacility[] | undefined;

export function getPublicFacilities(): readonly PublicFacility[] {
  if (!facilities) {
    // Load the bundled JSON only when the public network is first opened.
    const rows: FacilityRow[] = require('../data/imssBienestar.json');
    facilities = rows.map(([id, kind, name, state, municipality, address, postalCode, latitude, longitude]) =>
      ({ id, kind, name, state, municipality, address, postalCode, latitude, longitude }));
  }
  return facilities;
}
