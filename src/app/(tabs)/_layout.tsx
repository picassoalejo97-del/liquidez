import Feather from '@expo/vector-icons/Feather';
import { Tabs } from 'expo-router';
import React from 'react';
import { AccountMenu } from '../../ui/AccountMenu';
import { Logo } from '../../ui/Logo';
import { colors, headerTitleStyle } from '../../ui/theme';

type FeatherName = React.ComponentProps<typeof Feather>['name'];

const icon = (name: FeatherName) => {
  const TabIcon = ({ color, size }: { color: unknown; size: number }) => <Feather name={name} size={size - 2} color={color as string} />;
  TabIcon.displayName = `TabIcon(${name})`;
  return TabIcon;
};

const renderAccount = () => <AccountMenu />;
const renderLogo = () => <Logo size={26} />;

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: { backgroundColor: colors.card, borderTopColor: colors.border },
        tabBarLabelStyle: { fontFamily: 'Inter_600SemiBold', fontSize: 11 },
        headerStyle: { backgroundColor: colors.card },
        headerShadowVisible: false,
        headerTitleStyle,
        sceneStyle: { backgroundColor: colors.bg },
        headerRight: renderAccount,
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Inicio', headerTitle: renderLogo, tabBarIcon: icon('home') }} />
      <Tabs.Screen name="ingresos" options={{ title: 'Ingresos', tabBarIcon: icon('arrow-down-circle') }} />
      <Tabs.Screen name="gastos" options={{ title: 'Gastos', tabBarIcon: icon('arrow-up-circle') }} />
      <Tabs.Screen name="proyeccion" options={{ title: 'Proyección', headerTitle: 'Proyección', tabBarIcon: icon('bar-chart-2') }} />
      <Tabs.Screen name="parametros" options={{ title: 'Parámetros', headerTitle: 'Parámetros', tabBarIcon: icon('sliders') }} />
    </Tabs>
  );
}
