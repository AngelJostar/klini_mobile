import React, { useCallback, useEffect, useState } from 'react';
import { Keyboard, Platform, Pressable, StyleSheet, Switch, Text, TextInput, View, type KeyDownEvent } from 'react-native';
import ArchivePopup from './ArchivePopup';
import { colors, Icon } from './ui';
import {
  OFFICE_TEAM_PERMISSIONS,
  OFFICE_TEAM_ROLES,
  OFFICE_TEAM_USERS,
  setOfficeRolePermission,
  toggleOfficeTeamUser,
  type OfficeRoleId,
  type OfficeTeamState,
} from '../domain/officeAdministrationDemo';

type Page =
  | { name: 'team' }
  | { name: 'members'; role: OfficeRoleId }
  | { name: 'permissions' }
  | { name: 'role-permissions'; role: OfficeRoleId };

type Props = {
  officeName: string;
  team: OfficeTeamState;
  onChange: (team: OfficeTeamState) => void;
  onBack: () => void;
  onClose: () => void;
};

const normalize = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('es-MX');
const list = (values: readonly string[]) => values.length < 2 ? values[0] ?? '' : `${values.slice(0, -1).join(', ')} y ${values.at(-1)}`;

/** Editable presentation state only. The parent owns each office's independent demo team. */
export default function OfficeTeamPanel({ officeName, team, onChange, onBack, onClose }: Props) {
  const [page, setPage] = useState<Page>({ name: 'team' });
  const [query, setQuery] = useState('');
  const role = 'role' in page ? page.role : undefined;
  const roleLabel = OFFICE_TEAM_ROLES.find(item => item.id === role)?.label ?? '';
  const back = useCallback(() => {
    Keyboard.dismiss();
    setQuery('');
    if (page.name === 'team') onBack();
    else if (page.name === 'role-permissions') setPage({ name: 'permissions' });
    else setPage({ name: 'team' });
  }, [onBack, page.name]);
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      back();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [back]);

  const navigate = (next: Page) => { Keyboard.dismiss(); setQuery(''); setPage(next); };
  const assignedNames = (id: OfficeRoleId) => OFFICE_TEAM_USERS.filter(person => team.assignments[id].includes(person.id)).map(person => person.name);
  const permissionNames = (id: OfficeRoleId) => OFFICE_TEAM_PERMISSIONS.filter(permission => team.permissions[id][permission.id]).map(permission => permission.label);
  const title = page.name === 'team' ? 'Administrar equipo' : page.name === 'permissions' ? 'Permisos por rol' : roleLabel;
  const description = page.name === 'team' ? 'Puedes asignar varias personas por rol.'
    : page.name === 'members' ? 'Selecciona una o varias personas.'
      : page.name === 'permissions' ? 'Define qué puede hacer cada rol.' : 'Ajusta los accesos de este rol en la demo.';
  const search = normalize(query.trim());
  const people = OFFICE_TEAM_USERS.filter(person => !search || normalize(`${person.name} ${person.description}`).includes(search));

  return <ArchivePopup title={page.name === 'team' ? 'Administrar consultorio' : page.name === 'role-permissions' ? 'Permisos por rol' : 'Administrar equipo'}
    titleTestID="office-team-navigation-title" onBack={back} onClose={onClose} avoidKeyboard
    contentKey={`${page.name}-${role ?? ''}`} fixedHeader={<View style={s.header}>
      <Text style={s.eyebrow}>{officeName.toLocaleUpperCase('es-MX')}</Text>
      <Text testID="office-team-title" accessibilityRole="header" style={s.title}>{title}<Text style={s.dot}>.</Text></Text>
      <Text style={s.description}>{description}</Text>
      {page.name === 'members' && <View style={s.search}>
        <Icon name="search" size={16} color={colors.muted} />
        <TextInput testID="office-team-search" accessibilityLabel="Buscar persona del equipo" placeholder="Buscar persona"
          placeholderTextColor={colors.muted} value={query} onChangeText={setQuery} autoCapitalize="none" autoCorrect={false} style={s.input} />
        {!!query && <Pressable testID="office-team-search-clear" accessibilityRole="button" accessibilityLabel="Borrar búsqueda"
          onPress={() => setQuery('')} style={s.clear}><Icon name="close" size={17} color={colors.muted} /></Pressable>}
      </View>}
    </View>}>
    <View testID="office-team-panel">
      {page.name === 'team' && <View testID="office-team-summary">
        {OFFICE_TEAM_ROLES.map(item => {
          const names = assignedNames(item.id);
          return <TeamRow key={item.id} testID={`office-team-role-${item.id}`} title={item.label}
            subtitle={names.length ? list(names) : 'Sin asignar'} emphasized={!names.length}
            onPress={() => navigate({ name: 'members', role: item.id })} />;
        })}
        <TeamRow testID="office-team-permissions-entry" title="Permisos por rol" subtitle="Define qué puede hacer cada rol."
          onPress={() => navigate({ name: 'permissions' })} />
      </View>}
      {page.name === 'members' && <View testID="office-team-members">
        {people.map(person => {
          const checked = team.assignments[page.role].includes(person.id);
          const toggle = () => onChange(toggleOfficeTeamUser(team, page.role, person.id));
          return <Pressable key={person.id} testID={`office-team-user-${page.role}-${person.id}`} accessibilityRole="checkbox"
            accessibilityState={{ checked }} aria-checked={checked} accessibilityLabel={person.name}
            onPress={toggle} {...(Platform.OS === 'web' ? { onKeyDown: (event: KeyDownEvent) => {
              if (event.nativeEvent.key !== ' ' && event.nativeEvent.key !== 'Spacebar') return;
              event.preventDefault();
              if (!event.nativeEvent.repeat) toggle();
            } } : {})}
            style={({ pressed }) => [s.member, pressed && s.pressed]}>
            <View style={s.rowText}><Text style={s.personName}>{person.name}</Text><Text style={s.personDescription}>{person.description}</Text></View>
            <View accessible={false} importantForAccessibility="no-hide-descendants" style={[s.checkbox, checked && s.checkboxSelected]}>
              {checked && <Icon name="check" size={16} color="white" />}
            </View>
          </Pressable>;
        })}
        {!people.length && <View testID="office-team-empty" style={s.empty}>
          <Text style={s.emptyTitle}>Sin coincidencias</Text><Text style={s.description}>Prueba otro nombre.</Text>
          <Pressable testID="office-team-search-reset" accessibilityRole="button" onPress={() => setQuery('')} style={s.reset}><Text style={s.link}>Restablecer búsqueda</Text></Pressable>
        </View>}
      </View>}
      {page.name === 'permissions' && <View testID="office-team-permissions">
        {OFFICE_TEAM_ROLES.map(item => {
          const permissions = permissionNames(item.id);
          return <TeamRow key={item.id} testID={`office-team-permission-role-${item.id}`} title={item.label}
            subtitle={permissions.length ? list(permissions) : 'Sin accesos'} emphasized={!permissions.length}
            onPress={() => navigate({ name: 'role-permissions', role: item.id })} />;
        })}
      </View>}
      {page.name === 'role-permissions' && <View testID="office-team-role-permissions">
        {OFFICE_TEAM_PERMISSIONS.map(permission => <View key={permission.id} style={s.permission}>
          <View style={s.rowText}><Text style={s.personName}>{permission.label}</Text><Text style={s.personDescription}>{permission.description}</Text></View>
          <Switch testID={`office-team-permission-${page.role}-${permission.id}`} accessibilityLabel={`${permission.label}: ${roleLabel}`}
            value={team.permissions[page.role][permission.id]}
            onValueChange={enabled => onChange(setOfficeRolePermission(team, page.role, permission.id, enabled))}
            trackColor={{ false: '#DFE8EE', true: colors.teal }} thumbColor="white" ios_backgroundColor="#DFE8EE" />
        </View>)}
      </View>}
      <Text style={s.demo}>Datos de ejemplo</Text>
    </View>
  </ArchivePopup>;
}

function TeamRow({ testID, title, subtitle, emphasized, onPress }: {
  testID: string;
  title: string;
  subtitle: string;
  emphasized?: boolean;
  onPress: () => void;
}) {
  return <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={`${title}. ${subtitle}`} onPress={onPress}
    style={({ pressed }) => [s.teamRow, pressed && s.pressed]}>
    <View style={s.rowText}><Text style={s.rowTitle}>{title}</Text><Text style={[s.rowSubtitle, emphasized && s.link]}>{subtitle}</Text></View>
    <Icon name="chevronRight" size={19} color={colors.muted} />
  </Pressable>;
}

const s = StyleSheet.create({
  header: { paddingTop: 24, paddingBottom: 17 },
  eyebrow: { color: colors.muted, fontSize: 10, lineHeight: 15, letterSpacing: 1.8, marginBottom: 8 },
  title: { color: colors.navy, fontSize: 28, lineHeight: 34, letterSpacing: -.6, fontWeight: '700' },
  dot: { color: colors.teal },
  description: { color: colors.muted, fontSize: 13, lineHeight: 19, marginTop: 3 },
  teamRow: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 74, paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  rowText: { flex: 1, minWidth: 0, gap: 3 },
  rowTitle: { color: colors.navy, fontSize: 16, lineHeight: 22, fontWeight: '600' },
  rowSubtitle: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  link: { color: colors.tealDark },
  pressed: { opacity: .6 },
  search: { marginTop: 17, minHeight: 42, borderRadius: 22, backgroundColor: '#F0F5F7', flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 13, paddingRight: 4 },
  input: { flex: 1, minWidth: 0, fontSize: 13, paddingVertical: 11, color: colors.navy },
  clear: { width: 38, minHeight: 42, alignItems: 'center', justifyContent: 'center' },
  member: { flexDirection: 'row', alignItems: 'center', minHeight: 68, paddingVertical: 13, gap: 15, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  personName: { color: colors.navy, fontSize: 15, lineHeight: 21, fontWeight: '500' },
  personDescription: { color: colors.muted, fontSize: 12, lineHeight: 18 },
  checkbox: { width: 22, height: 22, borderRadius: 6, borderWidth: 1.3, borderColor: '#C8D6DF', alignItems: 'center', justifyContent: 'center' },
  checkboxSelected: { backgroundColor: colors.teal, borderColor: colors.teal },
  permission: { flexDirection: 'row', alignItems: 'center', minHeight: 80, paddingVertical: 13, gap: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  empty: { paddingVertical: 32, alignItems: 'center', gap: 5 },
  emptyTitle: { color: colors.navy, fontSize: 16, lineHeight: 22, fontWeight: '600' },
  reset: { minHeight: 44, paddingHorizontal: 12, justifyContent: 'center', marginTop: 7 },
  demo: { color: '#819BB6', textAlign: 'center', fontSize: 10, lineHeight: 15, marginTop: 24, marginBottom: 8 },
});
