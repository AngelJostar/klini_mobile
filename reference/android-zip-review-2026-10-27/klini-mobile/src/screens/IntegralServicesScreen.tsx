import React, { useEffect, useRef, useState } from 'react';
import { BackHandler, Keyboard, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import IntegralServiceFormPopup, { createIntegralServiceDraft, type IntegralServiceDraft } from '../components/IntegralServiceFormPopup';
import IntegralServicePopup from '../components/IntegralServicePopup';
import { usePopupLayout } from '../components/usePopupLayout';
import { colors, Icon } from '../components/ui';
import { INTEGRAL_SERVICE_HOSPITALS, INTEGRAL_SERVICE_PATIENTS, INTEGRAL_SERVICE_TYPES, assertIntegralServiceRequestInput, type IntegralServiceKind, type IntegralServiceRequest, type IntegralServiceRequestInput } from '../domain/integralServices';
import { parseDate } from '../domain/dates';
import { normalizeSearch } from '../domain/navigation';
import { openAttachment } from '../services/files';
import { useAppStore } from '../state/store';

type Page = 'home' | 'hospitals' | 'types' | 'review' | 'detail';
const kindIcons: Record<IntegralServiceKind, string> = { parenteral: 'water-outline', oncology: 'flask-outline', antibiotics: 'medical-outline' };
const deliveryLabel = (date: string, time: string) => `${parseDate(date).toLocaleDateString('es-MX', { day: 'numeric', month: 'short', year: 'numeric' }).replace(/\./g, '')} · ${time}`;

export default function IntegralServicesScreen({ onClose }: { onClose: () => void }) {
  const { state } = useAppStore();
  return <IntegralServicesContent key={state.profile.id} onClose={onClose} />;
}

function IntegralServicesContent({ onClose }: { onClose: () => void }) {
  const { state, professionalProfile, addIntegralServiceRequestPersisted } = useAppStore();
  const insets = useSafeAreaInsets();
  const { panelHeight, anchorTop, onLayout } = usePopupLayout();
  const [page, setPage] = useState<Page>('home');
  const [query, setQuery] = useState('');
  const [hospitalId, setHospitalId] = useState('');
  const [kind, setKind] = useState<IntegralServiceKind>('parenteral');
  const [drafts, setDrafts] = useState<Record<IntegralServiceKind, IntegralServiceDraft>>(() => ({ parenteral: createIntegralServiceDraft('parenteral'), oncology: createIntegralServiceDraft('oncology'), antibiotics: createIntegralServiceDraft('antibiotics') }));
  const [formOpen, setFormOpen] = useState(false);
  const [review, setReview] = useState<IntegralServiceRequestInput | null>(null);
  const [detail, setDetail] = useState<IntegralServiceRequest | null>(null);
  const [receipt, setReceipt] = useState<IntegralServiceRequest | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const pending = useRef(false);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const hospital = INTEGRAL_SERVICE_HOSPITALS.find(item => item.id === hospitalId);
  const requests = state.integralServiceRequests ?? [];
  const popupOpen = formOpen || !!receipt;
  const leave = () => { if (!pending.current) { Keyboard.dismiss(); onClose(); } };
  const back = () => {
    if (pending.current) return;
    Keyboard.dismiss(); setError('');
    if (page === 'home') leave();
    else if (page === 'hospitals' || page === 'detail') { setPage('home'); setQuery(''); }
    else if (page === 'types') { setPage('hospitals'); setQuery(''); }
    else { setPage('types'); setFormOpen(true); }
  };
  const backRef = useRef(back);
  useEffect(() => { backRef.current = back; });
  useEffect(() => {
    if (popupOpen) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => { backRef.current(); return true; });
    if (Platform.OS !== 'web') return () => subscription.remove();
    const keydown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); event.stopImmediatePropagation(); backRef.current(); }
    };
    window.addEventListener('keydown', keydown, true);
    return () => { subscription.remove(); window.removeEventListener('keydown', keydown, true); };
  }, [popupOpen]);

  function openKind(selected: IntegralServiceKind) {
    Keyboard.dismiss(); setError(''); setKind(selected); setReview(null); setFormOpen(true);
  }
  async function submit() {
    if (pending.current || !review) return;
    pending.current = true; setBusy(true); setError(''); Keyboard.dismiss();
    try {
      assertIntegralServiceRequestInput(review);
      const saved = await addIntegralServiceRequestPersisted(review);
      if (!alive.current) return;
      setReceipt(saved); setPage('home'); setReview(null);
      setDrafts(current => ({ ...current, [saved.kind]: createIntegralServiceDraft(saved.kind) }));
    } catch (caught) {
      if (alive.current) setError(caught instanceof Error ? caught.message : 'No se pudo guardar. Intenta de nuevo.');
    } finally { pending.current = false; if (alive.current) setBusy(false); }
  }
  async function openPrescription() {
    const prescription = (page === 'detail' ? detail : review)?.prescription;
    if (!prescription || pending.current) return;
    pending.current = true; setBusy(true); setError('');
    try { await openAttachment(prescription); }
    catch (caught) { if (alive.current) setError(caught instanceof Error ? caught.message : 'No se pudo abrir el archivo.'); }
    finally { pending.current = false; if (alive.current) setBusy(false); }
  }
  const value = page === 'detail' ? detail : review;
  const type = INTEGRAL_SERVICE_TYPES.find(item => item.kind === value?.kind);
  const reviewHospital = INTEGRAL_SERVICE_HOSPITALS.find(item => item.id === value?.hospitalId);
  const patient = INTEGRAL_SERVICE_PATIENTS.find(item => item.id === value?.patientId);
  const title = page === 'hospitals' ? 'Hospital de destino' : page === 'types' ? 'Tipo de mezcla' : page === 'review' ? 'Revisar solicitud' : page === 'detail' ? 'Tu solicitud' : 'Servicios integrales';
  const row = (id: string, label: string, icon: string, onPress: () => void, subtitle?: string) => <Pressable key={id} testID={id} accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [s.row, pressed && s.pressed]}>
    <View style={s.rowIcon}><Icon name={icon} size={23} color={colors.tealDark} /></View>
    <View style={s.flex}><Text style={s.rowTitle}>{label}</Text>{!!subtitle && <Text style={s.subtitle}>{subtitle}</Text>}</View>
    <Icon name="chevronRight" size={18} color={colors.muted} />
  </Pressable>;
  const field = (label: string, text: string) => <View key={label} style={s.field}><Text style={s.caption}>{label}</Text><Text style={s.fieldValue}>{text}</Text></View>;
  if (!professionalProfile) return null;
  return <View style={s.root} onLayout={onLayout}>
    <View pointerEvents={popupOpen ? 'none' : 'auto'} accessibilityElementsHidden={popupOpen} importantForAccessibility={popupOpen ? 'no-hide-descendants' : 'auto'} aria-hidden={popupOpen} style={s.root}>
      <View style={[StyleSheet.absoluteFill, s.backdrop]} />
      <Pressable testID="integral-backdrop" accessibilityRole="button" accessibilityLabel="Cerrar servicios integrales" disabled={busy} onPress={leave} style={StyleSheet.absoluteFill} />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} pointerEvents="box-none" style={[s.position, anchorTop !== null && { justifyContent: 'flex-start', paddingTop: anchorTop }]}>
        <View testID="integral-panel" accessibilityViewIsModal onAccessibilityEscape={back} style={[s.panel, { height: panelHeight, paddingBottom: Math.max(insets.bottom, 12) }]}>
          <View style={s.handle} />
          <View style={s.header}>
            <Pressable testID="integral-back" accessibilityRole="button" accessibilityLabel="Volver" disabled={busy} onPress={back} style={s.control}><Icon name="back" size={22} /></Pressable>
            <Text accessibilityRole="header" style={s.title}>{title}</Text>
            <Pressable testID="integral-close" accessibilityRole="button" accessibilityLabel="Cerrar servicios integrales" disabled={busy} onPress={leave} style={s.control}><View style={s.closeCircle}><Icon name="close" size={22} /></View></Pressable>
          </View>
          <ScrollView key={page} keyboardShouldPersistTaps="handled" style={s.scroll} contentContainerStyle={s.content}>
            {page === 'home' && <View testID="integral-home">
              {row('integral-central', 'Central de mezclas', 'flask-outline', () => { setQuery(''); setPage('hospitals'); }, 'Solicitud para un hospital')}
              {requests.length > 0 && <><Text style={s.sectionLabel}>Tus solicitudes</Text>{[...requests].reverse().map(request => row(`integral-request-${request.id}`, INTEGRAL_SERVICE_TYPES.find(item => item.kind === request.kind)?.title ?? 'Solicitud', kindIcons[request.kind], () => { setDetail(request); setError(''); setPage('detail'); }, `${request.folio} · ${request.hospitalName}`))}</>}
            </View>}
            {page === 'hospitals' && <>
              <Text style={s.kicker}>Central de mezclas</Text>
              <View style={s.search}><Icon name="search" size={18} color={colors.tealDark} /><TextInput testID="integral-hospital-search" accessibilityLabel="Buscar hospital" placeholder="Buscar hospital" placeholderTextColor={colors.muted} value={query} onChangeText={setQuery} autoCorrect={false} style={s.searchInput} /></View>
              {INTEGRAL_SERVICE_HOSPITALS.filter(item => normalizeSearch(item.name).includes(normalizeSearch(query))).map(item => row(`integral-hospital-${item.id}`, item.name, 'business-outline', () => { Keyboard.dismiss(); setHospitalId(item.id); setPage('types'); setError(''); }))}
              {!INTEGRAL_SERVICE_HOSPITALS.some(item => normalizeSearch(item.name).includes(normalizeSearch(query))) && <Text style={s.empty}>No encontramos ese hospital.</Text>}
            </>}
            {page === 'types' && <>
              <Text style={s.kicker}>Central de mezclas</Text>
              <View style={s.selection}><Icon name="business-outline" size={21} color={colors.tealDark} /><Text style={[s.rowTitle, s.flex]}>{hospital?.name}</Text><Pressable testID="integral-change-hospital" accessibilityRole="button" onPress={() => { setQuery(''); setPage('hospitals'); }} style={s.textButton}><Text style={s.link}>Cambiar</Text></Pressable></View>
              {INTEGRAL_SERVICE_TYPES.map(item => row(`integral-kind-${item.kind}`, item.title, kindIcons[item.kind], () => openKind(item.kind)))}
            </>}
            {(page === 'review' || page === 'detail') && value && <View testID="integral-review">
              {page === 'detail' && detail && field('Folio', detail.folio)}
              {field('Hospital de destino', reviewHospital?.name ?? '')}
              {field('Tipo de mezcla', type?.title ?? '')}
              {field('Paciente', `${patient?.name ?? ''} · ${patient?.recordNumber ?? ''}`)}
              {field('Entrega solicitada', deliveryLabel(value.deliveryDate, value.deliveryTime))}
              {field(type?.prescribedLabel ?? 'Prescripción', value.prescribedText)}
              {value.kind === 'parenteral' && field('Número de bolsas', String(value.bagCount))}
              {value.kind === 'oncology' && field('Ciclo · Día del ciclo', `${value.cycle} · ${value.cycleDay}`)}
              {value.kind === 'antibiotics' && field('Periodo de tratamiento', value.treatmentPeriod)}
              <Text style={[s.caption, s.attachmentLabel]}>Prescripción</Text>
              <Pressable testID="integral-prescription-open" accessibilityRole="button" accessibilityLabel={`Abrir ${value.prescription.name}`} disabled={busy} onPress={() => void openPrescription()} style={s.attachment}><Icon name="document-text-outline" size={23} color={colors.tealDark} /><Text numberOfLines={2} style={[s.rowTitle, s.flex]}>{value.prescription.name}</Text><Icon name="chevronRight" size={18} color={colors.muted} /></Pressable>
              {page === 'review' && <Pressable testID="integral-edit" accessibilityRole="button" disabled={busy} onPress={() => { setError(''); setPage('types'); setFormOpen(true); }} style={s.edit}><Text style={s.link}>Editar solicitud</Text></Pressable>}
            </View>}
            {!!error && <Text testID="integral-error" accessibilityRole="alert" style={s.error}>{error}</Text>}
          </ScrollView>
          <View style={s.footer}>
            {page === 'review' && <Pressable testID="integral-send" accessibilityRole="button" accessibilityLabel="Registrar solicitud de demostración" accessibilityState={{ disabled: busy, busy }} disabled={busy} onPress={() => void submit()} style={[s.primary, busy && s.dim]}><Text style={s.primaryText}>{busy ? 'Guardando…' : 'Registrar solicitud'}</Text></Pressable>}
            <Text style={s.note}>{page === 'review' || page === 'detail' ? 'Demostración · Sin envío al hospital' : 'Datos de ejemplo'}</Text>
          </View>
        </View>
      </KeyboardAvoidingView>
    </View>
    {formOpen && hospital && <IntegralServiceFormPopup draft={drafts[kind]} hospitalId={hospital.id} hospitalName={hospital.name} onChange={draft => setDrafts(current => ({ ...current, [kind]: draft }))} onClose={() => setFormOpen(false)} onReview={input => { Keyboard.dismiss(); setReview(input); setError(''); setFormOpen(false); setPage('review'); }} />}
    {receipt && <IntegralServicePopup title="Solicitud registrada" onClose={() => setReceipt(null)} testID="integral-receipt" footer={<Pressable testID="integral-finish" accessibilityRole="button" onPress={() => setReceipt(null)} style={s.primary}><Text style={s.primaryText}>Terminar</Text></Pressable>}>
      <View style={s.successIcon}><Icon name="checkmark" size={28} color={colors.tealDark} /></View>
      {field('Folio', receipt.folio)}{field('Hospital de destino', receipt.hospitalName)}{field('Estado', 'Demo · Pendiente de revisión')}
      <Text style={s.receiptNote}>Guardada en este dispositivo. Sin envío al hospital.</Text>
    </IntegralServicePopup>}
  </View>;
}

const s = StyleSheet.create({
  root: { flex: 1 }, backdrop: { backgroundColor: 'rgba(8,36,65,.32)' }, position: { flex: 1, justifyContent: 'flex-end' },
  panel: { width: '100%', flexShrink: 1, backgroundColor: 'white', borderTopLeftRadius: 28, borderTopRightRadius: 28, overflow: 'hidden' },
  handle: { width: 38, height: 4, borderRadius: 4, backgroundColor: '#ADBACA', alignSelf: 'center', marginTop: 10 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 12, paddingVertical: 6 },
  control: { width: 44, height: 44, justifyContent: 'center', alignItems: 'center' }, closeCircle: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#EFF4F7', justifyContent: 'center', alignItems: 'center' },
  title: { flex: 1, color: colors.navy, fontSize: 20, fontWeight: '700', letterSpacing: -.45 }, scroll: { flex: 1, minHeight: 0 },
  content: { paddingHorizontal: 22, paddingBottom: 18 }, flex: { flex: 1, minWidth: 0 },
  row: { minHeight: 76, flexDirection: 'row', gap: 13, alignItems: 'center', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#E3EBEF', paddingVertical: 12 },
  rowIcon: { width: 40, height: 40, borderRadius: 12, backgroundColor: '#ECF8F7', justifyContent: 'center', alignItems: 'center' }, rowTitle: { color: colors.navy, fontSize: 15, fontWeight: '600', lineHeight: 21 },
  subtitle: { color: colors.muted, fontSize: 12, lineHeight: 18, marginTop: 3 }, kicker: { color: colors.muted, fontSize: 12, marginTop: 4, marginBottom: 16 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 14, minHeight: 42, borderRadius: 22, backgroundColor: '#F0F7F8', marginBottom: 12 }, searchInput: { flex: 1, minWidth: 0, color: colors.navy, paddingVertical: 11, fontSize: 14 },
  selection: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, paddingBottom: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#E3EBEF' },
  textButton: { minHeight: 44, justifyContent: 'center', paddingLeft: 8 }, link: { color: colors.tealDark, fontSize: 13, fontWeight: '500' },
  sectionLabel: { color: colors.muted, fontSize: 12, fontWeight: '500', marginTop: 28, marginBottom: 2 }, empty: { color: colors.muted, fontSize: 14, textAlign: 'center', paddingVertical: 36 },
  field: { paddingVertical: 12, gap: 4, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#E5ECF0' }, caption: { color: colors.muted, fontSize: 12, lineHeight: 17 }, fieldValue: { color: colors.navy, fontSize: 15, lineHeight: 21, fontWeight: '500' },
  attachmentLabel: { marginTop: 14 }, attachment: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52 }, edit: { minHeight: 44, justifyContent: 'center', marginTop: 10 },
  footer: { paddingHorizontal: 22, paddingTop: 8, alignItems: 'center' }, primary: { minHeight: 44, borderRadius: 24, backgroundColor: colors.tealDark, paddingHorizontal: 24, paddingVertical: 12, minWidth: 180, alignItems: 'center', justifyContent: 'center' }, primaryText: { color: 'white', fontSize: 14, fontWeight: '600' },
  note: { color: '#819BB1', fontSize: 10, marginTop: 12, marginBottom: 4, textAlign: 'center' }, error: { color: colors.danger, fontSize: 13, lineHeight: 19, marginTop: 12 }, pressed: { opacity: .55 }, dim: { opacity: .55 },
  successIcon: { width: 52, height: 52, borderRadius: 26, backgroundColor: '#E1F5F2', alignItems: 'center', justifyContent: 'center', alignSelf: 'center', marginVertical: 8 }, receiptNote: { color: colors.muted, fontSize: 11, textAlign: 'center', lineHeight: 17, marginTop: 16 },
});
