import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Alert, Button, Field } from '../components/ui';
import { useAuth } from '../auth';
import { C } from '../theme';
import type { AuthStackParams } from '../navigation';

type Props = NativeStackScreenProps<AuthStackParams, 'Register'>;

/** Aturan sama dengan halaman daftar di web. */
function validasi(f: { full_name: string; phone: string; email: string; password: string }) {
  const e: Record<string, string> = {};
  if (f.full_name.trim().length < 2) e.full_name = 'Nama minimal 2 karakter';
  if (f.phone.trim().length < 8) e.phone = 'No. HP minimal 8 digit';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim())) e.email = 'Format email belum benar';
  if (f.password.length < 6) e.password = 'Password minimal 6 karakter';
  return e;
}

export default function RegisterScreen({ navigation }: Props) {
  const { daftar } = useAuth();
  const [form, setForm] = useState({ full_name: '', phone: '', email: '', password: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [kirim, setKirim] = useState(false);

  const set = (k: keyof typeof form) => (v: string) => setForm((f) => ({ ...f, [k]: v }));

  async function onSubmit() {
    setFormError(null);
    const e = validasi(form);
    setErrors(e);
    if (Object.keys(e).length > 0) return;

    setKirim(true);
    try {
      const pesan = await daftar(form);
      navigation.replace('Login', { email: form.email.trim(), pesan });
    } catch (err: any) {
      setFormError(err.message);
    } finally {
      setKirim(false);
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled">
        <View style={{ gap: 6 }}>
          <Text style={s.h1}>Buat akun ServiceGo</Text>
          <Text style={s.sub}>Satu akun untuk booking servis, menyimpan data kendaraan, dan melihat riwayat.</Text>
        </View>

        {formError ? <Alert message={formError} /> : null}

        <Field
          label="Nama lengkap"
          value={form.full_name}
          onChangeText={set('full_name')}
          placeholder="Nama sesuai KTP"
          error={errors.full_name}
        />
        <Field
          label="No. HP (WhatsApp)"
          value={form.phone}
          onChangeText={set('phone')}
          placeholder="08xxxxxxxxxx"
          keyboardType="phone-pad"
          hint="Dipakai bengkel untuk mengabari status servis."
          error={errors.phone}
        />
        <Field
          label="Email"
          value={form.email}
          onChangeText={set('email')}
          placeholder="nama@email.com"
          keyboardType="email-address"
          autoCapitalize="none"
          error={errors.email}
        />
        <Field
          label="Password"
          value={form.password}
          onChangeText={set('password')}
          placeholder="••••••••"
          secureTextEntry
          autoCapitalize="none"
          hint="Minimal 6 karakter."
          error={errors.password}
        />

        <Button label={kirim ? 'Sedang mendaftar…' : 'Buat akun'} onPress={onSubmit} loading={kirim} />

        <View style={s.footer}>
          <Text style={s.sub}>Sudah punya akun?</Text>
          <Pressable onPress={() => navigation.navigate('Login', {})} hitSlop={8}>
            <Text style={s.link}>Masuk di sini</Text>
          </Pressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  scroll: { padding: 24, gap: 16, flexGrow: 1, backgroundColor: C.bg },
  h1: { fontSize: 28, fontWeight: '800', color: C.ink, letterSpacing: -0.5 },
  sub: { fontSize: 15, color: C.sub, lineHeight: 21 },
  link: { fontSize: 14, color: C.blue, fontWeight: '700' },
  footer: { flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center', paddingTop: 4 }
});
