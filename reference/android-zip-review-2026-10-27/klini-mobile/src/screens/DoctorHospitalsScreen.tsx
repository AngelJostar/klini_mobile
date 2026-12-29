import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import ArchivePopup from '../components/ArchivePopup';
import DoctorDemoDetails from '../components/DoctorDemoDetails';
import HospitalNptForm from '../components/HospitalNptForm';
import { PharmacyListRow } from '../components/PharmacyList';
import { colors, Icon } from '../components/ui';
import { patientName, type NptEntry } from '../domain/hospitalNpt';
import { useHospitalNptSession } from '../state/hospitalNptSession';
import { createDoctorDemoModules, type DoctorDemoItem } from '../domain/doctorDemo';
import {
  createHospitalAffiliationDemoState, respondToHospitalInvitation, type HospitalAffiliationDemoState,
} from '../domain/hospitalAffiliationsDemo';

const hospitalServices = [
  { id: 'parenteral', label: 'Mezcla de NPT' },
  { id: 'antibiotics', label: 'Mezcla de Antibiótico' },
  { id: 'oncology', label: 'Mezcla de Quimioterapia' },
  { id: 'outpatient', label: 'Consulta Externa' },
  { id: 'hemodynamics', label: 'Hemodinamia' },
  { id: 'anesthesiology', label: 'Anestesiología' },
  { id: 'orthopedics', label: 'Ortopedia' },
] as const;
type HospitalService = typeof hospitalServices[number];
type HospitalPage = { kind: 'list' }
  | { kind: 'hospital'; hospital: DoctorDemoItem }
  | { kind: 'invitation'; hospital: DoctorDemoItem; invitationId: string }
  | { kind: 'services'; hospital: DoctorDemoItem }
  | { kind: 'information'; hospital: DoctorDemoItem }
  | { kind: 'service'; hospital: DoctorDemoItem; service: HospitalService }
  | { kind: 'calculator'; hospital: DoctorDemoItem; service: HospitalService }
  | { kind: 'new-request'; hospital: DoctorDemoItem; service: HospitalService; entry?: NptEntry }
  | { kind: 'history'; hospital: DoctorDemoItem; service: HospitalService; drafts?: boolean };
type HospitalTab = 'affiliated' | 'requests';
type HospitalFlow = { page: HospitalPage; tab: HospitalTab; affiliations: HospitalAffiliationDemoState };

/** Hospital menus are local demo views, separate from persisted mixture requests. */
export default function DoctorHospitalsScreen({ onClose }: { onClose: () => void }) {
  const initialHospitals = useMemo(() => createDoctorDemoModules()['professional-hospitals'].items, []);
  const [flow, setFlow] = useState<HospitalFlow>(() => ({
    page: { kind: 'list' }, tab: 'affiliated', affiliations: createHospitalAffiliationDemoState(initialHospitals),
  }));
  const { page, tab, affiliations } = flow;
  const { entries, save } = useHospitalNptSession();
  const isNptForm = page.kind === 'new-request' && page.service.id === 'parenteral';
  const hospitals = affiliations.affiliated;
  const pendingInvitations = affiliations.invitations.filter(invitation => invitation.status === 'pending');
  const setPage = useCallback((nextPage: HospitalPage) => setFlow(current => ({ ...current, page: nextPage })), []);
  const respondToInvitation = (invitationId: string, decision: 'accept' | 'decline') => setFlow(current => {
    const invitation = current.affiliations.invitations.find(item => item.id === invitationId);
    if (!invitation || invitation.status !== 'pending') return current;
    return {
      affiliations: respondToHospitalInvitation(current.affiliations, invitationId, decision),
      tab: decision === 'accept' ? 'affiliated' : 'requests',
      page: decision === 'accept' ? { kind: 'hospital', hospital: invitation.hospital } : { kind: 'list' },
    };
  });
  const selected = page.kind === 'list' ? null : page.hospital;
  const back = useCallback(() => {
    if (page.kind === 'list') onClose();
    else if (page.kind === 'hospital' || page.kind === 'invitation') setPage({ kind: 'list' });
    else if (page.kind === 'service') setPage({ kind: 'services', hospital: page.hospital });
    else if (page.kind === 'new-request' || page.kind === 'history' || page.kind === 'calculator') setPage({ kind: 'service', hospital: page.hospital, service: page.service });
    else setPage({ kind: 'hospital', hospital: page.hospital });
  }, [onClose, page, setPage]);
  useEffect(() => {
    if (Platform.OS !== 'web' || isNptForm) return;
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      event.preventDefault(); back();
    };
    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [back, isNptForm]);
  if (isNptForm) {
    const { hospital, service, entry } = page;
    return <HospitalNptForm hospital={hospital} initial={entry}
      onExit={() => setPage(entry ? { kind: 'history', hospital, service, drafts: entry.status !== 'demo-sent' }
        : { kind: 'service', hospital, service })}
      onSave={request => {
        save(request);
        setPage({ kind: 'history', hospital, service, drafts: request.status === 'draft' });
      }} />;
  }
  const nutrition = 'service' in page && page.service.id === 'parenteral';
  const newLabel = nutrition ? 'Nueva solicitud de mezcla' : 'Nueva solicitud';
  const historyLabel = nutrition ? 'Solicitudes enviadas' : 'Historial de solicitudes';
  const history = page.kind === 'history' && nutrition
    ? entries.filter(item => item.hospitalId === page.hospital.id && (page.drafts ? item.status !== 'demo-sent' : item.status === 'demo-sent')) : [];
  const menuTitle = page.kind === 'list' ? undefined
    : page.kind === 'hospital' ? 'Menú general'
      : page.kind === 'invitation' ? 'Solicitud de vinculación'
      : page.kind === 'information' ? 'Información general'
        : page.kind === 'calculator' ? 'Calcular NPT'
        : page.kind === 'new-request' ? newLabel
          : page.kind === 'history' ? page.drafts ? 'Borradores' : historyLabel
            : page.kind === 'service' ? page.service.label : 'Servicios integrales';
  return <ArchivePopup title={selected?.title ?? 'Mis hospitales'} titleTestID="doctor-module-title"
    subtitle={menuTitle} subtitleTestID="doctor-hospital-active-menu"
    onBack={back} onClose={onClose}
    contentKey={`${selected?.id ?? 'doctor-hospitals'}-${page.kind}-${page.kind === 'list' ? tab : 'service' in page ? page.service.id : ''}`}
    fixedHeader={page.kind === 'list' ? <View style={s.tabs} accessibilityRole="tablist">
      {([{ value: 'affiliated', label: 'Adscritos' }, { value: 'requests', label: 'Solicitudes' }] as const).map(option =>
        <Pressable key={option.value} testID={`doctor-hospitals-tab-${option.value}`} accessibilityRole="tab"
          accessibilityLabel={option.label} accessibilityState={{ selected: tab === option.value }} aria-selected={tab === option.value}
          onKeyDown={Platform.OS === 'web' ? event => {
            if (event.nativeEvent.key !== ' ') return;
            event.preventDefault();
            setFlow(current => ({ ...current, tab: option.value }));
          } : undefined}
          hitSlop={{ top: 3, bottom: 3 }} onPress={() => setFlow(current => ({ ...current, tab: option.value }))}
          style={[s.tab, tab === option.value && s.tabSelected]}>
          <Text style={[s.tabText, tab === option.value && s.tabTextSelected]}>{option.label}</Text>
        </Pressable>)}
    </View> : undefined}
    footer={<Pressable testID="doctor-module-back-home" accessibilityRole="button" accessibilityLabel="Volver al inicio"
      onPress={onClose} style={({ pressed }) => [s.button, pressed && s.pressed]}>
      <Text style={s.buttonText}>Volver al inicio</Text>
    </Pressable>}>
    <View testID="doctor-module-professional-hospitals">
      {page.kind === 'list' ? <>
        {tab === 'affiliated' ? <View testID="doctor-hospitals-list">
          {hospitals.map((hospital, index) => <Pressable key={hospital.id}
            testID={`doctor-hospitals-row-${hospital.id}`} accessibilityRole="button"
            accessibilityLabel={`Ver servicios de ${hospital.title}`} onPress={() => setPage({ kind: 'hospital', hospital })}
            style={({ pressed }) => [s.row, index < hospitals.length - 1 && s.separator, pressed && s.pressed]}>
            <View style={s.rowText}>
              <Text style={s.name}>{hospital.title}</Text>
              <Text style={s.location}>{hospital.subtitle}</Text>
            </View>
            <Icon name="chevronRight" size={18} color={colors.tealDark} />
          </Pressable>)}
        </View> : <View testID="doctor-hospital-invitations-list">
          {pendingInvitations.length ? pendingInvitations.map((invitation, index) => <Pressable key={invitation.id}
            testID={`doctor-hospital-invitation-${invitation.id}`} accessibilityRole="button"
            accessibilityLabel={`Ver solicitud de vinculación de ${invitation.hospital.title}`}
            onPress={() => setPage({ kind: 'invitation', hospital: invitation.hospital, invitationId: invitation.id })}
            style={({ pressed }) => [s.row, index < pendingInvitations.length - 1 && s.separator, pressed && s.pressed]}>
            <View style={s.rowText}>
              <Text style={s.name}>{invitation.hospital.title}</Text>
              <Text style={s.location}>{invitation.hospital.subtitle}</Text>
            </View>
            <Icon name="chevronRight" size={18} color={colors.tealDark} />
          </Pressable>) : <Text testID="doctor-hospital-invitations-empty" style={s.empty}>No tienes solicitudes pendientes.</Text>}
          <Text style={s.note}>Datos de ejemplo</Text>
        </View>}
      </> : page.kind === 'information' ? <View testID="doctor-hospitals-detail">
        <DoctorDemoDetails item={page.hospital} />
      </View> : page.kind === 'invitation' ? <View testID="doctor-hospital-invitation-detail">
        <Text style={s.invitationText}>Este hospital solicita vincular tu perfil médico para que puedas utilizar sus servicios.</Text>
        <View style={s.invitationActions}>
          <Pressable testID="doctor-hospital-invitation-accept" accessibilityRole="button" accessibilityLabel="Aceptar vinculación"
            onPress={() => respondToInvitation(page.invitationId, 'accept')}
            style={({ pressed }) => [s.button, pressed && s.pressed]}><Text style={s.buttonText}>Aceptar vinculación</Text></Pressable>
          <Pressable testID="doctor-hospital-invitation-decline" accessibilityRole="button" accessibilityLabel="Rechazar solicitud"
            onPress={() => respondToInvitation(page.invitationId, 'decline')}
            style={({ pressed }) => [s.declineButton, pressed && s.pressed]}><Text style={s.declineText}>Rechazar</Text></Pressable>
        </View>
        <Text style={s.note}>Datos de ejemplo</Text>
      </View> : <View testID={`doctor-hospital-${page.kind}`}>
        {page.kind === 'hospital' ? <View testID="doctor-hospital-menu">
          <HospitalMenuRow testID="doctor-hospital-integral-services" label="Servicios integrales"
            onPress={() => setPage({ kind: 'services', hospital: page.hospital })} />
          <HospitalMenuRow testID="doctor-hospital-general-information" label="Información general" last
            onPress={() => setPage({ kind: 'information', hospital: page.hospital })} />
        </View> : page.kind === 'services' ? <View testID="doctor-hospital-services-list">
          {hospitalServices.map((service, index) => <HospitalMenuRow key={service.id}
            testID={`doctor-hospital-service-${service.id}`} label={service.label} compact
            last={index === hospitalServices.length - 1}
            onPress={() => setPage({ kind: 'service', hospital: page.hospital, service })} />)}
        </View> : <View testID={`doctor-hospital-service-detail-${page.service.id}`}>
          {page.kind !== 'service' && !(page.kind === 'history' && nutrition) &&
            <Text testID="doctor-hospital-service-title" accessibilityRole="header" style={s.serviceTitle}>{page.service.label}</Text>}
          {page.kind === 'calculator' ? <View testID="npt-calculator">
            <Text style={s.empty}>El cálculo clínico de NPT aún no está disponible en esta demostración.</Text>
            <HospitalMenuRow testID="npt-calculator-drafts" label="Ver borradores" last
              onPress={() => setPage({ kind: 'history', hospital: page.hospital, service: page.service, drafts: true })} />
          </View> : page.kind === 'service' ? <View testID="doctor-hospital-service-menu">
            {nutrition && <HospitalMenuRow testID="doctor-hospital-calculate-npt" label="Calcular NPT"
              onPress={() => setPage({ kind: 'calculator', hospital: page.hospital, service: page.service })} />}
            <HospitalMenuRow testID="doctor-hospital-new-request-option" label={newLabel}
              onPress={() => setPage({ kind: 'new-request', hospital: page.hospital, service: page.service })} />
            <HospitalMenuRow testID="doctor-hospital-request-history-option" label={historyLabel} last={!nutrition}
              onPress={() => setPage({ kind: 'history', hospital: page.hospital, service: page.service })} />
            {nutrition && <HospitalMenuRow testID="doctor-hospital-drafts-option" label="Borradores" last
              onPress={() => setPage({ kind: 'history', hospital: page.hospital, service: page.service, drafts: true })} />}
          </View> : page.kind === 'history' && history.length ? <>
            {history.map((entry, index) => {
              const patient = patientName(entry.draft);
              const date = new Date(entry.savedAt);
              const day = date.toLocaleDateString('es-MX', { day: '2-digit', month: '2-digit', year: 'numeric' });
              const time = date.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
              const sent = entry.status === 'demo-sent';
              return <View key={entry.id} testID={`npt-history-${index}`}>
                <PharmacyListRow title={patient} summary={`${day} · ${time}`} dot={sent ? colors.teal : '#D9AA61'}
                  testID={`npt-${sent ? 'view' : 'edit'}-${index}`} label={sent ? 'Ver Solicitud' : 'Ver/Editar'}
                  onPress={() => setPage({ kind: 'new-request', hospital: page.hospital, service: page.service, entry })}
                  accessibilityLabel={sent ? `Ver solicitud de ${patient}, fecha de envío ${day} a las ${time}`
                    : `Ver o editar borrador de ${patient}, guardado el ${day} a las ${time}`} />
              </View>;
            })}
            <Text style={s.note}>{page.drafts ? 'Solo durante esta sesión' : 'Envíos de demostración · Sin envío al hospital'}</Text>
          </> : page.kind === 'history' ? <Text testID="doctor-hospital-request-history-empty" style={s.empty}>
            {page.drafts ? 'Aún no hay borradores.' : nutrition ? 'Aún no hay solicitudes enviadas.' : 'Aún no hay solicitudes para este servicio.'}
          </Text> : <Text testID="doctor-hospital-new-request-note" style={s.empty}>
            Vista de demostración. No se envían solicitudes al hospital.
          </Text>}
        </View>}
        {!history.length && <Text style={s.note}>Datos de ejemplo</Text>}
      </View>}
    </View>
  </ArchivePopup>;
}

function HospitalMenuRow({ testID, label, onPress, last = false, compact = false }: {
  testID: string; label: string; onPress: () => void; last?: boolean; compact?: boolean;
}) {
  return <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
    style={({ pressed }) => [s.row, compact && s.serviceRow, !last && s.separator, pressed && s.pressed]}>
    <Text style={[s.rowText, s.name, compact && s.serviceLabel]}>{label}</Text>
    <Icon name="chevronRight" size={18} color={colors.tealDark} />
  </Pressable>;
}

const s = StyleSheet.create({
  tabs: { flexDirection: 'row', alignSelf: 'center', width: 260, maxWidth: '100%', padding: 3, borderRadius: 23, backgroundColor: '#E9EFF4', marginTop: 8, marginBottom: 12 },
  tab: { flex: 1, minHeight: 38, borderRadius: 20, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  tabSelected: { backgroundColor: 'white' },
  tabText: { color: colors.muted, fontSize: 12, lineHeight: 17 },
  tabTextSelected: { color: colors.tealDark, fontWeight: '700' },
  invitationText: { color: colors.muted, fontSize: 14, lineHeight: 22, paddingTop: 22, paddingBottom: 18 },
  invitationActions: { alignItems: 'center', gap: 4, marginTop: 10 },
  declineButton: { minWidth: 190, minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 23 },
  declineText: { color: colors.muted, fontSize: 13, lineHeight: 18 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 94, paddingVertical: 20 },
  separator: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  rowText: { flex: 1, minWidth: 0, gap: 2 },
  name: { color: colors.navy, fontSize: 15, lineHeight: 21, fontWeight: '700' },
  location: { color: colors.muted, fontSize: 11.5, lineHeight: 17 },
  serviceRow: { minHeight: 76, paddingVertical: 16 },
  serviceLabel: { fontSize: 14.5, lineHeight: 21, fontWeight: '600' },
  serviceTitle: { color: colors.navy, fontSize: 23, lineHeight: 30, fontWeight: '700', marginTop: 4, marginBottom: 20 },
  empty: { color: colors.muted, fontSize: 13, lineHeight: 20, paddingVertical: 18 },
  note: { color: colors.muted, fontSize: 10, lineHeight: 16, textAlign: 'center', marginTop: 24, marginBottom: 6 },
  pressed: { opacity: .6 },
  button: { minHeight: 44, minWidth: 190, paddingHorizontal: 23, paddingVertical: 12, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: '#EAF7F8' },
  buttonText: { color: colors.tealDark, fontSize: 13, lineHeight: 18, fontWeight: '500' },
});
