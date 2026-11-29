import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React from 'react';
import { View } from 'react-native';
import { StoreProvider, useStore } from '../state/store';
import { Banner, Button, Loading, Muted, Screen, Title, Card } from '../ui/components';
import { colors } from '../ui/theme';

function Gate({ children }: { children: React.ReactNode }) {
  const { status, error, resetAll } = useStore();
  if (status === 'loading') return <Loading text="Cargando tus datos…" />;
  if (status === 'error') {
    return (
      <Screen>
        <Card>
          <Title>No pudimos leer tus datos</Title>
          <Muted>{error}</Muted>
          <View style={{ height: 12 }} />
          <Button variant="danger" title="Empezar de nuevo (borra los datos guardados)" onPress={resetAll} />
        </Card>
      </Screen>
    );
  }
  return <>{children}</>;
}

function SaveErrorBanner() {
  const { saveError } = useStore();
  if (!saveError) return null;
  return (
    <View style={{ padding: 8, backgroundColor: colors.bg }}>
      <Banner tone="danger">No se pudieron guardar los cambios en el dispositivo: {saveError}</Banner>
    </View>
  );
}

export default function RootLayout() {
  return (
    <StoreProvider>
      <StatusBar style="dark" />
      <Gate>
        <SaveErrorBanner />
        <Stack screenOptions={{ headerTintColor: colors.primary, headerTitleStyle: { color: colors.text }, contentStyle: { backgroundColor: colors.bg } }}>
          <Stack.Screen name="(tabs)" options={{ headerShown: false, title: 'Inicio' }} />
          <Stack.Screen name="ingreso/[id]" options={{ title: 'Ingreso' }} />
          <Stack.Screen name="gasto/[id]" options={{ title: 'Gasto fijo' }} />
          <Stack.Screen name="cuota/[id]" options={{ title: 'Compra en cuotas' }} />
          <Stack.Screen name="deuda/[id]" options={{ title: 'Deuda o préstamo' }} />
          <Stack.Screen name="variable/[id]" options={{ title: 'Gasto variable' }} />
          <Stack.Screen name="saldo/[id]" options={{ title: 'Saldo' }} />
          <Stack.Screen name="cotizacion/[id]" options={{ title: 'Cotización del dólar' }} />
          <Stack.Screen name="convenio/[id]" options={{ title: 'Convenio / aumentos' }} />
          <Stack.Screen name="mes/[period]" options={{ title: 'Detalle del mes' }} />
        </Stack>
      </Gate>
    </StoreProvider>
  );
}
