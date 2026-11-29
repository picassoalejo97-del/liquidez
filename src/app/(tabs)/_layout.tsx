import { Tabs } from 'expo-router';
import React from 'react';
import { Text } from 'react-native';
import { SignOutButton } from '../../ui/SignOutButton';
import { colors } from '../../ui/theme';

function TabGlyph({ glyph, color }: { glyph: string; color: unknown }) {
  return <Text style={{ color: color as string, fontSize: 18 }}>{glyph}</Text>;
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
        headerTitleStyle: { color: colors.text },
        sceneStyle: { backgroundColor: colors.bg },
        headerRight: renderSignOut,
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Inicio', headerTitle: 'Mi liquidez', tabBarIcon: icon('⌂') }} />
      <Tabs.Screen name="ingresos" options={{ title: 'Ingresos', tabBarIcon: icon('↓') }} />
      <Tabs.Screen name="gastos" options={{ title: 'Gastos', tabBarIcon: icon('↑') }} />
      <Tabs.Screen name="proyeccion" options={{ title: 'Proyección', headerTitle: 'Proyección', tabBarIcon: icon('▦') }} />
      <Tabs.Screen name="supuestos" options={{ title: 'Supuestos', headerTitle: 'Saldos y supuestos', tabBarIcon: icon('⚙') }} />
    </Tabs>
  );
}
