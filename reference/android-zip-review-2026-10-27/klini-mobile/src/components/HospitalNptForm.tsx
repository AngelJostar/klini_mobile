import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Keyboard, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, useWindowDimensions, View } from 'react-native';
import type { DoctorDemoItem } from '../domain/doctorDemo';
import { createId } from '../domain/reducer';
import {
  groupByStep, newNptDemo, nptProblem, nptReviewLines, nptSteps, patientName,
  type NptDraft, type NptEntry, type NptField, type NptStep,
} from '../domain/hospitalNpt';
import ArchivePopup from './ArchivePopup';
import { NptFormFields, NptIngredients, NptPickerPanel, type NptPicker } from './HospitalNptFields';
import { colors, Icon } from './ui';

type Props = {
  hospital: DoctorDemoItem;
  initial?: NptEntry;
  onExit: () => void;
  onSave: (entry: NptEntry) => void;
};
type Page = NptStep | 'review';
type Overlay = NptPicker | 'exit';

function Progress({ page, onPress }: { page: Page; onPress?: (step: NptStep) => void }) {
  const current = page === 'review' ? 7 : page;
  const { width } = useWindowDimensions();
  const compact = width < 370;
  return <View style={s.progress}>
    {nptSteps.map((title, index) => {
      const step = (index + 1) as NptStep;
      const done = step < current;
      const active = step === current;
      return <React.Fragment key={title}>
        {index > 0 && <View style={[s.link, done || active ? s.tealLine : null]} />}
        <Pressable accessibilityRole="button" accessibilityLabel={'Paso ' + step + ', ' + title + (done ? ', completado' : '')}
          disabled={!done || !onPress} accessibilityState={{ selected: active, disabled: !done || !onPress }} hitSlop={{ top: 5, bottom: 5 }}
          onPress={() => onPress?.(step)}
          style={[s.node, compact && s.compact, active && s.current]}>
          <View style={[s.square, done && s.done, active && s.active]}>
            {done ? <Icon name="check" color={colors.tealDark} size={compact ? 16 : 20} /> :
              <Text style={[s.number, active && s.white]}>{step}</Text>}
          </View>
        </Pressable>
      </React.Fragment>;
    })}
    <Text accessibilityLiveRegion="polite" style={[s.counter, compact && s.smallCounter]}>
      {page === 'review' ? 'Revisión' : <>Paso <Text style={s.bold}>{page}</Text> de 6</>}
    </Text>
  </View>;
}

function Summary({ draft, review, onEdit }: { draft: NptDraft; review: boolean; onEdit?: (step: NptStep) => void }) {
  return <View style={s.summary}>
    {nptSteps.map((label, index) => {
      const step = (index + 1) as NptStep;
      const lines = review ? nptReviewLines(draft, step) : [];
      const current = !review && step === 6;
      return <View key={label} style={index > 0 && s.separator}>
        <Pressable testID={'npt-summary-' + step} disabled={!onEdit} accessibilityRole={onEdit ? 'button' : 'header'}
          accessibilityLabel={onEdit ? 'Editar ' + label : label}
          onPress={() => onEdit?.(step)} style={({ pressed }) => [s.summaryRow, pressed && s.pressed]}>
          <View style={[s.marker, current && s.active]}>{current ? <Text style={s.six}>6</Text> : <Icon name="check" color={colors.tealDark} size={15} />}</View>
          <Text style={[s.summaryText, review && s.bold]}>{label}</Text>
          {onEdit && <Icon name="chevronRight" size={17} color={colors.muted} />}
        </Pressable>
        {review && <View style={s.lines}>
          {lines.length ? lines.map(([name, value]) => <View key={name} style={s.data}>
            <Text style={s.dataTitle}>{name}</Text>
            <Text selectable style={s.dataValue}>{value}</Text>
          </View>) : <Text style={s.dataTitle}>Sin componentes agregados</Text>}
        </View>}
      </View>;
    })}
  </View>;
}

export default function HospitalNptForm({ hospital, initial, onExit, onSave }: Props) {
  const [requestId] = useState(() => initial?.id ?? createId('npt'));
  const [original] = useState(() => initial?.draft ?? newNptDemo());
  const [draft, setDraft] = useState(original);
  const sent = initial?.status === 'demo-sent';
  const [page, setPage] = useState<Page>(sent ? 'review' : 1);
  const [returnTo, setReturnTo] = useState<6 | 'review' | null>(null);
  const [overlay, setOverlay] = useState<Overlay | null>(null);
  const [problem, setProblem] = useState<ReturnType<typeof nptProblem>>(null);
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const review = page === 'review';
  const step = review ? 6 : page;
  const title = sent ? 'Solicitud de mezcla' : review ? 'Revisar solicitud' : nptSteps[step - 1];
  const patient = draft.fields;
  const dismissOverlay = () => setOverlay(null);

  function save(status: NptEntry['status']) {
    if (sent) return;
    Keyboard.dismiss();
    onSave({ id: requestId, hospitalId: hospital.id, draft, status, savedAt: Date.now() });
  }
  const exit = useCallback(() => {
    Keyboard.dismiss();
    if (draft !== original) setOverlay('exit');
    else onExit();
  }, [draft, original, onExit]);
  const go = useCallback((next: Page) => {
    Keyboard.dismiss();
    setProblem(null);
    setPage(next);
    setReturnTo(null);
    scroll.current?.scrollTo({ y: 0, animated: false });
  }, []);
  const back = useCallback(() => {
    if (sent) { onExit(); return; }
    if (overlay) { setOverlay(null); return; }
    if (returnTo || review) { go(returnTo ?? 6); return; }
    if (step > 1) go((step - 1) as NptStep);
    else exit();
  }, [exit, go, onExit, overlay, returnTo, review, sent, step]);
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      event.preventDefault();
      back();
    };
    window.addEventListener('keydown', escape);
    return () => window.removeEventListener('keydown', escape);
  }, [back]);

  function change(key: NptField, value: string) {
    setProblem(null);
    setDraft(current => ({ ...current, fields: { ...current.fields, [key]: value } }));
  }
  function edit(target: NptStep) {
    go(target);
    if (review || step === 6 && target !== 6) setReturnTo(review ? 'review' : 6);
  }
  function advance() {
    const target = returnTo ?? (step < 6 ? (step + 1) as NptStep : 'review');
    const through = target === 'review' ? 6 : target - 1;
    for (let index = 1; index <= through; index++) {
      const issue = nptProblem(draft, index as NptStep);
      if (!issue) continue;
      go(index as NptStep);
      setProblem(issue);
      if (issue.field === 'weight') requestAnimationFrame(() => scroll.current?.scrollToEnd({ animated: true }));
      return;
    }
    if (review) save('demo-sent');
    else go(target);
  }
  const saveDraft = <Pressable testID="npt-save" accessibilityRole="button" accessibilityLabel="Guardar borrador"
    onPress={() => save('draft')} style={({ pressed }) => [s.save, review && s.draftButton, pressed && s.pressed]}>
    <Text style={[s.saveText, s.draftText]}>Guardar borrador</Text>
  </Pressable>;
  const footer = sent ? <View style={s.actions}>
    <Pressable accessibilityRole="button" testID="npt-return" onPress={onExit} style={s.primary}>
      <Text style={s.primaryText}>Volver a solicitudes enviadas</Text>
    </Pressable>
  </View> : <>
    {page === 5 && <View style={s.set}>
      <Text style={s.summaryText}>Set de infusión</Text>
      <Switch accessibilityLabel="Set de infusión" testID="npt-infusion-set" value={draft.infusionSet}
        trackColor={{ false: '#DFE6EB', true: colors.teal }} thumbColor="white"
        onValueChange={infusionSet => setDraft(current => ({ ...current, infusionSet }))} />
    </View>}
    {problem && <Text accessibilityRole="alert" style={s.issue}>{problem.message}</Text>}
    <View style={[s.actions, review && s.reviewActions]}>
      {(page !== 1 || returnTo) && <Pressable testID="npt-back" accessibilityRole="button" accessibilityLabel="Atrás"
        onPress={back} style={({ pressed }) => [s.back, review && s.reviewBack, pressed && s.pressed]}>
        <Icon name="back" color={colors.tealDark} size={19} /><Text style={s.backText}>Atrás</Text>
      </Pressable>}
      {review && saveDraft}
      <Pressable testID={review ? 'npt-confirm' : 'npt-next'} accessibilityRole="button" onPress={advance}
        accessibilityLabel={review ? 'Enviar' : undefined} accessibilityHint={review ? 'Simula el envío en esta sesión' : undefined}
        style={({ pressed }) => [s.primary, review && s.send, pressed && s.pressed]}>
        <Text style={s.primaryText}>{review ? 'Enviar' : returnTo ? 'Listo' : step === 6 ? 'Revisar solicitud' : 'Continuar'}</Text>
        <Icon name={review ? 'send' : returnTo ? 'check' : 'chevronRight'} size={review ? 16 : 19} color="white" />
      </Pressable>
    </View>
  </>;
  return <ArchivePopup title={hospital.title} heightFraction={Platform.OS === 'android' ? .90 : .85}
    avoidKeyboard onBack={back} onClose={onExit}
    beforeClose={() => { exit(); return false; }} scrollRef={scroll} contentKey={String(page)}
    header={<View style={s.header}>
      <View style={s.handle} />
      <View style={s.top}>
        <View style={s.hospital}>
          <Text testID="doctor-module-title" style={s.hospitalTitle} adjustsFontSizeToFit minimumFontScale={.85}>{hospital.title}</Text>
          <Text testID="doctor-hospital-active-menu" style={s.subtitle}>Nutrición parenteral</Text>
        </View>
        {!review && saveDraft}
        <Pressable testID="npt-close" accessibilityRole="button" accessibilityLabel="Cerrar solicitud"
          onPress={exit} style={({ pressed }) => [s.close, pressed && s.pressed]} hitSlop={4}>
          <Icon name="close" size={22} />
        </Pressable>
      </View>
      <Progress page={page} onPress={sent ? undefined : edit} />
    </View>}
    footerAlignment="full" footer={footer}
    onOverlayDismiss={dismissOverlay}
    overlay={overlay && <View style={s.overlay} accessibilityViewIsModal>
      <Pressable style={StyleSheet.absoluteFill} accessibilityRole="button" accessibilityLabel="Cancelar" onPress={dismissOverlay} />
      <View style={s.panel}>
        {overlay === 'exit' ? <>
          <Text style={s.sectionTitle}>¿Guardar el borrador?</Text>
          <Text style={s.message}>Podrás retomarlo en Borradores de este hospital durante esta sesión.</Text>
          <Pressable accessibilityRole="button" testID="npt-save-changes" onPress={() => save('draft')} style={s.option}>
            <Text style={s.saveText}>Guardar borrador</Text>
          </Pressable>
          <Pressable accessibilityRole="button" testID="npt-discard" onPress={onExit} style={s.option}>
            <Text style={s.discard}>Descartar cambios</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={dismissOverlay} style={s.option}>
            <Text style={s.subtitle}>Seguir editando</Text>
          </Pressable>
        </> : <NptPickerPanel picker={overlay} value={patient[overlay]} onDismiss={dismissOverlay}
          onSelect={value => { change(overlay, value); dismissOverlay(); }} />}
      </View>
    </View>}>
    <View testID={review ? 'npt-review' : 'npt-step-' + step}>
      <Text accessibilityRole="header" style={s.heading}>{title}<Text style={s.dot}>.</Text></Text>
      {page === 1 ? <Text style={s.required}><Text style={s.star}>*</Text> Campos obligatorios</Text>
        : <View style={s.identity}>
          <Icon name="user" size={16} color={colors.tealDark} />
          <Text numberOfLines={1} style={s.person}>{patientName(draft)}</Text>
          {!!patient.bed.trim() && <Text numberOfLines={1} style={s.bed}>· Cama {patient.bed.trim()}</Text>}
        </View>}
      {review ? <>
        <Text style={s.message}>{sent ? 'Envío simulado. El hospital no recibió esta solicitud.' : 'Demostración · El envío se simula en esta sesión.'}</Text>
        <Summary draft={draft} review onEdit={sent ? undefined : edit} />
      </> : step === 1 || step === 2 ? <NptFormFields patient={step === 1} draft={draft} error={problem?.field}
        onChange={change} onPick={picker => { Keyboard.dismiss(); setOverlay(picker); }} />
        : <>
          <NptIngredients draft={draft} group={groupByStep[step]} error={problem?.field}
            onChange={(id, value) => {
              setProblem(null);
              setDraft(current => ({ ...current, amounts: { ...current.amounts, [id]: value } }));
            }} />
          {step === 6 && <>
            <Text style={s.sectionTitle}>Resumen de la solicitud</Text>
            <Summary draft={draft} review={false} onEdit={edit} />
          </>}
        </>}
    </View>
  </ArchivePopup>;
}

const muted = '#546778';
const s = StyleSheet.create({
  header: { paddingHorizontal: 23, paddingBottom: 9 },
  handle: { alignSelf: 'center', marginTop: 9, width: 44, height: 4, borderRadius: 2, backgroundColor: '#A3B4C7' },
  top: { flexDirection: 'row', alignItems: 'center', marginTop: 9, minHeight: 45, gap: 8 },
  hospital: { flex: 1, minWidth: 0 },
  hospitalTitle: { color: colors.navy, fontSize: 17.5, lineHeight: 22, fontWeight: '700', letterSpacing: -.45 },
  subtitle: { color: muted, fontSize: 13.5, lineHeight: 19 },
  save: { minHeight: 44, maxWidth: '34%', justifyContent: 'center', paddingHorizontal: 2 },
  draftText: { textAlign: 'center', fontSize: 13, lineHeight: 17 },
  draftButton: { flex: 1.35, minHeight: 48, maxWidth: '50%', paddingHorizontal: 6, borderRadius: 26, backgroundColor: '#E0F5F3' },
  reviewActions: { paddingHorizontal: 16, gap: 7 },
  reviewBack: { width: 'auto', paddingLeft: 0, gap: 0 },
  send: { gap: 5, paddingHorizontal: 6 },
  saveText: { color: colors.tealDark, fontSize: 14, lineHeight: 20, fontWeight: '700' },
  close: { width: 37, height: 37, borderRadius: 19, backgroundColor: '#EDF2F6', alignItems: 'center', justifyContent: 'center' },
  progress: { flexDirection: 'row', alignItems: 'center', marginTop: 12 },
  link: { flex: 1, height: 2, marginHorizontal: -2, backgroundColor: '#E4EBEF' },
  tealLine: { backgroundColor: '#C6EEEA' },
  node: { width: 37, height: 37, borderWidth: 1.5, borderRadius: 13, borderColor: 'transparent', padding: 2 },
  compact: { width: 31, height: 31, borderRadius: 11, padding: 1 },
  current: { borderColor: colors.teal },
  square: { flex: 1, alignItems: 'center', justifyContent: 'center', borderRadius: 10, backgroundColor: '#F1F5F7' },
  active: { backgroundColor: colors.navy },
  done: { backgroundColor: '#E0F5F3' },
  number: { color: muted, fontWeight: '700', fontSize: 15 },
  white: { color: colors.white },
  counter: { color: muted, marginLeft: 20, fontSize: 12.5, letterSpacing: -.25 },
  smallCounter: { marginLeft: 9, fontSize: 11.5 },
  bold: { color: colors.navy, fontWeight: '700' },
  heading: { fontWeight: '800', fontSize: 27, lineHeight: 34, color: colors.navy, letterSpacing: -.9, marginTop: 2 },
  dot: { color: colors.teal },
  required: { color: muted, fontSize: 13.5, lineHeight: 19, marginTop: 5, marginBottom: 5 },
  star: { color: colors.tealDark, fontWeight: '700' },
  identity: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4, marginBottom: 4 },
  person: { flexShrink: 1, color: colors.navy, fontSize: 13.5, lineHeight: 20 },
  bed: { flexShrink: 1, color: muted, fontSize: 13.5, lineHeight: 20 },
  sectionTitle: { color: colors.navy, marginTop: 15, fontSize: 19, lineHeight: 25, fontWeight: '700', letterSpacing: -.4 },
  summary: { backgroundColor: '#F5F8F9', borderRadius: 17, marginTop: 9, paddingHorizontal: 13 },
  summaryRow: { flexDirection: 'row', alignItems: 'center', minHeight: 37, gap: 10 },
  marker: { width: 21, height: 21, alignItems: 'center', justifyContent: 'center', borderRadius: 7, backgroundColor: '#DDF3F1' },
  six: { fontSize: 12, fontWeight: '700', color: 'white' },
  summaryText: { color: colors.navy, flex: 1, fontSize: 14.5, lineHeight: 20 },
  separator: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  lines: { gap: 6, paddingBottom: 13 },
  data: { flexDirection: 'row', gap: 8, justifyContent: 'space-between' },
  dataTitle: { color: muted, fontSize: 13, lineHeight: 18, flex: 1 },
  dataValue: { color: colors.navy, fontSize: 13, lineHeight: 18, maxWidth: '55%', textAlign: 'right' },
  set: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line, paddingHorizontal: 24, flexDirection: 'row', minHeight: 48, alignItems: 'center' },
  issue: { paddingHorizontal: 24, color: '#B1394C', fontSize: 13, paddingVertical: 6 },
  actions: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 23, paddingTop: 11, paddingBottom: 3,
    borderTopColor: colors.line, borderTopWidth: StyleSheet.hairlineWidth, gap: 8 },
  back: { width: '31%', minHeight: 46, flexDirection: 'row', alignItems: 'center', gap: 4, paddingLeft: 5 },
  backText: { color: colors.tealDark, fontSize: 15, fontWeight: '700' },
  primary: { flex: 1, minHeight: 48, borderRadius: 26, flexDirection: 'row', alignItems: 'center',
    backgroundColor: colors.navy, gap: 9, justifyContent: 'center', paddingHorizontal: 10, paddingVertical: 9 },
  primaryText: { flexShrink: 1, fontSize: 15.5, fontWeight: '700', textAlign: 'center', color: colors.white, letterSpacing: -.25 },
  pressed: { opacity: .62 },
  overlay: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(8,36,65,.32)', justifyContent: 'flex-end' },
  panel: { backgroundColor: 'white', borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 24, paddingTop: 13, paddingBottom: 36 },
  message: { fontSize: 13.5, lineHeight: 19, color: muted, marginTop: 10, marginBottom: 5 },
  option: { justifyContent: 'center', alignItems: 'center', minHeight: 46, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  discard: { color: colors.danger, fontSize: 14, fontWeight: '600' },
});
