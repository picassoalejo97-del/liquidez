import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React from 'react';
import { View } from 'react-native';
import { isCloudConfigured } from '../cloud/supabase';
import { AuthProvider, useAuth } from '../state/auth';
import { StoreProvider, useStore } from '../state/store';
import { AuthScreen, NewPasswordScreen } from '../ui/auth/AuthScreen';
import { Banner, Button, Card, Loading, Muted, Screen, Title } from '../ui/components';
import { colors, headerTitleStyle, isDark } from '../ui/theme';
import { useFonts } from 'expo-font';
import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold, SpaceGrotesk_500Medium, SpaceGrotesk_600SemiBold, SpaceGrotesk_700Bold } from '../ui/Text';
import { ToastHost } from '../ui/Toast';


function DataGate({ children }: { children: React.ReactNode }) {
  const { status, error, retryLoad } = useStore();
  const { signOut } = useAuth();
  if (status === 'loading') return <Loading text="Cargando tus datos…" />;
  if (status === 'error') {
    return (
      <Screen>
        <Card>
          <Title>No pudimos cargar tus datos</Title>
          <Muted>Revisá tu conexión a internet y volvé a intentar.</Muted>
          <Muted style={{ fontSize: 12, marginTop: 4 }}>Detalle: {error}</Muted>
          <View style={{ height: 12 }} />
          <Button title="Reintentar" onPress={retryLoad} />
          <View style={{ height: 8 }} />
          <Button variant="ghost" title="Cerrar sesión" onPress={() => { void signOut(); }} />
        </Card>
      </Screen>
    );
  }
  return <>{children}</>;
}

function SyncBanner() {
  const { syncStatus, syncError, syncNow } = useStore();
  if (syncStatus !== 'pending' || !syncError) return null;
  return (
    <View style={{ padding: 8, backgroundColor: colors.bg }}>
      <Banner tone="warning" action={<Button small variant="secondary" title="Reintentar" onPress={syncNow} />}>
        Sin conexión con el servidor: tus cambios quedan guardados en este dispositivo y se subirán cuando vuelva la conexión.
      </Banner>
    </View>
  );
}

function AppStack() {
  return (
    <Stack screenOptions={{ headerTintColor: colors.primary, headerTitleStyle, headerStyle: { backgroundColor: colors.card }, headerShadowVisible: false, contentStyle: { backgroundColor: colors.bg } }}>
      <Stack.Screen name="(tabs)" options={{ headerShown: false, title: 'Inicio' }} />
      <Stack.Screen name="ingreso/[id]" options={{ title: 'Ingreso' }} />
      <Stack.Screen name="gasto/[id]" options={{ title: 'Gasto fijo' }} />
      <Stack.Screen name="cuota/[id]" options={{ title: 'Compra en cuotas' }} />
      <Stack.Screen name="deuda/[id]" options={{ title: 'Deuda o préstamo' }} />
      <Stack.Screen name="variable/[id]" options={{ title: 'Gasto variable' }} />
      <Stack.Screen name="saldo/[id]" options={{ title: 'Saldo' }} />
      <Stack.Screen name="cotizacion/[casa]" options={{ title: "Cotización del dólar" }} />
      <Stack.Screen name="convenio/[id]" options={{ title: 'Convenio / aumentos' }} />
      <Stack.Screen name="mes/[period]" options={{ title: 'Detalle del mes' }} />
      <Stack.Screen name="importar-resumen" options={{ title: 'Importar resumen' }} />
      <Stack.Screen name="tarjeta/[id]" options={{ title: 'Tarjeta' }} />
      <Stack.Screen name="consumo/[id]" options={{ title: 'Consumo en un pago' }} />
      <Stack.Screen name="suscripcion/[id]" options={{ title: 'Suscripción' }} />
      <Stack.Screen name="este-mes" options={{ title: 'Este mes' }} />
      <Stack.Screen name="saldos" options={{ title: 'Actualizar saldos' }} />
      <Stack.Screen name="permitir" options={{ title: '¿Me lo puedo permitir?' }} />
      <Stack.Screen name="cuenta" options={{ title: 'Cuenta y datos' }} />
      <Stack.Screen name="factura" options={{ title: 'Escanear factura' }} />
      <Stack.Screen name="supuestos" options={{ headerShown: false }} />
    </Stack>
  );
}

function Root() {
  const { status, session, recovering } = useAuth();
  if (status === 'loading') return <Loading text="Abriendo LIQUI…" />;
  if (recovering) return <NewPasswordScreen />;
  if (status === 'signed-out' || !session) return <AuthScreen />;
  return (
    <StoreProvider key={session.user.id} userId={session.user.id}>
      <DataGate>
        <SyncBanner />
        <AppStack />
      </DataGate>
    </StoreProvider>
  );
}

function NotConfigured() {
  return (
    <Screen>
      <Card>
        <Title>Falta configurar el servidor</Title>
        <Muted>
          Esta versión de la app se compiló sin los datos de Supabase. Definí EXPO_PUBLIC_SUPABASE_URL y
          EXPO_PUBLIC_SUPABASE_ANON_KEY (ver .env.example y el README) y volvé a compilar.
        </Muted>
      </Card>
    </Screen>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold, SpaceGrotesk_500Medium, SpaceGrotesk_600SemiBold, SpaceGrotesk_700Bold,
  });
  // Si las fuentes no cargan, se sigue con las del sistema.
  if (!fontsLoaded && !fontError) return <View style={{ flex: 1, backgroundColor: colors.bg }} />;
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      {isCloudConfigured ? (
        <AuthProvider>
          <Root />
        </AuthProvider>
      ) : (
        <NotConfigured />
      )}
      <ToastHost />
    </View>
  );
}
