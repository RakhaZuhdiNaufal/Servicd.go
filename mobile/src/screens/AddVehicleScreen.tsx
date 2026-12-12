import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { api } from '../lib/api';
import type { Vehicle, VehicleType } from '../lib/types';
import { Alert, Button, Card, Field, KeyboardScreen } from '../components/ui';
import { C } from '../theme';
import type { AppStackParams } from '../navigation';

type Props = NativeStackScreenProps<AppStackParams, 'AddVehicle'>;

const TAHUN_INI = new Date().getFullYear();

export default function AddVehicleScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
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

  const motor = jenis === 'motor';

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <KeyboardScreen contentStyle={{ gap: 20 }}>
        {formError ? <Alert message={formError} /> : null}

        {/* Jenis kendaraan */}
        <View style={{ gap: 8 }}>
          <Text style={s.label}>Jenis kendaraan</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {(['mobil', 'motor'] as const).map((j) => (
              <Pressable
                key={j}
                onPress={() => setJenis(j)}
                accessibilityRole="radio"
                accessibilityState={{ selected: jenis === j }}
                style={[s.typeBtn, jenis === j && s.typeBtnOn]}
              >
                <Text style={[s.typeText, jenis === j && s.typeTextOn]}>{j === 'mobil' ? 'Mobil' : 'Motor'}</Text>
              </Pressable>
            ))}
          </View>
        </View>

        {/* Detail kendaraan */}
        <Card style={{ gap: 12, padding: 16 }}>
          <Field
            label="Plat nomor"
            value={form.plate_number}
            onChangeText={set('plate_number')}
            placeholder="B 1234 ABC"
            autoCapitalize="characters"
            error={errors.plate_number}
          />

          <View style={s.row}>
            <View style={s.col}>
              <Field
                label="Merk"
                value={form.brand}
                onChangeText={set('brand')}
                placeholder={motor ? 'Honda' : 'Toyota'}
                error={errors.brand}
              />
            </View>
            <View style={s.col}>
              <Field
                label="Model"
                value={form.model}
                onChangeText={set('model')}
                placeholder={motor ? 'Vario 160' : 'Avanza'}
                error={errors.model}
              />
            </View>
          </View>

          <View style={s.row}>
            <View style={s.col}>
              <Field
                label="Tahun"
                value={form.year}
                onChangeText={set('year')}
                placeholder={String(TAHUN_INI - 5)}
                keyboardType="number-pad"
                error={errors.year}
              />
            </View>
            <View style={s.col}>
              <Field
                label="Odometer (km)"
                value={form.last_odometer_km}
                onChangeText={set('last_odometer_km')}
                placeholder="0"
                keyboardType="number-pad"
                error={errors.last_odometer_km}
              />
            </View>
          </View>

          <Text style={s.hint}>Odometer terakhir boleh dikosongkan.</Text>
        </Card>
      </KeyboardScreen>

      {/* Bar simpan */}
      <View style={[s.footer, { paddingBottom: Math.max(14, insets.bottom + 10) }]}>
        <Button label={kirim ? 'Menyimpan…' : 'Simpan kendaraan'} onPress={onSubmit} loading={kirim} />
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  label: { fontSize: 13, color: C.sub },
  typeBtn: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 13,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: C.card
  },
  typeBtnOn: { borderWidth: 2, borderColor: C.blue },
  typeText: { fontSize: 13, fontWeight: '600', color: C.sub },
  typeTextOn: { color: C.blue },

  row: { flexDirection: 'row', gap: 8 },
  col: { flex: 1, minWidth: 0 },
  hint: { fontSize: 13, color: C.muted },

  footer: {
    backgroundColor: C.card,
    borderTopWidth: 1,
    borderTopColor: C.border,
    paddingHorizontal: 16,
    paddingTop: 12
  }
});
