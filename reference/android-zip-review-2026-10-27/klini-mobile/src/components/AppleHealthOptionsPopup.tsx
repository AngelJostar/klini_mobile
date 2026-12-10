import React, { useEffect, useRef, useState } from 'react';
import Constants from 'expo-constants';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppState, BackHandler, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { colors, Icon } from './ui';
import { appleHealthUnavailable, requestAppleHealthAccess } from '../services/appleHealth';
import { HEALTH_CATEGORIES, type HealthCategory } from '../services/appleHealthReader';
import { AppleHealthSetupError } from '../services/appleHealthErrors';
import { canUseAppleHealthRuntime, type HealthSourceSelections } from '../domain/appleHealth';
import AppleHealthSourcePicker from './AppleHealthSourcePicker';

type Page = 'parameters' | 'about' | 'sources';

export default function AppleHealthOptionsPopup({ selected, onSelectedChange, onClose, requested = [], onSave, permitted = true, sources = {} }: {
  requested?: readonly HealthCategory[];
  onSave?: (categories: HealthCategory[], sources: HealthSourceSelections, activate: boolean) => void;
  sources?: HealthSourceSelections;
  permitted?: boolean;
  selected: readonly HealthCategory[];
  onSelectedChange: (categories: HealthCategory[]) => void;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const canUseHealth = permitted && canUseAppleHealthRuntime(Platform.OS, Constants.executionEnvironment);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [page, setPage] = useState<Page>('parameters');
  const [draftSources, setDraftSources] = useState<HealthSourceSelections>(() => ({ ...sources }));
  const [sourceCategory, setSourceCategory] = useState<HealthCategory | null>(null);
  const generation = useRef(0);
  const pending = useRef(false);
  const mounted = useRef(true);
  const card = useRef<React.ComponentRef<typeof View>>(null);
  const previousPage = useRef<Page>('parameters');
  const lastSource = useRef<HealthCategory | null>(null);
  const navigation = useRef({ page, sourceCategory, onClose });
  useEffect(() => { navigation.current = { page, sourceCategory, onClose }; }, [page, sourceCategory, onClose]);

  function closeStep() {
    if (pending.current) return;
    const current = navigation.current;
    if (current.sourceCategory) setSourceCategory(null);
    else if (current.page === 'sources') setPage('about');
    else if (current.page === 'about') setPage('parameters');
    else current.onClose();
  }

  useEffect(() => {
    mounted.current = true;
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'background') generation.current++;
    });
    return () => { mounted.current = false; subscription.remove(); };
  }, []);
  useEffect(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', () => { closeStep(); return true; });
    if (Platform.OS !== 'web') return () => back.remove();
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const keydown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); event.stopImmediatePropagation(); closeStep(); return; }
      if (event.key !== 'Tab') return;
      const node = card.current as unknown as HTMLElement | null;
      if (!node) return;
      const controls = [...node.querySelectorAll<HTMLElement>('button,input,[tabindex="0"]')].filter(element => element.getClientRects().length && !element.hasAttribute('disabled') && element.getAttribute('aria-disabled') !== 'true' && !element.closest('[aria-hidden="true"]'));
      const first = controls[0], last = controls[controls.length - 1];
      if (!first) { event.preventDefault(); return; }
      if (!node.contains(document.activeElement)) { event.preventDefault(); (event.shiftKey ? last : first)?.focus(); }
      else if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    window.addEventListener('keydown', keydown, true);
    return () => { back.remove(); window.removeEventListener('keydown', keydown, true); if (previous?.isConnected) previous.focus({ preventScroll: true }); };
  }, []);
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const target = sourceCategory ? 'apple-health-about-back' : page === 'parameters'
      ? previousPage.current === 'about' ? 'apple-health-options-info' : 'apple-health-options-close'
      : page === 'about' && previousPage.current === 'sources' ? 'apple-health-options-sources'
        : page === 'sources' && lastSource.current ? `apple-health-source-open-${lastSource.current}` : 'apple-health-about-back';
    const frame = requestAnimationFrame(() => {
      const node = card.current as unknown as HTMLElement | null;
      node?.querySelector<HTMLElement>(`[data-testid="${target}"]`)?.focus({ preventScroll: true });
    });
    previousPage.current = page;
    return () => cancelAnimationFrame(frame);
  }, [page, sourceCategory]);

  async function connect() {
    if (!permitted || pending.current || !selected.length) return;
    pending.current = true;
    const current = ++generation.current;
    const categories = [...selected];
    const assignments = { ...draftSources };
    setBusy(true); setMessage('');
    try {
      if (canUseHealth) await requestAppleHealthAccess(categories.filter(id => !requested.includes(id)));
      if (!mounted.current || current !== generation.current) return;
      onSave?.(categories, assignments, canUseHealth);
    } catch (error) {
      if (mounted.current && current === generation.current) setMessage(error instanceof AppleHealthSetupError ? error.message : Platform.OS === 'ios' ? 'No se pudo consultar Apple Salud. Revisa los permisos en Salud y comprueba que instalaste una compilación con HealthKit.' : appleHealthUnavailable);
    } finally {
      pending.current = false;
      if (mounted.current) setBusy(false);
    }
  }

  const main = page === 'parameters';
  const title = main ? 'Apple Salud' : page === 'about' ? 'Acerca de Apple Salud' : 'Fuentes de datos';
  const disabled = busy || !selected.length || !permitted;
  return <View testID="apple-health-options-overlay" style={[s.overlay, { paddingTop: Math.max(16, insets.top), paddingBottom: Math.max(16, insets.bottom), paddingLeft: Math.max(16, insets.left), paddingRight: Math.max(16, insets.right) }]}>
    <Pressable testID="apple-health-options-backdrop" accessibilityRole="button" accessibilityLabel={main ? 'Cerrar selección de Apple Salud' : 'Volver a la pantalla anterior'} disabled={busy} onPress={closeStep} style={StyleSheet.absoluteFill} />
    <View ref={card} testID="apple-health-options-popup" role="dialog" aria-modal accessibilityLabel={title} accessibilityViewIsModal onAccessibilityEscape={closeStep} style={s.card}>
      <View style={s.header}>
        {main ? <View style={s.badge} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"><Icon name="heartFilled" size={24} color="#F36B88" /></View> : <Pressable testID="apple-health-about-back" accessibilityRole="button" accessibilityLabel="Volver a la pantalla anterior" disabled={busy} onPress={closeStep} style={s.back}><Icon name="back" size={22} /></Pressable>}
        <Text accessibilityRole="header" style={[s.title, !main && s.aboutTitle]}>{title}</Text>
        {main && <><Pressable testID="apple-health-options-info" accessibilityRole="button" accessibilityLabel="Acerca de Apple Salud" disabled={busy} onPress={() => setPage('about')} style={s.info}><Icon name="info" size={25} color={colors.tealDark} /></Pressable><Pressable testID="apple-health-options-close" accessibilityRole="button" accessibilityLabel="Cerrar selección de Apple Salud" disabled={busy} onPress={() => { if (!pending.current) onClose(); }} style={s.close}><Icon name="close" size={21} color="#7D94A8" /></Pressable></>}
      </View>
      <ScrollView key={`${page}-${sourceCategory ?? ''}`} testID="apple-health-options" style={s.scroll} contentContainerStyle={main ? s.parameters : s.information} showsVerticalScrollIndicator keyboardShouldPersistTaps="handled">
        {main && <View testID="apple-health-parameters">
          {HEALTH_CATEGORIES.map(category => <View testID={`apple-health-parameter-row-${category.id}`} style={s.choice} key={category.id}>
            <Text style={s.choiceLabel}>{category.label}</Text>
            <Switch testID={`apple-health-category-${category.id}`} accessibilityLabel={`Consultar ${category.label}`} disabled={busy || !permitted} value={selected.includes(category.id)} onValueChange={enabled => { setMessage(''); onSelectedChange(enabled ? [...selected, category.id] : selected.filter(id => id !== category.id)); }} thumbColor={colors.white} trackColor={{ false: '#DBE2EA', true: colors.teal }} ios_backgroundColor="#DBE2EA" />
          </View>)}
        </View>}
        {page === 'about' && <View testID="apple-health-options-about">
          <AboutSection title="Conexión"><Text testID={!canUseHealth ? 'apple-health-availability' : undefined} style={s.text}>Usa una versión compatible de Klini en iPhone. Expo Go no admite esta conexión.{!permitted ? ' Solo puede vincularse al perfil titular de este iPhone.' : ''}</Text></AboutSection>
          <AboutSection title="Lecturas"><Text style={s.text}>Los parámetros que elijas aparecerán primero en Parámetros corporales. Se actualizan al abrir esa pantalla, al volver a Klini y mientras la app esté activa. Dependen de la sincronización de Salud; no son lecturas en tiempo real ni en segundo plano. Actividad y sueño muestran el último intervalo, no totales diarios o de una noche.</Text></AboutSection>
          <AboutSection title="Permisos"><Text style={s.text}>Apple solicita acceso de lectura a cada categoría nueva. Puedes revisar los permisos en Salud del iPhone. Seleccionar aquí no confirma que estén autorizados; la ausencia de lecturas tampoco confirma una denegación.</Text></AboutSection>
          <AboutSection title="Privacidad"><Text style={s.text}>Las mediciones son de solo lectura y se muestran en tu iPhone sin enviarse al servidor ni a Klini IA. Solo se conserva la selección; las mediciones permanecen temporalmente en la pantalla.</Text></AboutSection>
          <Pressable testID="apple-health-options-sources" accessibilityRole="button" accessibilityLabel="Administrar fuentes de datos de Apple Salud" onPress={() => setPage('sources')} style={s.sourcesLink}><Text style={s.sourcesLabel}>Fuentes de datos</Text><Icon name="chevronRight" size={19} color={colors.tealDark} /></Pressable>
        </View>}
        {page === 'sources' && (sourceCategory ? <AppleHealthSourcePicker key={sourceCategory} categoryId={sourceCategory} label={HEALTH_CATEGORIES.find(category => category.id === sourceCategory)!.label.replace(' (último intervalo)', '')} selected={draftSources[sourceCategory]} requested={requested.includes(sourceCategory)} onBack={() => setSourceCategory(null)} onSelect={source => { setDraftSources(current => { const next = { ...current }; if (source) next[sourceCategory] = source; else delete next[sourceCategory]; return next; }); setSourceCategory(null); }} /> : <View testID="apple-health-sources-list">
          <Text style={s.text}>Elige de dónde se consultará cada parámetro. Los cambios se aplican al aceptar la selección.</Text>
          {!canUseHealth && <Text style={s.text}>Las fuentes se eligen desde una compilación compatible de Klini en iPhone.</Text>}
          {HEALTH_CATEGORIES.filter(category => selected.includes(category.id)).map(category => <Pressable key={category.id} testID={`apple-health-source-open-${category.id}`} accessibilityRole="button" accessibilityLabel={`Elegir fuente de ${category.label}`} disabled={busy || !canUseHealth} accessibilityState={{ disabled: busy || !canUseHealth }} onPress={() => { lastSource.current = category.id; setSourceCategory(category.id); }} style={[s.sourceRow, !canUseHealth && s.disabled]}><View style={s.sourceMain}><Text style={s.sourceName}>{category.label}</Text><Text style={s.sourceValue}>{draftSources[category.id]?.name ?? 'Automático · Apple Salud'}</Text></View><Icon name="chevronRight" size={18} color={colors.tealDark} /></Pressable>)}
          {!selected.length && <Text style={s.text}>Activa un parámetro para elegir su fuente.</Text>}
        </View>)}
      </ScrollView>
      {main && <View style={s.footer}>
        {!!message && <Text testID="apple-health-options-error" accessibilityRole="alert" style={s.error}>{message}</Text>}
        <Pressable accessibilityRole="button" accessibilityLabel="Aceptar selección de Apple Salud" accessibilityHint={!permitted ? 'Solo el perfil titular de este iPhone puede guardar esta selección.' : !selected.length ? 'Selecciona al menos un parámetro.' : !canUseHealth ? 'Guarda la selección. La conexión requiere una compilación compatible de Klini en iPhone.' : 'Confirma la selección y solicita acceso a las categorías nuevas.'} accessibilityState={{ disabled, busy }} disabled={disabled} onPress={connect} style={[s.button, disabled && s.disabled]} testID="apple-health-connect"><Text style={s.buttonText}>{busy ? canUseHealth ? 'Consultando…' : 'Guardando…' : 'Aceptar'}</Text></Pressable>
      </View>}
    </View>
  </View>;
}

function AboutSection({ title, children }: { title: string; children: React.ReactNode }) {
  return <View style={s.section}><Text accessibilityRole="header" style={s.sectionTitle}>{title}</Text>{children}</View>;
}

const s = StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFill, zIndex: 110, justifyContent: 'center', alignItems: 'center', padding: 16, backgroundColor: 'rgba(8,36,65,.32)' },
  card: { width: '100%', maxWidth: 370, maxHeight: '100%', flexShrink: 1, backgroundColor: colors.white, borderRadius: 24, padding: 18, boxShadow: '0 12px 32px rgba(8,36,65,.16)' },
  header: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 5, paddingBottom: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#E1E9EF' },
  badge: { width: 38, height: 38, borderRadius: 11, borderWidth: 1, borderColor: '#EEF2F5', alignItems: 'center', justifyContent: 'center', marginRight: 5 },
  title: { flex: 1, minWidth: 0, color: colors.navy, fontSize: 19, lineHeight: 25, fontWeight: '700' },
  aboutTitle: { fontSize: 18, lineHeight: 24 },
  back: { width: 44, height: 44, alignItems: 'flex-start', justifyContent: 'center' },
  info: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  scroll: { flexShrink: 1, minHeight: 0 }, parameters: { paddingBottom: 1 }, information: { paddingTop: 4, paddingBottom: 4, gap: 12 },
  choice: { minHeight: 60, flexDirection: 'row', alignItems: 'center', gap: 14, borderBottomColor: '#E6EDF2', borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: 10 },
  choiceLabel: { flex: 1, minWidth: 0, fontSize: 15, lineHeight: 21, color: colors.navy },
  footer: { flexShrink: 0, paddingTop: 24, paddingBottom: 2, alignItems: 'center', gap: 12 },
  button: { minHeight: 44, minWidth: 132, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 26, paddingVertical: 11, borderRadius: 25, backgroundColor: colors.tealDark },
  buttonText: { textAlign: 'center', fontWeight: '600', color: colors.white, fontSize: 15, lineHeight: 21 },
  disabled: { opacity: .5 },
  section: { paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#E1E9EF', gap: 5 },
  sectionTitle: { color: colors.navy, fontSize: 17, lineHeight: 23, fontWeight: '700' },
  text: { color: '#526C84', fontSize: 13, lineHeight: 20 },
  sourcesLink: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 12 },
  sourcesLabel: { flex: 1, color: colors.tealDark, fontSize: 13, fontWeight: '600' },
  sourceRow: { minHeight: 64, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', gap: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#E1E9EF' },
  sourceMain: { flex: 1, minWidth: 0 }, sourceName: { color: colors.navy, fontSize: 14, lineHeight: 20 }, sourceValue: { color: colors.tealDark, fontSize: 12, lineHeight: 18, marginTop: 3 },
  error: { color: colors.danger, fontSize: 12, lineHeight: 18, textAlign: 'center' },
});
