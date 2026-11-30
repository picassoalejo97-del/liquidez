import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Text } from './Text';
import Svg, { Circle, Line, Polyline, Rect, Text as SvgText } from 'react-native-svg';
import { formatCompact } from '../domain/money';
import { formatPeriodShort, monthInitial, parsePeriod } from '../domain/period';
import type { Currency, MonthProjection, Period } from '../domain/types';
import { colors } from './theme';

const HEIGHT = 200;
const PAD_TOP = 16;
const PAD_BOTTOM = 24;
const PAD_LEFT = 44;

/**
 * Barras: resultado mensual (verde positivo, rojo negativo). Las barras claras con
 * borde punteado incluyen importes estimados. Línea: saldo acumulado, desde el mes
 * en curso (los meses pasados no tienen saldo). Una línea vertical marca "hoy".
 */
export function LiquidityChart({ months, currency, onSelect, todayPeriod, showBalance = false, isShort }: {
  months: MonthProjection[]; currency: Currency; onSelect?: (p: Period) => void; todayPeriod?: Period; showBalance?: boolean;
  /** Meses positivos pero por debajo del margen de seguridad (se pintan en ámbar). */
  isShort?: (m: MonthProjection) => boolean;
}) {
  const [width, setWidth] = useState(0);
  const results = months.map((m) => m.totals[currency].result);
  const balances = months.map((m) => m.totals[currency].balance);
  const balancePoints = showBalance ? balances.map((b, i) => ({ b, i })).filter((p): p is { b: number; i: number } => p.b !== null) : [];
  const hasBalance = balancePoints.length > 0;
  const values = [...results, ...balancePoints.map((p) => p.b), 0];
  const max = Math.max(...values);
  const min = Math.min(...values);
  const range = max - min || 1;
  const plotH = HEIGHT - PAD_TOP - PAD_BOTTOM;
  const y = (v: number) => PAD_TOP + ((max - v) / range) * plotH;
  const plotW = Math.max(0, width - PAD_LEFT - 4);
  const slot = plotW / Math.max(1, months.length);
  const barW = Math.max(4, slot * 0.62);
  const anyShort = !!isShort && months.some((m) => m.totals[currency].result >= 0 && isShort(m));
  const x = (i: number) => PAD_LEFT + slot * i + slot / 2;
  // Con muchos meses, etiquetar cada tantos (y siempre enero con el año).
  const labelStep = Math.max(1, Math.ceil(months.length / 12));
  const label = (p: Period, i: number) => {
    if (parsePeriod(p).month === 1 && months.length > 12) return formatPeriodShort(p);
    return i % labelStep === 0 ? monthInitial(p) : '';
  };
  const todayIndex = todayPeriod ? months.findIndex((m) => m.period === todayPeriod) : -1;

  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} accessibilityLabel="Gráfico de evolución de la liquidez">
      {width > 0 ? (
        <View>
          <Svg width={width} height={HEIGHT}>
            {[max, (max + min) / 2, min].map((v, i) => (
              <React.Fragment key={i}>
                <Line x1={PAD_LEFT} x2={width} y1={y(v)} y2={y(v)} stroke={colors.line} strokeWidth={1} />
                <SvgText x={PAD_LEFT - 6} y={y(v) + 4} fontSize={10} fill={colors.muted} textAnchor="end">
                  {formatCompact(v)}
                </SvgText>
              </React.Fragment>
            ))}
            <Line x1={PAD_LEFT} x2={width} y1={y(0)} y2={y(0)} stroke={colors.border} strokeWidth={1.5} />
            {todayIndex > 0 ? (
              <>
                <Line x1={x(todayIndex) - slot / 2} x2={x(todayIndex) - slot / 2} y1={PAD_TOP - 6} y2={HEIGHT - PAD_BOTTOM} stroke={colors.primary} strokeWidth={1} strokeDasharray="4,3" />
                <SvgText x={x(todayIndex) - slot / 2 + 3} y={PAD_TOP - 6} fontSize={10} fill={colors.primary}>hoy</SvgText>
              </>
            ) : null}
            {months.map((m, i) => {
              const r = results[i];
              const top = y(Math.max(r, 0));
              const h = Math.max(1, Math.abs(y(r) - y(0)));
              const t = m.totals[currency];
              const hasEstimate = t.incomeByStatus.estimated + t.expenseByStatus.estimated > 0;
              const short = r >= 0 && !!isShort && isShort(m);
              const color = r < 0 ? colors.negative : short ? colors.estimated : colors.accent;
              return (
                <Rect
                  key={m.period}
                  x={x(i) - barW / 2}
                  y={top}
                  width={barW}
                  height={h}
                  rx={Math.min(6, barW / 3)}
                  fill={color}
                  fillOpacity={hasEstimate ? 0.5 : 0.95}
                  stroke={color}
                  strokeDasharray={hasEstimate ? '3,2' : undefined}
                  strokeWidth={hasEstimate ? 1 : 0}
                />
              );
            })}
            {hasBalance ? (
              <>
                <Polyline
                  points={balancePoints.map((p) => `${x(p.i)},${y(p.b)}`).join(' ')}
                  fill="none"
                  stroke={colors.primary}
                  strokeWidth={2}
                />
                {balancePoints.map((p) => (
                  <Circle key={p.i} cx={x(p.i)} cy={y(p.b)} r={3} fill={p.b < 0 ? colors.negative : colors.primary} />
                ))}
              </>
            ) : null}
            {months.map((m, i) => (
              <SvgText key={m.period} x={x(i)} y={HEIGHT - 6} fontSize={10} fill={colors.muted} textAnchor="middle">
                {label(m.period, i)}
              </SvgText>
            ))}
          </Svg>
          {onSelect ? (
            <View style={{ position: 'absolute', left: PAD_LEFT, top: 0, height: HEIGHT, width: plotW, flexDirection: 'row' }}>
              {months.map((m) => (
                <Pressable key={m.period} style={{ flex: 1 }} onPress={() => onSelect(m.period)} accessibilityLabel={`Ver detalle de ${m.period}`} />
              ))}
            </View>
          ) : null}
        </View>
      ) : (
        <View style={{ height: HEIGHT }} />
      )}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 4 }}>
        <Legend color={colors.accent} label="Resultado mensual" />
        {anyShort ? <Legend color={colors.estimated} label="Queda corto" /> : null}
        {hasBalance ? <Legend color={colors.primary} label="Saldo acumulado" line /> : null}
        <Legend color={colors.accent} label="Incluye estimaciones" faded />
      </View>
    </View>
  );
}

function Legend({ color, label, line, faded }: { color: string; label: string; line?: boolean; faded?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <View
        style={{
          width: line ? 16 : 10, height: line ? 2 : 10, backgroundColor: color, opacity: faded ? 0.45 : 1,
          borderStyle: faded ? 'dashed' : 'solid', borderWidth: faded ? 1 : 0, borderColor: color, borderRadius: 2,
        }}
      />
      <Text style={{ fontSize: 12, color: colors.muted }}>{label}</Text>
    </View>
  );
}
