import React, { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import ArchivePopup from './ArchivePopup';
import { colors, Icon, TextField } from './ui';
import { addDays, monthLabel, parseDate, toISO } from '../domain/dates';
import type { HealthSourceSelection } from '../domain/appleHealth';
import { parameterHealthCategory, parameterJcKind, type ParameterSourceSelection } from '../domain/parameterSources';
import { bodyParameterDefinition, emptyBodyParameterFilters, validateBodyParameterFilters, type BodyParameterKind, type BodyParameterReading, type BodyParameterSource } from '../domain/bodyParameters';
import type { LinkedHealthDevice } from '../domain/linkedHealthDevices';
import { mergeJcVitalHistory, type JcVitalReading } from '../domain/jcVital';
import { mergeTranstekHistory, type TranstekWeightReading } from '../domain/transtek';
import { listAppleHealthSources, observeAppleHealth, queryAppleHealthHistory } from '../services/appleHealth';
import { createHistorySession, type HistoryView } from '../services/appleHealthHistorySession';
import { healthHistoryRange, type HealthHistoryReading } from '../services/appleHealthHistoryReader';
import { watchHealthDay } from '../services/appleHealthDayWatcher';

const empty: HistoryView = { readings: [], hasMore: false, page: 0, busy: false, error: false, limited: false };
type DisplayReading = { id: string; value?: number; secondary?: number; date: string; time: string; sortTime?: string; source: string; stage?: string; day?: string; savedId?: string; demo?: boolean; note?: string; decimals?: number };
type HealthState = { key: string; view: HistoryView; latest?: HealthHistoryReading };
export type BodyParameterHistoryPopupProps = {
  kind: BodyParameterKind;
  selection: ParameterSourceSelection;
  onSelectSource: (selection: ParameterSourceSelection) => Promise<void>;
  savedReadings: BodyParameterReading[];
  linkedDevices: LinkedHealthDevice[];
  jcDevice: { id: string; name: string } | null;
  jcReading?: JcVitalReading;
  jcHistory?: readonly JcVitalReading[];
  transtekDevice?: { id: string; name: string } | null;
  transtekReading?: TranstekWeightReading;
  transtekHistory?: readonly TranstekWeightReading[];
  healthActive: boolean;
  defaultHealthSource?: HealthSourceSelection;
  favorite: boolean;
  error?: string;
  onToggleFavorite?: () => void;
  onAddRecord: () => void;
  onOpenSavedRecord: (id: string) => void;
  onClose: () => void;
  onBack?: () => void;
  readPage?: typeof queryAppleHealthHistory;
  loadSources?: typeof listAppleHealthSources;
  observe?: typeof observeAppleHealth;
  /** Only for the legacy HR wrapper; all production parameter screens share the default choices. */
  legacySavedChoices?: boolean;
};
const shortDate = (date: string) => parseDate(date).toLocaleDateString('es-MX', { day: 'numeric', month: 'short' }).replace(/\./g, '');
const stamp = (reading: DisplayReading) => reading.date ? `${shortDate(reading.date)}${reading.time ? ` · ${reading.time}` : ''}` : 'Fecha no disponible';
const valueText = (reading: DisplayReading, kind: BodyParameterKind) => reading.value === undefined ? 'Sin lectura' : reading.secondary === undefined ? reading.value.toLocaleString('es-MX', { maximumFractionDigits: reading.decimals ?? (kind === 'steps' ? 0 : 1) }) : `${reading.value}/${reading.secondary}`;
function transtekDisplay(reading: TranstekWeightReading): DisplayReading {
  const date = reading.measuredAt ? new Date(reading.measuredAt) : undefined;
  const pad = (value: number, size = 2) => String(value).padStart(size, '0');
  const sortTime = date && Number.isFinite(date.getTime()) ? `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}.${pad(date.getMilliseconds(), 3)}` : reading.time ?? '';
  return { id: `transtek-${reading.id}`, value: reading.weightKg, date: reading.date ?? '', time: reading.time ?? '', sortTime, source: reading.deviceName, decimals: 2 };
}
function appleReading(reading: HealthHistoryReading, dailySteps: boolean): DisplayReading | undefined {
  if (!reading.start) return;
  const date = new Date(reading.start);
  if (!Number.isFinite(date.getTime())) return;
  return { id: `apple-${reading.uuid}`, value: reading.value, date: reading.day ?? toISO(date), time: dailySteps ? '' : date.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit', hour12: false }), sortTime: dailySteps ? '' : `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}:${String(date.getSeconds()).padStart(2, '0')}.${String(date.getMilliseconds()).padStart(3, '0')}`, source: reading.source || 'Apple Salud', stage: reading.stage, day: reading.day };
}
/** One history layout for saved records and temporary, read-only device samples. */
export default function BodyParameterHistoryPopup(props: BodyParameterHistoryPopupProps) {
  return <ParameterHistoryContent key={props.kind} {...props} />;
}

function ParameterHistoryContent({ kind, selection, onSelectSource, savedReadings, linkedDevices, jcDevice, jcReading, jcHistory, transtekDevice, transtekReading, transtekHistory, healthActive, defaultHealthSource, favorite, error, onToggleFavorite, onAddRecord, onOpenSavedRecord, onClose, onBack = onClose, readPage = queryAppleHealthHistory, loadSources = listAppleHealthSources, observe = observeAppleHealth, legacySavedChoices = false }: BodyParameterHistoryPopupProps) {
  const parameter = bodyParameterDefinition(kind);
  const category = parameterHealthCategory(kind);
  const jcKind = parameterJcKind(kind);
  const canReadHealth = !!category && healthActive;
  const dailySteps = kind === 'steps';
  const interval = kind === 'sleep' || kind === 'activity';
  const id = (suffix: string) => `${kind}-${suffix}`;
  const { width, fontScale } = useWindowDimensions();
  const [period, setPeriod] = useState(() => ({ from: addDays(toISO(new Date()), -30), to: toISO(new Date()) }));
  const [periodApplied, setPeriodApplied] = useState(false);
  const [from, setFrom] = useState(period.from), [to, setTo] = useState(period.to);
  const [overlay, setOverlay] = useState<'sources' | 'filters' | null>(null);
  const [filterError, setFilterError] = useState('');
  const [sourceError, setSourceError] = useState('');
  const [savingSource, setSavingSource] = useState(false);
  const [sourceAttempt, setSourceAttempt] = useState(0);
  const [sourceState, setSourceState] = useState<{ loading: boolean; error: boolean; sources: HealthSourceSelection[] }>({ loading: true, error: false, sources: [] });
  const [healthState, setHealthState] = useState<HealthState>({ key: '', view: empty });
  const [detail, setDetail] = useState<DisplayReading | null>(null);
  const session = useRef<ReturnType<typeof createHistorySession> | null>(null);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const appleSource = selection.provider === 'apple-health' ? selection.source : defaultHealthSource;
  const appleBundle = appleSource?.bundleIdentifier;
  const appleName = appleSource?.name;
  const queryKey = JSON.stringify([kind, canReadHealth, category, appleBundle ?? null, appleName ?? null, period.from, period.to]);
  // The key guard prevents even one render of a previous source under a new label.
  const healthView = healthState.key === queryKey && canReadHealth ? healthState.view : empty;
  const healthLatest = healthState.key === queryKey && canReadHealth ? healthState.latest : undefined;
  const appleLatestDisplay = healthLatest && appleReading(healthLatest, dailySteps);
  useEffect(() => {
    if (!canReadHealth || !category) return;
    const healthCategory = category;
    let cleanup = () => {};
    function resume() {
      cleanup();
      const today = toISO(new Date());
      if (dailySteps && !periodApplied && period.to !== today) {
        const next = { from: addDays(today, -30), to: today };
        setHealthState({ key: '', view: empty }); setPeriod(next); setFrom(next.from); setTo(next.to); return;
      }
      let stopped = false;
      const selectedSource = appleBundle && appleName ? { bundleIdentifier: appleBundle, name: appleName } : undefined;
      const controller = createHistorySession((excluded, snapshot) => readPage(healthCategory, period.from, period.to, excluded, snapshot, selectedSource), next => {
        setHealthState(previous => ({ key: queryKey, view: next, latest: next.page === 0 ? next.readings[0] ?? (next.busy && previous.key === queryKey ? previous.latest : undefined) : previous.key === queryKey ? previous.latest : undefined }));
      });
      session.current = controller;
      controller.refresh();
      let removeObserver = () => {};
      const refresh = () => controller.autoRefresh();
      void observe([healthCategory], refresh).then(remove => { if (stopped) remove(); else removeObserver = remove; }).catch(() => {});
      const timer = setInterval(refresh, 60_000);
      const stopDay = dailySteps ? watchHealthDay(resume) : () => {};
      cleanup = () => { stopped = true; controller.stop(); clearInterval(timer); stopDay(); removeObserver(); session.current = null; };
    }
    if (AppState.currentState === 'active') resume();
    const listener = AppState.addEventListener('change', next => {
      if (next === 'active') resume();
      else { cleanup(); cleanup = () => {}; setHealthState({ key: '', view: empty }); setDetail(null); }
    });
    return () => { cleanup(); listener.remove(); };
  }, [canReadHealth, category, appleBundle, appleName, dailySteps, periodApplied, period.from, period.to, queryKey, readPage, observe]);
  useEffect(() => {
    if (overlay !== 'sources' || !canReadHealth || !category) return;
    let current = true;
    void (async () => {
      await Promise.resolve();
      if (current) setSourceState({ loading: true, error: false, sources: [] });
      const sources = await loadSources(category);
      if (current) setSourceState({ loading: false, error: false, sources });
    })().catch(() => { if (current) setSourceState({ loading: false, error: true, sources: [] }); });
    return () => { current = false; };
  }, [overlay, canReadHealth, category, loadSources, sourceAttempt]);
  const dismissOverlay = useCallback(() => { if (!savingSource) { setOverlay(null); setSourceError(''); } }, [savingSource, setOverlay, setSourceError]);
  const back = useCallback(() => {
    if (overlay) { dismissOverlay(); return; }
    if (detail) { setDetail(null); return; }
    onBack();
  }, [overlay, dismissOverlay, detail, onBack, setDetail]);
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') { event.preventDefault(); event.stopImmediatePropagation(); back(); } };
    window.addEventListener('keydown', escape, true);
    return () => window.removeEventListener('keydown', escape, true);
  }, [back]);
  const saved = useMemo<DisplayReading[]>(() => savedReadings.filter(reading => reading.kind === kind).map(reading => ({ id: `saved-${reading.id}`, savedId: reading.id, value: reading.value, secondary: reading.secondary, date: reading.date, time: reading.time, source: reading.source, demo: reading.origin === 'demo', note: reading.note })), [savedReadings, kind]);
  const savedForSelection = selection.provider === 'saved' && selection.source ? saved.filter(reading => reading.source === selection.source) : saved;
  const savedLatest = savedForSelection.find(reading => !reading.demo) ?? savedForSelection[0];
  const jc: DisplayReading | undefined = !!jcKind && jcReading?.kind === jcKind && jcDevice?.id === jcReading.deviceId ? {
    id: `jc-${jcReading.deviceId}`, value: jcReading.value, date: jcReading.date ?? '', time: jcReading.time ?? '', sortTime: jcReading.measuredAt?.slice(11) ?? jcReading.time ?? '', source: jcReading.deviceName, stage: jcReading.stage, day: dailySteps ? jcReading.date : undefined,
  } satisfies DisplayReading : undefined;
  const jcRows: DisplayReading[] = jcDevice && jcKind ? mergeJcVitalHistory(jcHistory ?? [], jcReading ? [jcReading] : [])
    .filter(reading => reading.kind === jcKind && reading.deviceId === jcDevice.id)
    .map(reading => ({ id: `jc-${encodeURIComponent(JSON.stringify([reading.deviceId, reading.kind, reading.measuredAt ?? `${reading.date} ${reading.time ?? ''}`]))}`, value: reading.value, date: reading.date!, time: reading.time ?? '', sortTime: reading.measuredAt?.slice(11) ?? reading.time ?? '', source: reading.deviceName, stage: reading.stage, day: dailySteps ? reading.date : undefined })) : [];
  const scale: DisplayReading | undefined = kind === 'weight' && transtekReading && transtekDevice?.id === transtekReading.deviceId ? transtekDisplay(transtekReading) : undefined;
  const scaleRows: DisplayReading[] = kind === 'weight' && transtekDevice ? mergeTranstekHistory(transtekHistory ?? [], transtekReading ? [transtekReading] : [])
    .filter(reading => reading.deviceId === transtekDevice.id).map(transtekDisplay) : [];
  const latest: DisplayReading | undefined = selection.provider === 'saved' ? savedLatest : selection.provider === 'apple-health' ? appleLatestDisplay : selection.provider === 'transtek' ? transtekDevice?.id === selection.deviceId ? scale : undefined : jcDevice?.id === selection.deviceId ? jc : undefined;
  const sources = canReadHealth ? sourceState.sources : [];
  const selectedApple = selection.provider === 'apple-health' ? selection.source : undefined;
  const selectedDevice = selection.provider === 'jc-vital-v8' || selection.provider === 'transtek' ? linkedDevices.find(device => device.provider === selection.provider && device.id === selection.deviceId) : undefined;
  const sourceLabel = selection.provider === 'saved' ? legacySavedChoices ? 'Registros guardados' : selection.source ?? savedLatest?.source ?? 'Manual' : selection.provider === 'apple-health' ? selection.source?.name || 'Apple Salud' : selection.provider === 'transtek' ? 'Transtek' : 'JC Vital V8';
  const sourceIcon = selection.provider === 'saved' ? recordedSourceIcon(sourceLabel) : selection.provider === 'transtek' ? 'scale-outline' : 'watch-outline';
  const recordedSources: BodyParameterSource[] = ['Manual', ...Array.from(new Set(savedReadings.filter(reading => reading.kind === kind).map(reading => reading.source))).filter(source => source !== 'Manual')];
  const savedChoices = recordedSources.map(source => {
    const matching = saved.filter(reading => reading.source === source);
    const reading = matching.find(item => !item.demo) ?? matching[0];
    return { source, detail: reading ? `${stamp(reading)} · ${reading.demo ? 'Ejemplo' : 'Registro guardado'}` : 'Sin lectura', checked: selection.provider === 'saved' && (selection.source ?? savedLatest?.source ?? 'Manual') === source };
  });
  const heroSize = Math.min(42, Math.max(20, (Math.min(width, 600) - 146) / ((latest ? valueText(latest, kind).length : 0) * .62 + parameter.unit.length * .32 + .5)));
  const rows: DisplayReading[] = [...saved, ...healthView.readings.flatMap(reading => { const value = appleReading(reading, dailySteps); return value ? [value] : []; }), ...jcRows, ...(jc && !jc.date ? [jc] : []), ...scaleRows, ...(scale && !scale.date ? [scale] : [])]
    .filter(reading => !periodApplied || !!reading.date && reading.date >= period.from && reading.date <= period.to)
    .sort((a, b) => `${b.date} ${b.sortTime ?? b.time}`.localeCompare(`${a.date} ${a.sortTime ?? a.time}`) || a.id.localeCompare(b.id));
  const groups = new Map<string, DisplayReading[]>();
  for (const reading of rows) { const month = reading.date.slice(0, 7); groups.set(month, [...(groups.get(month) ?? []), reading]); }
  const choose = useCallback(async (next: ParameterSourceSelection) => {
    if (savingSource) return;
    setSavingSource(true); setSourceError('');
    try { await onSelectSource(next); if (alive.current) setOverlay(null); }
    catch { if (alive.current) setSourceError('No se pudo guardar la fuente. Intenta de nuevo.'); }
    finally { if (alive.current) setSavingSource(false); }
  }, [savingSource, onSelectSource, setSavingSource, setSourceError, setOverlay]);
  function applyPeriod() {
    try {
      if (canReadHealth) healthHistoryRange(from, to);
      else {
        if (!from.trim() || !to.trim()) throw new Error('Selecciona la fecha inicial y final.');
        validateBodyParameterFilters({ ...emptyBodyParameterFilters, from, to }, kind);
      }
      setFilterError(''); setPeriod({ from: from.trim(), to: to.trim() }); setPeriodApplied(true); setOverlay(null);
    }
    catch (cause) { setFilterError(cause instanceof Error ? cause.message : 'Revisa las fechas.'); }
  }
  function clearPeriod() {
    const next = { from: addDays(toISO(new Date()), -30), to: toISO(new Date()) };
    setPeriod(next); setFrom(next.from); setTo(next.to); setPeriodApplied(false); setFilterError(''); setOverlay(null);
  }
  const popup = overlay && <InlinePopup title={overlay === 'sources' ? `Fuente de ${parameter.label.toLocaleLowerCase('es')}` : 'Fechas del historial'} testID={id(overlay === 'sources' ? 'source-popup' : 'filter-popup')} closeTestID={id(overlay === 'sources' ? 'source-close' : 'filter-close')} onClose={dismissOverlay} busy={savingSource}>
    {overlay === 'sources' ? <>
      {!!category && (canReadHealth || selection.provider === 'apple-health') && <SourceChoice prefix={kind} id="apple-auto" label="Apple Salud" detail={!canReadHealth ? 'Sin conexión' : !appleSource && appleLatestDisplay ? stamp(appleLatestDisplay) : selection.provider === 'apple-health' && !selection.source ? healthView.busy ? 'Consultando…' : 'Sin lectura' : 'Automático'} checked={selection.provider === 'apple-health' && !selection.source} disabled={savingSource} onPress={() => void choose({ provider: 'apple-health' })} />}
      {canReadHealth && sourceState.loading && <Text style={s.hint} accessibilityLiveRegion="polite">Consultando fuentes…</Text>}
      {sources.map(source => <SourceChoice prefix={kind} key={source.bundleIdentifier} id={`apple-${source.bundleIdentifier}`} label={source.name} detail={(appleSource ? appleSource.bundleIdentifier === source.bundleIdentifier : healthLatest?.source === source.name) && appleLatestDisplay ? stamp(appleLatestDisplay) : selectedApple?.bundleIdentifier === source.bundleIdentifier ? healthView.busy ? 'Consultando…' : 'Sin lectura' : 'Disponible en Apple Salud'} checked={selectedApple?.bundleIdentifier === source.bundleIdentifier} disabled={savingSource} onPress={() => void choose({ provider: 'apple-health', source })} />)}
      {!!category && selectedApple && !sources.some(source => source.bundleIdentifier === selectedApple.bundleIdentifier) && <SourceChoice prefix={kind} id={`apple-${selectedApple.bundleIdentifier}`} label={selectedApple.name} detail={canReadHealth && sourceState.loading ? 'Consultando…' : 'Sin lectura'} checked disabled={savingSource} onPress={() => void choose({ provider: 'apple-health', source: selectedApple })} />}
      {!!jcKind && linkedDevices.filter(device => device.provider === 'jc-vital-v8').map(device => <SourceChoice prefix={kind} key={device.id} id={`jc-${device.id}`} label="JC Vital V8" detail={`${device.name} · ${jc && jcDevice?.id === device.id ? stamp(jc) : 'Sin lectura'}`} checked={selection.provider === 'jc-vital-v8' && selection.deviceId === device.id} disabled={savingSource} onPress={() => void choose({ provider: 'jc-vital-v8', deviceId: device.id })} />)}
      {!!jcKind && selection.provider === 'jc-vital-v8' && !selectedDevice && <SourceChoice prefix={kind} id={`jc-${selection.deviceId}`} label="JC Vital V8" detail="Dispositivo no disponible · Sin lectura" checked disabled={savingSource} onPress={() => void choose(selection)} />}
      {kind === 'weight' && linkedDevices.filter(device => device.provider === 'transtek').map(device => <SourceChoice prefix={kind} key={device.id} id={`transtek-${device.id}`} label="Transtek" icon="scale-outline" detail={`${device.name} · ${scale && transtekDevice?.id === device.id ? stamp(scale) : 'Sin lectura'}`} checked={selection.provider === 'transtek' && selection.deviceId === device.id} disabled={savingSource} onPress={() => void choose({ provider: 'transtek', deviceId: device.id })} />)}
      {kind === 'weight' && selection.provider === 'transtek' && !selectedDevice && <SourceChoice prefix={kind} id={`transtek-${selection.deviceId}`} label="Transtek" icon="scale-outline" detail="Dispositivo no disponible · Sin lectura" checked disabled={savingSource} onPress={() => void choose(selection)} />}
      {legacySavedChoices ? <SourceChoice prefix={kind} id="saved" label="Registros guardados" detail={savedLatest ? `${stamp(savedLatest)}${savedLatest.demo ? ' · Ejemplo' : ''}` : 'Sin lectura'} checked={selection.provider === 'saved'} icon="pencil-outline" disabled={savingSource} onPress={() => void choose({ provider: 'saved' })} /> : savedChoices.map(choice => <RecordedSourceChoice prefix={kind} key={choice.source} source={choice.source} detail={choice.detail} checked={choice.checked} disabled={savingSource} onSelect={choose} />)}
      {sourceState.error && canReadHealth && <><Text style={s.hint}>No se pudieron consultar las fuentes de Apple Salud.</Text><Pressable testID={id('source-retry')} accessibilityRole="button" style={s.textButton} onPress={() => setSourceAttempt(value => value + 1)}><Text style={s.link}>Reintentar</Text></Pressable></>}
      {!!sourceError && <Text testID={id('source-error')} accessibilityRole="alert" style={s.error}>{sourceError}</Text>}
      {savingSource && <Text accessibilityLiveRegion="polite" style={s.hint}>Guardando fuente…</Text>}
    </> : <>
      <TextField testID={id('filter-from')} label="Desde · AAAA-MM-DD" value={from} onChangeText={setFrom} autoCapitalize="none" />
      <TextField testID={id('filter-to')} label="Hasta · AAAA-MM-DD" value={to} onChangeText={setTo} autoCapitalize="none" />
      <Text style={s.hint}>{canReadHealth ? 'Hasta 31 días por consulta de Apple Salud.' : 'Elige el período que quieres consultar.'}</Text>
      {!!filterError && <Text accessibilityRole="alert" style={s.error}>{filterError}</Text>}
      <Pressable testID={id('filter-apply')} accessibilityRole="button" onPress={applyPeriod} style={s.addButton}><Text style={s.addText}>Aplicar fechas</Text></Pressable>
      <Pressable testID={id('filter-clear')} accessibilityRole="button" onPress={clearPeriod} style={s.textButton}><Text style={s.link}>Limpiar</Text></Pressable>
    </>}
  </InlinePopup>;
  return <View testID={id('history-screen')} style={s.root}><ArchivePopup title={parameter.label} titleTestID={id('history-title')} contentKey={detail?.id ?? `${kind}-history`} onClose={onClose} onBack={back} overlay={popup} onOverlayDismiss={dismissOverlay} footer={<View style={s.footer}>
    {!detail && <Pressable testID={id('add-record')} accessibilityRole="button" accessibilityLabel={`Agregar registro de ${parameter.label.toLocaleLowerCase('es')}`} onPress={onAddRecord} style={s.addButton}><Icon name="plus" size={17} color={colors.tealDark} /><Text style={s.addText}>Agregar registro</Text></Pressable>}
    <Text style={[s.footnote, { minHeight: Math.ceil(26 * fontScale) }]}>{canReadHealth ? 'Apple Salud · hasta 31 días por consulta\n' : ''}{saved.some(reading => reading.demo) ? 'Historial · Incluye datos de ejemplo' : 'Historial · Lecturas locales'}</Text>
  </View>}>
    {!!error && <Text testID={id('error')} accessibilityRole="alert" style={s.error}>{error}</Text>}
    {detail ? <View testID={id('detail')}><Text style={s.largeValue}>{valueText(detail, kind)}{detail.value !== undefined && <Text style={s.largeUnit}> {parameter.unit}</Text>}</Text><Text style={s.latestDate}>{stamp(detail)}</Text><Text style={s.detailSource}>{detail.source}</Text><Text style={s.detailHint}>{dailySteps ? detail.day === toISO(new Date()) ? 'Total de hoy · parcial' : 'Total diario' : interval ? `Último intervalo${detail.stage ? ` · ${detail.stage}` : ''}` : 'Lectura del dispositivo'} · solo lectura</Text></View> : <>
      <View testID={id('hero')} style={[s.hero, { minHeight: Math.ceil(60 * fontScale) }]}>
        <View style={s.heroValue}>{latest?.value !== undefined ? <Text testID={id('latest-value')} accessibilityLabel={`${valueText(latest, kind)} ${parameter.unit}`} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.5} style={[s.largeValue, { fontSize: heroSize }]}>{valueText(latest, kind)}<Text style={[s.largeUnit, { fontSize: heroSize * 20 / 42 }]}> {parameter.unit}</Text></Text> : <Text testID={id('latest-value')} style={s.noReading}>Sin lectura</Text>}</View>
        <Pressable testID={id('favorite')} accessibilityRole="button" accessibilityLabel={onToggleFavorite ? favorite ? 'Quitar de favoritos' : 'Agregar a favoritos' : 'Agrega un registro para marcar como favorito'} accessibilityState={{ selected: favorite, disabled: !onToggleFavorite }} disabled={!onToggleFavorite} onPress={onToggleFavorite} style={[s.iconButton, !onToggleFavorite && s.disabled]}><Icon name={favorite ? 'heartFilled' : 'heart'} size={21} color={colors.teal} /></Pressable>
        <Pressable testID={id('filters')} accessibilityRole="button" accessibilityLabel="Filtrar fechas del historial" onPress={() => { setFrom(period.from); setTo(period.to); setFilterError(''); setOverlay('filters'); }} style={s.iconButton}><Icon name="filters" size={24} color={colors.tealDark} /></Pressable>
      </View>
      <Text testID={id('latest-metadata')} style={s.latestDate}>{latest ? `${dailySteps && selection.provider !== 'saved' ? latest.day === toISO(new Date()) ? 'Total de hoy · parcial' : 'Total diario' : interval && selection.provider !== 'saved' ? 'Último intervalo' : 'Último registro'} · ${stamp(latest)}` : ' '}</Text>
      <Pressable testID={id('source-button')} accessibilityRole="button" accessibilityLabel={`Fuente de ${parameter.label.toLocaleLowerCase('es')}: ${sourceLabel}`} accessibilityState={{ expanded: overlay === 'sources' }} onPress={() => { setSourceError(''); setOverlay('sources'); }} style={s.sourceButton}><Icon name={sourceIcon} size={18} color={colors.tealDark} /><Text numberOfLines={1} style={s.sourceButtonText}>{sourceLabel}</Text><Icon name="chevronDown" size={17} color={colors.tealDark} /></Pressable>
      {selection.provider === 'jc-vital-v8' && !latest && <Text style={s.status}>Este brazalete aún no ha enviado una lectura de este parámetro.</Text>}
      {selection.provider === 'transtek' && !latest && <Text style={s.status}>Esta báscula aún no ha enviado un peso estable.</Text>}
      {selection.provider === 'apple-health' && !canReadHealth && <Text style={s.status}>Activa este parámetro en Apple Salud desde Dispositivos vinculados.</Text>}
      {healthView.busy && <Text style={s.status} accessibilityLiveRegion="polite">Actualizando historial…</Text>}
      {healthView.error && <View><Text style={s.error}>No se pudo consultar Apple Salud.</Text><Pressable testID={id('history-retry')} accessibilityRole="button" style={s.textButton} onPress={() => session.current?.refresh()}><Text style={s.link}>Reintentar</Text></Pressable></View>}
      {healthView.sourceUnavailable && <Text style={s.status}>La fuente de Apple Salud no está disponible. Revisa su acceso en Salud.</Text>}
      {Array.from(groups, ([month, readings]) => <View key={month}><Text testID={id(`history-month-${month}`)} style={s.monthTitle}>{month ? monthLabel(`${month}-01`) : 'Sin fecha del dispositivo'}</Text>{readings.map(reading => <Pressable key={reading.id} testID={id(`history-row-${reading.id}`)} accessibilityRole="button" accessibilityLabel={`${parameter.label}, ${stamp(reading)}, ${valueText(reading, kind)}${reading.value === undefined ? '' : ` ${parameter.unit}`}, ${reading.source}${reading.demo ? ', dato de ejemplo' : ''}${reading.stage ? `, ${reading.stage}` : ''}`} onPress={() => reading.savedId ? onOpenSavedRecord(reading.savedId) : setDetail(reading)} style={({ pressed }) => [s.historyRow, pressed && s.pressed]}><View style={s.historyRowMain}><Text style={s.historyDate}>{stamp(reading)}</Text><Text style={s.historySource}>{reading.source}{reading.demo ? ' · Ejemplo' : ''}</Text></View><Text style={s.historyValue}>{valueText(reading, kind)}{reading.value !== undefined && <Text style={s.historyUnit}> {parameter.unit}</Text>}</Text><Icon name="chevronRight" size={17} color="#6D89A0" /></Pressable>)}</View>)}
      {!rows.length && !healthView.busy && <View style={s.empty}><Text style={s.emptyTitle}>No hay registros en estas fechas</Text><Text style={s.hint}>Agrega una medición o elige otro período.</Text></View>}
      {(healthView.hasMore || healthView.page > 0) && <View style={s.pager}><Pressable testID={id('history-previous')} accessibilityRole="button" disabled={healthView.busy || !healthView.page} onPress={() => session.current?.previous()} style={[s.textButton, (!healthView.page || healthView.busy) && s.disabled]}><Text style={s.link}>Anterior</Text></Pressable><Text style={s.hint}>Página {healthView.page + 1}</Text><Pressable testID={id('history-next')} accessibilityRole="button" disabled={healthView.busy || !healthView.hasMore || healthView.limited} onPress={() => session.current?.next()} style={[s.textButton, (healthView.busy || !healthView.hasMore || healthView.limited) && s.disabled]}><Text style={s.link}>Siguiente</Text></Pressable></View>}
      {healthView.limited && <Text style={s.status}>Acota las fechas para consultar más registros de Apple Salud.</Text>}
    </>}
  </ArchivePopup></View>;
}

function recordedSourceIcon(source: string) {
  return source === 'Manual' || source === 'Registros guardados' ? 'pencil-outline' : source === 'Báscula inteligente' ? 'scale-outline' : source === 'Apple Watch' ? 'watch-outline' : source === 'Abbott' ? 'hardware-chip-outline' : 'pulse-outline';
}
function RecordedSourceChoice({ prefix, source, detail, checked, disabled, onSelect }: { prefix: string; source: BodyParameterSource; detail: string; checked: boolean; disabled: boolean; onSelect: (selection: ParameterSourceSelection) => Promise<void> }) {
  return <SourceChoice prefix={prefix} id={`saved-${source}`} label={source} detail={detail} checked={checked} icon={recordedSourceIcon(source)} disabled={disabled} onPress={() => void onSelect({ provider: 'saved', source })} />;
}
function SourceChoice({ prefix, id, label, detail, checked, disabled, onPress, icon = 'watch-outline' }: { prefix: string; id: string; label: string; detail: string; checked?: boolean; disabled?: boolean; onPress: () => void; icon?: string }) {
  return <Pressable testID={`${prefix}-source-choice-${id}`} accessibilityRole="radio" accessibilityLabel={`${label}, ${detail}`} accessibilityState={{ checked: !!checked, disabled }} aria-checked={!!checked} disabled={disabled} onPress={onPress} style={({ pressed }) => [s.sourceRow, pressed && s.pressed]}><Icon name={icon} size={24} color={colors.tealDark} /><View style={s.sourceMain}><Text style={s.sourceName}>{label}</Text><Text style={s.sourceDetail}>{detail}</Text></View><View style={s.checkSlot}>{checked && <Icon name="check" size={23} color={colors.teal} />}</View></Pressable>;
}
function InlinePopup({ title, testID, closeTestID, onClose, busy, children }: { title: string; testID: string; closeTestID: string; onClose: () => void; busy?: boolean; children: ReactNode }) {
  return <KeyboardAvoidingView style={s.overlay} behavior={Platform.OS === 'ios' ? 'padding' : undefined}><Pressable testID={`${testID}-backdrop`} accessibilityRole="button" accessibilityLabel="Cerrar ventana" disabled={busy} onPress={onClose} style={StyleSheet.absoluteFill} /><View testID={testID} role="dialog" accessibilityLabel={title} accessibilityViewIsModal style={s.card}><View style={s.cardHeader}><Text accessibilityRole="header" style={s.cardTitle}>{title}</Text><Pressable testID={closeTestID} accessibilityRole="button" accessibilityLabel="Cerrar ventana" disabled={busy} onPress={onClose} style={s.close}><Icon name="close" size={22} color={colors.navy} /></Pressable></View><ScrollView keyboardShouldPersistTaps="handled" style={s.cardScroll} contentContainerStyle={s.cardContent}>{children}</ScrollView></View></KeyboardAvoidingView>;
}
const s = StyleSheet.create({
  root: { flex: 1 }, hero: { flexDirection: 'row', alignItems: 'center', gap: 5 }, heroValue: { flex: 1, minWidth: 0 }, largeValue: { color: colors.navy, fontSize: 42, lineHeight: 50, fontWeight: '700', letterSpacing: -.7 }, largeUnit: { color: '#748DA8', fontSize: 20, fontWeight: '400', letterSpacing: 0 }, noReading: { color: colors.navy, fontSize: 28, lineHeight: 50, fontWeight: '600' }, iconButton: { width: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' }, latestDate: { color: '#748DA8', fontSize: 12, lineHeight: 18, marginTop: 7 }, sourceButton: { flexDirection: 'row', gap: 9, alignItems: 'center', alignSelf: 'center', maxWidth: '100%', minHeight: 42, borderWidth: 1, borderColor: colors.teal, borderRadius: 24, paddingHorizontal: 18, marginTop: 20, marginBottom: 24 }, sourceButtonText: { color: colors.tealDark, fontSize: 14, flexShrink: 1 },
  monthTitle: { color: '#879EB3', fontSize: 12, lineHeight: 18, marginTop: 8, marginBottom: 6, textTransform: 'capitalize' }, historyRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 15, minHeight: 65, borderBottomWidth: 1, borderBottomColor: '#E9F0F3' }, historyRowMain: { flex: 1, minWidth: 0 }, historyDate: { color: colors.navy, fontSize: 12, lineHeight: 18 }, historySource: { color: '#8AA0B2', fontSize: 10, lineHeight: 15, marginTop: 4 }, historyValue: { color: colors.navy, fontSize: 16, fontWeight: '600', flexShrink: 1, textAlign: 'right' }, historyUnit: { color: '#748DA8', fontSize: 10, fontWeight: '400' }, pressed: { opacity: .65 }, disabled: { opacity: .4 },
  footer: { alignItems: 'center', gap: 15 }, addButton: { minHeight: 40, borderRadius: 24, paddingHorizontal: 19, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, backgroundColor: '#EAF7FA' }, addText: { fontSize: 12, color: colors.tealDark }, footnote: { fontSize: 9, lineHeight: 13, textAlign: 'center', color: '#8CA0B8' }, status: { color: '#748DA8', fontSize: 11, lineHeight: 17, marginBottom: 12 }, error: { color: colors.danger, fontSize: 12, lineHeight: 18, marginVertical: 8 }, hint: { color: '#748DA8', fontSize: 12, lineHeight: 18 }, empty: { paddingVertical: 30, alignItems: 'center', gap: 10 }, emptyTitle: { color: colors.navy, fontSize: 14, fontWeight: '600' }, detailSource: { color: '#86A0B0', fontSize: 12, lineHeight: 18, marginTop: 8 }, detailHint: { color: '#8AA0B2', fontSize: 11, lineHeight: 17, marginTop: 22 }, textButton: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 }, link: { color: colors.tealDark, fontSize: 12 }, pager: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 14 },
  overlay: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, zIndex: 20, backgroundColor: 'rgba(8,36,65,.30)', alignItems: 'center', justifyContent: 'center', padding: 14 }, card: { width: '100%', maxWidth: 430, maxHeight: '95%', backgroundColor: 'white', borderRadius: 24, padding: 18 }, cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 }, cardTitle: { flex: 1, fontSize: 18, lineHeight: 24, fontWeight: '700', color: colors.navy }, close: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#EFF5F7', alignItems: 'center', justifyContent: 'center' }, cardScroll: { flexShrink: 1 }, cardContent: { paddingBottom: 4, gap: 4 }, sourceRow: { minHeight: 74, flexDirection: 'row', alignItems: 'center', gap: 13, paddingVertical: 13, borderBottomWidth: 1, borderBottomColor: '#E9F0F3' }, sourceMain: { flex: 1, minWidth: 0 }, sourceName: { color: colors.navy, fontSize: 15, lineHeight: 21, fontWeight: '600' }, sourceDetail: { color: '#879EB3', fontSize: 11, lineHeight: 16, marginTop: 4 }, checkSlot: { width: 24, alignItems: 'center' },
});
