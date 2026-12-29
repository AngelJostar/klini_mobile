import type { DirectoryMapMarker, DirectoryMapViewport } from '../components/DirectoryMapCanvas.types';
import { normalizeSearch } from './navigation';
import type { PublicFacility } from './publicFacilities';
import { getHospitalContact } from './publicHospitalContacts';
import { latitudeAt, mapY, type MapSize } from './mapCallout';

export type { MapSize } from './mapCallout';
export const DEFAULT_PUBLIC_STATE = 'Ciudad de México';

const searchable = new WeakMap<PublicFacility, string>();
export function filterPublicFacilities(
  facilities: readonly PublicFacility[], kind: PublicFacility['kind'], state: string, query: string,
) {
  const words = normalizeSearch(query).split(' ').filter(Boolean);
  return facilities.filter(item => {
    if (item.kind !== kind || (state && item.state !== state)) return false;
    if (!words.length) return true;
    let text = searchable.get(item);
    if (!text) {
      const street = item.kind === 'hospital' ? getHospitalContact(item).address : item.address;
      text = normalizeSearch([item.name, item.municipality, item.state, street, item.postalCode, item.id].join(' '));
      searchable.set(item, text);
    }
    return words.every(word => text.includes(word));
  });
}

export function fitFacilities(items: readonly PublicFacility[], size: MapSize): DirectoryMapViewport {
  if (!items.length) return { latitude: 23.6, longitude: -102.55, zoom: 4 };
  let south = 90, north = -90, west = 180, east = -180;
  for (const item of items) {
    south = Math.min(south, item.latitude);
    north = Math.max(north, item.latitude);
    west = Math.min(west, item.longitude);
    east = Math.max(east, item.longitude);
  }
  const top = mapY(north), bottom = mapY(south);
  const scale = Math.min(
    Math.max(80, size.width - 110) / ((east - west) / 360),
    Math.max(80, size.height - 120) / (top - bottom),
  );
  return {
    latitude: latitudeAt((top + bottom) / 2), longitude: (west + east) / 2,
    zoom: Math.max(3, Math.min(16, Math.floor(Math.log2(scale / 256)))),
  };
}

type Group = { x: number; y: number; items: PublicFacility[] };
export type PublicMarkerGroup = { marker: DirectoryMapMarker; items: PublicFacility[] };

/** Only visible groups cross the WebView bridge, including when searching nationwide. */
export function publicMapGroups(
  facilities: readonly PublicFacility[], viewport: DirectoryMapViewport, size: MapSize, focusedId?: string,
): PublicMarkerGroup[] {
  const scale = 256 * 2 ** viewport.zoom;
  const centerY = mapY(viewport.latitude);
  // Keep enough room for each caption and stay inside the bridge's 100 marker limit on tablets.
  const gapX = Math.max(78, size.width / 9);
  const gapY = Math.max(58, size.height / 9);
  const groups: Group[] = [];
  for (const facility of facilities) {
    const x = (facility.longitude - viewport.longitude) / 360 * scale;
    if (Math.abs(x) > size.width / 2) continue;
    const y = (centerY - mapY(facility.latitude)) * scale;
    if (Math.abs(y) > size.height / 2) continue;
    const group = groups.find(other => Math.abs(x - other.x) < gapX && Math.abs(y - other.y) < gapY);
    if (group) group.items.push(facility);
    else groups.push({ x, y, items: [facility] });
  }
  return groups.map(({ items }) => {
    const focused = focusedId ? items.find(item => item.id === focusedId) : undefined;
    const point = focused ?? items[0];
    const grouped = !focused && items.length > 1;
    const marker: DirectoryMapMarker = {
      id: grouped ? 'cluster-' + point.id : point.id,
      kind: grouped ? 'cluster' : point.kind,
      name: grouped ? items.length + (point.kind === 'hospital' ? ' hospitales' : ' centros de consulta') : point.name,
      caption: point.name.replace(/^Hospital (General |Pediátrico |Materno Infantil )?(de |del |la )?/i, '').replace(/^C\.S\.T[- ]I{1,3} /i, ''),
      initials: grouped ? String(items.length) : '+',
      avatarColor: grouped ? '#082441' : '#007D79',
      latitude: point.latitude, longitude: point.longitude, selected: !!focused,
    };
    return { marker, items: focused ? [focused] : items };
  });
}
