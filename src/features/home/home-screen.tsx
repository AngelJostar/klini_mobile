import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRef, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { formatDoctorDate, goDoctor as open } from '@/features/doctor/doctor-ui';
import { DoctorShortcutIcon, type DoctorShortcutIconName } from '@/features/doctor/shortcut-icon';
import { uci } from '@/features/doctor/uci-ui';

export type Shortcut = { id: string; label: string; icon: DoctorShortcutIconName; path: string };
type Props = {
  name?: string; pages: { title: string; shortcuts: Shortcut[] }[]; next?: { date: string; detail: string; path: string };
  menu: string; search: string; create?: string; account: string; notices: string;
};

const todaySurfaces = ['#F1F8F9', uci.navy, '#00A9AE', '#D9F2F0'];
const orderSurfaces = [['#FFFFFF', '#E4F5F5'], ['#193F62', '#082441'], ['#12C4C8', '#00989E'], ['#EAFFFC', '#CFF1EE']] as const;

/** The two page home: what to attend today and what to keep in order. */
export function HomeScreen({ name, pages, next, menu, search, create, account, notices }: Props) {
  const pager = useRef<ScrollView>(null);
  const [page, setPage] = useState(0);
  const { width: screen, height } = useWindowDimensions();
  const width = Math.min(screen, 540);
  const compact = height < 740;
  const size = Math.min(68, (width - 80) / 4);
  const show = (index: number) => { pager.current?.scrollTo({ x: index * width, animated: true }); setPage(index); };
  const initials = (name ?? '').split(/\s+/).filter(Boolean).slice(0, 2).map(word => word[0]).join('');
  const onAccount = () => open(account);

  return <SafeAreaView style={s.safe} edges={['top', 'bottom']}>
    <View style={[s.phone, { width }]}>
      <View style={s.top}>
        <Image source={require('@/assets/images/klini-logo.png')} accessibilityLabel="Klini" resizeMode="contain" style={s.logo} />
        <View style={s.dock}>
          {['Hoy', 'Archivo'].map((title, index) => <Pressable key={title} accessibilityRole="tab" accessibilityState={{ selected: page === index }} onPress={() => show(index)} style={s.tab}>
            <Text style={[s.tabText, page === index && s.bold]}>{title}</Text>
            <View style={[s.dot, { opacity: page === index ? 1 : 0 }]} />
          </Pressable>)}
        </View>
        <View style={s.actions}>
          <Pressable accessibilityRole="button" accessibilityLabel="Avisos" onPress={() => open(notices)} style={s.action}>
            <Ionicons name="notifications-outline" size={22} color={uci.navy} />
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Mi perfil" onPress={onAccount} style={s.avatar}>
            {initials ? <Text style={s.initials}>{initials}</Text> : <Ionicons name="person-outline" size={18} color={uci.tealDark} />}
          </Pressable>
        </View>
      </View>

      <ScrollView ref={pager} horizontal pagingEnabled bounces={false} showsHorizontalScrollIndicator={false} style={s.flex}
        onScroll={event => setPage(event.nativeEvent.contentOffset.x > width / 2 ? 1 : 0)} scrollEventThrottle={16}>
        {pages.map(({ title, shortcuts }, index) => <ScrollView key={index} style={{ width }} contentContainerStyle={s.page} nestedScrollEnabled>
          <Text accessibilityRole="header" style={[s.hero, { fontSize: Math.min(compact ? 58 : 72, (width - 50) * 0.2), lineHeight: Math.min(compact ? 62 : 78, (width - 50) * 0.22) }]}>
            Tu{'\n'}{title}<Text style={{ color: uci.teal }}>.</Text>
          </Text>
          <View style={s.modules}>
            {shortcuts.map((shortcut, position) => <Pressable key={shortcut.id} accessibilityRole="button" accessibilityLabel={shortcut.label.replace('\n', ' ')}
              onPress={() => open(shortcut.path)} style={({ pressed }) => [s.module, pressed && s.pressed]}>
              {index === 0 ? <View style={[s.tile, { width: size, height: size, backgroundColor: todaySurfaces[position] }]}><DoctorShortcutIcon name={shortcut.icon} size={size} /></View> :
                <LinearGradient colors={orderSurfaces[position]} style={[s.tile, s.raised, { width: size, height: size }]}><DoctorShortcutIcon name={shortcut.icon} size={size} /></LinearGradient>}
              <Text style={s.label}>{shortcut.label}</Text>
            </Pressable>)}
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel={index === 0 ? 'Ir a Archivo' : 'Volver a Tu atención'} onPress={() => show(index === 0 ? 1 : 0)}
            style={[s.hint, { alignSelf: index === 0 ? 'flex-end' : 'flex-start' }]}>
            <Ionicons name={index === 0 ? 'chevron-forward' : 'chevron-back'} size={20} color={uci.navy} />
          </Pressable>
        </ScrollView>)}
      </ScrollView>

      {page === 0 && next ? <Pressable accessibilityRole="button" accessibilityLabel="Ver próxima cita" onPress={() => open(next.path)} style={s.next}>
        <Text style={s.eyebrow}>PRÓXIMA CITA</Text>
        <Text style={s.nextDate}>{formatDoctorDate(next.date)}</Text>
        <Text numberOfLines={1} style={s.nextDetail}>{next.detail}</Text>
      </Pressable> : null}

      <View style={s.toolbar}>
        <Pressable accessibilityRole="button" accessibilityLabel="Menú" onPress={() => open(menu)} style={s.menu}>
          <Ionicons name="ellipsis-vertical" size={21} color={uci.navy} />
        </Pressable>
        <Pressable accessibilityRole="search" accessibilityLabel="Buscar en Klini" onPress={() => open(search)} style={s.search}>
          <Ionicons name="search" size={17} color="#617B90" />
          <Text style={s.searchText}>Buscar en Klini</Text>
        </Pressable>
        {create ? <Pressable accessibilityRole="button" accessibilityLabel="Crear" onPress={() => open(create)}>
          <LinearGradient colors={['#15C9CC', '#00ADB2', '#009DA5']} style={s.add}><Ionicons name="add" size={30} color={uci.white} /></LinearGradient>
        </Pressable> : null}
      </View>
    </View>
  </SafeAreaView>;
}

const s = StyleSheet.create({
  flex: { flex: 1 }, safe: { flex: 1, backgroundColor: uci.white, alignItems: 'center' }, phone: { flex: 1 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: 20, paddingRight: 10, height: 64 },
  logo: { width: 64, height: 30 },
  dock: { flexDirection: 'row', backgroundColor: uci.navy, borderRadius: 30, height: 44, width: 160 },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingTop: 5 }, tabText: { color: uci.white, fontSize: 13 }, bold: { fontWeight: '700' },
  dot: { width: 4, height: 4, borderRadius: 2, backgroundColor: uci.teal, marginTop: 4 },
  actions: { flexDirection: 'row', alignItems: 'center' }, action: { width: 40, height: 44, alignItems: 'center', justifyContent: 'center' },
  avatar: { width: 38, height: 38, borderRadius: 19, borderWidth: 1.5, borderColor: uci.teal, backgroundColor: uci.mint, alignItems: 'center', justifyContent: 'center' },
  initials: { color: uci.tealDark, fontSize: 13, fontWeight: '800' },
  page: { paddingHorizontal: 25, paddingBottom: 12 },
  hero: { color: uci.navy, fontWeight: '800', letterSpacing: -2.4, marginTop: 28 },
  modules: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginHorizontal: -4, marginTop: 34 },
  module: { width: '25%', alignItems: 'center', gap: 12 }, pressed: { opacity: 0.65 },
  tile: { borderRadius: 14, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(8,36,65,.05)' },
  raised: { boxShadow: '0 6px 12px rgba(8,36,65,0.10)' },
  label: { color: uci.navy, fontSize: 11.5, fontWeight: '600', lineHeight: 16, textAlign: 'center', letterSpacing: -0.2 },
  hint: { width: 38, height: 38, borderRadius: 19, borderWidth: 1, borderColor: 'rgba(172,213,226,.6)', backgroundColor: 'rgba(240,249,251,.55)', alignItems: 'center', justifyContent: 'center', marginTop: 24, marginHorizontal: 12 },
  next: { paddingHorizontal: 25, paddingBottom: 10 }, eyebrow: { color: '#3D6587', fontSize: 11, letterSpacing: 1.6 },
  nextDate: { color: uci.navy, fontSize: 20, fontWeight: '700', marginTop: 6 }, nextDetail: { color: '#41698B', fontSize: 13, marginTop: 3 },
  toolbar: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 18, paddingVertical: 10 },
  menu: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#EDF5F6', alignItems: 'center', justifyContent: 'center' },
  search: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, height: 38, borderRadius: 19, backgroundColor: '#EDF5F6', paddingHorizontal: 14 },
  searchText: { color: '#617B90', fontSize: 12.5 },
  add: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
});
