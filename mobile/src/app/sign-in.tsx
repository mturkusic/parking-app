
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { supabase } from '@/lib/supabase';
import { tokens as t } from '@/theme/tokens';
import { Banner, Button, Input, T } from '@/theme/ui';
import { BrandHeader } from '@/components/BrandHeader';
// unutar return(...) iznad forme za prijavu:
<BrandHeader size="lg" subtitle="Parking Tuzla" />


function authMessage(message: string): string {
  if (/invalid login credentials/i.test(message)) return 'Pogrešan e-mail ili lozinka.';
  if (/already registered|already been registered/i.test(message)) {
    return 'Nalog s tim e-mailom već postoji. Prijavi se.';
  }
  if (/email not confirmed/i.test(message)) {
    return 'E-mail još nije potvrđen. Otvori poruku koju smo ti poslali.';
  }
  if (/rate limit|too many/i.test(message)) return 'Previše pokušaja. Pričekaj malo.';
  if (/network|fetch/i.test(message)) return 'Nema veze sa serverom. Provjeri internet.';
  return 'Prijava nije uspjela. Pokušaj ponovo.';
}

export default function SignIn() {
  const insets = useSafeAreaInsets();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const submit = async () => {
    setError(null);
    setInfo(null);
    const e = email.trim();
    if (!/^\S+@\S+\.\S+$/.test(e)) return setError('Upiši ispravan e-mail.');
    if (password.length < 8) return setError('Lozinka mora imati najmanje 8 znakova.');

    setBusy(true);
    try {
      if (mode === 'login') {
        const { error: err } = await supabase.auth.signInWithPassword({ email: e, password });
        if (err) setError(authMessage(err.message));
      } else {
        const { data, error: err } = await supabase.auth.signUp({ email: e, password });
        if (err) setError(authMessage(err.message));
        else if (!data.session) {
          setInfo('Poslali smo ti e-mail za potvrdu. Otvori poruku, pa se vrati i prijavi.');
          setMode('login');
        }
      }
    } catch {
      setError('Nema veze sa serverom. Provjeri internet.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: t.color.bg }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          padding: t.space[6],
          paddingTop: insets.top + t.space[8],
          paddingBottom: insets.bottom + t.space[6],
        }}
      >
        <T v="xl" color={t.color.accent} style={{ marginBottom: t.space[2] }}>
          Parking
        </T>
        <T v="base" color={t.color['text-muted']} style={{ marginBottom: t.space[6] }}>
          {mode === 'login' ? 'Prijavi se da počneš parkirati.' : 'Napravi nalog, traje minut.'}
        </T>

        {error ? <Banner tone="danger">{error}</Banner> : null}
        {info ? <Banner tone="success">{info}</Banner> : null}

        <Input
          label="E-mail"
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          textContentType="emailAddress"
        />
        <Input
          label="Lozinka (najmanje 8 znakova)"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoCapitalize="none"
          autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
          textContentType={mode === 'login' ? 'password' : 'newPassword'}
          onSubmitEditing={submit}
        />

        <Button
          title={mode === 'login' ? 'Prijavi se' : 'Napravi nalog'}
          onPress={submit}
          loading={busy}
          size="lg"
        />
        <View style={{ height: t.space[3] }} />
        <Button
          title={mode === 'login' ? 'Nemam nalog' : 'Već imam nalog'}
          variant="ghost"
          onPress={() => {
            setMode(mode === 'login' ? 'register' : 'login');
            setError(null);
            setInfo(null);
          }}
        />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
