import React, { useEffect, useState, type ReactNode } from 'react';
import { AppState, View } from 'react-native';
import { HEALTH_CATEGORIES, type HealthCategory, type HealthReading, type HealthSourceSelections } from '../domain/appleHealth';
import { observeAppleHealth, queryAppleHealth } from '../services/appleHealth';
import { createHealthSession } from '../services/appleHealthSession';
import { watchHealthDay } from '../services/appleHealthDayWatcher';
import BodyParameterListRow from './BodyParameterListRow';

export default function AppleHealthLiveReadings({ selected, onOpenHistory, sources = {}, overrides = {} }: { selected: readonly HealthCategory[]; onOpenHistory?: (id: HealthCategory) => void; sources?: HealthSourceSelections; overrides?: Partial<Record<HealthCategory, ReactNode>> }) {
  const [readings, setReadings] = useState<HealthReading[]>([]);
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const selectionKey = selected.join(',');
  const sourcesKey = JSON.stringify(sources);
  useEffect(() => {
    const categories = selectionKey.split(',').filter(Boolean) as HealthCategory[];
    const assignments: HealthSourceSelections = JSON.parse(sourcesKey);
    let stop: (() => void) | undefined;
    function resume() {
      stop?.(); setReadings([]); setFailed(false); setLoading(true);
      const stopSession = createHealthSession({
        read: () => queryAppleHealth(categories, assignments),
        observe: changed => observeAppleHealth(categories, changed),
        publish: (values, error) => { setReadings(values); setFailed(!!error); setLoading(false); },
      });
      const stopDay = categories.includes('HKQuantityTypeIdentifierStepCount') ? watchHealthDay(resume) : () => {};
      stop = () => { stopSession(); stopDay(); };
    }
    if (AppState.currentState === 'active') resume();
    const listener = AppState.addEventListener('change', state => {
      if (state === 'active') resume();
      else { stop?.(); stop = undefined; setReadings([]); setLoading(true); }
    });
    return () => { stop?.(); listener.remove(); };
  }, [selectionKey, sourcesKey]);
  return <AppleHealthReadingsList selected={selected} readings={readings} loading={loading} failed={failed} sources={sources} onOpenHistory={onOpenHistory} overrides={overrides} />;
}

export function AppleHealthReadingsList({ selected, readings, loading, failed, onOpenHistory, sources = {}, unavailableMessage, fallback = [], overrides = {} }: {
  sources?: HealthSourceSelections; selected: readonly HealthCategory[]; readings: readonly HealthReading[]; loading: boolean; failed: boolean; onOpenHistory?: (id: HealthCategory) => void; unavailableMessage?: string; fallback?: readonly HealthCategory[]; overrides?: Partial<Record<HealthCategory, ReactNode>>;
}) {
  return <View testID="apple-health-pinned-readings">
    {HEALTH_CATEGORIES.filter(item => selected.includes(item.id) || fallback.includes(item.id) || overrides[item.id] !== undefined).map(category => <React.Fragment key={category.id}>{overrides[category.id] !== undefined ? overrides[category.id] : <HealthReadingRow category={category} sourceName={sources[category.id]?.name} reading={readings.find(item => item.id === category.id)} loading={loading} failed={failed} onOpenHistory={onOpenHistory} unavailableMessage={unavailableMessage} />}</React.Fragment>)}
  </View>;
}

function HealthReadingRow({ category, reading, loading, failed, onOpenHistory, sourceName, unavailableMessage }: {
  sourceName?: string; category: typeof HEALTH_CATEGORIES[number]; reading?: HealthReading; loading: boolean; failed: boolean; onOpenHistory?: (id: HealthCategory) => void; unavailableMessage?: string;
}) {
  const id = `apple-health-row-${category.id}`;
  const hasValue = !unavailableMessage && !loading && !failed && !reading?.error && !reading?.sourceUnavailable && reading?.value !== undefined;
  const value = unavailableMessage ? '—' : loading ? 'Consultando…' : failed || reading?.error ? 'No disponible' : reading?.sourceUnavailable ? 'Fuente no disponible' : !hasValue ? '—' : reading!.value!.toLocaleString('es-MX', { maximumFractionDigits: category.id === 'HKQuantityTypeIdentifierStepCount' ? 0 : 1 });
  const source = hasValue ? sourceName || reading?.source || 'Apple Salud' : 'Sin medición';
  const date = hasValue && reading?.end ? new Date(reading.end).toLocaleString('es-MX', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : undefined;
  const dailySteps = category.id === 'HKQuantityTypeIdentifierStepCount';
  const interval = category.id === 'HKQuantityTypeIdentifierActiveEnergyBurned' || category.id === 'HKCategoryTypeIdentifierSleepAnalysis';
  const label = category.label.replace(' (último intervalo)', '');
  return <View>
    <BodyParameterListRow testID={id} label={label} icon={category.icon} source={source} sourceIcon={/watch/i.test(source) ? 'watch-outline' : 'heart-outline'}
      value={value} unit={hasValue ? category.displayUnit : undefined} metadata={unavailableMessage || [dailySteps ? `Hoy · total diario${reading?.updated ? ' · ' + new Date(reading.updated).toLocaleTimeString('es-MX', {hour:'2-digit',minute:'2-digit'}) : ''}` : interval ? 'Último intervalo' : undefined, dailySteps ? undefined : date, hasValue ? reading?.stage : undefined].filter(Boolean).join(' · ')}
      onPress={() => onOpenHistory?.(category.id)} accessibilityLabel={`${label}, ${unavailableMessage || value}${hasValue ? ` ${category.displayUnit}` : ''}, ${source}${!unavailableMessage && !hasValue && sourceName ? `, fuente seleccionada: ${sourceName}` : ''}${date ? `, ${date}` : ''}. ${unavailableMessage ? 'Consultar disponibilidad' : 'Mostrar detalles'} de Apple Salud`} />
  </View>;
}
