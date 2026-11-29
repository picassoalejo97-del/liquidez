import React from 'react';
import { Text } from 'react-native';
import type { CreditCard } from '../domain/types';
import { Chips } from './components';
import { colors } from './theme';

/** Elegir una tarjeta (con opción "ninguna" si se pasa noneLabel). */
export function CardPicker({ cards, value, onChange, noneLabel, error, label = 'Tarjeta' }: {
  cards: CreditCard[]; value: string; onChange: (id: string) => void; noneLabel?: string; error?: string; label?: string;
}) {
  const options = [...cards.map((c) => ({ value: c.id, label: c.name })), ...(noneLabel ? [{ value: '', label: noneLabel }] : [])];
  return (
    <>
      <Chips label={label} value={value} onChange={onChange} options={options} />
      {error ? <Text style={{ color: colors.negative, marginTop: -8, marginBottom: 8 }}>{error}</Text> : null}
    </>
  );
}
