export type DirectoryMapViewport = { latitude: number; longitude: number; zoom: number };
export type DirectoryMapMarker = {
  id: string;
  name: string;
  kind?: 'doctor' | 'hospital' | 'clinic' | 'cluster';
  caption?: string;
  photoUri?: string;
  initials: string;
  avatarColor: string;
  latitude: number;
  longitude: number;
  selected?: boolean;
  favorite?: boolean;
};
export type DirectoryMapCanvasProps = {
  accessibilityLabel?: string;
  markers: readonly DirectoryMapMarker[];
  viewport: DirectoryMapViewport;
  onMarkerPress: (id: string) => void;
  onViewportChange: (viewport: DirectoryMapViewport) => void;
  onReady?: () => void;
  onError?: (message: string) => void;
  onEscape?: () => void;
};

export const DIRECTORY_MAP_ATTRIBUTION_URL = 'https://www.openstreetmap.org/copyright';

export function validDirectoryMapViewport(value: unknown): value is DirectoryMapViewport {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as DirectoryMapViewport;
  return Number.isFinite(candidate.latitude) && Math.abs(candidate.latitude) <= 85 &&
    Number.isFinite(candidate.longitude) && Math.abs(candidate.longitude) <= 180 &&
    Number.isFinite(candidate.zoom) && candidate.zoom >= 3 && candidate.zoom <= 18;
}

/** The bridge carries only validated map events, never actions against clinical data. */
export function dispatchDirectoryMapEvent(value: unknown, nonce: string, props: DirectoryMapCanvasProps, onAttribution: () => void): boolean {
  if (!value || typeof value !== 'object') return false;
  const event = value as Record<string, unknown>;
  if (event.channel !== 'klini-directory-map' || event.nonce !== nonce) return false;
  if (event.type === 'marker' && typeof event.id === 'string' && props.markers.some(marker => marker.id === event.id)) props.onMarkerPress(event.id);
  else if (event.type === 'viewport' && validDirectoryMapViewport(event.viewport)) props.onViewportChange(event.viewport);
  else if (event.type === 'ready') props.onReady?.();
  else if (event.type === 'error') props.onError?.('No se pudieron cargar las calles del mapa.');
  else if (event.type === 'escape') props.onEscape?.();
  else if (event.type === 'attribution') onAttribution();
  else return false;
  return true;
}

export function directoryMapNonce(): string {
  return `klini${Date.now().toString(36)}${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`;
}

export function directoryMapPayload(nonce: string, props: DirectoryMapCanvasProps) {
  return { channel: 'klini-directory-map', nonce, type: 'update', markers: props.markers, viewport: props.viewport,
    ...(props.accessibilityLabel ? { accessibilityLabel: props.accessibilityLabel } : {}) };
}
