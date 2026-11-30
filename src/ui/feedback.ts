/** Vibración suave al confirmar una acción (solo en el celular). */
import * as Haptics from 'expo-haptics';
import { LayoutAnimation, Platform } from 'react-native';

export function tap() {
  if (Platform.OS === 'web') return;
  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
}

export function success() {
  if (Platform.OS === 'web') return;
  void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
}

/** Anima el próximo cambio de diseño (desplegar o plegar una sección). */
export function animateNext() {
  try {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
  } catch {
    /* sin animaciones en esta plataforma */
  }
}
