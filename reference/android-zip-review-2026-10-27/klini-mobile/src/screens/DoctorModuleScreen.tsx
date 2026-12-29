import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import ArchivePopup from '../components/ArchivePopup';
import DoctorDemoModule from '../components/DoctorDemoModule';
import DoctorAgendaScreen from './DoctorAgendaScreen';
import DoctorTeleconsultScreen from './DoctorTeleconsultScreen';
import DoctorPatientsScreen from './DoctorPatientsScreen';
import DoctorOfficeScreen from './DoctorOfficeScreen';
import DoctorHospitalsScreen from './DoctorHospitalsScreen';
import { colors, Icon } from '../components/ui';
import type { DoctorHomeIconKey, DoctorHomeShortcut } from '../domain/doctorHome';

const moduleIcons: Record<DoctorHomeIconKey, string> = {
  calendar: 'calendar-outline', patients: 'people-outline', teleconsult: 'videocam-outline',
  'follow-up': 'trending-up-outline', office: 'business-outline', insurers: 'shield-checkmark-outline',
  hospitals: 'business-outline', fees: 'receipt-outline',
};

/** A dedicated professional destination; clinical and billing workflows remain in preparation. */
export default function DoctorModuleScreen({ module, permitted, onClose, onSelectProfile }: {
  module: DoctorHomeShortcut;
  permitted: boolean;
  onClose: () => void;
  onSelectProfile: () => void;
}) {
  if (permitted && module.section === 'professional-agenda') return <DoctorAgendaScreen onClose={onClose} />;
  if (permitted && module.section === 'professional-teleconsult') return <DoctorTeleconsultScreen onClose={onClose} />;
  if (permitted && module.section === 'professional-patients') return <DoctorPatientsScreen onClose={onClose} />;
  if (permitted && module.section === 'professional-office') return <DoctorOfficeScreen module={module} onClose={onClose} />;
  if (permitted && module.section === 'professional-hospitals') return <DoctorHospitalsScreen onClose={onClose} />;
  if (permitted) return <DoctorDemoModule key={module.section} module={module} onClose={onClose} />;
  const title = module.label.replace('\n', ' ');
  return <ArchivePopup title={title} titleTestID="doctor-module-title" onClose={onClose} onBack={onClose} footer={
    <Pressable testID="doctor-module-back-home" accessibilityRole="button" accessibilityLabel="Volver al inicio" onPress={onClose} style={s.button}><Text style={s.buttonText}>Volver al inicio</Text></Pressable>
  }>
    <View testID={`doctor-module-${module.section}`} style={s.content}>
      <View style={s.icon}><Icon name={moduleIcons[module.iconKey]} size={29} color={colors.tealDark} /></View>
      {!permitted && <Text accessibilityRole="header" style={s.heading}>Selecciona tu perfil médico</Text>}
      <Text style={s.description}>Abre este módulo con un perfil de tipo Médico.</Text>
      <Pressable testID="doctor-module-select-profile" accessibilityRole="button" accessibilityLabel="Seleccionar perfil médico" onPress={onSelectProfile} style={s.button}><Text style={s.buttonText}>Seleccionar perfil</Text></Pressable>
    </View>
  </ArchivePopup>;
}

const s = StyleSheet.create({
  content: { alignItems: 'center', paddingVertical: 35, gap: 14 },
  icon: { width: 58, height: 58, borderRadius: 17, backgroundColor: '#ECF8F7', alignItems: 'center', justifyContent: 'center', marginBottom: 5 },
  heading: { color: colors.navy, fontSize: 20, lineHeight: 27, fontWeight: '700', textAlign: 'center' },
  description: { color: colors.muted, fontSize: 14, lineHeight: 22, textAlign: 'center', maxWidth: 310 },
  preparing: { color: '#7890A5', fontSize: 12, lineHeight: 19, textAlign: 'center', marginTop: 5 },
  button: { minHeight: 44, borderRadius: 24, paddingHorizontal: 23, paddingVertical: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: '#EAF7F8' },
  buttonText: { color: colors.tealDark, fontSize: 13, fontWeight: '500' },
});
