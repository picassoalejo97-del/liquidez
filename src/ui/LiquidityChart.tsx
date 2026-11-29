import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Svg, { Circle, Line, Polyline, Rect, Text as SvgText } from 'react-native-svg';
import { formatCompact } from '../domain/money';
import { monthInitial } from '../domain/period';
import type { Currency, MonthProjection, Period } from '../domain/types';
import { colors } from './theme';

const HEIGHT = 200;
const PAD_TOP = 16;
const PAD_BOTTOM = 24;
const PAD_LEFT = 44;

/**
 * Barras: resultado mensual (verde positivo, rojo negativo). Las barras claras con
 * borde punteado incluyen importes estimados. Línea: saldo acumulado (si existe).
 */
export function LiquidityChart({ months, currency, onSelect }: { months: MonthProjection[]; currency: Currency; onSelect?: (p: Period) => void }) {
  const [width, setWidth] = useState(0);
  const results = months.map((m) => m.totals[currency].result);
  const balances = months.map((m) => m.totals[currency].balance);
  const hasBalance = balances.every((b) => b !== null);
  const values = [...results, ...(hasBalance ? (balances as number[]) : []), 0];
  const max = Math.max(...values);
  const min = Math.min(...values);
  const range = max - min || 1;
  const plotH = HEIGHT - PAD_TOP - PAD_BOTTOM;
  const y = (v: number) => PAD_TOP + ((max - v) / range) * plotH;
  const plotW = Math.max(0, width - PAD_LEFT - 4);
  const slot = plotW / Math.max(1, months.length);
  const barW = Math.max(4, slot * 0.6);
  const x = (i: number) => PAD_LEFT + slot * i + slot / 2;

  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} accessibilityLabel="Gráfico de evolución de liquidez a 12 meses">
      {width > 0 ? (
        <View>
          <Svg width={width} height={HEIGHT}>
            {[max, (max + min) / 2, min].map((v, i) => (
              <React.Fragment key={i}>
                <Line x1={PAD_LEFT} x2={width} y1={y(v)} y2={y(v)} stroke={colors.border} strokeWidth={1} />
                <SvgText x={PAD_LEFT - 6} y={y(v) + 4} fontSize={10} fill={colors.muted} textAnchor="end">
                  {formatCompact(v)}
                </SvgText>
              </React.Fragment>
            ))}
            <Line x1={PAD_LEFT} x2={width} y1={y(0)} y2={y(0)} stroke={colors.muted} strokeWidth={1} />
            {months.map((m, i) => {
              const r = results[i];
              const top = y(Math.max(r, 0));
              const h = Math.max(1, Math.abs(y(r) - y(0)));
              const t = m.totals[currency];
              const hasEstimate = t.incomeByStatus.estimated + t.expenseByStatus.estimated > 0;
              const color = r < 0 ? colors.negative : colors.positive;
              return (
                <Rect
                  key={m.period}
                  x={x(i) - barW / 2}
                  y={top}
                  width={barW}
                  height={h}
                  rx={2}
                  fill={color}
                  fillOpacity={hasEstimate ? 0.45 : 0.9}
                  stroke={color}
                  strokeDasharray={hasEstimate ? '3,2' : undefined}
                  strokeWidth={hasEstimate ? 1 : 0}
                />
              );
            })}
            {hasBalance ? (
              <>
                <Polyline
                  points={balances.map((b, i) => `${x(i)},${y(b as number)}`).join(' ')}
                  fill="none"
                  stroke={colors.primary}
                  strokeWidth={2}
                />
                {balances.map((b, i) => (
                  <Circle key={i} cx={x(i)} cy={y(b as number)} r={3} fill={(b as number) < 0 ? colors.negative : colors.primary} />
                ))}
              </>
            ) : null}
            {months.map((m, i) => (
              <SvgText key={m.period} x={x(i)} y={HEIGHT - 6} fontSize={10} fill={colors.muted} textAnchor="middle">
                {monthInitial(m.period)}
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
        <Legend color={colors.positive} label="Resultado mensual" />
        {hasBalance ? <Legend color={colors.primary} label="Saldo acumulado" line /> : null}
        <Legend color={colors.positive} label="Incluye estimaciones" faded />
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
