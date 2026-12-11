import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { api } from '../lib/api';
import type { Vehicle, VehicleType } from '../lib/types';
import { Alert, Button, Choice, Field } from '../components/ui';
import { C } from '../theme';
import type { AppStackParams } from '../navigation';

type Props = NativeStackScreenProps<AppStackParams, 'AddVehicle'>;

const TAHUN_INI = new Date().getFullYear();

export default function AddVehicleScreen({ navigation }: Props) {
  const [form, setForm] = useState({ plate_number: '', brand: '', model: '', year: '', last_odometer_km: '' });
  const [jenis, setJenis] = useState<VehicleType>('mobil');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [kirim, setKirim] = useState(false);

  const set = (k: keyof typeof form) => (v: string) => setForm((f) => ({ ...f, [k]: v }));

  async function onSubmit() {
    setFormError(null);
    // Aturan sama dengan createVehicleSchema di packages/shared.
    const e: Record<string, string> = {};
    if (form.plate_number.trim().length < 3) e.plate_number = 'Plat nomor minimal 3 karakter';
    if (!form.brand.trim()) e.brand = 'Merk wajib diisi';
    if (!form.model.trim()) e.model = 'Model wajib diisi';
    const tahun = Number(form.year);
    if (!Number.isInteger(tahun) || tahun < 1950 || tahun > TAHUN_INI + 1) {
      e.year = `Tahun harus antara 1950 dan ${TAHUN_INI + 1}`;
    }
    const km = form.last_odometer_km.trim() === '' ? 0 : Number(form.last_odometer_km);
    if (!Number.isInteger(km) || km < 0) e.last_odometer_km = 'Odometer harus angka bulat, tidak negatif';
    setErrors(e);
    if (Object.keys(e).length > 0) return;

    setKirim(true);
    try {
      await api<Vehicle>('/api/v1/vehicles', {
        method: 'POST',
        body: {
          plate_number: form.plate_number.trim().toUpperCase(),
          brand: form.brand.trim(),
          model: form.model.trim(),
          year: tahun,
          vehicle_type: jenis,
          last_odometer_km: km
        }
      });
      // Layar booking memuat ulang daftar kendaraan saat kembali tampil.
      navigation.goBack();
    } catch (err: any) {
      setFormError(err.message);
    } finally {
      setKirim(false);
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled">
        <Text style={s.sub}>Data kendaraan dipakai bengkel untuk menyiapkan servis dan mencatat riwayatnya.</Text>

        {formError ? <Alert message={formError} /> : null}

        <View style={{ gap: 8 }}>
          <Text style={s.label}>Jenis kendaraan</Text>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            {(['mobil', 'motor'] as const).map((j) => (
              <View key={j} style={{ flex: 1 }}>
                <Choice title={j === 'mobil' ? '🚗 Mobil' : '🏍️ Motor'} selected={jenis === j} onPress={() => setJenis(j)} />
              </View>
            ))}
          </View>
        </View>

        <Field
          label="Plat nomor"
          value={form.plate_number}
          onChangeText={set('plate_number')}
          placeholder="B 1234 ABC"
          autoCapitalize="characters"
          error={errors.plate_number}
        />
        <Field label="Merk" value={form.brand} onChangeText={set('brand')} placeholder="Toyota" error={errors.brand} />
        <Field label="Model" value={form.model} onChangeText={set('model')} placeholder="Avanza" error={errors.model} />
        <Field
          label="Tahun"
          value={form.year}
          onChangeText={set('year')}
          placeholder={String(TAHUN_INI - 5)}
          keyboardType="number-pad"
          error={errors.year}
        />
        <Field
          label="Odometer terakhir (km)"
          value={form.last_odometer_km}
          onChangeText={set('last_odometer_km')}
          placeholder="0"
          keyboardType="number-pad"
          hint="Boleh dikosongkan."
          error={errors.last_odometer_km}
        />

        <Button label={kirim ? 'Menyimpan…' : 'Simpan kendaraan'} onPress={onSubmit} loading={kirim} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  scroll: { padding: 16, gap: 16, backgroundColor: C.bg, flexGrow: 1 },
  sub: { fontSize: 14, color: C.sub, lineHeight: 20 },
  label: { fontSize: 14, fontWeight: '600', color: C.ink }
});
