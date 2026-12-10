import { Asset } from 'expo-asset';
import { Platform } from 'react-native';
import { doctorPortraitSource } from '../components/DoctorPortrait';
import type { Doctor } from '../domain/types';

const photos = new Map<string, Promise<string | undefined>>();
const maxPhotoBytes = 300_000;

async function readPhoto(id: string): Promise<string | undefined> {
  const source = doctorPortraitSource(id);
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
    // A temporary asset failure must not permanently remove a doctor's portrait.
    if (photos.get(id) === request) photos.delete(id);
    return undefined;
  });
  photos.set(id, request);
  return request;
}

/** Inline only the five existing local portraits; absent photos keep the avatar fallback. */
export async function loadDoctorMapPhotos(doctors: readonly Doctor[]): Promise<Record<string, string>> {
  const ids = [...new Set(doctors.map(doctor => doctor.id))].filter(id => !!doctorPortraitSource(id));
  const loaded = await Promise.all(ids.map(async id => [id, await loadPhoto(id)] as const));
  return Object.fromEntries(loaded.filter((entry): entry is readonly [string, string] => !!entry[1]));
}
