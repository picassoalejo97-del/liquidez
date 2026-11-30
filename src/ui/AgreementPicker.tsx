import { router } from 'expo-router';
import React from 'react';
import { View } from 'react-native';
import { Text } from './Text';
import { CONVENIOS, findCatalogAgreement, UPDATED_AT } from '../data/convenios';
import { formatMoney, formatNumber } from '../domain/money';
import { addMonths, formatPeriodShort } from '../domain/period';
import type { SalaryAgreement } from '../domain/types';
import { Button, Chips, Muted } from './components';
import { colors, spacing } from './theme';

/** Clave de la elección: "cat:<id del catálogo>" o "own:<id de un convenio propio>". */
export type AgreementKey = string;

export function keyForAgreement(ag: SalaryAgreement | undefined): AgreementKey {
  if (!ag) return '';
  return ag.catalogId ? `cat:${ag.catalogId}` : `own:${ag.id}`;
}

/** Lista de convenios: los del catálogo y los que cargó el usuario a mano. */
export function AgreementPicker({ value, onChange, own, error, startPeriod, lag = 1 }: {
  lag?: 0 | 1;
  value: AgreementKey;
  onChange: (k: AgreementKey) => void;
  own: SalaryAgreement[];
  error?: string;
  startPeriod: string;
}) {
  const options = [
    ...CONVENIOS.map((c) => ({ value: `cat:${c.id}`, label: `${c.name} (${c.union.length > 14 ? (c.cct.startsWith('Ley') ? c.cct : `CCT ${c.cct}`) : c.union})` })),
    ...own.filter((a) => !a.catalogId).map((a) => ({ value: `own:${a.id}`, label: `${a.name} (propio)` })),
  ];
  const cat = value.startsWith('cat:') ? findCatalogAgreement(value.slice(4)) : undefined;
  // Meses trabajados cuyo cobro cae desde el mes de inicio en adelante.
  const fromWorked = addMonths(startPeriod, -lag);
  const upcoming = cat?.increases.filter((i) => i.period >= fromWorked) ?? [];
  const upcomingBonuses = cat?.bonuses.filter((b) => b.period >= fromWorked) ?? [];
  const cobro = (p: string) => (lag ? `, se cobra en ${formatPeriodShort(addMonths(p, lag))}` : '');
  return (
    <View>
      <Chips label="Tu convenio" value={value} onChange={onChange} options={options} />
      {error ? <Text style={{ color: colors.negative, marginTop: -spacing.sm, marginBottom: spacing.sm }}>{error}</Text> : null}
      {cat ? (
        <View style={{ marginBottom: spacing.md, gap: 4 }}>
          <Text style={{ color: colors.text, fontWeight: '600' }}>CCT {cat.cct} · {cat.union}</Text>
          <Muted style={{ fontSize: 13 }}>{cat.coverage}</Muted>
          <Muted style={{ fontSize: 13 }}>
            {upcoming.length
              ? `Aumentos por mes trabajado: ${upcoming.map((i) => `${formatNumber(i.pct, 2)}% sueldo de ${formatPeriodShort(i.period)}${cobro(i.period)}${i.status === 'estimated' ? ' (estimado)' : ''}`).join('; ')}.`
              : cat.inflationIndexedFrom ? 'Sube cada mes según la inflación (se proyecta con la inflación estimada).' : 'Sin aumentos publicados para los próximos meses.'}
          </Muted>
          {upcomingBonuses.length ? (
            <Muted style={{ fontSize: 13 }}>
              Bonos: {upcomingBonuses.map((b) => `${formatMoney(b.amountCents, 'ARS', { decimals: false })} con el sueldo de ${formatPeriodShort(b.period)}${cobro(b.period)}`).join('; ')}.
            </Muted>
          ) : null}
          <Text style={{ fontSize: 13, color: colors.warning }}>
            Cargá tu sueldo sin las sumas no remunerativas del convenio: la app las suma en el mes que corresponde.
          </Text>
          <Muted style={{ fontSize: 12 }}>Datos del catálogo al {UPDATED_AT.split('-').reverse().join('/')}. Se revisan a fin de cada mes.</Muted>
        </View>
      ) : null}
      <Button small variant="ghost" title="Mi convenio no está: cargarlo a mano" onPress={() => router.push('/convenio/nuevo')} />
    </View>
  );
}
