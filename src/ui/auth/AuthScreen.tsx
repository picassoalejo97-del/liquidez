import React, { useState } from 'react';
import { View } from 'react-native';
import { Text } from '../Text';
import { authErrorMessage, useAuth } from '../../state/auth';
import { Banner, Button, Card, Field, Muted, Screen, Title } from '../components';
import { colors, spacing, fonts } from '../theme';
import { LogoMark } from '../Logo';

type Mode = 'login' | 'signup' | 'reset';

export const MIN_PASSWORD = 8;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function AuthScreen() {
  const { signIn, signUp, sendPasswordReset } = useAuth();
  const [mode, setMode] = useState<Mode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [password2, setPassword2] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<string>();

  const go = (m: Mode) => {
    setMode(m);
    setError(undefined);
    setNotice(undefined);
    setPassword('');
    setPassword2('');
  };

  const submit = async () => {
    setError(undefined);
    setNotice(undefined);
    if (!EMAIL_RE.test(email.trim())) return setError('Ingresá un email válido.');
    if (mode !== 'reset' && !password) return setError('Ingresá tu contraseña.');
    if (mode === 'signup') {
      if (password.length < MIN_PASSWORD) return setError(`La contraseña tiene que tener al menos ${MIN_PASSWORD} caracteres.`);
      if (password !== password2) return setError('Las contraseñas no coinciden.');
    }
    setBusy(true);
    try {
      if (mode === 'login') {
        await signIn(email, password);
      } else if (mode === 'signup') {
        const active = await signUp(email, password);
        if (!active) {
          go('login');
          setNotice(`Te enviamos un email a ${email.trim()} para confirmar tu cuenta. Después de confirmarla, iniciá sesión.`);
        }
      } else {
        await sendPasswordReset(email);
        setNotice('Si existe una cuenta con ese email, te llegará un link para elegir una nueva contraseña.');
      }
    } catch (e) {
      setError(authErrorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const title = { login: 'Iniciar sesión', signup: 'Crear cuenta', reset: 'Recuperar contraseña' }[mode];
  const action = { login: 'Entrar', signup: 'Crear cuenta', reset: 'Enviar link' }[mode];

  return (
    <Screen>
      <View style={{ alignItems: 'center', marginTop: spacing.xl, marginBottom: spacing.md }}>
        <LogoMark size={64} />
        <Text style={{ fontFamily: fonts.display, fontSize: 34, fontWeight: '700', letterSpacing: 1, color: colors.text, marginTop: spacing.md }}>LIQUI</Text>
        <Text style={{ fontFamily: fonts.display, fontSize: 18, fontWeight: '500', color: colors.primary, marginTop: 2 }}>Tu plata, mes a mes. Sin sorpresas.</Text>
        <Muted style={{ textAlign: 'center', marginTop: 6 }}>Cuánto te queda hasta cobrar y cómo vienen los próximos meses.</Muted>
      </View>
      {notice ? <Banner tone="info">{notice}</Banner> : null}
      <Card>
        <Title>{title}</Title>
        <Field
          label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" autoCorrect={false}
          keyboardType="email-address" autoComplete="email" textContentType="emailAddress" placeholder="tu@email.com"
        />
        {mode !== 'reset' ? (
          <Field
            label="Contraseña" value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none"
            autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
            textContentType={mode === 'signup' ? 'newPassword' : 'password'}
            hint={mode === 'signup' ? `Mínimo ${MIN_PASSWORD} caracteres.` : undefined}
            onSubmitEditing={mode === 'login' ? submit : undefined}
          />
        ) : null}
        {mode === 'signup' ? (
          <Field label="Repetí la contraseña" value={password2} onChangeText={setPassword2} secureTextEntry autoCapitalize="none"
            autoComplete="new-password" textContentType="newPassword" onSubmitEditing={submit} />
        ) : null}
        {error ? <Text style={{ color: colors.negative, marginBottom: spacing.sm }}>{error}</Text> : null}
        <Button title={busy ? 'Un momento…' : action} onPress={submit} disabled={busy} />
        <View style={{ marginTop: spacing.md, gap: 4 }}>
          {mode === 'login' ? (
            <>
              <Button variant="ghost" title="¿No tenés cuenta? Creá una" onPress={() => go('signup')} />
              <Button variant="ghost" title="Olvidé mi contraseña" onPress={() => go('reset')} />
            </>
          ) : (
            <Button variant="ghost" title="Volver a iniciar sesión" onPress={() => go('login')} />
          )}
        </View>
      </Card>
      <Muted style={{ textAlign: 'center', fontSize: 12 }}>
        Tus datos se guardan en tu cuenta y solo vos podés verlos. No conectamos bancos ni cuentas.
      </Muted>
    </Screen>
  );
}

export function NewPasswordScreen() {
  const { updatePassword, signOut } = useAuth();
  const [password, setPassword] = useState('');
  const [password2, setPassword2] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const submit = async () => {
    setError(undefined);
    if (password.length < MIN_PASSWORD) return setError(`La contraseña tiene que tener al menos ${MIN_PASSWORD} caracteres.`);
    if (password !== password2) return setError('Las contraseñas no coinciden.');
    setBusy(true);
    try {
      await updatePassword(password);
    } catch (e) {
      setError(authErrorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <Card style={{ marginTop: spacing.xl }}>
        <Title>Elegí una nueva contraseña</Title>
        <Field label="Nueva contraseña" value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none"
          autoComplete="new-password" textContentType="newPassword" hint={`Mínimo ${MIN_PASSWORD} caracteres.`} />
        <Field label="Repetí la contraseña" value={password2} onChangeText={setPassword2} secureTextEntry autoCapitalize="none"
          autoComplete="new-password" textContentType="newPassword" onSubmitEditing={submit} />
        {error ? <Text style={{ color: colors.negative, marginBottom: spacing.sm }}>{error}</Text> : null}
        <Button title={busy ? 'Guardando…' : 'Guardar contraseña'} onPress={submit} disabled={busy} />
        <View style={{ marginTop: spacing.sm }}>
          <Button variant="ghost" title="Cancelar" onPress={() => { void signOut(); }} />
        </View>
      </Card>
    </Screen>
  );
}
