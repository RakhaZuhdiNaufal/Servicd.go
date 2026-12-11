import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../lib/api';
import {
  buildDiagnosticRecommendationFromPath,
  type DiagnosticPathEntry
} from '../lib/diagnostic';
import { addDays, fmtDate, fmtRp, labelHari, todayWIB } from '../lib/format';
import type { Branch, Service, Slot, SlotResponse, Vehicle } from '../lib/types';
import { Alert, Button, Card, Choice, ErrorBox, Field, Loading } from '../components/ui';
import { DiagnosticQuiz } from '../components/DiagnosticQuiz';
import { C } from '../theme';
import type { AppStackParams } from '../navigation';

type Props = NativeStackScreenProps<AppStackParams, 'NewBooking'>;

const MIN_BOOKING_MINUTES = 30;
function bookingDuration(menit: number[]): number {
  const total = menit.reduce((s, m) => s + (m || MIN_BOOKING_MINUTES), 0);
  return Math.max(MIN_BOOKING_MINUTES, total);
}

const HARI = Array.from({ length: 14 }, (_, i) => addDays(todayWIB(), i));

const STEPS = [
  { no: 1, title: 'Pilih Kendaraan', sub: 'Pilih mobil atau motor yang akan diservis.' },
  { no: 2, title: 'Cek Kondisi', sub: 'Jawab survei singkat untuk rekomendasi layanan.' },
  { no: 3, title: 'Pilih Layanan', sub: 'Pilih satu atau lebih layanan bengkel.' },
  { no: 4, title: 'Jadwal Servis', sub: 'Tentukan tanggal dan jam kedatangan di ServiceGo Depok.' },
  { no: 5, title: 'Konfirmasi', sub: 'Tambahkan keluhan atau kode promo lalu kirim booking.' }
] as const;

export default function NewBookingScreen({ navigation, route }: Props) {
  const insets = useSafeAreaInsets();
  const safeSide = Math.max(16, insets.left + 12, insets.right + 12);
  const safeBottom = Math.max(16, insets.bottom + 10);

  const [step, setStep] = useState(1);
  const [vehicles, setVehicles] = useState<Vehicle[] | null>(null);
  const [services, setServices] = useState<Service[] | null>(null);
  const [branches, setBranches] = useState<Branch[] | null>(null);
  const [muatError, setMuatError] = useState<string | null>(null);

  const [vehicleId, setVehicleId] = useState<string | null>(null);
  // Layanan yang sudah dicentang di halaman Harga layanan ikut terbawa ke sini.
  const [serviceIds, setServiceIds] = useState<string[]>(route.params?.services ?? []);
  const [branchId, setBranchId] = useState<string | null>(null);
  const [tanggal, setTanggal] = useState(HARI[0]);
  const [slot, setSlot] = useState<Slot | null>(null);
  const [keluhan, setKeluhan] = useState('');
  const [promo, setPromo] = useState('');

  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [slotError, setSlotError] = useState<string | null>(null);
  const [kirim, setKirim] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [diagPath, setDiagPath] = useState<DiagnosticPathEntry[]>([]);
  const [diagCompleted, setDiagCompleted] = useState(false);
  const [diagSkipped, setDiagSkipped] = useState(false);
  const [diagAnalyzing, setDiagAnalyzing] = useState(false);
  const [showAllServices, setShowAllServices] = useState(false);
  const analyzeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (analyzeTimer.current) clearTimeout(analyzeTimer.current);
    };
  }, []);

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

  useFocusEffect(
    useCallback(() => {
      muatAwal();
    }, [muatAwal])
  );

  const durasi = bookingDuration(
    (services ?? []).filter((s) => serviceIds.includes(s.id)).map((s) => s.duration_minutes)
  );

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

  function selectDiagOption(nodeId: string, optionId: string, stepIndex: number) {
    setDiagPath((prev) => [...prev.slice(0, stepIndex), { nodeId, optionId }]);
  }

  function stepBackDiag() {
    setDiagPath((prev) => prev.slice(0, -1));
  }

  function finishDiagTree() {
    if (analyzeTimer.current) clearTimeout(analyzeTimer.current);
    setDiagAnalyzing(true);
    analyzeTimer.current = setTimeout(() => {
      setDiagAnalyzing(false);
      setDiagCompleted(true);
      setDiagSkipped(false);
      setShowAllServices(false);
      setStep(3);
    }, 1500);
  }

  function skipDiag() {
    if (analyzeTimer.current) clearTimeout(analyzeTimer.current);
    setDiagAnalyzing(false);
    setDiagSkipped(true);
    setDiagCompleted(false);
    setShowAllServices(true);
    setStep(3);
  }

  function resetDiag() {
    if (analyzeTimer.current) clearTimeout(analyzeTimer.current);
    setDiagPath([]);
    setDiagAnalyzing(false);
    setDiagCompleted(false);
    setDiagSkipped(false);
    setShowAllServices(false);
  }

  const recommendation = useMemo(
    () => buildDiagnosticRecommendationFromPath(diagPath, services ?? []),
    [diagPath, services]
  );

  const diagDone = diagCompleted || diagSkipped;
  const visibleServices = useMemo(() => {
    const list = services ?? [];
    if (!diagCompleted || diagSkipped || showAllServices) return list;
    const matched = list.filter((sv) => recommendation.matchedServiceReasons.has(sv.id));
    return matched.length > 0 ? matched : list;
  }, [services, diagCompleted, diagSkipped, showAllServices, recommendation]);

  function toggleService(id: string) {
    setServiceIds((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));
  }

  const selectedVehicle = (vehicles ?? []).find((v) => v.id === vehicleId) ?? null;
  const selectedBranch = (branches ?? []).find((b) => b.id === branchId) ?? branches?.[0] ?? null;
  const selectedServices = (services ?? []).filter((sv) => serviceIds.includes(sv.id));
  const subtotal = selectedServices.reduce((sum, sv) => sum + Number(sv.price), 0);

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
      if (e.status === 409) {
        setSlot(null);
        setStep(4);
      }
    } finally {
      setKirim(false);
    }
  }

  if (muatError) {
    return (
      <View style={{ flex: 1, backgroundColor: C.bg, padding: safeSide }}>
        <ErrorBox message={muatError} onRetry={muatAwal} />
      </View>
    );
  }
  if (!vehicles || !services || !branches) return <Loading text="Menyiapkan wizard booking…" />;

  const stepMeta = STEPS[step - 1];
  const canNext =
    (step === 1 && !!vehicleId) ||
    (step === 2 && diagDone) ||
    (step === 3 && serviceIds.length > 0) ||
    (step === 4 && !!slot);

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: C.bg }}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 92 : 80}
    >
      {/* Progress Header Wizard */}
      <View style={[s.wizardTop, { paddingHorizontal: safeSide }]}>
        <View style={s.stepRow}>
          <Text style={s.stepCount}>Langkah {step} dari {STEPS.length}</Text>
          <Text style={s.stepBadge}>{stepMeta.title}</Text>
        </View>
        <View style={s.barTrack}>
          {STEPS.map((st) => (
            <Pressable
              key={st.no}
              onPress={() => {
                if (st.no < step) setStep(st.no);
              }}
              style={[s.barItem, st.no <= step ? s.barItemOn : null]}
            />
          ))}
        </View>
        <Text style={s.stepSub}>{stepMeta.sub}</Text>
      </View>

      {/* Konten Step Aktif */}
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingHorizontal: safeSide, paddingTop: 14, paddingBottom: 24, gap: 14 }}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        showsVerticalScrollIndicator={false}
      >
        {step === 1 && (
          <View style={{ gap: 10 }}>
            {vehicles.length === 0 ? (
              <Card style={{ gap: 10, alignItems: 'center', paddingVertical: 28 }}>
                <Ionicons name="car-sport-outline" size={32} color={C.muted} />
                <Text style={s.emptyText}>Belum ada kendaraan terdaftar. Tambahkan dulu satu kendaraan.</Text>
              </Card>
            ) : (
              vehicles.map((v) => (
                <Choice
                  key={v.id}
                  title={`${v.brand} ${v.model}`}
                  subtitle={`${v.plate_number} · ${v.vehicle_type} · ${v.year}`}
                  selected={vehicleId === v.id}
                  onPress={() => setVehicleId(v.id)}
                />
              ))
            )}
            <Button label="+ Tambah kendaraan baru" variant="outline" onPress={() => navigation.navigate('AddVehicle')} />
          </View>
        )}

        {step === 2 && (
          <Card style={{ padding: 16 }}>
            <DiagnosticQuiz
              path={diagPath}
              completed={diagCompleted}
              skipped={diagSkipped}
              isAnalyzing={diagAnalyzing}
              onSelectOption={selectDiagOption}
              onStepBack={stepBackDiag}
              onFinishTree={finishDiagTree}
              onReset={resetDiag}
              onSkip={skipDiag}
              summaryText={recommendation.summaryText}
              matchedCount={recommendation.matchedServiceReasons.size}
            />
          </Card>
        )}

        {step === 3 && (
          <View style={{ gap: 10 }}>
            {diagCompleted && !diagSkipped && recommendation.matchedServiceReasons.size > 0 ? (
              <View style={s.infoPill}>
                <Ionicons name="sparkles" size={15} color={C.blue} />
                <Text style={s.infoPillText}>
                  Menampilkan {visibleServices.length} layanan paling sesuai diagnosa.
                </Text>
              </View>
            ) : null}

            {visibleServices.map((sv) => {
              const reason = !diagSkipped ? recommendation.matchedServiceReasons.get(sv.id) : undefined;
              const descParts = [
                reason ? `★ ${reason}` : null,
                `${sv.duration_minutes} menit`,
                sv.description || null
              ].filter(Boolean);
              return (
                <Choice
                  key={sv.id}
                  title={sv.name}
                  subtitle={descParts.join(' · ')}
                  right={fmtRp(sv.price)}
                  selected={serviceIds.includes(sv.id)}
                  onPress={() => toggleService(sv.id)}
                />
              );
            })}

            {diagCompleted && !diagSkipped && recommendation.matchedServiceReasons.size > 0 ? (
              <Pressable onPress={() => setShowAllServices((v) => !v)} hitSlop={8}>
                <Text style={s.toggleAll}>
                  {showAllServices
                    ? `Tampilkan ${recommendation.matchedServiceReasons.size} rekomendasi saja`
                    : `Lihat semua layanan (${services.length})`}
                </Text>
              </Pressable>
            ) : null}
          </View>
        )}

        {step === 4 && (
          <View style={{ gap: 14 }}>
            {selectedBranch ? (
              <Card style={{ padding: 14, gap: 4 }}>
                <Text style={s.branchLabel}>Bengkel Tujuan</Text>
                <Text style={s.branchName}>{selectedBranch.name}</Text>
                <Text style={s.branchAddr}>{selectedBranch.address}</Text>
              </Card>
            ) : null}

            <View style={{ gap: 8 }}>
              <Text style={s.secTitle}>Pilih Tanggal</Text>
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
            </View>

            <View style={{ gap: 8 }}>
              <Text style={s.secTitle}>Pilih Jam Kedatangan (WIB)</Text>
              {slotError ? (
                <Alert message={slotError} />
              ) : !slots ? (
                <Text style={s.emptyText}>Mengecek slot jam yang tersedia…</Text>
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
          </View>
        )}

        {step === 5 && (
          <View style={{ gap: 14 }}>
            <Card style={{ gap: 10, padding: 16 }}>
              <Text style={s.secTitle}>Ringkasan Booking</Text>
              <View style={s.sumRow}>
                <Text style={s.sumKey}>Kendaraan</Text>
                <Text style={s.sumVal}>
                  {selectedVehicle ? `${selectedVehicle.brand} ${selectedVehicle.model} (${selectedVehicle.plate_number})` : '-'}
                </Text>
              </View>
              <View style={s.sumRow}>
                <Text style={s.sumKey}>Bengkel</Text>
                <Text style={s.sumVal}>{selectedBranch?.name ?? '-'}</Text>
              </View>
              <View style={s.sumRow}>
                <Text style={s.sumKey}>Jadwal</Text>
                <Text style={s.sumVal}>
                  {slot ? `${fmtDate(tanggal)}, ${slot.time} WIB` : '-'}
                </Text>
              </View>
              <View style={s.sumRow}>
                <Text style={s.sumKey}>Layanan ({selectedServices.length})</Text>
                <Text style={s.sumVal}>{selectedServices.map((x) => x.name).join(', ')}</Text>
              </View>
              <View style={[s.sumRow, s.sumTotalRow]}>
                <Text style={s.sumTotalKey}>Estimasi Total</Text>
                <Text style={s.sumTotalVal}>{fmtRp(subtotal)}</Text>
              </View>
            </Card>

            <Card style={{ gap: 14, padding: 16 }}>
              <Field
                label="Keluhan tambahan (opsional)"
                value={keluhan}
                onChangeText={setKeluhan}
                placeholder="Contoh: rem bunyi saat ngerem pelan"
                multiline
                style={{ minHeight: 82, textAlignVertical: 'top' }}
              />
              <Field
                label="Kode promo (opsional)"
                value={promo}
                onChangeText={setPromo}
                placeholder="SERVIS10"
                autoCapitalize="characters"
                hint="Potongan dihitung otomatis saat booking dikirim."
              />
            </Card>

            {formError ? <Alert message={formError} /> : null}
          </View>
        )}
      </ScrollView>

      {/* Sticky Bottom Navigation Bar */}
      <View style={[s.bottomBar, { paddingHorizontal: safeSide, paddingBottom: safeBottom }]}>
        {step > 1 ? (
          <Pressable onPress={() => setStep((s) => Math.max(1, s - 1))} style={s.backBtn}>
            <Ionicons name="arrow-back" size={18} color={C.ink} />
            <Text style={s.backText}>Kembali</Text>
          </Pressable>
        ) : null}

        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={s.bottomMeta} numberOfLines={1}>
            {serviceIds.length > 0 ? `${serviceIds.length} layanan · ${durasi} mnt` : 'Belum pilih layanan'}
          </Text>
          <Text style={s.bottomPrice} numberOfLines={1}>
            {serviceIds.length > 0 ? fmtRp(subtotal) : 'Rp 0'}
          </Text>
        </View>

        {step < 5 ? (
          <Pressable
            disabled={!canNext}
            onPress={() => setStep((n) => Math.min(5, n + 1))}
            style={[s.nextBtn, !canNext && { opacity: 0.4 }]}
          >
            <Text style={s.nextText}>Lanjut</Text>
            <Ionicons name="arrow-forward" size={16} color="#fff" />
          </Pressable>
        ) : (
          <Pressable
            disabled={kirim || !vehicleId || serviceIds.length === 0 || !slot}
            onPress={onSubmit}
            style={[s.nextBtn, (kirim || !vehicleId || serviceIds.length === 0 || !slot) && { opacity: 0.45 }]}
          >
            <Text style={s.nextText}>{kirim ? 'Mengirim…' : 'Kirim Booking'}</Text>
          </Pressable>
        )}
      </View>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  wizardTop: {
    backgroundColor: C.card,
    borderBottomWidth: 1,
    borderBottomColor: C.border,
    paddingTop: 12,
    paddingBottom: 14,
    gap: 8
  },
  stepRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  stepCount: { fontSize: 12, fontWeight: '700', color: C.blue },
  stepBadge: { fontSize: 14, fontWeight: '800', color: C.ink },
  barTrack: { flexDirection: 'row', gap: 6 },
  barItem: { flex: 1, height: 5, borderRadius: 3, backgroundColor: '#E2E8F0' },
  barItemOn: { backgroundColor: C.blue },
  stepSub: { fontSize: 13, color: C.sub, lineHeight: 18 },

  emptyText: { fontSize: 14, color: C.sub, textAlign: 'center', lineHeight: 20 },
  infoPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: C.badgeBg,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10
  },
  infoPillText: { flex: 1, fontSize: 12, fontWeight: '600', color: C.badgeInk },
  toggleAll: { fontSize: 13, fontWeight: '700', color: C.blue, textAlign: 'center', paddingVertical: 6 },

  branchLabel: { fontSize: 11, fontWeight: '700', color: C.sub, textTransform: 'uppercase' },
  branchName: { fontSize: 15, fontWeight: '800', color: C.ink },
  branchAddr: { fontSize: 13, color: C.sub },
  secTitle: { fontSize: 15, fontWeight: '800', color: C.ink },

  hari: {
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: C.card,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    alignItems: 'center'
  },
  hariOn: { backgroundColor: C.ink, borderColor: C.ink },
  hariNama: { fontSize: 12, color: C.sub },
  hariTgl: { fontSize: 14, fontWeight: '700', color: C.ink },

  slotGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  slot: {
    width: '31%',
    borderWidth: 1.5,
    borderColor: C.border,
    backgroundColor: C.card,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 8,
    alignItems: 'center'
  },
  slotOn: { backgroundColor: C.blue, borderColor: C.blue },
  slotMati: { backgroundColor: '#F1F5F9', borderColor: '#F1F5F9' },
  slotJam: { fontSize: 14, fontWeight: '700', color: C.ink },
  slotSisa: { fontSize: 11, color: C.muted, marginTop: 1 },

  sumRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  sumKey: { fontSize: 13, color: C.sub },
  sumVal: { flex: 1, fontSize: 13, fontWeight: '600', color: C.ink, textAlign: 'right' },
  sumTotalRow: { borderTopWidth: 1, borderTopColor: C.border, paddingTop: 10, marginTop: 2 },
  sumTotalKey: { fontSize: 14, fontWeight: '800', color: C.ink },
  sumTotalVal: { fontSize: 17, fontWeight: '800', color: C.blue },

  bottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: C.card,
    borderTopWidth: 1,
    borderTopColor: C.border,
    paddingTop: 12
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    paddingHorizontal: 12,
    minHeight: 46,
    justifyContent: 'center'
  },
  backText: { fontSize: 13, fontWeight: '700', color: C.ink },
  bottomMeta: { fontSize: 11, color: C.sub },
  bottomPrice: { fontSize: 16, fontWeight: '800', color: C.ink },
  nextBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: C.blue,
    borderRadius: 12,
    paddingHorizontal: 18,
    minHeight: 46,
    justifyContent: 'center'
  },
  nextText: { fontSize: 14, fontWeight: '800', color: '#fff' }
});
