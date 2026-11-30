import { router } from 'expo-router';
import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { formatMoney } from '../../domain/money';
import { addMonths, capitalize, formatPeriodLong, formatPeriodShort } from '../../domain/period';
import { negativeMonths } from '../../domain/projection';
import { marginLabel, monthHealth } from '../../domain/margin';
import { balancesAgeDays, monthItems, STALE_BALANCE_DAYS, untilNextPay, upcomingPayments } from '../../domain/today';
import { useStore } from '../../state/store';
import { Banner, Button, Card, Chips, Divider, Money, Muted, Row, Screen, Title } from '../../ui/components';
import { LiquidityChart } from '../../ui/LiquidityChart';
import { RangeBar } from '../../ui/RangeBar';
import { UsdSalaryCard } from '../../ui/UsdSalaryCard';
import { QuickAdd } from '../../ui/QuickAdd';
import { backupSummary } from '../../ui/BackupsCard';
import { countItems } from '../../cloud/sync';
import { AlertsCard } from '../../ui/AlertsCard';
import { buildAlerts } from '../../domain/alerts';
import { colors, spacing } from '../../ui/theme';

export default function Dashboard() {
  const { data, projection, near, firstRun, hasDemo, loadDemo, clearDemo, startEmpty, togglePaid, backups, restoreBackup } = useStore();
  const rescue = countItems(data) === 0 ? backups.find((b) => countItems(b.data) > 0) : undefined;
  const rescueBanner = rescue ? (
    <Banner tone="warning" action={<Button small variant="secondary" title="Restaurar" onPress={() => restoreBackup(rescue.savedAt)} />}>
      {`Tu cuenta está vacía, pero este dispositivo guardó una copia con tus datos (${backupSummary(rescue.data)}). ¿La restaurás?`}
    </Banner>
  ) : null;
  const cur = data.settings.displayCurrency;
  const [liqMode, setLiqMode] = useState<'next' | 'range'>('next');
  const showAcc = !!data.settings.showAccumulated;

  if (firstRun) {
    return (
      <Screen>
        {rescueBanner}
        <Card>
          <Title>Bienvenida/o</Title>
          <Muted>
            Cargá tus ingresos, gastos fijos, cuotas y deudas, y te mostramos cuánto vas a tener disponible en los próximos 12 meses.
            No hace falta conectar bancos: todo queda guardado en tu cuenta.
          </Muted>
          <View style={{ gap: spacing.sm, marginTop: spacing.lg }}>
            <Button title="Empezar con mis datos" onPress={startEmpty} />
            <Button variant="secondary" title="Probar con datos de demostración" onPress={loadDemo} />
          </View>
          <Muted style={{ marginTop: spacing.md, fontSize: 12 }}>Los datos de demostración son ficticios y se pueden borrar en cualquier momento.</Muted>
        </Card>
      </Screen>
    );
  }

  const todayDay = new Date().getDate();
  const balAge = balancesAgeDays(data.balances, new Date());
  const alerts = buildAlerts(data, near, todayDay, cur, (c) => formatMoney(c, cur, { decimals: false }));
  const ageText = balAge === null ? '' : balAge === Infinity ? 'sin fecha de actualización' : balAge === 0 ? 'actualizados hoy' : balAge === 1 ? 'actualizados ayer' : `actualizados hace ${balAge} días`;
  const thisMonth = near.months.find((m) => m.period === near.todayPeriod);
  const nextMonth = near.months.find((m) => m.period === addMonths(near.todayPeriod, 1));
  const until = untilNextPay(near, todayDay, cur);
  const upcoming = upcomingPayments(near, cur, 5);
  const expensesThisMonth = thisMonth ? monthItems(thisMonth, 'out', cur) : [];
  const paidCount = expensesThisMonth.filter((i) => i.line.paid).length;
  const pendingThisMonth = expensesThisMonth.filter((i) => !i.line.paid).reduce((a, i) => a + i.amountCents, 0);
  // Las alertas miran los meses proyectados (desde el mes que viene).
  const futureMonths = projection.months.filter((m) => m.period > projection.todayPeriod);
  const neg = negativeMonths({ ...projection, months: futureMonths }, cur);
  const tightMonths = futureMonths.filter((m) => monthHealth(data.settings, m, cur) === 'tight');
  const isEmpty = data.incomes.length + data.fixedExpenses.length + data.installments.length + data.debts.length + data.variableExpenses.length === 0;

  // Liquidez proyectada: el mes que viene, o el período elegido.
  const rangeTotals = futureMonths.reduce(
    (a, m) => ({ income: a.income + m.totals[cur].income, expense: a.expense + m.totals[cur].expense, result: a.result + m.totals[cur].result }),
    { income: 0, expense: 0, result: 0 },
  );
  const lastBalance = futureMonths.length ? futureMonths[futureMonths.length - 1].totals[cur].balance : null;
  const projected = liqMode === 'next' && nextMonth
    ? { label: `${capitalize(formatPeriodLong(nextMonth.period))}`, ...nextMonth.totals[cur], balance: nextMonth.totals[cur].balance }
    : { label: futureMonths.length ? `${formatPeriodShort(futureMonths[0].period)} a ${formatPeriodShort(futureMonths[futureMonths.length - 1].period)}` : 'Sin meses futuros en el período', ...rangeTotals, balance: lastBalance };

  const monthName = (period: string) => formatPeriodShort(period).split(' ')[0];
  const isOverdue = (period: string, day?: number) => period === near.todayPeriod && day !== undefined && day < todayDay;
  const dateLabel = (period: string, day?: number) => {
    if (day) return isOverdue(period, day) ? `Venció el ${day}` : `${day} ${monthName(period)}`;
    return period === near.todayPeriod ? 'Este mes' : `En ${monthName(period)}`;
  };

  return (
    <View style={{ flex: 1 }}>
    <Screen>
      {rescueBanner}
      {hasDemo ? (
        <Banner tone="info" action={<Button small variant="secondary" title="Borrar demo" onPress={clearDemo} />}>
          Estás viendo datos de demostración (ficticios).
        </Banner>
      ) : null}
      {projection.warnings.map((w) => (
        <Banner key={w} tone="warning" action={<Button small variant="secondary" title="Configurar" onPress={() => router.push('/parametros')} />}>{w}</Banner>
      ))}

      {isEmpty ? (
        <Card>
          <Title>Primeros pasos</Title>
          <Muted>1. Cargá tu saldo de hoy y tu sueldo.  2. Cargá tus gastos fijos, cuotas y deudas.  3. Revisá el dólar en Parámetros.</Muted>
          <View style={{ gap: spacing.sm, marginTop: spacing.md }}>
            <Button title="Agregar un ingreso" onPress={() => router.push('/ingreso/nuevo')} />
            <Button variant="secondary" title="Agregar un gasto" onPress={() => router.push('/gastos')} />
          </View>
        </Card>
      ) : null}

      <AlertsCard alerts={alerts} onPaid={togglePaid} />

      {balAge !== null && balAge >= STALE_BALANCE_DAYS ? (
        <Banner tone="warning" action={<Button small variant="secondary" title="Actualizar" onPress={() => router.push('/saldos')} />}>
          {balAge === Infinity ? 'Confirmá tus saldos de hoy' : `Tus saldos tienen ${balAge} días`}: actualizalos para que «Te quedan» y la proyección sean precisos.
        </Banner>
      ) : null}

      {/* 1. Cuánto te queda hasta el próximo cobro */}
      <Card>
        {until.next ? (
          <>
            <Muted>Hasta tu próximo cobro · {until.next.day ? `${until.next.day} de ` : ''}{formatPeriodLong(until.next.period)}</Muted>
            {until.available !== null ? (
              <>
                <Text style={{ fontSize: 15, color: colors.text, marginTop: 4 }}>Te quedan</Text>
                <Money cents={until.available} currency={cur} colored style={{ fontSize: 30 }} />
                <Muted style={{ fontSize: 13, marginTop: 4 }}>
                  Saldo de hoy {formatMoney(until.balance!, cur, { decimals: false })} − falta pagar {formatMoney(until.pendingTotal, cur, { decimals: false })}
                </Muted>
                <Row style={{ marginTop: spacing.xs }}>
                  <Muted style={{ fontSize: 12, flex: 1 }}>Saldos {ageText}</Muted>
                  <Button small variant="ghost" title="Actualizar saldos" onPress={() => router.push('/saldos')} />
                </Row>
              </>
            ) : (
              <>
                <Text style={{ color: colors.text, marginTop: 4 }}>
                  Falta pagar <Text style={{ fontWeight: '700' }}>{formatMoney(until.pendingTotal, cur, { decimals: false })}</Text> hasta ese día.
                </Text>
                <Muted style={{ marginTop: 4 }}>Cargá cuánto tenés hoy para saber cuánto te queda.</Muted>
                <View style={{ marginTop: spacing.sm }}>
                  <Button small variant="secondary" title="Cargar mi saldo de hoy" onPress={() => router.push('/saldo/nuevo')} />
                </View>
              </>
            )}
            <Muted style={{ fontSize: 12, marginTop: spacing.sm }}>
              Vas a cobrar {formatMoney(until.next.amountCents, cur, { decimals: false })} ({until.next.names.join(', ')}).
            </Muted>
          </>
        ) : (
          <Muted>No hay cobros cargados. Agregá tu sueldo para ver cuánto te queda hasta cobrar.</Muted>
        )}
      </Card>

      {/* 2. Aviso de meses en negativo */}
      {neg.result.length || (showAcc && neg.balance.length) ? (
        <Banner tone="danger" action={<Button small variant="secondary" title="Ver" onPress={() => router.push('/proyeccion')} />}>
          {showAcc && neg.balance.length
            ? `Tu saldo quedaría en negativo en ${neg.balance.map(formatPeriodShort).join(', ')}.`
            : `Gastarías más de lo que cobrás en ${neg.result.map(formatPeriodShort).join(', ')}.`}
        </Banner>
      ) : tightMonths.length ? (
        <Banner tone="warning" action={<Button small variant="secondary" title="Ver" onPress={() => router.push('/proyeccion')} />}>
          {`Te queda corto en ${tightMonths.map((m) => formatPeriodShort(m.period)).join(', ')}: te sobraría menos que tu margen de seguridad (${marginLabel(data.settings)}).`}
        </Banner>
      ) : null}

      {/* 3. Próximos pagos grandes */}
      <Card>
        <Title right={<Button small variant="ghost" title="Marcar pagos ›" onPress={() => router.push('/este-mes')} />}>Próximos pagos</Title>
        {upcoming.length ? upcoming.map((i) => (
          <Row key={`${i.period}-${i.key}-${i.line.currency}`} style={{ paddingVertical: 6 }}>
            <Text style={{ width: 76, color: isOverdue(i.period, i.day) ? colors.warning : colors.muted, fontSize: 13 }}>{dateLabel(i.period, i.day)}</Text>
            <Text style={{ flex: 1, color: colors.text }} numberOfLines={1}>{i.line.name}</Text>
            <Money cents={i.amountCents} currency={cur} decimals={false} />
          </Row>
        )) : <Muted>No hay pagos pendientes para este mes ni el próximo.</Muted>}
        {upcoming.some((i) => isOverdue(i.period, i.day)) ? (
          <Muted style={{ fontSize: 12, marginTop: spacing.xs, color: colors.warning }}>Los vencidos siguen contando como pendientes: si ya los pagaste, marcalos en «Marcar pagos».</Muted>
        ) : null}
      </Card>

      {/* 4. Este mes */}
      {thisMonth ? (
        <Card onPress={() => router.push('/este-mes')}>
          <Title right={<Text style={{ color: colors.primary }}>Marcar pagos ›</Text>}>Este mes · {formatPeriodLong(thisMonth.period)}</Title>
          <Row>
            <Text style={{ color: colors.text }}>Pagaste {paidCount} de {expensesThisMonth.length} gastos</Text>
            <Text style={{ color: colors.text }}>Falta <Text style={{ fontWeight: '700', color: colors.expense }}>{formatMoney(pendingThisMonth, cur, { decimals: false })}</Text></Text>
          </Row>
          <View style={{ height: 6, backgroundColor: colors.border, borderRadius: 3, marginTop: spacing.sm, overflow: 'hidden' }}>
            <View style={{ width: `${expensesThisMonth.length ? (paidCount / expensesThisMonth.length) * 100 : 0}%`, height: 6, backgroundColor: colors.positive }} />
          </View>
        </Card>
      ) : null}

      <UsdSalaryCard />

      {/* 5. Liquidez proyectada */}
      <Card>
        <Title>Liquidez proyectada</Title>
        <Chips value={liqMode} onChange={setLiqMode} options={[{ value: 'next', label: 'Próximo mes' }, { value: 'range', label: 'Período elegido' }]} />
        <Muted style={{ marginTop: -spacing.xs, marginBottom: spacing.sm }}>{projected.label}{liqMode === 'range' ? ' (el período del gráfico, más abajo)' : ''}</Muted>
        <Row><Text style={{ color: colors.text }}>Ingresos</Text><Money cents={projected.income} currency={cur} style={{ color: colors.income }} /></Row>
        <Row style={{ marginTop: 4 }}><Text style={{ color: colors.text }}>Gastos</Text><Money cents={projected.expense} currency={cur} style={{ color: colors.expense }} /></Row>
        <Divider />
        <Row><Text style={{ color: colors.text, fontWeight: '700' }}>{liqMode === 'next' ? 'Resultado del mes' : 'Resultado del período'}</Text><Money cents={projected.result} currency={cur} colored sign style={{ fontSize: 18 }} /></Row>
        {showAcc ? (
          projected.balance !== null ? (
            <Row style={{ marginTop: 6 }}><Text style={{ color: colors.text }}>{liqMode === 'next' ? 'Saldo acumulado al cierre' : 'Saldo acumulado al final'}</Text><Money cents={projected.balance} currency={cur} colored /></Row>
          ) : (
            <Muted style={{ fontSize: 12, marginTop: 6 }}>Cargá tus saldos de hoy para ver el saldo acumulado.</Muted>
          )
        ) : null}
        {nextMonth && liqMode === 'next' ? (
          <View style={{ marginTop: spacing.sm }}>
            <Button small variant="ghost" title="Ver detalle del mes ›" onPress={() => router.push(`/mes/${nextMonth.period}`)} />
          </View>
        ) : null}
      </Card>

      {/* 6. Mes a mes */}
      <Card>
        <Title>Liquidez mes a mes</Title>
        <View style={{ marginBottom: spacing.sm }}><RangeBar /></View>
        <LiquidityChart months={projection.months} currency={cur} todayPeriod={projection.todayPeriod} showBalance={showAcc} onSelect={(p) => router.push(`/mes/${p}`)} />
        <Muted style={{ marginTop: 6, fontSize: 12 }}>Tocá un mes del gráfico para ver su detalle.</Muted>
      </Card>

      <View style={{ height: 72 }} />
    </Screen>
    <QuickAdd cards={data.cards ?? []} />
    </View>
  );
}
