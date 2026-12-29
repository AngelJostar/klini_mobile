import { Asset } from 'expo-asset';
import { Platform } from 'react-native';
import { patientPortraitSource } from '../components/PatientPortrait';

const photos = new Map<string, Promise<string | undefined>>();
const maxPhotoBytes = 300_000;

async function readPhoto(id: string): Promise<string | undefined> {
  const source = patientPortraitSource(id);
  if (!source) return undefined;
  const asset = typeof source === 'number' ? Asset.fromModule(source)
    : typeof source === 'object' && 'uri' in source && typeof source.uri === 'string' ? Asset.fromURI(source.uri) : undefined;
  if (!asset) return undefined;
  await asset.downloadAsync();
  if (Platform.OS === 'web') {
    const response = await fetch(asset.localUri ?? asset.uri);
    if (!response.ok) throw new Error('No se pudo cargar la foto local.');
    const blob = await response.blob();
    if (blob.size > maxPhotoBytes || blob.type !== 'image/png') throw new Error('La foto local no tiene el formato esperado.');
    const result = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error('No se pudo leer la foto local.'));
      reader.readAsDataURL(blob);
    });
    if (!result.startsWith('data:image/png;base64,')) throw new Error('No se pudo cargar la foto local.');
    return result;
  }
  if (!asset.localUri?.startsWith('file:')) throw new Error('La foto todavía no está disponible.');
  const { File } = await import('expo-file-system');
  const file = new File(asset.localUri);
  if (!file.exists || file.size > maxPhotoBytes) throw new Error('La foto local no está disponible.');
  return `data:image/png;base64,${await file.base64()}`;
}

function loadPhoto(id: string): Promise<string | undefined> {
  const cached = photos.get(id);
  if (cached) return cached;
  const request = readPhoto(id).catch(() => {
    // A transient asset failure retains initials and allows a later retry.
    if (photos.get(id) === request) photos.delete(id);
    return undefined;
  });
  photos.set(id, request);
  return request;
}

/** Inline only bundled demo portraits; no patient photo URL reaches the map. */
export async function loadPatientMapPhotos(patients: readonly { id: string }[]): Promise<Record<string, string>> {
  const ids = [...new Set(patients.map(patient => patient.id))].filter(id => !!patientPortraitSource(id));
  const loaded = await Promise.all(ids.map(async id => [id, await loadPhoto(id)] as const));
  return Object.fromEntries(loaded.filter((entry): entry is readonly [string, string] => !!entry[1]));
}
