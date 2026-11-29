/**
 * Convenios: combina el catálogo (src/data/convenios.ts) con lo que el usuario
 * agregó, y calcula los bonos de cada mes.
 */
import { findCatalogAgreement } from '../data/convenios';
import { comparePeriods } from './period';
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
