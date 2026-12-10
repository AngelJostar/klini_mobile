import type * as HealthKit from '@kingstinct/react-native-healthkit';
import type { HealthCategory, HealthSourceSelection } from '../domain/appleHealth';

export type SourceReader = Partial<Pick<typeof HealthKit, 'querySources'>>;
type SourceProxy = Awaited<ReturnType<typeof HealthKit.querySources>>[number];

/** Sources are HealthKit writers (apps or devices), not Bluetooth connections.
 * Only plain identity metadata may be persisted; native handles are resolved afresh. */
export async function listHealthSources(reader: SourceReader, category: HealthCategory): Promise<HealthSourceSelection[]> {
  if (!reader.querySources) throw new Error('Esta compilación no permite consultar las fuentes de Salud.');
  const sources = await reader.querySources(category);
  const unique = new Map<string, HealthSourceSelection>();
  for (const source of sources) {
    if (!source.bundleIdentifier?.trim() || source.bundleIdentifier.length > 512 || !source.name?.trim() || source.name.length > 256) continue;
    if (!unique.has(source.bundleIdentifier)) unique.set(source.bundleIdentifier, { bundleIdentifier: source.bundleIdentifier, name: source.name });
  }
  return [...unique.values()].sort((a, b) => a.name.localeCompare(b.name, 'es') || a.bundleIdentifier.localeCompare(b.bundleIdentifier));
}

/** undefined: consolidated/default; null: selected source unavailable.
 * Never pass an empty sources array or reconstructed plain source to native code:
 * HealthKit's adapter would drop that predicate and return all sources instead. */
export async function resolveHealthSource(reader: SourceReader, category: HealthCategory, selected?: HealthSourceSelection): Promise<SourceProxy | null | undefined> {
  if (!selected) return undefined;
  if (!reader.querySources) throw new Error('Esta compilación no permite filtrar las fuentes de Salud.');
  const sources = await reader.querySources(category);
  return sources.find(source => source.bundleIdentifier === selected.bundleIdentifier) ?? null;
}
