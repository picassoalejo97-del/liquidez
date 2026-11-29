import type { Cents, Currency } from './types';

/**
 * Los importes son enteros en centavos. Los factores (cotizaciones, porcentajes)
 * se aplican como números y el resultado se redondea a centavos UNA sola vez por
 * concepto y mes; los totales son sumas de enteros, por lo que son exactos.
 */
export function roundCents(x: number): Cents {
  // Redondeo "half away from zero" estable frente a errores binarios mínimos.
  const sign = x < 0 ? -1 : 1;
  return sign * Math.round(Math.abs(x) + 1e-9);
}

export function applyFactor(cents: Cents, factor: number): Cents {
  return roundCents(cents * factor);
}

/** Convierte un importe entre monedas usando una cotización ARS por USD. */
export function convert(cents: Cents, from: Currency, to: Currency, arsPerUsd: number): Cents {
  if (from === to) return cents;
  if (!(arsPerUsd > 0)) return 0;
  return from === 'USD' ? roundCents(cents * arsPerUsd) : roundCents(cents / arsPerUsd);
}

export function sum(values: Cents[]): Cents {
  return values.reduce((a, b) => a + b, 0);
}

function groupThousands(intStr: string): string {
  return intStr.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

export const CURRENCY_SYMBOL: Record<Currency, string> = { ARS: '$', USD: 'US$' };

/** Formato es-AR: "$ 1.234,56". `decimals=false` oculta centavos. */
export function formatMoney(cents: Cents, currency: Currency, opts: { decimals?: boolean; sign?: boolean } = {}): string {
  const decimals = opts.decimals ?? true;
  const neg = cents < 0;
  const abs = Math.abs(cents);
  let body: string;
  if (decimals) {
    const int = Math.floor(abs / 100);
    const frac = String(abs % 100).padStart(2, '0');
    body = `${groupThousands(String(int))},${frac}`;
  } else {
    body = groupThousands(String(Math.round(abs / 100)));
  }
  const prefix = neg ? '-' : opts.sign && cents > 0 ? '+' : '';
  return `${prefix}${CURRENCY_SYMBOL[currency]} ${body}`;
}

/** Importe sin símbolo ni centavos: "1.234.567". */
export function formatPlain(cents: Cents): string {
  const s = groupThousands(String(Math.round(Math.abs(cents) / 100)));
  return cents < 0 ? `-${s}` : s;
}

/** Formato compacto para gráficos: "1,2 M", "350 k". */
export function formatCompact(cents: Cents): string {
  const v = cents / 100;
  const abs = Math.abs(v);
  const fmt = (n: number) => n.toFixed(1).replace('.', ',').replace(/,0$/, '');
  if (abs >= 1_000_000) return `${fmt(v / 1_000_000)} M`;
  if (abs >= 1_000) return `${fmt(v / 1_000)} k`;
  return String(Math.round(v));
}

export function formatNumber(n: number, maxDecimals = 2): string {
  const fixed = n.toFixed(maxDecimals).replace(/\.?0+$/, '');
  const [i, d] = fixed.split('.');
  const sign = i.startsWith('-') ? '-' : '';
  const body = groupThousands(i.replace('-', ''));
  return d ? `${sign}${body},${d}` : `${sign}${body}`;
}

/**
 * Interpreta un número escrito por el usuario. Acepta "1.234,56", "1234,56",
 * "1234.56" y "1.500" (punto de miles). Devuelve null si no es válido.
 */
export function parseDecimal(input: string): number | null {
  const s = input.trim().replace(/\s/g, '').replace(/^\$|^US\$/i, '');
  if (s === '') return null;
  let normalized: string;
  if (s.includes(',')) {
    normalized = s.replace(/\./g, '').replace(',', '.');
  } else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) {
    normalized = s.replace(/\./g, '');
  } else {
    normalized = s;
  }
  if (!/^-?\d+(\.\d+)?$/.test(normalized)) return null;
  return Number(normalized);
}

/** Parsea un importe a centavos sin pasar por aritmética binaria. */
export function parseCents(input: string): Cents | null {
  const n = parseDecimal(input);
  if (n === null) return null;
  const neg = n < 0;
  const [int, frac = ''] = Math.abs(n).toFixed(4).split('.');
  const cents = Number(int) * 100 + Math.round(Number(`${frac.slice(0, 2)}.${frac.slice(2)}`));
  return neg ? -cents : cents;
}

/** Texto editable para un importe en centavos: "1234,5". */
export function centsToInput(cents: Cents): string {
  const abs = Math.abs(cents);
  const int = Math.floor(abs / 100);
  const frac = abs % 100;
  const s = frac === 0 ? String(int) : `${int},${String(frac).padStart(2, '0')}`;
  return cents < 0 ? `-${s}` : s;
}

export function numberToInput(n: number): string {
  return formatNumber(n, 4).replace(/\./g, '');
}

/**
 * Formatea un importe mientras se escribe: separa miles con punto y usa coma para
 * los decimales (hasta 2). Un punto tipeado al final sin coma se toma como coma
 * decimal (teclados que muestran "."). "1500000,5" → "1.500.000,5".
 */
export function formatAmountInput(raw: string, allowNegative = false): string {
  let s = raw.replace(/[^\d.,-]/g, '');
  const neg = allowNegative && s.trim().startsWith('-');
  s = s.replace(/-/g, '');
  if (!s.includes(',') && s.endsWith('.')) s = `${s.slice(0, -1)},`;
  const comma = s.indexOf(',');
  let int = (comma >= 0 ? s.slice(0, comma) : s).replace(/\./g, '');
  const dec = comma >= 0 ? s.slice(comma + 1).replace(/[.,]/g, '').slice(0, 2) : null;
  int = int.replace(/^0+(?=\d)/, '');
  if (int === '' && dec !== null) int = '0';
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${neg ? '-' : ''}${grouped}${dec !== null ? `,${dec}` : ''}`;
}
