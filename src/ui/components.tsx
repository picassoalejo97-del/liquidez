import React from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type TextInputProps, type ViewStyle } from 'react-native';
import { formatAmountInput, formatMoney } from '../domain/money';
import { addMonths, formatPeriodLong } from '../domain/period';
import type { Cents, Currency, Period, ValueStatus } from '../domain/types';
import { colors, radius, spacing, statusStyle } from './theme';

export function Screen({ children }: { children: React.ReactNode }) {
  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={styles.screen} keyboardShouldPersistTaps="handled">
      {children}
    </ScrollView>
  );
}

export function Card({ children, style, onPress }: { children: React.ReactNode; style?: ViewStyle; onPress?: () => void }) {
  if (onPress) {
    return (
      <Pressable onPress={onPress} style={({ pressed }) => [styles.card, style, pressed && { opacity: 0.7 }]} accessibilityRole="button">
        {children}
      </Pressable>
    );
  }
  return <View style={[styles.card, style]}>{children}</View>;
}

export function Title({ children, right }: { children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <View style={styles.titleRow}>
      <Text style={styles.title}>{children}</Text>
      {right}
    </View>
  );
}

export function Muted({ children, style }: { children: React.ReactNode; style?: object }) {
  return <Text style={[styles.muted, style]}>{children}</Text>;
}

export function Row({ children, style }: { children: React.ReactNode; style?: ViewStyle }) {
  return <View style={[styles.row, style]}>{children}</View>;
}

export function Button({
  title, onPress, variant = 'primary', small, disabled,
}: { title: string; onPress: () => void; variant?: 'primary' | 'secondary' | 'danger' | 'ghost'; small?: boolean; disabled?: boolean }) {
  const v = {
    primary: { bg: colors.primary, fg: '#fff', border: colors.primary },
    secondary: { bg: colors.card, fg: colors.primary, border: colors.primary },
    danger: { bg: colors.card, fg: colors.negative, border: colors.negative },
    ghost: { bg: 'transparent', fg: colors.primary, border: 'transparent' },
  }[variant];
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        small && styles.buttonSmall,
        { backgroundColor: v.bg, borderColor: v.border, opacity: disabled ? 0.4 : pressed ? 0.7 : 1 },
      ]}
    >
      <Text style={[styles.buttonText, small && { fontSize: 14 }, { color: v.fg }]}>{title}</Text>
    </Pressable>
  );
}

export function Field({ label, hint, error, ...props }: TextInputProps & { label: string; hint?: string; error?: string }) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput placeholderTextColor="#98A2AE" style={[styles.input, error ? { borderColor: colors.negative } : null]} {...props} />
      {error ? <Text style={styles.error}>{error}</Text> : hint ? <Text style={styles.hint}>{hint}</Text> : null}
    </View>
  );
}

/** Campo de importe: separa miles mientras se escribe ("1.500.000,50"). */
export function MoneyField({ value, onChangeText, allowNegative, ...props }: Omit<TextInputProps, 'value' | 'onChangeText'> & {
  label: string; hint?: string; error?: string; value: string; onChangeText: (v: string) => void; allowNegative?: boolean;
}) {
  return (
    <Field
      {...props}
      value={formatAmountInput(value, allowNegative)}
      onChangeText={(v) => onChangeText(formatAmountInput(v, allowNegative))}
      keyboardType={allowNegative ? 'numbers-and-punctuation' : 'decimal-pad'}
    />
  );
}

export function Chips<T extends string>({
  label, options, value, onChange, hint,
}: { label?: string; options: { value: T; label: string }[]; value: T; onChange: (v: T) => void; hint?: string }) {
  return (
    <View style={styles.field}>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <View style={styles.chips}>
        {options.map((o) => {
          const active = o.value === value;
          return (
            <Pressable
              key={o.value}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              onPress={() => onChange(o.value)}
              style={[styles.chip, active && styles.chipActive]}
            >
              <Text style={[styles.chipText, active && styles.chipTextActive]}>{o.label}</Text>
            </Pressable>
          );
        })}
      </View>
      {hint ? <Text style={styles.hint}>{hint}</Text> : null}
    </View>
  );
}

const MONTH_LABELS = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

/** Mes con flechas; tocando el mes se abre una grilla para saltar directo a cualquier mes y año. */
export function PeriodPicker({
  label, value, onChange, hint, onClear,
}: { label: string; value: Period | undefined; onChange: (p: Period) => void; hint?: string; onClear?: () => void }) {
  const [open, setOpen] = React.useState(false);
  const [year, setYear] = React.useState(() => (value ? Number(value.slice(0, 4)) : new Date().getFullYear()));
  const toggle = () => {
    if (!open && value) setYear(Number(value.slice(0, 4)));
    setOpen(!open);
  };
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      {value ? (
        <View style={styles.periodRow}>
          <Pressable accessibilityLabel="Mes anterior" onPress={() => onChange(addMonths(value, -1))} style={styles.periodBtn}>
            <Text style={styles.periodArrow}>‹</Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={`Elegir mes: ${formatPeriodLong(value)}`} onPress={toggle} style={styles.periodPress}>
            <Text style={styles.periodText}>{formatPeriodLong(value)} {open ? '▴' : '▾'}</Text>
          </Pressable>
          <Pressable accessibilityLabel="Mes siguiente" onPress={() => onChange(addMonths(value, 1))} style={styles.periodBtn}>
            <Text style={styles.periodArrow}>›</Text>
          </Pressable>
          {onClear ? <Button small variant="ghost" title="Quitar" onPress={onClear} /> : null}
        </View>
      ) : null}
      {value && open ? (
        <View style={styles.monthGrid}>
          <View style={[styles.periodRow, { justifyContent: 'center', marginBottom: spacing.sm }]}>
            <Pressable accessibilityLabel="Año anterior" onPress={() => setYear(year - 1)} style={styles.periodBtn}>
              <Text style={styles.periodArrow}>‹</Text>
            </Pressable>
            <Text style={[styles.periodText, { minWidth: 80, fontWeight: '600' }]}>{year}</Text>
            <Pressable accessibilityLabel="Año siguiente" onPress={() => setYear(year + 1)} style={styles.periodBtn}>
              <Text style={styles.periodArrow}>›</Text>
            </Pressable>
          </View>
          <View style={styles.monthCells}>
            {MONTH_LABELS.map((m, i) => {
              const p = `${year}-${String(i + 1).padStart(2, '0')}` as Period;
              const active = p === value;
              return (
                <Pressable key={m} accessibilityRole="button" accessibilityState={{ selected: active }}
                  onPress={() => { onChange(p); setOpen(false); }}
                  style={[styles.monthCell, active && styles.chipActive]}>
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>{m}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : null}
      {hint ? <Text style={styles.hint}>{hint}</Text> : null}
    </View>
  );
}

export function StatusBadge({ status }: { status: ValueStatus }) {
  const s = statusStyle[status];
  return (
    <View style={[styles.badge, { backgroundColor: s.bg }]}>
      <Text style={[styles.badgeText, { color: s.color }]}>{s.label}</Text>
    </View>
  );
}

export function DemoBadge() {
  return (
    <View style={[styles.badge, { backgroundColor: '#EEE6FA' }]}>
      <Text style={[styles.badgeText, { color: '#5B3A99' }]}>Demo</Text>
    </View>
  );
}

export function Money({
  cents, currency, style, colored, sign, decimals,
}: { cents: Cents; currency: Currency; style?: object; colored?: boolean; sign?: boolean; decimals?: boolean }) {
  const color = colored ? (cents < 0 ? colors.negative : colors.positive) : undefined;
  return <Text style={[styles.money, color ? { color } : null, style]}>{formatMoney(cents, currency, { sign, decimals })}</Text>;
}

export function Banner({ tone = 'info', children, action }: { tone?: 'info' | 'warning' | 'danger'; children: React.ReactNode; action?: React.ReactNode }) {
  const t = {
    info: { bg: colors.primarySoft, fg: colors.primary },
    warning: { bg: colors.warningSoft, fg: colors.warning },
    danger: { bg: colors.negativeSoft, fg: colors.negative },
  }[tone];
  return (
    <View style={[styles.banner, { backgroundColor: t.bg }]}>
      <Text style={{ color: t.fg, flex: 1, fontSize: 14 }}>{children}</Text>
      {action}
    </View>
  );
}

export function EmptyState({ title, text, action }: { title: string; text: string; action?: React.ReactNode }) {
  return (
    <Card style={{ alignItems: 'center', paddingVertical: spacing.xl }}>
      <Text style={[styles.title, { textAlign: 'center' }]}>{title}</Text>
      <Muted style={{ textAlign: 'center', marginTop: spacing.xs, marginBottom: spacing.md }}>{text}</Muted>
      {action}
    </Card>
  );
}

export function Loading({ text = 'Cargando…' }: { text?: string }) {
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg }}>
      <ActivityIndicator color={colors.primary} />
      <Muted style={{ marginTop: spacing.sm }}>{text}</Muted>
    </View>
  );
}

export function ListItem({
  title, subtitle, right, onPress, badges,
}: { title: string; subtitle?: string; right?: React.ReactNode; onPress?: () => void; badges?: React.ReactNode }) {
  return (
    <Pressable onPress={onPress} disabled={!onPress} style={({ pressed }) => [styles.listItem, pressed && { backgroundColor: '#F0F3F7' }]}>
      <View style={{ flex: 1, paddingRight: spacing.sm }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
          <Text style={styles.listTitle}>{title}</Text>
          {badges}
        </View>
        {subtitle ? <Text style={styles.listSubtitle}>{subtitle}</Text> : null}
      </View>
      {right}
    </Pressable>
  );
}

export function Divider() {
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginVertical: spacing.sm }} />;
}

export const styles = StyleSheet.create({
  screen: { padding: spacing.lg, paddingBottom: 48, gap: spacing.md, maxWidth: 720, width: '100%', alignSelf: 'center' },
  card: { backgroundColor: colors.card, borderRadius: radius, padding: spacing.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.sm },
  title: { fontSize: 17, fontWeight: '700', color: colors.text },
  muted: { color: colors.muted, fontSize: 14 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  button: { borderRadius: 10, paddingVertical: 12, paddingHorizontal: 16, alignItems: 'center', borderWidth: 1 },
  buttonSmall: { paddingVertical: 6, paddingHorizontal: 10 },
  buttonText: { fontSize: 16, fontWeight: '600' },
  field: { marginBottom: spacing.md },
  label: { fontSize: 14, fontWeight: '600', color: colors.text, marginBottom: 6 },
  input: { borderWidth: 1, borderColor: colors.border, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 16, backgroundColor: '#fff', color: colors.text },
  hint: { fontSize: 13, color: colors.muted, marginTop: 4 },
  error: { fontSize: 13, color: colors.negative, marginTop: 4 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingVertical: 8, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1, borderColor: colors.border, backgroundColor: '#fff' },
  chipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { color: colors.text, fontSize: 14 },
  chipTextActive: { color: '#fff', fontWeight: '600' },
  periodRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  periodBtn: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff' },
  periodArrow: { fontSize: 22, color: colors.primary, marginTop: -2 },
  periodPress: { paddingVertical: 8, borderRadius: 8 },
  monthGrid: { marginTop: spacing.sm, padding: spacing.sm, borderWidth: 1, borderColor: colors.border, borderRadius: radius, backgroundColor: '#fff' },
  monthCells: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  monthCell: { width: '23%', flexGrow: 1, paddingVertical: 10, alignItems: 'center', borderRadius: 8, borderWidth: 1, borderColor: colors.border, backgroundColor: '#fff' },
  periodText: { fontSize: 16, minWidth: 140, textAlign: 'center', color: colors.text, textTransform: 'capitalize' },
  badge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999 },
  badgeText: { fontSize: 12, fontWeight: '600' },
  money: { fontSize: 15, fontWeight: '600', color: colors.text, fontVariant: ['tabular-nums'] },
  banner: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.md, borderRadius: radius },
  listItem: { flexDirection: 'row', alignItems: 'center', paddingVertical: spacing.md, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  listTitle: { fontSize: 15, fontWeight: '600', color: colors.text },
  listSubtitle: { fontSize: 13, color: colors.muted, marginTop: 2 },
});
