import { Ionicons } from '@expo/vector-icons';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, type TextInputProps, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/** Look of the hospital flow: a rounded sheet with menu rows, grouped fields and a six step bar. */
export const uci = {
  navy: '#082441', teal: '#00AAA5', tealDark: '#007D79', mint: '#E0F5F3', muted: '#6E8195', line: '#DFE8EE',
  card: '#F5F8F9', backdrop: '#A7B2BA', white: '#FFFFFF', danger: '#C84959',
} as const;

function Round({ icon, label, onPress }: { icon: 'chevron-back' | 'close'; label: string; onPress: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={6} style={s.round}>
    <Ionicons name={icon} size={20} color={uci.navy} />
  </Pressable>;
}

export function Sheet({ title, subtitle, onBack, onClose, action, header, footer, scrollKey, refreshing, onRefresh, children }: {
  title: string; subtitle?: string | null; onBack?: () => void; onClose: () => void; action?: React.ReactNode; header?: React.ReactNode;
  footer?: React.ReactNode; scrollKey?: string; refreshing?: boolean; onRefresh?: () => void; children: React.ReactNode;
}) {
  const insets = useSafeAreaInsets();
  return <View style={[s.backdrop, { paddingTop: insets.top }]}>
    <Text style={s.brand}>klini</Text>
    <View style={s.sheet}>
      <View style={s.handle} />
      <View style={s.top}>
        {onBack ? <Round icon="chevron-back" label="Regresar" onPress={onBack} /> : null}
        <View style={[s.titles, onBack ? s.centered : null]}>
          <Text accessibilityRole="header" style={s.title}>{title}</Text>
          {subtitle ? <Text style={s.subtitle}>{subtitle}</Text> : null}
        </View>
        {action}
        <Round icon="close" label="Cerrar" onPress={onClose} />
      </View>
      {header}
      <ScrollView key={scrollKey} style={s.flex} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets
        refreshControl={onRefresh ? <RefreshControl refreshing={Boolean(refreshing)} onRefresh={onRefresh} tintColor={uci.teal} /> : undefined}>
        {children}
      </ScrollView>
      {footer ? <View style={[s.footer, { paddingBottom: 12 + insets.bottom }]}>{footer}</View> : <View style={{ height: insets.bottom }} />}
    </View>
  </View>;
}

export function MenuRow({ title, detail, onPress, right }: { title: string; detail?: string | null; onPress?: () => void; right?: string }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled: !onPress }} disabled={!onPress} onPress={onPress} style={s.row}>
    <View style={s.flex}>
      <Text style={[s.rowTitle, !onPress && s.off]}>{title}</Text>
      {detail ? <Text style={s.rowDetail}>{detail}</Text> : null}
    </View>
    {right ? <Text style={s.pillText}>{right}</Text> : onPress ? <Ionicons name="chevron-forward" size={18} color={uci.tealDark} /> : null}
  </Pressable>;
}

export function Button({ label, onPress, kind = 'primary', disabled, grow }: {
  label: string; onPress: () => void; kind?: 'primary' | 'soft' | 'link'; disabled?: boolean; grow?: boolean;
}) {
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled: Boolean(disabled) }} disabled={disabled} onPress={onPress}
    style={[s.button, s[kind], grow && s.flex, disabled && s.dim]}>
    <Text style={[s.buttonText, kind === 'primary' ? s.white : s.teal]}>{label}</Text>
  </Pressable>;
}

export function StepBar({ labels, current, onStep }: { labels: readonly string[]; current: number; onStep: (step: number) => void }) {
  const review = current >= labels.length;
  return <View style={s.steps}>
    {labels.map((label, index) => <View key={label} style={s.stepSlot}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Paso ${index + 1}, ${label}`} disabled={index >= current} onPress={() => onStep(index)}
        style={[s.step, index < current && s.done, index === current && s.current]}>
        {index < current ? <Ionicons name="checkmark" size={16} color={uci.tealDark} /> :
          <Text style={[s.stepNumber, index === current && s.white]}>{index + 1}</Text>}
      </Pressable>
    </View>)}
    <Text style={s.counter}>{review ? 'Revisión' : `Paso ${current + 1} de ${labels.length}`}</Text>
  </View>;
}

export const Heading = ({ children }: { children: string }) => <Text style={s.heading}>{children}<Text style={{ color: uci.teal }}>.</Text></Text>;
export const Note = ({ children, error }: { children: React.ReactNode; error?: boolean }) =>
  <Text accessibilityRole={error ? 'alert' : undefined} style={[s.note, error && { color: uci.danger }]}>{children}</Text>;
export const Card = ({ children }: { children: React.ReactNode }) => <View style={s.card}>{children}</View>;

export function Field({ label, unit, ...input }: TextInputProps & { label: string; unit?: string }) {
  return <View style={s.field}>
    <Text style={s.fieldLabel}>{label}</Text>
    <TextInput accessibilityLabel={label} placeholder="—" placeholderTextColor={uci.muted} style={[s.input, input.editable === false && s.readOnly]} {...input} />
    {unit ? <Text style={s.unit}>{unit}</Text> : null}
  </View>;
}

export function Choice({ label, values, value, change, disabled }: {
  label: string; values: [string, string][]; value: string; change: (value: string) => void; disabled?: boolean;
}) {
  return <View style={s.field}>
    <Text style={s.fieldLabel}>{label}</Text>
    <View style={s.choices}>{values.map(([key, title]) => <Pressable key={key} accessibilityRole="radio" disabled={disabled}
      accessibilityState={{ checked: value === key, disabled: Boolean(disabled) }} onPress={() => change(key)} style={[s.choice, value === key && s.current]}>
      <Text style={[s.choiceText, value === key && s.white]}>{title}</Text>
    </Pressable>)}</View>
  </View>;
}

export function Tabs({ values, value, change }: { values: [string, string][]; value: string; change: (value: string) => void }) {
  return <View accessibilityRole="tablist" style={s.tabs}>{values.map(([key, title]) => <Pressable key={key} accessibilityRole="tab"
    accessibilityState={{ selected: value === key }} onPress={() => change(key)} style={[s.tab, value === key && s.tabActive]}>
    <Text style={[s.tabText, value === key && s.tabTextActive]}>{title}</Text>
  </Pressable>)}</View>;
}

export function DataRow({ label, value }: { label: string; value?: string | null }) {
  return <View style={s.data}><Text style={s.dataLabel}>{label}</Text><Text style={s.dataValue}>{value || '—'}</Text></View>;
}

const s = StyleSheet.create({
  flex: { flex: 1 }, backdrop: { flex: 1, backgroundColor: uci.backdrop },
  brand: { color: uci.navy, fontSize: 30, fontWeight: '800', letterSpacing: -1, paddingHorizontal: 24, paddingVertical: 10 },
  sheet: { flex: 1, backgroundColor: uci.white, borderTopLeftRadius: 28, borderTopRightRadius: 28 },
  handle: { alignSelf: 'center', width: 44, height: 4, borderRadius: 2, backgroundColor: '#A3B4C7', marginTop: 9 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 18, paddingVertical: 12 },
  titles: { flex: 1 }, centered: { alignItems: 'center' },
  title: { color: uci.navy, fontSize: 18, fontWeight: '800', textAlign: 'center' }, subtitle: { color: uci.muted, fontSize: 13, textAlign: 'center' },
  round: { width: 38, height: 38, borderRadius: 19, backgroundColor: '#EDF2F6', alignItems: 'center', justifyContent: 'center' },
  content: { paddingHorizontal: 20, paddingBottom: 24, gap: 10 },
  footer: { flexDirection: 'row', justifyContent: 'center', gap: 8, paddingHorizontal: 16, paddingTop: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 72, paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: uci.line },
  rowTitle: { color: uci.navy, fontSize: 15, fontWeight: '700' }, rowDetail: { color: uci.muted, fontSize: 12.5, lineHeight: 18 }, off: { color: uci.muted },
  pillText: { color: uci.tealDark, backgroundColor: uci.mint, borderRadius: 14, overflow: 'hidden', paddingHorizontal: 12, paddingVertical: 6, fontSize: 12.5, fontWeight: '700' },
  button: { minHeight: 48, minWidth: 96, paddingHorizontal: 20, borderRadius: 25, alignItems: 'center', justifyContent: 'center' },
  primary: { backgroundColor: uci.navy }, soft: { backgroundColor: uci.mint }, link: { minWidth: 0, paddingHorizontal: 10 }, dim: { opacity: 0.55 },
  buttonText: { fontSize: 14, fontWeight: '700', textAlign: 'center' }, white: { color: uci.white }, teal: { color: uci.tealDark },
  steps: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingBottom: 6 }, stepSlot: { flex: 1 },
  step: { width: 31, height: 31, borderRadius: 11, backgroundColor: '#F1F5F7', alignItems: 'center', justifyContent: 'center' },
  done: { backgroundColor: uci.mint }, current: { backgroundColor: uci.navy }, stepNumber: { color: uci.muted, fontWeight: '700' },
  counter: { color: uci.muted, fontSize: 12, marginLeft: 6 },
  heading: { color: uci.navy, fontSize: 27, fontWeight: '800', letterSpacing: -0.8 },
  note: { color: uci.muted, fontSize: 12.5, lineHeight: 18 },
  card: { backgroundColor: uci.card, borderRadius: 17, paddingHorizontal: 13, paddingVertical: 4 },
  field: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48 },
  fieldLabel: { flex: 1, color: uci.navy, fontSize: 13.5 },
  input: { minWidth: 96, maxWidth: '60%', color: uci.navy, fontSize: 14, textAlign: 'right', paddingVertical: 8 }, readOnly: { color: uci.muted },
  unit: { color: uci.muted, fontSize: 12.5, minWidth: 34 },
  choices: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 6, maxWidth: '64%' },
  choice: { minHeight: 36, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 12, backgroundColor: uci.white }, choiceText: { color: uci.navy, fontSize: 13, fontWeight: '600' },
  tabs: { flexDirection: 'row', alignSelf: 'center', backgroundColor: '#EAF0F5', borderRadius: 22, padding: 3, marginBottom: 8 },
  tab: { minHeight: 32, minWidth: 108, alignItems: 'center', justifyContent: 'center', borderRadius: 19 }, tabActive: { backgroundColor: uci.white },
  tabText: { color: '#52749A', fontSize: 12.5 }, tabTextActive: { color: uci.navy, fontWeight: '700' },
  data: { flexDirection: 'row', justifyContent: 'space-between', gap: 10, paddingVertical: 3 },
  dataLabel: { color: uci.muted, fontSize: 13 }, dataValue: { flexShrink: 1, color: uci.navy, fontSize: 13, textAlign: 'right' },
});
