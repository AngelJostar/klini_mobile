export const HEALTH_CATEGORIES = [
  { id: 'HKQuantityTypeIdentifierHeartRate', label: 'Frecuencia cardiaca', unit: 'count/min', displayUnit: 'lpm', icon: 'heart-outline' },
  { id: 'HKQuantityTypeIdentifierRestingHeartRate', label: 'Frecuencia en reposo', unit: 'count/min', displayUnit: 'lpm', icon: 'heart-outline' },
  { id: 'HKQuantityTypeIdentifierStepCount', label: 'Pasos', unit: 'count', displayUnit: 'pasos', icon: 'walk-outline' },
  { id: 'HKQuantityTypeIdentifierActiveEnergyBurned', label: 'Actividad (último intervalo)', unit: 'kcal', displayUnit: 'kcal', icon: 'flame-outline' },
  { id: 'HKCategoryTypeIdentifierSleepAnalysis', label: 'Sueño (último intervalo)', unit: 'min', displayUnit: 'min', icon: 'moon-outline' },
] as const;
export type HealthCategory = typeof HEALTH_CATEGORIES[number]['id'];

/** A HealthKit source can represent an app or a device. Never persist native proxies. */
export interface HealthSourceSelection { bundleIdentifier: string; name: string }
export type HealthSourceSelections = Partial<Record<HealthCategory, HealthSourceSelection>>;

export function isHealthSourceSelections(value: unknown): value is HealthSourceSelections {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  return Object.entries(value).every(([id, source]) => HEALTH_CATEGORIES.some(category => category.id === id)
    && !!source && typeof source === 'object' && !Array.isArray(source)
    && Object.keys(source).every(key => key === 'bundleIdentifier' || key === 'name')
    && typeof source.bundleIdentifier === 'string' && source.bundleIdentifier.trim().length > 0 && source.bundleIdentifier.length <= 512
    && typeof source.name === 'string' && source.name.trim().length > 0 && source.name.length <= 256);
}

/** Native iOS builds may load HealthKit lazily; preferences alone never enable it. */
export function canUseAppleHealthRuntime(platform: string, executionEnvironment: string | null | undefined): boolean {
  return platform === 'ios' && (executionEnvironment === 'bare' || executionEnvironment === 'standalone');
}

export interface HealthReading {
  id: HealthCategory;
  value?: number;
  stage?: string;
  source?: string;
  start?: string;
  end?: string;
  error?: boolean;
  sourceUnavailable?: boolean;
  day?: string;
  timeZone?: string;
  updated?: string;
  sources?: string[];
}
/** Preferences only: never store measurements or claim that Apple granted read access. */
export interface AppleHealthPreferences {
  ownerId: string;
  enabled: boolean;
  selected: HealthCategory[];
  requested: HealthCategory[];
  sources?: HealthSourceSelections;
}
export function orderedHealthCategories(ids: readonly HealthCategory[]): HealthCategory[] {
  return HEALTH_CATEGORIES.filter(item => ids.includes(item.id)).map(item => item.id);
}
export function isAppleHealthPreferences(value: unknown): value is AppleHealthPreferences {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const p = value as Record<string, unknown>;
  const ids = (input: unknown): input is HealthCategory[] => Array.isArray(input)
    && input.length <= HEALTH_CATEGORIES.length && new Set(input).size === input.length
    && input.every(id => HEALTH_CATEGORIES.some(item => item.id === id));
  return Object.keys(p).every(key => ['ownerId', 'enabled', 'selected', 'requested', 'sources'].includes(key))
    && typeof p.ownerId === 'string' && p.ownerId.length > 0 && p.ownerId.length <= 128
    && typeof p.enabled === 'boolean' && ids(p.selected) && ids(p.requested)
    && (p.sources === undefined || isHealthSourceSelections(p.sources))
    && (!p.enabled || p.selected.every(id => (p.requested as HealthCategory[]).includes(id)))
    && (!p.enabled || p.selected.length > 0);
}
export function emptyAppleHealthPreferences(ownerId: string): AppleHealthPreferences {
  return { ownerId, enabled: false, selected: [], requested: [] };
}
