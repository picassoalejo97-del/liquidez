/** Próximo cobro de los ingresos en dólares, pasado a pesos con la cotización de hoy. */
import { convert } from './money';
import { addMonths, periodFromDate } from './period';
import { fxFor } from './projection';
import type { AppData, Cents, FxChoice, FxInfo, Income, Period, Projection } from './types';

export interface NextUsdPayment {
  income: Income;
  /** Mes del próximo cobro. */
  period: Period;
  /** Día del cobro, si se cargó. */
  payDay?: number;
  usdCents: Cents;
  choice: FxChoice;
  /** Cotización de hoy (null si no hay datos de ese dólar). */
  fx: FxInfo | null;
  arsCents: Cents | null;
}

/**
 * Para cada ingreso en USD: el próximo cobro (este mes si el día de cobro todavía
 * no pasó o no se cargó; si ya pasó, el mes que viene), convertido con la
 * cotización de HOY del dólar elegido. Así el próximo sueldo se actualiza cada
 * vez que cambia la cotización.
 */
export function nextUsdPayments(data: AppData, projection: Projection, today: Date): NextUsdPayment[] {
  const thisPeriod = periodFromDate(today);
  const out: NextUsdPayment[] = [];
  for (const income of data.incomes) {
    if (income.currency !== 'USD') continue;
    const firstPeriod = income.payDay && today.getDate() > income.payDay ? addMonths(thisPeriod, 1) : thisPeriod;
    // primer mes (desde firstPeriod) en que la proyección tiene un cobro de este ingreso
    const month = projection.months.find((m) => m.period >= firstPeriod && m.lines.some((l) => l.itemId === income.id));
    if (!month) continue;
    const line = month.lines.find((l) => l.itemId === income.id)!;
    const choice = income.fx ?? data.settings.displayFx;
    // La proyección aplica la cotización de hoy al próximo cobro: se usa esa misma.
    const fx = line.fx ?? fxFor(data, choice, month.period, month.period);
    out.push({
      income, period: month.period, payDay: income.payDay, usdCents: line.originalCents, choice, fx,
      arsCents: fx ? convert(line.originalCents, 'USD', 'ARS', fx.rate) : null,
    });
  }
  return out;
}
