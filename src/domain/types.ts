/**
 * Modelo de dominio. Todos los importes se guardan como enteros en centavos
 * (Cents) junto con su moneda original; nunca se guardan importes convertidos.
 */

export type Currency = 'ARS' | 'USD';
/** Período mensual con formato 'YYYY-MM'. */
export type Period = string;
/** Importe entero en centavos de la moneda indicada. */
export type Cents = number;

/** Real: ya ocurrió. Confirmado: compromiso conocido. Estimado: surge de un supuesto. */
export type ValueStatus = 'real' | 'confirmed' | 'estimated';

/** Reemplazo del importe de un concepto en un único mes. */
export interface MonthOverride {
  amountCents: Cents;
  /** El movimiento ya ocurrió (solo tiene sentido para el mes en curso). */
  actual?: boolean;
}

/** Cambio del importe base desde un mes en adelante. La regla de actualización se reinicia desde ahí. */
export interface AmountChange {
  from: Period;
  amountCents: Cents;
}

/** Aumento porcentual cada N meses, comenzando en firstPeriod. */
export interface PercentRule {
  type: 'percent';
  percent: number;
  everyMonths: number;
  firstPeriod: Period;
}

export type IncomeUpdateRule =
  | { type: 'none' }
  | { type: 'agreement'; agreementId: string }
  | PercentRule;

export type IncomeFrequency = 'monthly' | 'once';

export interface Income {
  id: string;
  name: string;
  kind: 'fixed' | 'variable';
  amountCents: Cents;
  currency: Currency;
  frequency: IncomeFrequency;
  payDay?: number;
  /**
   * Meses entre el mes trabajado y el cobro: 1 = a mes vencido (el sueldo de noviembre
   * se cobra en diciembre), 0 = en el mismo mes. Sin definir = 1. Se usa para aplicar los
   * aumentos y bonos de los convenios, que se informan por mes trabajado.
   */
  salaryLag?: 0 | 1;
  /**
   * Cobra aguinaldo (SAC): medio sueldo en junio y diciembre. undefined = todavía no
   * se respondió (ingresos cargados antes de que existiera la pregunta).
   */
  aguinaldo?: boolean;
  /** Mes desde el que rige el importe cargado (y primer cobro si es único). */
  startPeriod: Period;
  endPeriod?: Period;
  /** Cotización y medida con que se pasa a pesos (solo ingresos en USD). */
  fx?: FxChoice;
  update: IncomeUpdateRule;
  amountChanges: AmountChange[];
  overrides: Record<Period, MonthOverride>;
  isDemo?: boolean;
}

export type ExpenseUpdateRule =
  | { type: 'fixed' }
  | PercentRule
  /** Sigue la inflación mensual estimada configurada en Parámetros. */
  | { type: 'inflation' };

export type ExpenseFrequency = 'monthly' | 'bimonthly' | 'quarterly' | 'annual';

export interface FixedExpense {
  id: string;
  name: string;
  category: string;
  amountCents: Cents;
  currency: Currency;
  frequency: ExpenseFrequency;
  dueDay?: number;
  /** Mes desde el que rige el importe cargado (y primer vencimiento). */
  startPeriod: Period;
  endPeriod?: Period;
  /** Cotización y medida con que se pasa a pesos (solo gastos en USD). */
  fx?: FxChoice;
  update: ExpenseUpdateRule;
  amountChanges: AmountChange[];
  overrides: Record<Period, MonthOverride>;
  /** CUIT de la empresa que factura (se recuerda al escanear una factura). */
  cuit?: string;
  isDemo?: boolean;
}

export interface CardInstallment {
  id: string;
  description: string;
  installmentCents: Cents;
  currency: Currency;
  totalInstallments: number;
  paidInstallments: number;
  /** Mes de la próxima cuota a pagar. */
  nextPeriod: Period;
  /** Cotización y medida con que se pasa a pesos (solo gastos en USD). */
  fx?: FxChoice;
  /** Tarjeta a la que pertenece (si no, es una cuota suelta, como antes). */
  cardId?: string;
  /** 'statement': nombre y cuota tomados de un resumen importado. */
  origin?: 'manual' | 'statement';
  /** Nombre libre de la tarjeta (versiones anteriores, sin cardId). */
  card?: string;
  /** Día de vencimiento del resumen de la tarjeta, si se conoce. */
  dueDay?: number;
  isDemo?: boolean;
}

/** Tarjeta de crédito: agrupa cuotas, suscripciones y consumos en un pago, y genera un resumen por mes. */
export interface CreditCard {
  id: string;
  name: string;
  /** Día de cierre del resumen (los consumos hasta ese día entran en el resumen de ese mes). */
  closingDay: number;
  /** Día de vencimiento (se paga el mes siguiente al cierre si es anterior al cierre). */
  dueDay: number;
  /** Cómo se paga la parte en dólares del resumen: en pesos (a una cotización) o con dólares. */
  usdPayment: 'pesos' | 'dolares';
  /** Cotización para pagar en pesos la parte en dólares (por defecto, dólar tarjeta venta). */
  usdFx?: FxChoice;
  /** Creada automáticamente desde datos anteriores: conviene revisar cierre y vencimiento. */
  needsReview?: boolean;
  isDemo?: boolean;
}

/** Consumo con tarjeta en un solo pago (una cena, un producto). */
export interface CardCharge {
  id: string;
  cardId: string;
  description: string;
  amountCents: Cents;
  currency: Currency;
  /** Fecha del consumo, 'YYYY-MM-DD'. */
  date: string;
  isDemo?: boolean;
}

/** Suscripción que se cobra en una tarjeta (Netflix, Spotify, un software en dólares…). */
export interface CardSubscription {
  id: string;
  cardId: string;
  name: string;
  amountCents: Cents;
  currency: Currency;
  frequency: 'monthly' | 'annual';
  /** Día del mes en que se cobra. */
  chargeDay: number;
  /** Mes del primer cobro (o el actual, si ya venía cobrándose). */
  startPeriod: Period;
  endPeriod?: Period;
  /** Evolución del precio (solo en pesos); el importe cargado rige desde startPeriod. */
  update?: ExpenseUpdateRule;
  isDemo?: boolean;
}

/** Resumen importado: su total es la única fuente de verdad del pago de ese mes. */
export interface CardStatement {
  id: string;
  cardId: string;
  /** Mes de vencimiento (mes en que se paga). */
  period: Period;
  dueDay?: number;
  closingDate?: string;
  totalArsCents: Cents;
  totalUsdCents: Cents;
  importedAt: string;
  fileName?: string;
  /** Cuotas de la tarjeta antes de importar, para poder deshacer. */
  undoInstallments: CardInstallment[];
}

export interface Debt {
  id: string;
  name: string;
  installmentCents: Cents;
  currency: Currency;
  remainingInstallments: number;
  nextPeriod: Period;
  /** Cotización y medida con que se pasa a pesos (solo gastos en USD). */
  fx?: FxChoice;
  /** Mes estimado de finalización, si se conoce (la última cuota no se proyecta después). */
  endPeriod?: Period;
  /** Día de vencimiento de la cuota, si se conoce. */
  dueDay?: number;
  isDemo?: boolean;
}

export interface VariableExpense {
  id: string;
  name: string;
  currency: Currency;
  /** Estimación mensual por defecto. */
  defaultCents: Cents;
  /** Cotización y medida con que se pasa a pesos (solo gastos en USD). */
  fx?: FxChoice;
  /** Importes específicos por mes. */
  overrides: Record<Period, MonthOverride>;
  startPeriod?: Period;
  endPeriod?: Period;
  isDemo?: boolean;
}

export type BalanceKind = 'bank' | 'wallet' | 'cash' | 'other';

export interface Balance {
  id: string;
  name: string;
  kind: BalanceKind;
  currency: Currency;
  amountCents: Cents;
  /** Última vez que se actualizó (ISO). */
  updatedAt?: string;
  isDemo?: boolean;
}

/** Cotizaciones disponibles (se obtienen de DolarApi; el usuario no las crea). */
/** 'tarjeta': dólar oficial con los impuestos y percepciones de los consumos con tarjeta. */
export type FxCasa = 'oficial' | 'blue' | 'bolsa' | 'cripto' | 'tarjeta';
/** Qué valor de la cotización se usa: compra, promedio entre compra y venta, o venta. */
export type FxSide = 'buy' | 'avg' | 'sell';

export interface FxChoice {
  casa: FxCasa;
  side: FxSide;
}

/** Pesos por dólar. */
export interface FxPair {
  compra: number;
  venta: number;
}

export interface FxQuote {
  casa: FxCasa;
  /** Cotización de hoy; null si nunca se pudo obtener ni se cargó a mano. */
  current: FxPair | null;
  /** 'api': obtenida de DolarApi · 'manual': cargada por el usuario (sin conexión). */
  source?: 'api' | 'manual';
  /** Fecha de la cotización según la fuente (ISO). */
  quotedAt?: string;
  /** Momento en que la app consultó la fuente (ISO). */
  fetchedAt?: string;
}

export type IncreaseStatus = 'published' | 'estimated';

export interface AgreementIncrease {
  id: string;
  /** Mes desde el que aplica el aumento. */
  period: Period;
  percent: number;
  status: IncreaseStatus;
}

/** Bono o suma no remunerativa de un convenio, en pesos, que se cobra un mes. */
export interface AgreementBonus {
  id: string;
  period: Period;
  amountCents: Cents;
  status: IncreaseStatus;
  label?: string;
}

export interface SalaryAgreement {
  id: string;
  name: string;
  /** Fuente informada por el usuario (ej. "acuerdo publicado por el sindicato"). */
  source?: string;
  /** Si viene del catálogo de convenios: sus aumentos y bonos se toman de ahí (y se actualizan solos). */
  catalogId?: string;
  /** Sumar los bonos del convenio al sueldo (por defecto sí). */
  includeBonuses?: boolean;
  /** Aumentos propios (además de los del catálogo, si lo hay). */
  increases: AgreementIncrease[];
  /** Bonos propios (además de los del catálogo, si lo hay). */
  bonuses?: AgreementBonus[];
  /** Desde este mes el aumento mensual es igual a la inflación (ej. Bancarios). */
  inflationIndexedFrom?: Period;
  /** Aumento estimado a aplicar después del último aumento cargado. */
  futureEstimate: { percent: number; everyMonths: number } | null;
  isDemo?: boolean;
}

export interface Settings {
  displayCurrency: Currency;
  /** Cotización usada para consolidar y mostrar ARS/USD. */
  displayFx: FxChoice;
  /** Inflación mensual estimada (%) para gastos con "evolución estimada". */
  inflationMonthlyPct: number;
  /** 'auto' (por defecto): promedio de la inflación interanual del último año (INDEC). 'manual': inflationMonthlyPct. */
  inflationSource?: 'auto' | 'manual';
  /** Último cálculo automático de la inflación. */
  inflationAuto?: InflationRef;
  /** Mostrar el saldo acumulado proyectado (vista opcional; por defecto no). */
  showAccumulated?: boolean;
  /**
   * Margen de seguridad: lo mínimo que se quiere que quede libre cada mes (para
   * imprevistos). Por defecto, el 10% de los ingresos del mes.
   */
  safetyMargin?: SafetyMargin;
}

export type SafetyMargin =
  | { type: 'percent'; percent: number }
  /** Monto fijo en pesos. */
  | { type: 'amount'; amountCents: Cents };

/** Inflación por defecto calculada con datos del INDEC. */
export interface InflationRef {
  /** Promedio de la inflación interanual de los últimos 12 meses publicados (%). */
  annualAvgPct: number;
  /** Equivalente mensual compuesto (%). */
  monthlyPct: number;
  fromPeriod: Period;
  toPeriod: Period;
  computedAt: string;
}

export interface AppData {
  schemaVersion: 2;
  incomes: Income[];
  fixedExpenses: FixedExpense[];
  installments: CardInstallment[];
  debts: Debt[];
  variableExpenses: VariableExpense[];
  balances: Balance[];
  /** Siempre las cuatro cotizaciones de FX_CASAS. */
  fxQuotes: FxQuote[];
  agreements: SalaryAgreement[];
  settings: Settings;
  /** Tarjetas de crédito y lo que se paga con ellas. */
  cards?: CreditCard[];
  cardCharges?: CardCharge[];
  cardSubscriptions?: CardSubscription[];
  cardStatements?: CardStatement[];
  /**
   * Conceptos marcados como pagados/cobrados en un mes ("Este mes"): mes → claves
   * `${itemType}:${itemId}`. Se toman como reales (ya reflejados en los saldos).
   */
  paidItems?: Record<Period, string[]>;
}

export type ItemType = 'income' | 'aguinaldo' | 'fixed' | 'installment' | 'debt' | 'variable' | 'card';

export type FxSource = 'current' | 'manual' | 'projected';

export interface FxInfo {
  casa: FxCasa;
  side: FxSide;
  /** Ej.: "MEP · venta". */
  referenceName: string;
  rate: number;
  source: FxSource;
}

export interface ProjectionLine {
  itemId: string;
  itemType: ItemType;
  name: string;
  direction: 'in' | 'out';
  /** Día del mes de cobro o vencimiento, si se conoce. */
  day?: number;
  /** Marcado como pagado/cobrado en "Este mes". */
  paid?: boolean;
  /** Importe en la moneda original. */
  originalCents: Cents;
  currency: Currency;
  /** Importe expresado en cada moneda de visualización. */
  amounts: Record<Currency, Cents>;
  /** Estado del valor según la moneda en que se lo mire (la conversión puede agregar estimación). */
  status: Record<Currency, ValueStatus>;
  /** Cotización usada para expresar la línea en la otra moneda. */
  fx: FxInfo | null;
  /** Explicación legible de la regla aplicada este mes. */
  explanation: string;
  isDemo?: boolean;
}

export type StatusBreakdown = Record<ValueStatus, Cents>;

export interface MonthTotals {
  income: Cents;
  expense: Cents;
  result: Cents;
  /** Saldo acumulado al cierre del mes; null si no hay saldos iniciales. */
  balance: Cents | null;
  incomeByStatus: StatusBreakdown;
  expenseByStatus: StatusBreakdown;
}

/** Ingreso de este mes cuyo día de cobro ya pasó: ya está en los saldos y no se proyecta. */
export interface CollectedIncome {
  itemId: string;
  name: string;
  payDay: number;
  currency: Currency;
}

export interface MonthProjection {
  period: Period;
  index: number;
  displayFx: FxInfo | null;
  lines: ProjectionLine[];
  totals: Record<Currency, MonthTotals>;
  /** Solo en el mes en curso: ingresos que ya se cobraron. */
  collected: CollectedIncome[];
}

export interface Projection {
  startPeriod: Period;
  /** Mes en curso (hoy). Los meses anteriores son pasados: no tienen saldo acumulado. */
  todayPeriod: Period;
  months: MonthProjection[];
  hasInitialBalance: boolean;
  initialBalance: Record<Currency, Cents> | null;
  warnings: string[];
}
