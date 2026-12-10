import { Asset } from 'expo-asset';
import { Platform } from 'react-native';
import { hospitalPortraitSource } from '../components/HospitalPortrait';
import type { DemoHospital, HospitalLogoKey } from '../domain/demoHospitals';

const logos = new Map<HospitalLogoKey, Promise<string | undefined>>();
const maxLogoBytes = 300_000;

async function readLogo(key: HospitalLogoKey): Promise<string | undefined> {
  const source = hospitalPortraitSource(key);
  if (!source) return undefined;
  const asset = typeof source === 'number' ? Asset.fromModule(source)
    : typeof source === 'object' && 'uri' in source && typeof source.uri === 'string' ? Asset.fromURI(source.uri) : undefined;
  if (!asset) return undefined;
  await asset.downloadAsync();
  if (Platform.OS === 'web') {
    // This URL comes exclusively from the bundled require() above, never from
    // a hospital website or a caller-supplied URI.
    const response = await fetch(asset.localUri ?? asset.uri);
    if (!response.ok) throw new Error('No se pudo cargar el logotipo local.');
    const blob = await response.blob();
    if (blob.size > maxLogoBytes || blob.type !== 'image/png') throw new Error('El logotipo local no tiene el formato esperado.');
    const result = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error('No se pudo leer el logotipo local.'));
      reader.readAsDataURL(blob);
    });
    if (!result.startsWith('data:image/png;base64,')) throw new Error('No se pudo cargar el logotipo local.');
    return result;
  }
  if (!asset.localUri?.startsWith('file:')) throw new Error('El logotipo todavía no está disponible.');
  const { File } = await import('expo-file-system');
  const file = new File(asset.localUri);
  if (!file.exists || file.size > maxLogoBytes) throw new Error('El logotipo local no está disponible.');
  return `data:image/png;base64,${await file.base64()}`;
}

function loadLogo(key: HospitalLogoKey): Promise<string | undefined> {
  const cached = logos.get(key);
  if (cached) return cached;
  const request = readLogo(key).catch(() => {
    // A transient asset failure can be retried rather than cached permanently.
    if (logos.get(key) === request) logos.delete(key);
    return undefined;
  });
  logos.set(key, request);
  return request;
}

/** Inline the four existing PNG logos; no hospital website or remote logo is loaded. */
export async function loadHospitalMapPhotos(hospitals: readonly Pick<DemoHospital, 'id' | 'logoKey'>[]): Promise<Record<string, string>> {
  const loaded = await Promise.all(hospitals.filter(hospital => !!hospitalPortraitSource(hospital.logoKey))
    .map(async hospital => [hospital.id, await loadLogo(hospital.logoKey)] as const));
  return Object.fromEntries(loaded.filter((entry): entry is readonly [string, string] => !!entry[1]));
}
