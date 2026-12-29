import type { DirectoryMapViewport } from './directoryMap';

export type MapPoint = Pick<DirectoryMapViewport, 'latitude' | 'longitude'>;
export type MapSize = { width: number; height: number };

// Web Mercator, in fractions of the world, as used by the Leaflet canvas.
export const mapY = (latitude: number) => Math.asinh(Math.tan(latitude * Math.PI / 180)) / (2 * Math.PI);
export const latitudeAt = (y: number) => Math.atan(Math.sinh(y * 2 * Math.PI)) * 180 / Math.PI;

const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));

/** Make space for the measured card without changing the user's saved camera or zoom. */
export function mapCalloutLayout(
  viewport: DirectoryMapViewport, size: MapSize, point: MapPoint | undefined, measuredHeight: number,
) {
  const width = Math.min(254, size.width - 20);
  const gap = 47 + 12; // Leaflet marker anchor + clearance for the tip.
  const maxHeight = Math.max(80, size.height - (point ? gap + 34 : 20));
  const height = Math.min(measuredHeight, maxHeight);
  if (!point) return {
    viewport, width, maxHeight, left: (size.width - width) / 2, top: (size.height - height) / 2, tip: null,
  };
  const scale = 256 * 2 ** viewport.zoom;
  const x = size.width / 2 + (point.longitude - viewport.longitude) / 360 * scale;
  const y = size.height / 2 + (mapY(viewport.latitude) - mapY(point.latitude)) * scale;
  const targetX = clamp(x, 36, size.width - 36);
  const targetY = clamp(y, height + gap + 10, size.height - 24);
  const left = clamp(targetX - width / 2, 10, size.width - width - 10);
  return {
    viewport: x === targetX && y === targetY ? viewport : {
      zoom: viewport.zoom,
      longitude: viewport.longitude - (targetX - x) * 360 / scale,
      latitude: latitudeAt(mapY(viewport.latitude) + (targetY - y) / scale),
    },
    width, maxHeight, left, top: targetY - gap - height, tip: targetX - left,
  };
}

export function callUrl(phone?: string) {
  const number = phone?.replace(/ /g, '');
  return number && /^\d{10}$/.test(number) ? 'tel:+52' + number : undefined;
}

export function directionsUrl(destination: MapPoint | string) {
  const target = typeof destination === 'string'
    ? destination.replace(/\s+/g, ' ').trim()
    : destination.latitude + ',' + destination.longitude;
  return 'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(target);
}
