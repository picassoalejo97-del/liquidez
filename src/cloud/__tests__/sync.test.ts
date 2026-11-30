import { emptyData, demoData } from '../../domain/factory';
import { countItems, decideInitial, mergeData, shouldAdoptRemote, type LocalCache } from '../sync';

const A = emptyData();
const B = demoData('2027-01');
const LEGACY = { ...emptyData(), settings: { ...emptyData().settings, inflationMonthlyPct: 9 } };

const cache = (p: Partial<LocalCache>): LocalCache => ({
  data: A, syncedAt: '2027-01-01T10:00:00Z', dirty: false, editedAt: '2027-01-01T10:00:00Z', ...p,
});

describe('sincronización: arranque', () => {
  test('sin nada en ningún lado: primera vez', () => {
    expect(decideInitial(null, null, null)).toEqual({ kind: 'first-run' });
  });

  test('datos de antes de las cuentas se suben a la cuenta nueva', () => {
    expect(decideInitial(null, null, LEGACY)).toEqual({ kind: 'use-local', data: LEGACY, push: true });
  });

  test('si la cuenta ya tiene datos, no se pisan con los viejos del dispositivo', () => {
    const d = decideInitial(null, { data: B, updatedAt: '2027-01-02T00:00:00Z' }, LEGACY);
    expect(d).toEqual({ kind: 'use-remote', data: B, syncedAt: '2027-01-02T00:00:00Z' });
  });

  test('copia local al día: se usa la nube', () => {
    const d = decideInitial(cache({}), { data: B, updatedAt: '2027-01-03T00:00:00Z' }, null);
    expect(d.kind).toBe('use-remote');
  });

  test('cambios locales sin subir sobre la última versión: se suben', () => {
    const d = decideInitial(
      cache({ dirty: true, data: B, editedAt: '2027-01-01T11:00:00Z' }),
      { data: A, updatedAt: '2027-01-01T10:00:00Z' },
      null,
    );
    expect(d).toEqual({ kind: 'use-local', data: B, push: true });
  });

  test('conflicto: no se descarta ningún lado, se combinan', () => {
    const base = emptyData();
    const local = { ...base, incomes: [B.incomes[0]] };
    const remote = { ...base, fixedExpenses: [B.fixedExpenses[0]] };
    const d = decideInitial(
      cache({ dirty: true, data: local, base, editedAt: '2027-01-01T11:00:00Z' }),
      { data: remote, updatedAt: '2027-01-01T12:00:00Z' },
      null,
    );
    expect(d.kind).toBe('merge');
    if (d.kind !== 'merge') return;
    expect(d.data.incomes.map((i) => i.id)).toEqual([B.incomes[0].id]);
    expect(d.data.fixedExpenses.map((i) => i.id)).toEqual([B.fixedExpenses[0].id]);
    expect(d.base).toBe(remote);
  });

  test('cuenta vacía en la nube pero copia local existente: se sube', () => {
    expect(decideInitial(cache({ data: B }), null, null)).toEqual({ kind: 'use-local', data: B, push: true });
  });
});

describe('sincronización: al volver a la app', () => {
  test('adopta cambios hechos en otro dispositivo', () => {
    expect(shouldAdoptRemote({ dirty: false, syncedAt: '2027-01-01T10:00:00Z' }, { data: B, updatedAt: '2027-01-01T11:00:00Z' })).toBe(true);
  });
  test('no pisa cambios locales pendientes', () => {
    expect(shouldAdoptRemote({ dirty: true, syncedAt: '2027-01-01T10:00:00Z' }, { data: B, updatedAt: '2027-01-01T11:00:00Z' })).toBe(false);
  });
  test('sin cambios remotos no hace nada', () => {
    expect(shouldAdoptRemote({ dirty: false, syncedAt: '2027-01-01T10:00:00Z' }, { data: B, updatedAt: '2027-01-01T10:00:00Z' })).toBe(false);
  });
});

describe('sincronización: combinar cambios', () => {
  const base = demoData('2027-01');
  const [inc] = base.incomes;
  const [exp1, exp2] = base.fixedExpenses;

  test('cada lado conserva lo que cambió; los borrados se respetan', () => {
    const local = { ...base, incomes: [{ ...inc, amountCents: 1 }], fixedExpenses: base.fixedExpenses.filter((e) => e.id !== exp1.id) };
    const remote = { ...base, fixedExpenses: base.fixedExpenses.map((e) => (e.id === exp2.id ? { ...e, name: 'Cambiado' } : e)), debts: [] };
    const m = mergeData(base, local, remote);
    expect(m.incomes.find((i) => i.id === inc.id)?.amountCents).toBe(1); // cambio local
    expect(m.fixedExpenses.some((e) => e.id === exp1.id)).toBe(false); // borrado local
    expect(m.fixedExpenses.find((e) => e.id === exp2.id)?.name).toBe('Cambiado'); // cambio remoto
    expect(m.debts).toEqual([]); // borrado remoto
  });

  test('un dispositivo vacío o viejo no borra lo de la nube', () => {
    const empty = emptyData();
    // Sin base (nunca sincronizó): se unen ambos lados.
    expect(countItems(mergeData(null, empty, base))).toBe(countItems(base));
    // Con base vieja y sin cambios locales: gana la nube.
    const remote = { ...base, incomes: [...base.incomes, { ...inc, id: 'nuevo' }] };
    expect(mergeData(base, base, remote).incomes.map((i) => i.id)).toContain('nuevo');
  });

  test('pagos marcados y ajustes', () => {
    const b = { ...base, paidItems: { '2027-01': ['fixed:a'] } };
    const local = { ...b, paidItems: { '2027-01': ['fixed:a', 'fixed:b'] }, settings: { ...b.settings, showAccumulated: true } };
    const remote = { ...b, paidItems: { '2027-01': [], '2027-02': ['debt:c'] }, settings: { ...b.settings, inflationMonthlyPct: 7 } };
    const m = mergeData(b, local, remote);
    expect(m.paidItems).toEqual({ '2027-01': ['fixed:b'], '2027-02': ['debt:c'] });
    expect(m.settings.showAccumulated).toBe(true);
    expect(m.settings.inflationMonthlyPct).toBe(7);
  });
});
