import React, { useCallback, useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import InsurancePanel from './InsurancePanel';
import PublicNetworkPopup from './PublicNetworkPopup';
import InsuranceServicesMenu, { type InsuranceMenuService } from './InsuranceServicesMenu';
import { colors } from './ui';
import {
  createPublicCoverage, PUBLIC_COVERAGE_INSTITUTIONS, publicInstitutionName,
  type PublicCoverage, type PublicInstitutionId,
} from '../domain/publicCoverageDemo';

type Props = {
  mode: 'menu' | 'add';
  coverage?: PublicCoverage;
  holder: string;
  existingCoverages?: readonly PublicCoverage[];
  onBack: () => void;
  onClose: () => void;
  onSave: (coverage: PublicCoverage) => void;
};

/** Temporary design flow; saving adds a local demo record, never an institutional registration. */
export default function PublicCoverageFlow({ mode, coverage, holder, existingCoverages = [], onBack, onClose, onSave }: Props) {
  const [institutionId, setInstitutionId] = useState<PublicInstitutionId | undefined>(() =>
    PUBLIC_COVERAGE_INSTITUTIONS.find(institution => !existingCoverages.some(item => item.institutionId === institution.id))?.id);
  const [error, setError] = useState('');
  const [service, setService] = useState<InsuranceMenuService | null>(null);
  const showMap = service === 'network' && coverage?.institutionId === 'imss-bienestar';
  const allAdded = PUBLIC_COVERAGE_INSTITUTIONS.every(institution => existingCoverages.some(item => item.institutionId === institution.id));
  const canSave = !!institutionId && !!holder.trim() && !existingCoverages.some(item => item.institutionId === institutionId);
  const back = useCallback(() => {
    if (service) setService(null);
    else onBack();
  }, [service, onBack]);

  useEffect(() => {
    if (Platform.OS !== 'web' || showMap) return;
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      event.preventDefault(); back();
    };
    window.addEventListener('keydown', escape);
    return () => window.removeEventListener('keydown', escape);
  }, [back, showMap]);

  if (showMap) return <PublicNetworkPopup onClose={back} />;

  const choose = (id: PublicInstitutionId) => { setInstitutionId(id); setError(''); };
  const save = () => {
    if (!canSave || !institutionId) return;
    try { onSave(createPublicCoverage(institutionId, holder)); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'No se pudo guardar la cobertura de ejemplo.'); }
  };

  const title = mode === 'add' ? 'Agregar cobertura pública'
    : service === 'coverage' ? 'Coberturas'
    : service === 'network' ? 'Red médica' : 'Cobertura pública';

  return <InsurancePanel title={title}
    contentKey={`public-coverage-${service ?? mode}-${coverage?.id ?? 'new'}`} onBack={back} onClose={onClose}
    footer={mode === 'add' ? <Pressable testID="public-coverage-save" accessibilityRole="button"
      accessibilityLabel="Guardar cobertura" accessibilityState={{ disabled: !canSave }} disabled={!canSave}
      onPress={save} style={({ pressed }) => [s.save, (!canSave || pressed) && s.dimmed]}>
      <Text style={s.saveText}>Guardar cobertura</Text>
    </Pressable> : undefined}>
    {mode === 'menu' && !coverage && <Text testID="public-coverage-empty" style={s.caption}>No hay una cobertura seleccionada.</Text>}
    {coverage && !service && <InsuranceServicesMenu testIDPrefix="public-coverage" onSelect={setService} />}
    {coverage && service === 'coverage' && <View testID="public-coverage-details" style={s.details}>
      <View style={s.field}><Text style={s.label}>Institución</Text>
        <Text testID="public-coverage-detail-institution" style={s.value}>{publicInstitutionName(coverage.institutionId)}</Text></View>
      <View style={s.field}><Text style={s.label}>Titular</Text>
        <Text testID="public-coverage-detail-holder" style={s.value}>{coverage.holder}</Text></View>
    </View>}
    {coverage && service === 'network' && <Text testID="public-coverage-network-empty" style={s.caption}>
      Aún no hay ubicaciones de {publicInstitutionName(coverage.institutionId)} en Klini.
    </Text>}
    {mode === 'add' && <View testID="public-coverage-add" style={s.form}>
      <View style={s.holder}>
        <Text style={s.label}>Titular</Text>
        <Text testID="public-coverage-holder" style={s.value}>{holder}</Text>
      </View>
      <Text style={s.section}>Institución</Text>
      <View accessibilityRole="radiogroup" accessibilityLabel="Institución pública">
        {PUBLIC_COVERAGE_INSTITUTIONS.map(institution => {
          const exists = existingCoverages.some(item => item.institutionId === institution.id);
          const selected = institutionId === institution.id && !exists;
          return <Pressable key={institution.id} testID={`public-coverage-institution-${institution.id}`}
            accessibilityRole="radio" accessibilityLabel={institution.name} accessibilityState={{ checked: selected, disabled: exists }}
            aria-checked={selected} disabled={exists} onPress={() => choose(institution.id)}
            onKeyDown={Platform.OS === 'web' ? event => {
              if (event.nativeEvent.key !== ' ' && event.nativeEvent.key !== 'Enter') return;
              event.preventDefault();
              if (!exists) choose(institution.id);
            } : undefined}
            style={({ pressed }) => [s.institution, selected && s.selected, (exists || pressed) && s.dimmed]}>
            <View accessible={false} style={[s.radio, selected && s.radioSelected]}>{selected && <View style={s.radioDot} />}</View>
            <Text style={[s.institutionName, selected && s.selectedText]}>{institution.name}</Text>
            {exists && <Text style={s.added}>Ya agregada</Text>}
          </Pressable>;
        })}
      </View>
      {allAdded && <Text testID="public-coverage-all-added" style={s.caption}>Ya agregaste estas instituciones.</Text>}
      {!holder.trim() && <Text accessibilityRole="alert" style={s.error}>Completa el nombre del perfil antes de agregar una cobertura.</Text>}
      {!!error && <Text testID="public-coverage-error" accessibilityRole="alert" style={s.error}>{error}</Text>}
    </View>}
  </InsurancePanel>;
}

const s = StyleSheet.create({
  details: { paddingTop: 14 },
  field: { paddingVertical: 18, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line, gap: 6 },
  label: { color: colors.muted, fontSize: 12, lineHeight: 18 },
  value: { color: colors.navy, fontSize: 16, lineHeight: 23, fontWeight: '600' },
  form: { paddingTop: 17, paddingBottom: 16 },
  holder: { gap: 5, paddingBottom: 28 },
  section: { color: colors.navy, fontSize: 14, lineHeight: 20, fontWeight: '600', marginBottom: 10 },
  institution: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 12, paddingVertical: 13, borderRadius: 14, marginBottom: 5 },
  selected: { backgroundColor: '#EAF7F5' },
  institutionName: { flex: 1, minWidth: 0, color: colors.navy, fontSize: 14, lineHeight: 21 },
  selectedText: { color: colors.tealDark, fontWeight: '600' },
  radio: { width: 19, height: 19, borderRadius: 10, borderWidth: 1.3, borderColor: colors.muted, alignItems: 'center', justifyContent: 'center' },
  radioSelected: { borderColor: colors.tealDark },
  radioDot: { width: 11, height: 11, borderRadius: 6, backgroundColor: colors.tealDark },
  added: { color: colors.muted, fontSize: 10, lineHeight: 16 },
  caption: { color: colors.muted, fontSize: 13, lineHeight: 20, paddingVertical: 16 },
  save: { minHeight: 44, minWidth: 190, maxWidth: '100%', borderRadius: 24, backgroundColor: '#DDF5F2', paddingHorizontal: 23, paddingVertical: 12, alignItems: 'center', justifyContent: 'center' },
  saveText: { color: colors.tealDark, fontSize: 13, lineHeight: 18, fontWeight: '600' },
  dimmed: { opacity: .5 },
  error: { color: colors.danger, fontSize: 12, lineHeight: 19, paddingVertical: 10 },
});
