import { Tabs } from 'expo-router';
import React from 'react';
import { Text } from 'react-native';
import { SignOutButton } from '../../ui/SignOutButton';
import { colors } from '../../ui/theme';

function TabGlyph({ glyph, color }: { glyph: string; color: unknown }) {
  return <Text style={{ color: color as string, fontSize: 19, fontWeight: '600' }}>{glyph}</Text>;
}

const icon = (glyph: string) => {
  const TabIcon = ({ color }: { color: unknown }) => <TabGlyph glyph={glyph} color={color} />;
  TabIcon.displayName = `TabIcon(${glyph})`;
  return TabIcon;
};

const renderSignOut = () => <SignOutButton />;

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.muted,
        tabBarLabelStyle: { fontSize: 11, fontWeight: '600', marginBottom: 3 },
        tabBarStyle: {
          backgroundColor: colors.card,
          borderTopColor: colors.border,
          height: 64,
          paddingTop: 7,
          paddingBottom: 7,
        },
        headerStyle: { backgroundColor: colors.bg },
        headerTitleStyle: { color: colors.text, fontSize: 18, fontWeight: '700' },
        headerShadowVisible: false,
        sceneStyle: { backgroundColor: colors.bg },
        headerRight: renderSignOut,
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Inicio', headerTitle: 'Mi liquidez', tabBarIcon: icon('⌂') }} />
      <Tabs.Screen name="ingresos" options={{ title: 'Ingresos', tabBarIcon: icon('↙') }} />
      <Tabs.Screen name="gastos" options={{ title: 'Gastos', tabBarIcon: icon('↗') }} />
      <Tabs.Screen name="proyeccion" options={{ title: 'Proyección', headerTitle: 'Proyección', tabBarIcon: icon('▥') }} />
      <Tabs.Screen name="supuestos" options={{ title: 'Ajustes', headerTitle: 'Saldos y supuestos', tabBarIcon: icon('⚙') }} />
    </Tabs>
  );
}
