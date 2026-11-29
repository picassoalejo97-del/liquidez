import React from 'react';
import { useStore } from '../state/store';
import { Chips } from './components';

export function CurrencyToggle() {
  const { data, updateSettings } = useStore();
  return (
    <Chips
      options={[{ value: 'ARS', label: 'Ver en ARS' }, { value: 'USD', label: 'Ver en USD' }]}
      value={data.settings.displayCurrency}
      onChange={(c) => updateSettings({ displayCurrency: c })}
    />
  );
}
