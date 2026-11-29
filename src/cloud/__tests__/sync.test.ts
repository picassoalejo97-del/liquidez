import { emptyData, demoData } from '../../domain/factory';
import { decideInitial, shouldAdoptRemote, type LocalCache } from '../sync';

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

  test('conflicto: gana la modificación más reciente', () => {
    const remoteNewer = decideInitial(
      cache({ dirty: true, data: B, editedAt: '2027-01-01T11:00:00Z' }),
      { data: A, updatedAt: '2027-01-01T12:00:00Z' },
      null,
    );
    expect(remoteNewer.kind).toBe('use-remote');
    const localNewer = decideInitial(
      cache({ dirty: true, data: B, editedAt: '2027-01-01T13:00:00Z' }),
      { data: A, updatedAt: '2027-01-01T12:00:00Z' },
      null,
    );
    expect(localNewer).toEqual({ kind: 'use-local', data: B, push: true });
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
