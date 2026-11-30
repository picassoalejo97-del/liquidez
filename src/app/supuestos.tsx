import { Redirect } from 'expo-router';
import React from 'react';

/** Dirección anterior: la pantalla ahora se llama Parámetros. */
export default function SupuestosRedirect() {
  return <Redirect href="/parametros" />;
}
