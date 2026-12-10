import React, { useRef, useState } from 'react';
import { Keyboard, Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, TextField } from './ui';
import { parseDate, todayISO, toISO } from '../domain/dates';
import { profileKinds } from '../state/managedProfiles';

export type EditableProfile = { id: string; name: string; kind: string; birthDate?: string; sex?: string; email?: string; phone?: string };
/** An inline form in Tu cuenta's existing ProfileDrawer, never a second native modal. */
export default function ProfileEditPopup({ profile, busy, onBusyChange, onClose, onSave }: { profile: EditableProfile; busy: boolean; onBusyChange: (busy: boolean) => void; onClose: () => void; onSave: (profile: EditableProfile) => Promise<void> }) {
  const [draft, setDraft] = useState(profile);
  const [error, setError] = useState('');
  const submitting = useRef(false);
  const field = (key: keyof EditableProfile, value: string) => { if (!busy && !submitting.current) setDraft(current => ({ ...current, [key]: value })); };
  async function save() {
    if (busy || submitting.current) return;
    const next = { ...draft, name: draft.name.trim(), birthDate: draft.birthDate?.trim() ?? '', sex: draft.sex?.trim() ?? '', email: draft.email?.trim() ?? '', phone: draft.phone?.trim() ?? '' };
    if (!next.name || next.name.length > 255) { setError('Escribe un nombre válido.'); return; }
    if (next.birthDate && (!/^\d{4}-\d{2}-\d{2}$/.test(next.birthDate) || toISO(parseDate(next.birthDate)) !== next.birthDate || next.birthDate > todayISO())) { setError('Revisa la fecha de nacimiento (AAAA-MM-DD).'); return; }
    if (next.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(next.email)) { setError('Revisa el correo electrónico.'); return; }
    if (next.phone && (next.phone.replace(/\D/g, '').length < 10 || next.phone.replace(/\D/g, '').length > 15)) { setError('El teléfono debe tener de 10 a 15 dígitos.'); return; }
    submitting.current = true;
    onBusyChange(true); setError(''); Keyboard.dismiss();
    try { await onSave(next); onClose(); }
    catch (e) { setError(e instanceof Error ? e.message : 'No se pudo guardar el perfil.'); }
    finally { submitting.current = false; onBusyChange(false); }
  }
  return <View style={s.form} testID="profile-edit-popup">
    <Text accessibilityRole="header" style={s.title}>Editar perfil</Text>
    <View style={s.fields}>
      <TextField label="Nombre" testID="profile-edit-name" style={s.input} editable={!busy} value={draft.name} onChangeText={value => field('name', value)} maxLength={255} />
      {profile.kind !== 'Perfil principal' && <View style={s.kinds}>{profileKinds.map(kind => <Pressable key={kind} accessibilityRole="button" accessibilityLabel={kind} accessibilityState={{ selected: draft.kind === kind, disabled: busy }} aria-pressed={draft.kind === kind} disabled={busy} onPress={() => field('kind', kind)} style={[s.kind, draft.kind === kind && s.selectedKind, busy && s.dimmed]}><Text style={[s.kindLabel, draft.kind === kind && s.selectedKindLabel]}>{kind}</Text></Pressable>)}</View>}
      <TextField label="Fecha de nacimiento" testID="profile-edit-birthDate" style={s.input} editable={!busy} placeholder="AAAA-MM-DD" value={draft.birthDate ?? ''} onChangeText={value => field('birthDate', value)} />
      <TextField label="Sexo" testID="profile-edit-sex" style={s.input} editable={!busy} value={draft.sex ?? ''} onChangeText={value => field('sex', value)} />
      <TextField label="Correo" testID="profile-edit-email" style={s.input} editable={!busy} keyboardType="email-address" autoCapitalize="none" value={draft.email ?? ''} onChangeText={value => field('email', value)} />
      <TextField label="Teléfono" testID="profile-edit-phone" style={s.input} editable={!busy} keyboardType="phone-pad" value={draft.phone ?? ''} onChangeText={value => field('phone', value)} />
      {!!error && <Text testID="profile-edit-error" accessibilityRole="alert" style={s.error}>{error}</Text>}
    </View>
    <Pressable testID="profile-edit-save" accessibilityRole="button" accessibilityLabel={busy ? 'Guardando…' : 'Guardar'} accessibilityState={{ disabled: busy, busy }} disabled={busy} onPress={() => void save()} style={({ pressed }) => [s.save, (pressed || busy) && s.dimmed]}><Text style={s.saveText}>{busy ? 'Guardando…' : 'Guardar'}</Text></Pressable>
  </View>;
}
const s = StyleSheet.create({
  form: { paddingTop: 12, paddingHorizontal: 4, paddingBottom: 16, gap: 18 },
  title: { fontSize: 18, lineHeight: 24, fontWeight: '700', color: colors.navy },
  fields: { gap: 12, paddingBottom: 14 },
  input: { minHeight: 44, borderRadius: 8, fontSize: 13 },
  kinds: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  kind: { minHeight: 44, borderRadius: 18, backgroundColor: '#F0F5F8', paddingHorizontal: 14, paddingVertical: 10, justifyContent: 'center' },
  selectedKind: { backgroundColor: '#DDF3F1' },
  kindLabel: { color: colors.navy, fontSize: 12 },
  selectedKindLabel: { color: colors.tealDark, fontWeight: '600' },
  save: { alignSelf: 'center', minHeight: 44, width: '100%', maxWidth: 214, borderRadius: 24, backgroundColor: colors.tealDark, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  saveText: { color: 'white', fontSize: 13, fontWeight: '600' },
  dimmed: { opacity: .6 },
  error: { color: colors.danger, fontSize: 12, lineHeight: 18 },
});
