import { demoData, emptyData } from '../factory';
import { agreementsImpact, fxImpact, inflationImpact, marginImpact, quotesAge } from '../params';
import { projectRange } from '../projection';

describe('parámetros: qué afecta cada uno', () => {
  test('datos vacíos', () => {
    const d = emptyData();
    expect(fxImpact(d)).toBe('Se usa para: Ver todo en USD.');
    expect(inflationImpact(d)).toBe('Ningún gasto usa «Evolución estimada» por ahora.');
    expect(agreementsImpact(d)).toBe('Ningún ingreso usa un convenio.');
  });

  test('datos de demostración', () => {
    const d = demoData('2026-11');
    expect(fxImpact(d)).toContain('1 saldo en USD');
    expect(fxImpact(d)).toContain('Otros conceptos usan su propio dólar (MEP)');
    expect(inflationImpact(d)).toBe('Se aplica a 1 gasto fijo.');
    expect(agreementsImpact(d)).toMatch(/^Sueldo \(demo\) usa /);
    const p = projectRange(d, { from: '2026-12', to: '2027-11' }, '2026-11');
    expect(marginImpact(d, p, 'ARS')).toBe('Con este margen, ningún mes de tu proyección queda corto.');
    d.settings = { ...d.settings, safetyMargin: { type: 'percent', percent: 50 } };
    expect(marginImpact(d, p, 'ARS')).toMatch(/^En tu proyección: \d+ meses? quedan? cortos?\.$/);
  });

  test('antigüedad de las cotizaciones', () => {
    const d = emptyData();
    const now = new Date('2026-11-30T12:00:00Z');
    expect(quotesAge(d, now)).toBe('Sin actualizar todavía');
    d.fxQuotes[0] = { ...d.fxQuotes[0], fetchedAt: '2026-11-30T10:00:00Z' };
    expect(quotesAge(d, now)).toBe('Actualizadas hace 2 h');
    d.fxQuotes[0] = { ...d.fxQuotes[0], fetchedAt: '2026-11-30T11:55:00Z' };
    expect(quotesAge(d, now)).toBe('Actualizadas hace 5 min');
  });
});
