/**
 * Convenios: combina el catálogo (src/data/convenios.ts) con lo que el usuario
 * agregó, y calcula los bonos de cada mes.
 */
import { findCatalogAgreement } from '../data/convenios';
import { addMonths, comparePeriods } from './period';
import type { AgreementBonus, AgreementIncrease, Period, SalaryAgreement } from './types';

/**
 * Convenio efectivo: si viene del catálogo, sus aumentos y bonos publicados se
 * toman del catálogo (siempre la última versión) y se suman los propios del
 * usuario en los meses que el catálogo no cubre.
 */
export function resolveAgreement(ag: SalaryAgreement): SalaryAgreement {
  const cat = findCatalogAgreement(ag.catalogId);
  if (!cat) return ag;
  const catIncreases: AgreementIncrease[] = cat.increases.map((i) => ({
    id: `cat-${i.period}`, period: i.period, percent: i.pct, status: i.status,
  }));
  const covered = new Set(catIncreases.map((i) => i.period));
  const catBonuses: AgreementBonus[] = cat.bonuses.map((b, k) => ({
    id: `cat-b-${b.period}-${k}`, period: b.period, amountCents: b.amountCents, status: b.status, label: b.label,
  }));
  return {
    ...ag,
    increases: [...catIncreases, ...ag.increases.filter((i) => !covered.has(i.period))]
      .sort((a, b) => comparePeriods(a.period, b.period)),
    bonuses: [...catBonuses, ...(ag.bonuses ?? [])],
    inflationIndexedFrom: ag.inflationIndexedFrom ?? cat.inflationIndexedFrom,
  };
}

/** Bonos del convenio que se cobran en un mes (si el usuario los incluye). */
export function bonusesFor(ag: SalaryAgreement, period: Period): AgreementBonus[] {
  if (ag.includeBonuses === false) return [];
  return (ag.bonuses ?? []).filter((b) => b.period === period);
}

/**
 * Pasa el convenio de "mes trabajado" (como se informan las paritarias) a "mes de
 * cobro": con lag 1, el aumento de noviembre se cobra en diciembre.
 */
export function toPaymentSchedule(ag: SalaryAgreement, lag: 0 | 1): SalaryAgreement {
  if (lag === 0) return ag;
  return {
    ...ag,
    increases: ag.increases.map((i) => ({ ...i, period: addMonths(i.period, lag) })),
    bonuses: (ag.bonuses ?? []).map((b) => ({ ...b, period: addMonths(b.period, lag) })),
    inflationIndexedFrom: ag.inflationIndexedFrom ? addMonths(ag.inflationIndexedFrom, lag) : undefined,
  };
}
