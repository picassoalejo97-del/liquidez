/**
 * Inicio: "Te quedan $ X hasta tu cobro", con el anillo de lo pagado este mes.
 */
import { router } from 'expo-router';
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { formatMoney } from '../domain/money';
import { formatPeriodShort } from '../domain/period';
import type { UntilNextPay } from '../domain/today';
import type { Currency } from '../domain/types';
import { Text } from './Text';
import { colors, fonts, spacing } from './theme';

function Ring({ done, total }: { done: number; total: number }) {
  const r = 32;
  const c = 2 * Math.PI * r;
  const frac = total ? done / total : 0;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Pagaste ${done} de ${total} gastos de este mes. Marcar pagos`} onPress={() => router.push('/este-mes')} style={{ width: 84, height: 84 }}>
      <Svg width={84} height={84} viewBox="0 0 84 84">
        <Circle cx={42} cy={42} r={r} fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth={8} />
        {frac > 0 ? (
          <Circle cx={42} cy={42} r={r} fill="none" stroke="#7FD8DF" strokeWidth={8} strokeLinecap="round"
            strokeDasharray={`${c * frac} ${c}`} transform="rotate(-90 42 42)" />
        ) : null}
      </Svg>
      <View style={StyleSheet.absoluteFill}>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ fontFamily: fonts.display, fontWeight: '700', fontSize: 19, color: colors.heroText }}>{done}/{total}</Text>
          <Text style={{ fontSize: 10, color: colors.heroMuted }}>pagados</Text>
        </View>
      </View>
    </Pressable>
  );
}

export function HeroCard({ until, currency, paid, total, ageText }: {
  until: UntilNextPay; currency: Currency; paid: number; total: number; ageText: string;
}) {
  const fmt = (c: number) => formatMoney(c, currency, { decimals: false });
  const next = until.next;
  return (
    <View style={s.hero}>
      <Svg width="100%" height={70} viewBox="0 0 390 70" preserveAspectRatio="none" style={s.wave} pointerEvents="none">
        <Path d="M0 30 C 60 10, 120 50, 195 30 S 330 10, 390 30 V70 H0 Z" fill="#35B8C4" opacity={0.25} />
      </Svg>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <View style={{ flex: 1, gap: 4 }}>
          {next ? (
            until.available !== null ? (
              <>
                <Text style={s.small}>Te quedan hasta tu cobro</Text>
                <Text style={[s.big, until.available < 0 && { color: '#FFB4A3' }]} numberOfLines={1} adjustsFontSizeToFit>{fmt(until.available)}</Text>
              </>
            ) : (
              <>
                <Text style={s.small}>Falta pagar hasta tu cobro</Text>
                <Text style={s.big} numberOfLines={1} adjustsFontSizeToFit>{fmt(until.pendingTotal)}</Text>
              </>
            )
          ) : (
            <>
              <Text style={s.small}>Todavía no cargaste cobros</Text>
              <Text style={[s.big, { fontSize: 24 }]}>Agregá tu sueldo</Text>
            </>
          )}
          {next ? (
            <Text style={s.sub}>{next.names.join(', ')} · {next.day ? `${next.day} de ` : ''}{formatPeriodShort(next.period).split(' ')[0]} · {fmt(next.amountCents)}</Text>
          ) : null}
        </View>
        {total ? <Ring done={paid} total={total} /> : null}
      </View>

      <View style={s.footer}>
        {next && until.available !== null ? (
          <Text style={s.sub}>Saldo de hoy {fmt(until.balance!)} − falta pagar {fmt(until.pendingTotal)}</Text>
        ) : null}
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm }}>
          <Text style={[s.sub, { flex: 1 }]}>{until.available !== null ? `Saldos ${ageText}` : next ? 'Cargá tu saldo de hoy para saber cuánto te queda.' : 'Así vas a ver cuánto te queda hasta cobrar.'}</Text>
          <Pressable accessibilityRole="button" onPress={() => router.push(next ? (until.available !== null ? '/saldos' : '/saldo/nuevo') : '/ingreso/nuevo')} style={({ pressed }) => [s.action, pressed && { opacity: 0.8 }]}>
            <Text style={s.actionText}>{next ? (until.available !== null ? 'Actualizar saldos' : 'Cargar saldo') : 'Agregar ingreso'}</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  hero: { backgroundColor: colors.hero, borderRadius: 24, padding: spacing.lg + 4, overflow: 'hidden', gap: spacing.md },
  wave: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  small: { fontSize: 13, color: colors.heroMuted },
  big: { fontFamily: fonts.display, fontWeight: '700', fontSize: 38, letterSpacing: -1, color: colors.heroText, fontVariant: ['tabular-nums'] },
  sub: { fontSize: 13, color: '#DDF2F4' },
  footer: { gap: 6, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: 'rgba(255,255,255,0.25)', paddingTop: spacing.md },
  action: { backgroundColor: 'rgba(255,255,255,0.16)', borderRadius: 12, paddingVertical: 8, paddingHorizontal: 12 },
  actionText: { color: colors.heroText, fontWeight: '600', fontSize: 13 },
});
