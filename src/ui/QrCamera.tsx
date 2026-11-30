/** En la app de celular, escanear con la cámara todavía no está disponible (sí en la versión web). */
import React from 'react';

export const CAMERA_AVAILABLE = false;

export function QrCamera(_props: { onResult: (text: string) => void; onError: (msg: string) => void }): React.ReactElement | null {
  return null;
}
