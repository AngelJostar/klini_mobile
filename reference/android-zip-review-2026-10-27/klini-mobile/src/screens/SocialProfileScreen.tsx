import React, { useEffect, useRef, useState } from 'react';
import { BackHandler, Keyboard, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import FontAwesome from '@expo/vector-icons/FontAwesome';
import AccountProfileForm from '../components/AccountProfileForm';
import ProfessionalProfileFlow from '../components/ProfessionalProfileFlow';
import ProfileDrawer from '../components/ProfileDrawer';
import ProfileInfoPopup from '../components/ProfileInfoPopup';
import ProfileEditPopup, { type EditableProfile } from '../components/ProfileEditPopup';
import { Button, Icon, colors } from '../components/ui';
import { useManagedProfiles, isProfessionalProfile, professionalProfileLabel, type ManagedPatientProfile, type ManagedProfile, type ManagedProfessionalProfile } from '../state/managedProfiles';
import { useAppStore } from '../state/store';
import { createId } from '../domain/reducer';
import ProfessionalPickerProvider from '../components/ProfessionalPickerProvider';
import ProfessionalAvatar from '../components/ProfessionalAvatar';
import AccountProfilePortrait, { getAccountDemoPhoto } from '../components/AccountProfilePortrait';

type Page = 'home' | 'edit' | 'logout' | 'managed' | 'professional';

export default function SocialProfileScreen({ onClose, onProfileSelected }: { onClose: () => void; onProfileSelected: () => void }) {
  const [busy, setBusy] = useState(false);
  const [selectionComplete, setSelectionComplete] = useState(false);
  const { ownerProfile } = useAppStore();
  return (
    <ProfessionalPickerProvider key={ownerProfile.id}>
      <ProfileDrawer onClose={onClose} dismissible={!busy} selectionComplete={selectionComplete} onSelectionClose={onProfileSelected}>
        {(close, closing) => <ProfileContent key={ownerProfile.id} onClose={close} onProfileSelected={() => setSelectionComplete(true)} busy={busy || selectionComplete || closing} setBusy={setBusy} />}
      </ProfileDrawer>
    </ProfessionalPickerProvider>
  );
}
function ProfileContent({ onClose, onProfileSelected, busy, setBusy }: { onClose: () => void; onProfileSelected: () => void; busy: boolean; setBusy: (busy: boolean) => void }) {
  const { state, ownerProfile, selectProfile, editFamilyProfile } = useAppStore();
  const managed = useManagedProfiles(ownerProfile.id, ownerProfile.name);
  const [managedDraft, setManagedDraft] = useState<ManagedProfile>({
    id: '',
    name: '',
    kind: 'Niño',
  });
  const [professionalDraft, setProfessionalDraft] = useState<ManagedProfessionalProfile>();
  const [page, setPage] = useState<Page>('home');
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [editing, setEditing] = useState<EditableProfile | null>(null);
  const [infoId, setInfoId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const selecting = useRef(false);
  useEffect(() => () => setBusy(false), [setBusy]);
  const back = () => {
    if (busy) return;
    Keyboard.dismiss();
    setEditing(null);
    setError('');
    setPage('home');
  };
  useEffect(() => { scroll.current?.scrollTo({ y: 0, animated: false }); }, [page]);
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (busy) return true;
      if (page === 'home') onClose();
      else {
        Keyboard.dismiss();
        setEditing(null);
        setPage('home');
        setError('');
      }
      return true;
    });
    return () => sub.remove();
  }, [page, onClose, busy]);
  useEffect(() => {
    if (Platform.OS !== 'web' || page !== 'edit') return;
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (!busy) { setEditing(null); setError(''); setPage('home'); }
    };
    window.addEventListener('keydown', escape, true);
    return () => window.removeEventListener('keydown', escape, true);
  }, [page, busy]);
  async function saveManaged(profile: ManagedProfile) {
    await managed.save({ ...profile, id: profile.id || createId('profile') });
    setPage('home');
  }
  async function saveProfessional(profile: ManagedProfessionalProfile) {
    if (profile.name.trim() !== ownerProfile.name.trim()) throw new Error('El nombre profesional debe coincidir con el de tu cuenta.');
    const result = { ...profile, name: ownerProfile.name.trim(), id: profile.id || createId('profile') };
    await managed.save(result);
    if (state.profile.id === result.id) {
      // The video is already saved with the managed profile. A view-sync failure must not discard it.
      try { await selectProfile(result); }
      catch { setError('El perfil se guardó. Selecciónalo de nuevo para actualizar la vista activa.'); }
    }
    return result;
  }
  function editProfessional(profile: ManagedProfessionalProfile) {
    setProfessionalDraft(profile);
    setError('');
    setPage('professional');
  }
  async function chooseProfile(profile?: ManagedProfile) {
    if (selecting.current || busy) return;
    selecting.current = true;
    setBusy(true); setError('');
    try {
      await selectProfile(profile);
      onProfileSelected();
    } catch (e) {
      selecting.current = false;
      setError(e instanceof Error ? e.message : 'No se pudo cambiar de perfil.');
    } finally { setBusy(false); }
  }
  async function saveProfile(profile: EditableProfile) {
    const { id, kind, ...patch } = profile;
    if (id !== ownerProfile.id) {
      await managed.save({ ...profile, kind: kind as ManagedPatientProfile['kind'] });
    }
    await editFamilyProfile(id, { ...patch, kind });
  }
  const initials = ownerProfile.name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((x) => x[0])
    .join('')
    .toUpperCase();
  return (
    <View style={s.screen} testID="social-profile">
      <View style={s.header}>
        {page !== 'home' && (
          <Pressable
            testID="profile-back"
            accessibilityLabel="Volver a tu cuenta"
            accessibilityRole="button"
            onPress={back}
            disabled={busy}
            style={s.close}
          >
            <View testID={page === 'edit' ? 'profile-edit-close' : undefined} accessible={false}><Icon name="back" /></View>
          </Pressable>
        )}
        <Text style={s.heading}>Tu cuenta</Text>
        <Pressable
          testID="profile-close"
          accessibilityLabel="Cerrar perfil"
          accessibilityRole="button"
          onPress={onClose}
          disabled={busy}
          style={s.close}
        >
          <Icon name="close" />
        </Pressable>
      </View>
      <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" contentContainerStyle={s.content}>
        {page === 'home' && (
          <>
            <View style={[s.account, state.profile.id === ownerProfile.id && s.principal]}>
              <Pressable style={s.avatar} testID="profile-info-avatar" accessibilityRole="button" accessibilityLabel={'Ver información de ' + ownerProfile.name} disabled={busy} onPress={(event) => { event.stopPropagation(); setInfoId(ownerProfile.id); }}>
                <AccountProfilePortrait profileId={ownerProfile.id} initials={initials} size={36} testID="account-portrait-owner" />
              </Pressable>
              <Pressable style={s.profileSelect} testID="profile-select-owner" accessibilityRole="button" accessibilityLabel={'Seleccionar perfil general de ' + ownerProfile.name} accessibilityState={{ selected: state.profile.id === ownerProfile.id, disabled: busy }} aria-pressed={state.profile.id === ownerProfile.id} disabled={busy} onPress={() => void chooseProfile()}>
                <Text style={s.name}>{ownerProfile.name}</Text>
                <Text style={s.muted}>Usuario general</Text>
              </Pressable>
              <Pressable
              testID="profile-edit"
              accessibilityRole="button"
              accessibilityLabel={'Editar perfil de ' + ownerProfile.name}
              accessibilityState={{ selected: state.profile.id === ownerProfile.id, disabled: busy }}
              disabled={busy}
              onPress={() => {
                setEditing({ ...ownerProfile, kind: 'Perfil principal' });
                setError('');
                setPage('edit');
              }}
              style={s.profileActions}
            >

                <Icon name="edit" size={18} color={colors.tealDark} />
                <View style={s.selectedMark}>
                  {state.profile.id === ownerProfile.id && <Icon name="check" size={16} color={colors.tealDark} />}
                </View>
              </Pressable>
            </View>
            {managed.profiles.map((profile) => {
              const professional = isProfessionalProfile(profile);
              const selected = state.profile.id === profile.id;
              const profileInitials = (professional ? ownerProfile.name : profile.name).trim().split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase();
              return <View key={profile.id} style={[s.account, selected && s.principal]}>
                <Pressable style={s.avatarButton} testID={'profile-info-avatar-' + profile.id} accessibilityRole="button" accessibilityLabel={(professional ? 'Seleccionar perfil profesional de ' + ownerProfile.name + ', ' + professionalProfileLabel(profile) : 'Ver información de ' + profile.name)} accessibilityState={{ selected: professional && selected, disabled: busy }} disabled={busy} onPress={(event) => { event.stopPropagation(); if (professional) void chooseProfile(profile); else setInfoId(profile.id); }}>
                  {professional ? <ProfessionalAvatar initials={profileInitials} testID={'professional-avatar-' + profile.id}
                    photoSource={getAccountDemoPhoto({ profileId: profile.id, ownerId: ownerProfile.id, professional: true })} />
                    : <AccountProfilePortrait profileId={profile.id} initials={profileInitials} size={36} testID={'account-portrait-' + profile.id} />}
                </Pressable>
                <Pressable style={s.profileSelect} testID={'profile-select-' + profile.id} accessibilityRole="button" accessibilityLabel={(professional ? 'Seleccionar perfil profesional de ' + ownerProfile.name + ', ' + professionalProfileLabel(profile) : 'Seleccionar perfil de ' + profile.name)} accessibilityState={{ selected, disabled: busy }} aria-pressed={selected} disabled={busy} onPress={() => void chooseProfile(profile)}>
                  <Text style={s.name}>{professional ? ownerProfile.name : profile.name}</Text>
                  <Text style={s.muted}>{professional ? professionalProfileLabel(profile) : profile.kind}</Text>
                  {professional && profile.verification && <Text testID={`professional-review-status-${profile.id}`} style={s.muted}>En revisión · Demostración</Text>}
                  {professional && !profile.verification && <Text testID={`professional-demo-status-${profile.id}`} style={s.muted}>Demostración · sin verificar</Text>}
                </Pressable>
              <Pressable
                testID={'managed-profile-' + profile.id}
                accessibilityRole="button"
              accessibilityLabel={'Editar perfil de ' + (professional ? ownerProfile.name : profile.name)}
                accessibilityState={{ selected, disabled: busy }}
                disabled={busy}
                onPress={() => {
                  if (isProfessionalProfile(profile)) editProfessional(profile);
                  else { setEditing({ ...profile }); setPage('edit'); }
                  setError('');
                }}
                style={s.profileActions}
              >

                  <Icon name="edit" size={18} color={colors.tealDark} />
                  <View style={s.selectedMark}>{selected && <Icon name="check" size={16} color={colors.tealDark} />}</View>
                </Pressable>
              </View>;
            })}
            {!!managed.error && (
              <Text accessibilityRole="alert" style={s.error}>
                {managed.error}
              </Text>
            )}
            <Pressable
              testID="profile-add"
              accessibilityRole="button"
              accessibilityState={{ disabled: !managed.ready || busy }}
              style={s.simpleAction}
              disabled={!managed.ready || busy}
              onPress={() => {
                setManagedDraft({ id: '', name: '', kind: 'Niño' });
                setError('');
                setPage('managed');
              }}
            >
              <Icon name="plus" size={19} color={colors.tealDark} />
              <Text style={s.actionLabel}>Agregar perfil</Text>
            </Pressable>
            <Pressable
              testID="profile-add-professional"
              accessibilityRole="button"
              accessibilityState={{ disabled: !managed.ready || busy }}
              style={s.simpleAction}
              disabled={!managed.ready || busy}
              onPress={() => {
                setProfessionalDraft(undefined);
                setError('');
                setPage('professional');
              }}
            >
              <FontAwesome name="stethoscope" size={19} color={colors.tealDark} />
              <Text style={s.actionLabel}>Agregar profesional de la salud</Text>
            </Pressable>
            <Pressable
              testID="profile-logout"
              accessibilityRole="button"
              disabled={busy}
              accessibilityState={{ disabled: busy }}
              style={s.simpleAction}
              onPress={() => {
                setPage('logout');
                setError('');
              }}
            >
              <Icon name="logout" size={19} color={colors.danger} />
              <Text style={[s.actionLabel, { color: colors.danger }]}>Cerrar sesión</Text>
            </Pressable>
          </>
        )}
        {page === 'managed' && <AccountProfileForm mode="family" profile={managedDraft} busy={busy} onBusyChange={setBusy} onSave={saveManaged} />}
        {page === 'professional' && <ProfessionalProfileFlow profile={professionalDraft} ownerName={ownerProfile.name} busy={busy} onBusyChange={setBusy} onSave={saveProfessional} onReturn={back} />}
        {page === 'edit' && editing && <ProfileEditPopup key={editing.id} profile={editing} busy={busy} onBusyChange={setBusy} onClose={() => { setEditing(null); setPage('home'); }} onSave={saveProfile} />}
        {page === 'logout' && (
          <View style={s.form}>
            <Text style={s.section}>¿Quieres cerrar tu sesión?</Text>
            <Text style={s.muted}>
              La información guardada en este dispositivo permanecerá almacenada.
            </Text>
            <Button
              testID="profile-confirm-logout"
              title="Cerrar sesión"
              onPress={() =>
                setError(
                  'Esta app está en modo de demostración y no tiene una sesión de Laravel conectada. No hay una sesión autenticada que cerrar.',
                )
              }
            />
            <Button testID="profile-cancel-logout" title="Cancelar" secondary onPress={back} />
          </View>
        )}
        {!!error && (
          <Text accessibilityRole="alert" style={s.error}>
            {error}
          </Text>
        )}
      </ScrollView>
      {infoId && <ProfileInfoPopup
        profile={infoId === ownerProfile.id ? { ...ownerProfile, kind: 'Perfil principal' } : managed.profiles.find(profile => profile.id === infoId)!}
        ownerId={ownerProfile.id}
        onClose={() => setInfoId(null)}
      />}
    </View>
  );
}
const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: 'white' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 0,
  },
  heading: { flex: 1, fontSize: 15, fontWeight: '700', color: colors.navy },
  close: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'white',
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: { paddingHorizontal: 14, paddingTop: 2, paddingBottom: 12 },
  account: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 8,
    paddingVertical: 9,
    minHeight: 58,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E7EFF2',
  },
  principal: { backgroundColor: '#EAF7F7', borderRadius: 9, borderBottomWidth: 0 },
  profileActions: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44, minWidth: 44 },
  selectedMark: { width: 16, height: 18, alignItems: 'center', justifyContent: 'center' },
  simpleAction: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44, paddingHorizontal: 8 },
  actionLabel: { fontSize: 12, color: colors.tealDark },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#E2F7F4',
  },
  avatarButton: { width: 44, height: 44, flexShrink: 0, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1 },
  profileSelect: { flex: 1, minWidth: 0, minHeight: 40, justifyContent: 'center' },
  name: { fontSize: 12, fontWeight: '600', color: colors.navy },
  muted: { fontSize: 11, lineHeight: 16, color: colors.muted, marginTop: 2 },
  small: { fontSize: 10, color: colors.muted, marginTop: 5, lineHeight: 16 },
  requests: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 18,
    paddingVertical: 17,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  section: { fontSize: 17, fontWeight: '700', color: colors.navy },
  tabs: { flexDirection: 'row', justifyContent: 'space-between' },
  tab: { flex: 1, height: 44, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  activeTab: { backgroundColor: '#EAF8F6' },
  empty: { alignItems: 'center', gap: 16, paddingVertical: 28 },
  center: { textAlign: 'center' },
  demo: { fontSize: 10, lineHeight: 16, color: colors.muted, marginTop: 18 },
  demoButton: { minHeight: 44, justifyContent: 'center' },
  link: { fontSize: 12, color: colors.tealDark, textDecorationLine: 'underline' },
  form: { gap: 18 },
  error: { color: colors.danger, lineHeight: 20, fontSize: 13 },
  requestList: { gap: 16 },
  request: { gap: 5 },
  actions: { flexDirection: 'row', gap: 12, marginTop: 8 },
  event: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  eventText: { fontSize: 12, color: colors.navy, lineHeight: 19 },
  group: { fontSize: 12, color: colors.muted, fontWeight: '700', marginTop: 12 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.teal },
});
