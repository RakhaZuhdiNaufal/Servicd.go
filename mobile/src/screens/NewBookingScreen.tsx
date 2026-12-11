import React, { useCallback, useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { api } from '../lib/api';
import { addDays, fmtRp, labelHari, todayWIB } from '../lib/format';
import type { Branch, Service, Slot, SlotResponse, Vehicle } from '../lib/types';
import { Alert, Button, Choice, ErrorBox, Field, Loading } from '../components/ui';
import { C } from '../theme';
import type { AppStackParams } from '../navigation';

type Props = NativeStackScreenProps<AppStackParams, 'NewBooking'>;

/** Durasi booking = total durasi layanan, minimal 30 menit (sama dengan rumus di server). */
const MIN_BOOKING_MINUTES = 30;
function bookingDuration(menit: number[]): number {
  const total = menit.reduce((s, m) => s + (m || MIN_BOOKING_MINUTES), 0);
  return Math.max(MIN_BOOKING_MINUTES, total);
}

/** 14 hari ke depan mulai hari ini (WIB). */
const HARI = Array.from({ length: 14 }, (_, i) => addDays(todayWIB(), i));

export default function NewBookingScreen({ navigation }: Props) {
  const [vehicles, setVehicles] = useState<Vehicle[] | null>(null);
  const [services, setServices] = useState<Service[] | null>(null);
  const [branches, setBranches] = useState<Branch[] | null>(null);
  const [muatError, setMuatError] = useState<string | null>(null);

  const [vehicleId, setVehicleId] = useState<string | null>(null);
  const [serviceIds, setServiceIds] = useState<string[]>([]);
  const [branchId, setBranchId] = useState<string | null>(null);
  const [tanggal, setTanggal] = useState(HARI[0]);
  const [slot, setSlot] = useState<Slot | null>(null);
  const [keluhan, setKeluhan] = useState('');
  const [promo, setPromo] = useState('');

  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [slotError, setSlotError] = useState<string | null>(null);
  const [kirim, setKirim] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const muatAwal = useCallback(async () => {
    setMuatError(null);
    try {
      const [v, s, b] = await Promise.all([
        api<Vehicle[]>('/api/v1/vehicles'),
        api<Service[]>('/api/v1/services', { auth: false }),
        api<Branch[]>('/api/v1/branches', { auth: false })
      ]);
      setVehicles(v);
      setServices(s);
      setBranches(b);
      setVehicleId((cur) => cur ?? v[0]?.id ?? null);
      setBranchId((cur) => cur ?? b[0]?.id ?? null);
    } catch (e: any) {
      setMuatError(e.message);
    }
  }, []);

  // Dimuat ulang saat kembali dari layar tambah kendaraan, supaya kendaraan baru langsung muncul.
  useFocusEffect(
    useCallback(() => {
      muatAwal();
    }, [muatAwal])
  );

  const durasi = bookingDuration(
    (services ?? []).filter((s) => serviceIds.includes(s.id)).map((s) => s.duration_minutes)
  );

  // Slot bergantung pada cabang, tanggal, dan durasi layanan yang dipilih.
  useEffect(() => {
    if (!branchId) return;
    let batal = false;
    setSlots(null);
    setSlotError(null);
    setSlot(null);
    api<SlotResponse>(
      `/api/v1/bookings/available-slots?date=${tanggal}&branch_id=${branchId}&duration_minutes=${durasi}`,
      { auth: false }
    )
      .then((r) => {
        if (!batal) setSlots(r.slots);
      })
      .catch((e: any) => {
        if (!batal) setSlotError(e.message);
      });
    return () => {
      batal = true;
    };
  }, [branchId, tanggal, durasi]);

  function toggleService(id: string) {
    setServiceIds((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));
  }

  const subtotal = (services ?? [])
    .filter((s) => serviceIds.includes(s.id))
    .reduce((sum, s) => sum + Number(s.price), 0);

  async function onSubmit() {
    setFormError(null);
    if (!vehicleId) return setFormError('Pilih kendaraan dulu.');
    if (serviceIds.length === 0) return setFormError('Pilih minimal 1 layanan.');
    if (!slot) return setFormError('Pilih jam servis dulu.');

    setKirim(true);
    try {
      const booking = await api<{ id: string }>('/api/v1/bookings', {
        method: 'POST',
        body: {
          vehicle_id: vehicleId,
          service_ids: serviceIds,
          scheduled_at: slot.scheduled_at,
          branch_id: branchId,
          complaint_notes: keluhan.trim() || null,
          promo_code: promo.trim() || null
        }
      });
      navigation.replace('BookingDetail', { id: booking.id });
    } catch (e: any) {
      setFormError(e.message);
      // Slot bisa saja baru penuh diambil orang lain: muat ulang pilihannya.
      if (e.status === 409) setSlot(null);
    } finally {
      setKirim(false);
    }
  }

  if (muatError) return <View style={{ padding: 16 }}><ErrorBox message={muatError} onRetry={muatAwal} /></View>;
  if (!vehicles || !services || !branches) return <Loading text="Menyiapkan form booking…" />;

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled">
        {/* 1. Kendaraan */}
        <Langkah no={1} judul="Kendaraan">
          {vehicles.length === 0 ? (
            <Text style={s.kosong}>Belum ada kendaraan terdaftar. Tambahkan dulu satu kendaraan.</Text>
          ) : (
            <View style={{ gap: 8 }}>
              {vehicles.map((v) => (
                <Choice
                  key={v.id}
                  title={`${v.brand} ${v.model}`}
                  subtitle={`${v.plate_number} · ${v.vehicle_type} · ${v.year}`}
                  selected={vehicleId === v.id}
                  onPress={() => setVehicleId(v.id)}
                />
              ))}
            </View>
          )}
          <Button label="+ Tambah kendaraan" variant="outline" onPress={() => navigation.navigate('AddVehicle')} />
        </Langkah>

        {/* 2. Layanan */}
        <Langkah no={2} judul="Layanan" catatan="Bisa pilih lebih dari satu">
          <View style={{ gap: 8 }}>
            {services.map((sv) => (
              <Choice
                key={sv.id}
                title={sv.name}
                subtitle={`${sv.duration_minutes} menit${sv.description ? ` · ${sv.description}` : ''}`}
                right={fmtRp(sv.price)}
                selected={serviceIds.includes(sv.id)}
                onPress={() => toggleService(sv.id)}
              />
            ))}
          </View>
          {serviceIds.length > 0 && (
            <View style={s.subtotal}>
              <Text style={s.subtotalLabel}>Estimasi ({serviceIds.length} layanan · {durasi} menit)</Text>
              <Text style={s.subtotalNilai}>{fmtRp(subtotal)}</Text>
            </View>
          )}
        </Langkah>

        {/* 3. Cabang */}
        <Langkah no={3} judul="Cabang bengkel">
          <View style={{ gap: 8 }}>
            {branches.map((b) => (
              <Choice
                key={b.id}
                title={b.name}
                subtitle={b.address}
                selected={branchId === b.id}
                onPress={() => setBranchId(b.id)}
              />
            ))}
          </View>
        </Langkah>

        {/* 4. Jadwal */}
        <Langkah no={4} judul="Jadwal">
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {HARI.map((d) => {
              const { hari, tanggal: tgl } = labelHari(d);
              const aktif = d === tanggal;
              return (
                <Pressable key={d} onPress={() => setTanggal(d)} style={[s.hari, aktif && s.hariOn]}>
                  <Text style={[s.hariNama, aktif && { color: '#fff' }]}>{hari}</Text>
                  <Text style={[s.hariTgl, aktif && { color: '#fff' }]}>{tgl}</Text>
                </Pressable>
              );
            })}
          </ScrollView>

          <View style={{ marginTop: 14 }}>
            {slotError ? (
              <Alert message={slotError} />
            ) : !slots ? (
              <Text style={s.kosong}>Mengecek jam yang tersedia…</Text>
            ) : (
              <View style={s.slotGrid}>
                {slots.map((sl) => {
                  const aktif = slot?.time === sl.time;
                  return (
                    <Pressable
                      key={sl.time}
                      disabled={!sl.is_available}
                      onPress={() => setSlot(sl)}
                      style={[s.slot, aktif && s.slotOn, !sl.is_available && s.slotMati]}
                    >
                      <Text style={[s.slotJam, aktif && { color: '#fff' }, !sl.is_available && { color: C.muted }]}>
                        {sl.time}
                      </Text>
                      <Text style={[s.slotSisa, aktif && { color: '#DBEAFE' }]}>
                        {sl.is_available ? `sisa ${sl.available}` : 'penuh'}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            )}
          </View>
        </Langkah>

        {/* 5. Keluhan & promo */}
        <Langkah no={5} judul="Keterangan">
          <Field
            label="Keluhan (opsional)"
            value={keluhan}
            onChangeText={setKeluhan}
            placeholder="Contoh: rem bunyi saat ngerem pelan"
            multiline
            style={{ minHeight: 90, paddingTop: 12, textAlignVertical: 'top' }}
          />
          <Field
            label="Kode promo (opsional)"
            value={promo}
            onChangeText={setPromo}
            placeholder="SERVIS10"
            autoCapitalize="characters"
            hint="Potongan dihitung server saat booking dibuat."
          />
        </Langkah>

        {formError ? <Alert message={formError} /> : null}

        <Button
          label={kirim ? 'Mengirim booking…' : 'Buat booking'}
          onPress={onSubmit}
          loading={kirim}
          disabled={!vehicleId || serviceIds.length === 0 || !slot}
        />
        <View style={{ height: 24 }} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function Langkah({
  no,
  judul,
  catatan,
  children
}: {
  no: number;
  judul: string;
  catatan?: string;
  children: React.ReactNode;
}) {
  return (
    <View style={s.langkah}>
      <View style={s.langkahHead}>
        <View style={s.no}>
          <Text style={s.noText}>{no}</Text>
        </View>
        <Text style={s.judul}>{judul}</Text>
        {catatan ? <Text style={s.catatan}>{catatan}</Text> : null}
      </View>
      <View style={{ gap: 12 }}>{children}</View>
    </View>
  );
}

const s = StyleSheet.create({
  scroll: { padding: 16, gap: 14, backgroundColor: C.bg },
  langkah: { borderRadius: 18, borderWidth: 1, borderColor: C.border, backgroundColor: C.card, padding: 16, gap: 12 },
  langkahHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  no: { width: 24, height: 24, borderRadius: 12, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center' },
  noText: { color: '#fff', fontSize: 13, fontWeight: '700' },
  judul: { fontSize: 17, fontWeight: '700', color: C.ink },
  catatan: { fontSize: 12, color: C.muted },
  kosong: { fontSize: 14, color: C.sub, lineHeight: 20 },

  subtotal: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: C.badgeBg,
    borderRadius: 12,
    padding: 12
  },
  subtotalLabel: { fontSize: 13, color: C.badgeInk, flex: 1 },
  subtotalNilai: { fontSize: 16, fontWeight: '800', color: C.badgeInk },

  hari: { borderWidth: 1, borderColor: C.border, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10, alignItems: 'center' },
  hariOn: { backgroundColor: C.ink, borderColor: C.ink },
  hariNama: { fontSize: 12, color: C.sub },
  hariTgl: { fontSize: 14, fontWeight: '700', color: C.ink },

  slotGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  slot: { borderWidth: 1.5, borderColor: C.border, borderRadius: 12, paddingVertical: 10, paddingHorizontal: 14, alignItems: 'center', minWidth: 86 },
  slotOn: { backgroundColor: C.blue, borderColor: C.blue },
  slotMati: { backgroundColor: '#F1F5F9', borderColor: '#F1F5F9' },
  slotJam: { fontSize: 15, fontWeight: '700', color: C.ink },
  slotSisa: { fontSize: 11, color: C.muted, marginTop: 1 }
});
