/** Aviso breve ("Guardado") que aparece abajo y se va solo. */
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Platform, StyleSheet, View } from 'react-native';
import { Text } from './Text';
import { colors, spacing } from './theme';

type Listener = (msg: string) => void;
let listener: Listener | null = null;

export function toast(msg: string) {
  listener?.(msg);
}

export function ToastHost() {
  const [msg, setMsg] = useState<string | null>(null);
  const [opacity] = useState(() => new Animated.Value(0));
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    listener = (m) => {
      setMsg(m);
      if (timer.current) clearTimeout(timer.current);
      Animated.timing(opacity, { toValue: 1, duration: 160, useNativeDriver: Platform.OS !== 'web' }).start();
      timer.current = setTimeout(() => {
        Animated.timing(opacity, { toValue: 0, duration: 220, useNativeDriver: Platform.OS !== 'web' }).start(() => setMsg(null));
      }, 1800);
    };
    return () => { listener = null; };
  }, [opacity]);
  if (!msg) return null;
  return (
    <View pointerEvents="none" style={s.wrap}>
      <Animated.View accessibilityRole="alert" style={[s.toast, { opacity }]}>
        <Text style={s.text}>✓  {msg}</Text>
      </Animated.View>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, bottom: 100, alignItems: 'center' },
  toast: { backgroundColor: colors.text, borderRadius: 999, paddingVertical: 10, paddingHorizontal: spacing.lg },
  text: { color: colors.bg, fontWeight: '600', fontSize: 14 },
});
