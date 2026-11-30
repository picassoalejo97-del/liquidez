/** Escáner de QR con la cámara del dispositivo (versión web). */
import jsQR from 'jsqr';
import React, { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { Text } from './Text';
import { colors, spacing } from './theme';

export const CAMERA_AVAILABLE = typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;

export function QrCamera({ onResult, onError }: { onResult: (text: string) => void; onError: (msg: string) => void }) {
  const video = useRef<HTMLVideoElement | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let stream: MediaStream | null = null;
    let timer: ReturnType<typeof setInterval> | null = null;
    let done = false;
    const canvas = document.createElement('canvas');
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
        const v = video.current;
        if (!v || done) return;
        v.srcObject = stream;
        await v.play();
        setReady(true);
        timer = setInterval(() => {
          if (!v.videoWidth || done) return;
          const k = Math.min(1, 800 / Math.max(v.videoWidth, v.videoHeight));
          canvas.width = Math.round(v.videoWidth * k);
          canvas.height = Math.round(v.videoHeight * k);
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          if (!ctx) return;
          ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
          const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const code = jsQR(img.data, img.width, img.height, { inversionAttempts: 'dontInvert' });
          if (code?.data) {
            done = true;
            onResult(code.data);
          }
        }, 250);
      } catch (e) {
        const name = (e as { name?: string })?.name;
        onError(name === 'NotAllowedError' ? 'No hay permiso para usar la cámara. Habilitalo en el navegador o elegí el PDF o una foto.' : 'No se pudo abrir la cámara.');
      }
    })();
    return () => {
      done = true;
      if (timer) clearInterval(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [onResult, onError]);

  return (
    <View style={{ borderRadius: 18, overflow: 'hidden', backgroundColor: '#000', aspectRatio: 3 / 4, maxHeight: 460, width: '100%' }}>
      {React.createElement('video', { ref: video, muted: true, playsInline: true, autoPlay: true, style: { width: '100%', height: '100%', objectFit: 'cover' } })}
      <View pointerEvents="none" style={{ position: 'absolute', top: '20%', left: '20%', right: '20%', bottom: '20%', borderWidth: 3, borderColor: colors.accent, borderRadius: 18 }} />
      <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: spacing.md, alignItems: 'center' }}>
        <Text style={{ color: '#FFFFFF', fontWeight: '600', backgroundColor: 'rgba(0,0,0,0.45)', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, overflow: 'hidden' }}>
          {ready ? 'Apuntá al QR de la factura' : 'Abriendo la cámara…'}
        </Text>
      </View>
    </View>
  );
}
