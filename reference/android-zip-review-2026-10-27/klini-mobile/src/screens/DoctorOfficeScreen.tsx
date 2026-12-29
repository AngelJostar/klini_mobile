import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Keyboard, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import ArchivePopup from '../components/ArchivePopup';
import OfficeTeamPanel from '../components/OfficeTeamPanel';
import { colors, Icon } from '../components/ui';
import { createDoctorDemoModules, type DoctorDemoItem } from '../domain/doctorDemo';
import type { DoctorHomeShortcut } from '../domain/doctorHome';
import {
  createOfficeTeamState, OFFICE_ADMIN_SECTIONS, officeSectionFields,
  type OfficeAdminSectionId, type OfficeTeamState,
} from '../domain/officeAdministrationDemo';

/** Design-only office administration; assignments stay in this open module. */
export default function DoctorOfficeScreen({ module, onClose }: {
  module: DoctorHomeShortcut;
  onClose: () => void;
}) {
  const offices = useMemo(() => createDoctorDemoModules()['professional-office'].items, []);
  const [selected, setSelected] = useState<DoctorDemoItem | null>(null);
  const [teams, setTeams] = useState<Record<string, OfficeTeamState>>(() => Object.fromEntries(
    offices.map(office => [office.id, createOfficeTeamState(office.id)]),
  ));
  useEffect(() => {
    if (Platform.OS !== 'web' || selected) return;
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      event.preventDefault(); onClose();
    };
    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [onClose, selected]);
  return <View testID="doctor-office-screen" style={s.root}>
    {selected ? <OfficeAdminFlow key={selected.id} office={selected}
      team={teams[selected.id]} onTeamChange={team => setTeams(current => ({ ...current, [selected.id]: team }))}
      onBack={() => setSelected(null)} onClose={onClose} /> :
      <ArchivePopup title={module.label.replace('\n', ' ')} titleTestID="doctor-module-title"
        onBack={onClose} onClose={onClose} contentKey="doctor-offices-list"
        footer={<Pressable testID="doctor-module-back-home" accessibilityRole="button" accessibilityLabel="Volver al inicio"
          onPress={onClose} style={({ pressed }) => [s.homeButton, pressed && s.pressed]}>
          <Text style={s.homeButtonText}>Volver al inicio</Text>
        </Pressable>}>
        <View testID="doctor-module-professional-office">
          <Text testID="doctor-offices-description" style={s.description}>Elige un consultorio para administrarlo.</Text>
          <View testID="doctor-offices-list">
            {offices.map((office, index) => <Pressable key={office.id}
              testID={`doctor-offices-row-${office.id}`} accessibilityRole="button"
              accessibilityLabel={`Administrar ${office.title}`} onPress={() => setSelected(office)}
              style={({ pressed }) => [s.officeRow, index < offices.length - 1 && s.separator, pressed && s.pressed]}>
              <View style={s.officeText}>
                <Text style={s.officeName}>{office.title}</Text>
                <Text style={s.officeLocation}>{office.subtitle}</Text>
              </View>
              <Icon name="chevronRight" size={18} color={colors.tealDark} />
            </Pressable>)}
          </View>
        </View>
      </ArchivePopup>}
  </View>;
}

function OfficeAdminFlow({ office, team, onTeamChange, onBack, onClose }: {
  office: DoctorDemoItem;
  team: OfficeTeamState;
  onTeamChange: (team: OfficeTeamState) => void;
  onBack: () => void;
  onClose: () => void;
}) {
  const [section, setSection] = useState<OfficeAdminSectionId | null>(null);
  const back = useCallback(() => {
    Keyboard.dismiss();
    if (section) setSection(null);
    else onBack();
  }, [onBack, section]);
  useEffect(() => {
    if (Platform.OS !== 'web' || section === 'team') return;
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      event.preventDefault(); back();
    };
    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [back, section]);
  if (section === 'team') return <OfficeTeamPanel officeName={office.title} team={team}
    onChange={onTeamChange} onBack={back} onClose={onClose} />;
  const fields = section ? officeSectionFields(office, section) : null;
  return <ArchivePopup title={section ? 'Administrar consultorio' : 'Mi consultorio'}
    titleTestID="doctor-module-title" onBack={back} onClose={onClose}
    contentKey={`${office.id}-${section ?? 'main'}`} avoidKeyboard>
    <View testID={section ? `office-admin-section-${section}` : 'office-admin-panel'} style={s.content}>
      <Text style={s.eyebrow}>{office.title.toLocaleUpperCase('es-MX')}</Text>
      <Text testID="office-admin-heading" accessibilityRole="header" style={s.title}>
        {fields?.title ?? 'Administrar consultorio'}<Text style={s.dot}>.</Text>
      </Text>
      {fields ? <View style={s.fields}>
        {fields.rows.map(field => <View key={field.id} testID={`office-admin-field-${field.id}`} style={s.field}>
          <View style={s.fieldText}><Text style={s.fieldLabel}>{field.label}</Text>
            {!!field.detail && <Text style={s.fieldDetail}>{field.detail}</Text>}</View>
          <Text style={s.fieldValue}>{field.value}</Text>
        </View>)}
      </View> : <View style={s.menu}>
        {OFFICE_ADMIN_SECTIONS.map(item => <Pressable key={item.id}
          testID={`office-admin-option-${item.id}`} accessibilityRole="button" accessibilityLabel={item.label}
          onPress={() => { Keyboard.dismiss(); setSection(item.id); }}
          style={({ pressed }) => [s.menuRow, pressed && s.pressed]}>
          <Text style={[s.menuLabel, item.id === 'team' && s.accent]}>{item.label}</Text>
          <Icon name="chevronRight" size={18} color={colors.muted} />
        </Pressable>)}
      </View>}
      <Text style={s.note}>Datos de ejemplo</Text>
    </View>
  </ArchivePopup>;
}

const s = StyleSheet.create({
  root: { flex: 1 },
  description: { color: colors.muted, fontSize: 12, lineHeight: 18, marginTop: 17, marginBottom: 20 },
  officeRow: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 94, paddingVertical: 20 },
  separator: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  officeText: { flex: 1, minWidth: 0, gap: 2 },
  officeName: { color: colors.navy, fontSize: 15, lineHeight: 21, fontWeight: '700' },
  officeLocation: { color: colors.muted, fontSize: 11.5, lineHeight: 17 },
  homeButton: { minHeight: 44, minWidth: 190, paddingHorizontal: 23, paddingVertical: 12, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: '#EAF7F8' },
  homeButtonText: { color: colors.tealDark, fontSize: 13, lineHeight: 18, fontWeight: '500' },
  content: { paddingTop: 18, paddingBottom: 12 },
  eyebrow: { color: colors.muted, fontSize: 10, lineHeight: 16, letterSpacing: 1.8, marginBottom: 7 },
  title: { color: colors.navy, fontSize: 28, lineHeight: 35, fontWeight: '700', letterSpacing: -.7, marginBottom: 22 },
  dot: { color: colors.teal },
  menu: { width: '100%' },
  menuRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, paddingVertical: 11, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  menuLabel: { flex: 1, color: colors.navy, fontSize: 16, lineHeight: 23, fontWeight: '600' },
  accent: { color: colors.tealDark },
  pressed: { opacity: .6 },
  fields: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  field: { flexDirection: 'row', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12, paddingVertical: 17, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  fieldText: { flex: 1, minWidth: 140, gap: 4 },
  fieldLabel: { color: colors.navy, fontSize: 15, lineHeight: 22, fontWeight: '500' },
  fieldDetail: { color: colors.muted, fontSize: 12, lineHeight: 18 },
  fieldValue: { color: colors.tealDark, fontSize: 14, lineHeight: 22, flexShrink: 1, maxWidth: '100%' },
  note: { color: colors.muted, fontSize: 10, lineHeight: 16, textAlign: 'center', marginTop: 25 },
});
