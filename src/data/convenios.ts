/**
 * Catálogo de convenios colectivos (paritarias) de los principales sindicatos.
 *
 * Datos cargados a mano a partir de las fuentes citadas en cada convenio. Se
 * revisa a fin de cada mes (tarea programada) y ante cada revisión se actualiza
 * `UPDATED_AT`. Las fuentes son notas periodísticas y sitios de los gremios: el
 * texto homologado (Boletín Oficial) prevalece ante cualquier diferencia.
 *
 * Convenciones:
 * - `period`: mes TRABAJADO (mes de sueldo) desde el que rige ('YYYY-MM'), como lo
 *   informan las paritarias. La app lo aplica al mes de cobro: con cobro a mes vencido
 *   (lo habitual), el aumento "de noviembre" se ve en lo que se cobra en diciembre.
 * - `pct`: aumento sobre el básico del mes anterior (acumulativo). Si el acuerdo
 *   fija subas "sobre la base de un mes" (no acumulativas), se guarda el
 *   equivalente acumulativo y se explica en `label`.
 * - `bonuses`: sumas no remunerativas o bonos en pesos que se cobran ese mes, para
 *   la categoría indicada en `label`. Se suman aparte del sueldo cargado.
 * - `status`: 'published' = acordado/publicado; 'estimated' = dato no confirmado
 *   o con fuentes que no coinciden (se muestra como estimado).
 * - `inflationIndexedFrom`: desde ese mes, el aumento mensual es igual a la
 *   inflación del INDEC (se proyecta con la inflación estimada de la app).
 */

export type CatalogStatus = 'published' | 'estimated';

export interface CatalogIncrease {
  period: string;
  pct: number;
  status: CatalogStatus;
  label?: string;
}

export interface CatalogBonus {
  period: string;
  amountCents: number;
  status: CatalogStatus;
  label: string;
}

export interface CatalogAgreement {
  id: string;
  name: string;
  union: string;
  cct: string;
  increases: CatalogIncrease[];
  bonuses: CatalogBonus[];
  inflationIndexedFrom?: string;
  /** Vigencia del acuerdo y próxima revisión, en palabras. */
  coverage: string;
  notes?: string;
  sources: { title: string; url: string }[];
}

/** Fecha de la última revisión del catálogo. */
export const UPDATED_AT = '2026-11-29';

const $ = (pesos: number) => pesos * 100;

/**
 * Aumentos "no acumulativos": `step`% sobre una misma base en cada tramo. Devuelve
 * el porcentaje acumulativo equivalente del tramo `k` (1, 2, 3…), exacto.
 * Ej.: 1,9% sobre septiembre en oct, nov y dic → base × 1,019 / 1,038 / 1,057.
 */
const onSameBase = (k: number, step: number) => ((1 + (k * step) / 100) / (1 + ((k - 1) * step) / 100) - 1) * 100;

export const CONVENIOS: CatalogAgreement[] = [
  {
    id: 'comercio',
    name: 'Empleados de Comercio',
    union: 'FAECYS',
    cct: '130/75',
    increases: [
      { period: '2026-10', pct: 1.9, status: 'published', label: '1,9% sobre la escala de septiembre' },
      { period: '2026-11', pct: onSameBase(2, 1.9), status: 'published', label: '1,9% sobre la escala de septiembre (no acumulativo)' },
      { period: '2026-12', pct: onSameBase(3, 1.9), status: 'published', label: '1,9% sobre la escala de septiembre (no acumulativo)' },
    ],
    bonuses: [
      { period: '2026-10', amountCents: $(25_000), status: 'published', label: 'Suma extraordinaria no remunerativa, 1.ª cuota' },
      { period: '2026-11', amountCents: $(25_000), status: 'published', label: 'Suma extraordinaria no remunerativa, 2.ª cuota' },
    ],
    coverage: 'Octubre a diciembre de 2026 (homologado, Disposición 1424/2026).',
    notes: 'La suma fija de $120.000 vigente se incorpora al básico en tramos de $20.000 entre diciembre 2026 y mayo 2027; no cambia el total que se cobra.',
    sources: [
      { title: 'Rosario3: aumento de octubre a diciembre y bono de $50.000', url: 'https://www.rosario3.com/informaciongeneral/empleados-de-comercio-se-confirmo-el-aumento-salarial-para-octubre-noviembre-y-diciembre-y-el-pago-de-un-bono-de-50.000-20261027-0084.html' },
      { title: 'Mundo Gremial: se homologó la paritaria de Comercio', url: 'https://mundogremial.com/se-homologo-la-paritaria-de-los-empleados-de-comercio-y-rige-el-nuevo-aumento-para-noviembre-y-diciembre/' },
    ],
  },
  {
    id: 'uom-rama17',
    name: 'Metalúrgicos (rama 17)',
    union: 'UOM',
    cct: '260/75',
    increases: [
      { period: '2026-08', pct: 4, status: 'published' },
      { period: '2026-10', pct: 4, status: 'published' },
      { period: '2026-12', pct: 4, status: 'published' },
      { period: '2027-01', pct: 2, status: 'published' },
      { period: '2027-03', pct: 3.5, status: 'published' },
    ],
    bonuses: [
      { period: '2026-08', amountCents: $(30_000), status: 'published', label: 'Suma no remunerativa' },
      { period: '2026-09', amountCents: $(40_000), status: 'published', label: 'Suma no remunerativa' },
      { period: '2026-10', amountCents: $(30_000), status: 'published', label: 'Suma no remunerativa' },
      { period: '2026-11', amountCents: $(50_000), status: 'published', label: 'Suma no remunerativa' },
      { period: '2026-12', amountCents: $(40_000), status: 'published', label: 'Suma no remunerativa' },
      { period: '2027-01', amountCents: $(40_000), status: 'published', label: 'Suma no remunerativa' },
      { period: '2027-02', amountCents: $(40_000), status: 'published', label: 'Suma no remunerativa' },
      { period: '2027-03', amountCents: $(25_000), status: 'published', label: 'Suma no remunerativa' },
    ],
    coverage: 'Agosto 2026 a marzo 2027 (homologado, Disposición 1099/2026).',
    notes: 'Incluye además $210.000 de retroactivo (abril a julio) en tres cuotas de $70.000 con los sueldos de agosto, septiembre y octubre. El valor hora de la categoría ingresante pasa de $4.485,97 (agosto) a $5.122,28 (marzo 2027), consistente con estos tramos.',
    sources: [
      { title: 'Mundo Empresarial: escala UOM 2026 (rama 17)', url: 'https://mundoempresarial.ar/escala-salarial-uom-2026/' },
      { title: 'Arizmendi: homologación del acuerdo UOM 2026-2027', url: 'https://arizmendi.ar/oficializan-la-homologacion-del-acuerdo-paritario-y-escalas-salariales-uom-2026-2027' },
      { title: 'El Destape: aumentos escalonados y sumas no remunerativas', url: 'https://www.eldestapeweb.com/economia/metalurgicos-uom-acordo-paritaria-aumentos-escalonados-sumas-no-remunerativas-202681812051' },
    ],
  },
  {
    id: 'bancarios',
    name: 'Bancarios',
    union: 'La Bancaria',
    cct: '18/75',
    increases: [
      { period: '2026-10', pct: 2.2, status: 'published', label: 'Igual a la inflación de octubre (INDEC)' },
    ],
    bonuses: [],
    inflationIndexedFrom: '2026-11',
    coverage: 'Actualización mensual por inflación; continúa en noviembre y diciembre de 2026. Nueva negociación en la segunda quincena de enero 2027.',
    notes: 'El aumento de cada mes es igual a la inflación del INDEC de ese mes, y la diferencia se cobra con el sueldo del mes siguiente. Para los meses futuros la app usa la inflación estimada.',
    sources: [
      { title: 'Infozona: aumento del 2,2% para octubre', url: 'https://www.infozona.com.ar/paritaria-bancaria-acordaron-un-aumento-del-22-para-octubre-y-el-salario-inicial-llega-a-2-683-718/' },
      { title: 'El Destape: cuánto cobran los bancarios en noviembre 2026', url: 'http://www.eldestapeweb.com/economia/paritarias-bancarios-cuanto-cobran-salario-ganan-noviembre-2026-20261117194150' },
    ],
  },
  {
    id: 'sanidad',
    name: 'Sanidad (clínicas y sanatorios)',
    union: 'FATSA',
    cct: '122/75',
    increases: [
      { period: '2026-09', pct: 2, status: 'published' },
      { period: '2026-10', pct: 1.8, status: 'published' },
      { period: '2026-11', pct: 2.97, status: 'published' },
      { period: '2026-12', pct: 1.8, status: 'published' },
      { period: '2027-01', pct: 2.81, status: 'estimated', label: 'Dato de una sola fuente' },
    ],
    bonuses: [
      { period: '2026-09', amountCents: $(80_000), status: 'published', label: 'Asignación no remunerativa' },
      { period: '2026-10', amountCents: $(80_000), status: 'published', label: 'Asignación no remunerativa' },
      { period: '2026-11', amountCents: $(70_000), status: 'published', label: 'Asignación no remunerativa' },
      { period: '2026-12', amountCents: $(70_000), status: 'published', label: 'Asignación no remunerativa' },
      { period: '2027-01', amountCents: $(60_000), status: 'published', label: 'Asignación no remunerativa' },
    ],
    coverage: 'Septiembre 2026 a enero 2027 (firmado el 15/10/2026).',
    sources: [
      { title: 'Econoblog: FATSA cerró un acuerdo salarial', url: 'https://www.econoblog.com.ar/159879/fatsa-cerro-un-acuerdo-salarial-para-trabajadores-de-la-sanidad/' },
      { title: 'HR Useful: CCT 122/75 escala salarial 2026', url: 'https://hruseful.com/convenios-colectivos-de-trabajo/cct-122-75-sanidad-con-internacion-clinicas-sanatorios-y-geriatricos/' },
    ],
  },
  {
    id: 'camioneros',
    name: 'Camioneros',
    union: 'Federación Nacional de Camioneros',
    cct: '40/89',
    increases: [
      { period: '2026-09', pct: 1.8, status: 'published' },
      { period: '2026-10', pct: 1.7, status: 'published' },
      { period: '2026-11', pct: 1.7, status: 'published' },
      { period: '2026-12', pct: 1.6, status: 'published' },
      { period: '2027-01', pct: 1.6, status: 'published' },
      { period: '2027-02', pct: 1.5, status: 'published' },
    ],
    bonuses: [
      { period: '2026-09', amountCents: $(18_000), status: 'published', label: 'Suma fija no remunerativa' },
      { period: '2027-01', amountCents: $(300_000), status: 'published', label: 'Bono anual, 1.ª de 4 cuotas' },
      { period: '2027-02', amountCents: $(300_000), status: 'estimated', label: 'Bono anual, 2.ª cuota (mes no confirmado)' },
      { period: '2027-03', amountCents: $(300_000), status: 'estimated', label: 'Bono anual, 3.ª cuota (mes no confirmado)' },
      { period: '2027-04', amountCents: $(300_000), status: 'estimated', label: 'Bono anual, 4.ª cuota (mes no confirmado)' },
    ],
    coverage: 'Septiembre 2026 a febrero 2027 (homologado en octubre 2026). Revisiones en diciembre 2026 y marzo 2027.',
    sources: [
      { title: 'iProfesional: cuánto cobran los camioneros hasta febrero', url: 'https://www.iprofesional.com/economia/466091-sueldo-de-camioneros-en-octubre-2026-cuanto-cobra-cada-categoria' },
      { title: 'Infobae: el Gobierno homologó la paritaria de Camioneros', url: 'https://www.infobae.com/politica/2026/10/06/el-gobierno-homologo-la-paritaria-del-sindicato-de-camioneros-que-obligaciones-adicionales-se-incluyeron-en-el-acuerdo/' },
    ],
  },
  {
    id: 'uocra',
    name: 'Construcción',
    union: 'UOCRA',
    cct: '76/75',
    increases: [
      { period: '2026-09', pct: 1.9, status: 'published' },
      { period: '2026-10', pct: 1.8, status: 'published' },
      { period: '2026-11', pct: 1.7, status: 'published' },
    ],
    bonuses: [],
    coverage: 'Tramo septiembre a noviembre 2026 de la paritaria abril 2026 a marzo 2027. Desde diciembre, pendiente de negociación.',
    sources: [
      { title: 'Informe Construcción: sueldos hasta noviembre 2026', url: 'https://www.informeconstruccion.com/noticias/2026/09/25/9562-nuevo-aumento-uocra-asi-quedan-los-sueldos-para-la-construccion-hasta-noviembre-2026' },
      { title: 'Econoblog: acuerdo UOCRA hasta noviembre 2026', url: 'https://www.econoblog.com.ar/159377/acuerdo-de-uocra-para-la-construccion-con-aumentos-hasta-noviembre-de-2026/' },
    ],
  },
  {
    id: 'gastronomicos',
    name: 'Gastronómicos y hoteleros',
    union: 'UTHGRA',
    cct: '389/04',
    increases: [
      { period: '2026-10', pct: 8.03, status: 'published', label: 'Base mínima del acta de julio, si no hay nuevo acuerdo' },
    ],
    bonuses: [],
    coverage: 'Julio a septiembre 2026 con sumas no remunerativas; desde octubre, base del 8,03%. Negociación abierta (al 26/11 sin acuerdo nuevo).',
    notes: 'Las fuentes no coinciden sobre la base del 8,03% (básicos de junio o de septiembre). Un acuerdo nuevo podría aplicarse en forma retroactiva desde octubre.',
    sources: [
      { title: 'Ensobrados: UTHGRA acordó aumento del 8,03%', url: 'https://ensobrados.com.ar/gremiales/paritaria-gastronomica-uthgra-aumento-2026/' },
      { title: 'Ignacio Online: cómo liquidar octubre 2026', url: 'https://www.ignacioonline.com.ar/uthgra-como-liquidar-los-sueldos-de-octubre-2026-mientras-sigue-la-negociacion-paritaria/' },
    ],
  },
  {
    id: 'alimentacion',
    name: 'Alimentación',
    union: 'FTIA / STIA',
    cct: '244/94',
    increases: [
      { period: '2026-08', pct: 9, status: 'published' },
      { period: '2026-12', pct: 7.35, status: 'published' },
    ],
    bonuses: [
      { period: '2026-10', amountCents: $(75_000), status: 'published', label: 'Suma extraordinaria no remunerativa (categoría inicial), 1.ª cuota' },
      { period: '2026-11', amountCents: $(75_000), status: 'published', label: 'Suma extraordinaria no remunerativa (categoría inicial), 2.ª cuota' },
    ],
    coverage: 'Septiembre a diciembre 2026, con revisión en diciembre 2026.',
    sources: [
      { title: 'FTIA: aumento del 7,35% septiembre/diciembre', url: 'https://www.ftia.org.ar/noticias/trabajadoras-y-trabajadores-de-la-alimentacion-recibiran-un-aumento-para-el-periodo-septiembre-diciembre-del-735-sobre-los-sueldos-vigentes-a-la-fecha/' },
      { title: 'Sonido Gremial: 7,35% y sumas extra de $150.000', url: 'https://sonidogremial.com.ar/paritaria-de-alimentacion-principio-de-acuerdo-entre-la-ftia-y-la-camara-empresaria-fipaa-con-un-incremento-del-735-hasta-diciembre-y-sumas-extra-de-150-000/' },
      { title: 'Mundo Gremial: aumento del 9% (junio 2026)', url: 'https://mundogremial.com/paritaria-de-la-alimentacion-ftia-cerro-un-aumento-del-9-y-blindo-el-convenio-colectivo-por-un-ano/' },
    ],
  },
  {
    id: 'estatales-apn',
    name: 'Estatales nacionales (APN)',
    union: 'UPCN',
    cct: '214/06',
    increases: [
      { period: '2026-09', pct: 1.9, status: 'published' },
      { period: '2026-10', pct: 1.8, status: 'published' },
      { period: '2026-11', pct: 1.6, status: 'published' },
      { period: '2026-12', pct: 1.5, status: 'published' },
    ],
    bonuses: [
      { period: '2026-12', amountCents: $(80_000), status: 'published', label: 'Bono no remunerativo por única vez' },
    ],
    coverage: 'Septiembre a diciembre 2026 (paritaria junio 2026 a mayo 2027). ATE no firmó.',
    sources: [
      { title: 'La Gaceta: el Gobierno fijó aumentos hasta diciembre', url: 'https://www.lagaceta.com.ar/nota/1151145/sociedad/paritaria-estatal-gobierno-fijo-aumentos-hasta-diciembre-upcn-acepto-ate-rechazo.html' },
      { title: 'Mundo Gremial: paritaria estatal 2026', url: 'https://mundogremial.com/gobierno-paritaria-estatal-2026-upcn-ate/' },
    ],
  },
  {
    id: 'casas-particulares',
    name: 'Personal de casas particulares',
    union: 'Comisión Nacional de Trabajo en Casas Particulares',
    cct: 'Ley 26.844',
    increases: [
      { period: '2026-11', pct: 1.6, status: 'published', label: 'Resolución 6/2026 (rectificada por la 7/2026)' },
      { period: '2026-12', pct: 1.6, status: 'published' },
    ],
    bonuses: [],
    coverage: 'Esquema agosto a diciembre 2026 (Resolución 6/2026). Después de diciembre, a definir.',
    notes: 'Una fuente informa 1,7% para noviembre según la Resolución 7/2026; la mayoría informa 1,6%.',
    sources: [
      { title: 'El Cronista: Resolución 6/2026 de la CNTCP', url: 'https://www.cronista.com/informacion-gral/por-la-resolucion-62026-de-la-cntcp-el-personal-domestico-recibira-un-nuevo-aumento-en-noviembre-2026-a-cuanto-ascendera-categoria-por-categoria/' },
      { title: 'iProfesional: aumento en noviembre y diciembre 2026', url: 'https://www.iprofesional.com/management/466638-empleadas-domesticas-con-aumento-en-noviembre-y-diciembre-2026' },
    ],
  },
  {
    id: 'smata-concesionarias',
    name: 'Concesionarias de autos',
    union: 'SMATA',
    cct: 'Concesionarias (SMATA–ACARA)',
    increases: [
      { period: '2026-10', pct: 2.5, status: 'published' },
      { period: '2026-12', pct: 2.5, status: 'published' },
    ],
    bonuses: [],
    coverage: 'Octubre a diciembre 2026 (firmado el 28/10/2026). Revisión desde el 2 de enero de 2027.',
    sources: [
      { title: 'InfoGremiales: aumento trimestral del 5,06%', url: 'https://www.infogremiales.com.ar/smata-acordo-un-aumento-trimestral-del-506-para-los-trabajadores-de-concesionarias/' },
      { title: 'iProfesional: escala de concesionarias noviembre y diciembre', url: 'https://www.iprofesional.com/legales/468195-sueldo-smata-escala-salarial-de-concesionarias-para-noviembre-y-diciembre-de-2026' },
    ],
  },
];

export function findCatalogAgreement(id: string | undefined): CatalogAgreement | undefined {
  return id ? CONVENIOS.find((c) => c.id === id) : undefined;
}
