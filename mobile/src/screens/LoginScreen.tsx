import React, { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Alert, Button, Field, KeyboardScreen } from '../components/ui';
import { useAuth } from '../auth';
import { C } from '../theme';
import type { AuthStackParams } from '../navigation';

type Props = NativeStackScreenProps<AuthStackParams, 'Login'>;

export default function LoginScreen({ route, navigation }: Props) {
  const { masuk } = useAuth();
  const [email, setEmail] = useState(route.params?.email ?? '');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sukses] = useState<string | null>(route.params?.pesan ?? null);
  const [kirim, setKirim] = useState(false);

  async function onSubmit() {
    setError(null);
    if (!email.trim() || !password) {
      setError('Email dan password wajib diisi.');
      return;
    }
    setKirim(true);
    try {
      await masuk(email, password);
      // Berhasil: AuthProvider mengganti stack ke layar utama.
    } catch (e: any) {
      setError(e.message);
    } finally {
      setKirim(false);
    }
  }

  return (
    <KeyboardScreen hasHeader={false} centerContent contentStyle={{ paddingHorizontal: 24, gap: 18 }}>
        <View style={{ gap: 8 }}>
          <Image source={require('../../assets/splash-icon.png')} style={{ width: 150, height: 48 }} resizeMode="contain" />
          <Text style={s.h1}>Masuk ke akun kamu</Text>
          <Text style={s.sub}>Booking servis, lihat status, dan bayar dari HP.</Text>
        </View>

        {sukses ? (
          <View style={s.ok}>
            <Text style={s.okText}>{sukses}</Text>
          </View>
        ) : null}
        {error ? <Alert message={error} /> : null}

        <Field
          label="Email"
          value={email}
          onChangeText={setEmail}
          placeholder="nama@email.com"
          keyboardType="email-address"
          autoCapitalize="none"
          autoComplete="email"
        />

        <Field
          label="Password"
          value={password}
          onChangeText={setPassword}
          placeholder="••••••••"
          passwordToggle
          autoCapitalize="none"
        />

        <Button label={kirim ? 'Sedang masuk…' : 'Masuk'} onPress={onSubmit} loading={kirim} />

        <View style={s.footer}>
          <Text style={s.sub}>Belum punya akun?</Text>
          <Pressable onPress={() => navigation.navigate('Register')} hitSlop={8}>
            <Text style={[s.link, { fontWeight: '700' }]}>Daftar di sini</Text>
          </Pressable>
        </View>
      </KeyboardScreen>
  );
}

const s = StyleSheet.create({
  brand: { fontSize: 14, fontWeight: '800', letterSpacing: 2, color: C.accent },
  h1: { fontSize: 30, fontWeight: '800', color: C.ink, letterSpacing: -0.5 },
  sub: { fontSize: 15, color: C.sub, lineHeight: 21 },
  link: { fontSize: 14, color: C.blue, fontWeight: '600' },
  ok: { borderWidth: 1, borderColor: '#BBF7D0', backgroundColor: '#F0FDF4', borderRadius: 12, padding: 12 },
  okText: { color: '#166534', fontSize: 14, lineHeight: 20 },
  footer: { flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center', paddingTop: 8 }
});
