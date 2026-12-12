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
import { fmtDate, fmtRp, labelHari, todayWIB } from '../lib/format';
import type { Branch, Service, Slot, SlotResponse, Vehicle } from '../lib/types';
import { simpanMetode, type PayMethod } from '../lib/payPref';
import { Alert, Card, Choice, ErrorBox, Field, Loading } from '../components/ui';
import { DiagnosticQuiz } from '../components/DiagnosticQuiz';
import { C } from '../theme';
import type { AppStackParams } from '../navigation';

type Props = NativeStackScreenProps<AppStackParams, 'NewBooking'>;

const MIN_BOOKING_MINUTES = 30;
function bookingDuration(menit: number[]): number {
  const total = menit.reduce((s, m) => s + (m || MIN_BOOKING_MINUTES), 0);
  return Math.max(MIN_BOOKING_MINUTES, total);
}

/** Jumlah bulan ke depan yang boleh dipilih (termasuk bulan ini). */
const MAX_BULAN = 6;

/** Tanggal "YYYY-MM-DD" di bulan ke-n dari bulan ini, mulai hari ini kalau bulannya bulan berjalan. */
function hariDiBulan(offset: number): string[] {
  const hariIni = todayWIB();
  const [th, bl] = hariIni.split('-').map(Number);
  const mulaiBulan = new Date(Date.UTC(th, bl - 1 + offset, 1));
  const akhir = new Date(Date.UTC(mulaiBulan.getUTCFullYear(), mulaiBulan.getUTCMonth() + 1, 0)).getUTCDate();
  const out: string[] = [];
  for (let d = 1; d <= akhir; d++) {
    const tgl = `${mulaiBulan.getUTCFullYear()}-${String(mulaiBulan.getUTCMonth() + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    if (tgl >= hariIni) out.push(tgl);
  }
  return out;
}

const METODE_BAYAR: { id: PayMethod; label: string; sub: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { id: 'qris', label: 'QRIS', sub: 'Verifikasi otomatis', icon: 'qr-code-outline' },
  { id: 'transfer', label: 'Transfer Bank', sub: 'BCA / Mandiri', icon: 'business-outline' }
];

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
  const [bulanOffset, setBulanOffset] = useState(0);
  const [tanggal, setTanggal] = useState(todayWIB());
  const [slot, setSlot] = useState<Slot | null>(null);
  const [metode, setMetode] = useState<PayMethod>('qris');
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
      await simpanMetode(booking.id, metode);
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

  const hariBulan = hariDiBulan(bulanOffset);

  /** Pindah bulan sekaligus lompatkan tanggal ke hari pertama yang masih bisa dipilih. */
  function gantiBulan(arah: -1 | 1) {
    const next = Math.min(MAX_BULAN - 1, Math.max(0, bulanOffset + arah));
    if (next === bulanOffset) return;
    setBulanOffset(next);
    const hari = hariDiBulan(next);
    if (hari[0]) setTanggal(hari[0]);
  }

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
          <View style={{ gap: 12 }}>
            {vehicles.length === 0 ? (
              <Card style={{ gap: 10, alignItems: 'center', paddingVertical: 28 }}>
                <Ionicons name="car-sport-outline" size={32} color={C.muted} />
                <Text style={s.emptyText}>Belum ada kendaraan terdaftar. Tambahkan dulu satu kendaraan.</Text>
              </Card>
            ) : (
              <>
                <Text style={s.gridLabel}>Kendaraan tersimpan ({vehicles.length})</Text>
                <View style={s.grid}>
                  {vehicles.map((v) => {
                    const dipilih = vehicleId === v.id;
                    const motor = v.vehicle_type === 'motor';
                    return (
                      <Pressable
                        key={v.id}
                        onPress={() => setVehicleId(v.id)}
                        accessibilityRole="radio"
                        accessibilityState={{ selected: dipilih }}
                        style={[s.vCard, dipilih && s.vCardOn]}
                      >
                        <View style={s.vTop}>
                          <View style={[s.vIcon, dipilih && { backgroundColor: C.blue }]}>
                            <Ionicons
                              name={motor ? 'bicycle' : 'car-sport'}
                              size={20}
                              color={dipilih ? '#fff' : C.sub}
                            />
                          </View>
                          <Ionicons
                            name={dipilih ? 'checkmark-circle' : 'ellipse-outline'}
                            size={20}
                            color={dipilih ? C.blue : C.border}
                          />
                        </View>
                        <View style={{ gap: 3 }}>
                          <Text style={[s.vName, dipilih && { color: C.blue }]} numberOfLines={2}>
                            {v.brand} {v.model}
                          </Text>
                          <Text style={s.vPlate}>{v.plate_number}</Text>
                          <Text style={s.vMeta}>
                            {motor ? 'Motor' : 'Mobil'} • {v.year}
                          </Text>
                        </View>
                      </Pressable>
                    );
                  })}
                </View>
              </>
            )}

            <Pressable onPress={() => navigation.navigate('AddVehicle')} style={s.addCard}>
              <Ionicons name="add-circle-outline" size={20} color={C.blue} />
              <Text style={s.addText}>Tambah kendaraan baru</Text>
            </Pressable>
          </View>
        )}

        {step === 2 && (
          <View>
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
          </View>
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
          <View style={s.jadwalCard}>
            {selectedBranch ? (
              <View style={s.jadwalSec}>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <Ionicons name="location" size={18} color={C.blue} style={{ marginTop: 1 }} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={s.branchName}>{selectedBranch.name}</Text>
                    <Text style={s.branchAddr}>{selectedBranch.address}</Text>
                  </View>
                </View>
              </View>
            ) : null}

            <View style={[s.jadwalSec, s.jadwalDivider]}>
              <View style={s.secHead}>
                <Text style={s.secTitle}>Tanggal</Text>
                <View style={s.bulanNav}>
                  <Pressable
                    onPress={() => gantiBulan(-1)}
                    disabled={bulanOffset === 0}
                    accessibilityLabel="Bulan sebelumnya"
                    hitSlop={6}
                    style={bulanOffset === 0 && { opacity: 0.3 }}
                  >
                    <Ionicons name="chevron-back" size={18} color={C.ink} />
                  </Pressable>
                  <Text style={s.bulanText}>
                    {fmtDate(`${hariBulan[0]}T00:00:00+07:00`, { month: 'long', year: 'numeric' })}
                  </Text>
                  <Pressable
                    onPress={() => gantiBulan(1)}
                    disabled={bulanOffset >= MAX_BULAN - 1}
                    accessibilityLabel="Bulan berikutnya"
                    hitSlop={6}
                    style={bulanOffset >= MAX_BULAN - 1 && { opacity: 0.3 }}
                  >
                    <Ionicons name="chevron-forward" size={18} color={C.ink} />
                  </Pressable>
                </View>
              </View>
              <View style={s.hariTray}>
                {hariBulan.map((d) => {
                  const { hari, tanggal: tgl } = labelHari(d);
                  const aktif = d === tanggal;
                  return (
                    <Pressable key={d} onPress={() => setTanggal(d)} style={[s.hari, aktif && s.hariOn]}>
                      <Text style={[s.hariNama, aktif && { color: '#fff' }]}>{hari}</Text>
                      <Text style={[s.hariTgl, aktif && { color: '#fff' }]}>{tgl.split(' ')[0]}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View style={[s.jadwalSec, s.jadwalDivider]}>
              <View style={s.secHead}>
                <Text style={s.secTitle}>Jam Kedatangan</Text>
                <Text style={s.secSide}>WIB</Text>
              </View>
              {slotError ? (
                <Alert message={slotError} />
              ) : !slots ? (
                <Text style={s.emptyText}>Mengecek slot jam yang tersedia…</Text>
              ) : (
                <>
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
                          <Text
                            style={[
                              s.slotJam,
                              aktif && { color: '#fff' },
                              !sl.is_available && { color: C.muted, textDecorationLine: 'line-through' }
                            ]}
                          >
                            {sl.time}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                  <Text style={s.slotInfo}>
                    {slot
                      ? `Tersedia ${slot.available} slot untuk pukul ${slot.time} WIB`
                      : 'Pilih jam kedatangan yang masih tersedia.'}
                  </Text>
                </>
              )}
            </View>
          </View>
        )}

        {step === 5 && (
          <View style={{ gap: 14 }}>
            <View style={s.jadwalCard}>
              <View style={[s.jadwalSec, { gap: 8 }]}>
                <View style={s.sumRow}>
                  <Text style={s.sumKey}>Kendaraan</Text>
                  <Text style={s.sumVal}>
                    {selectedVehicle
                      ? `${selectedVehicle.brand} ${selectedVehicle.model} (${selectedVehicle.plate_number})`
                      : '-'}
                  </Text>
                </View>
                <View style={s.sumRow}>
                  <Text style={s.sumKey}>Bengkel</Text>
                  <Text style={s.sumVal}>{selectedBranch?.name ?? '-'}</Text>
                </View>
                <View style={s.sumRow}>
                  <Text style={s.sumKey}>Jadwal</Text>
                  <Text style={s.sumVal}>{fmtDate(tanggal)}</Text>
                </View>
                <View style={s.sumRow}>
                  <Text style={s.sumKey}>Jam</Text>
                  <Text style={s.sumVal}>{slot ? `${slot.time} WIB` : '-'}</Text>
                </View>
                <View style={s.sumRow}>
                  <Text style={s.sumKey}>Layanan ({selectedServices.length})</Text>
                  <Text style={s.sumVal}>{selectedServices.map((x) => x.name).join(', ') || '-'}</Text>
                </View>
              </View>

              <View style={[s.jadwalSec, s.jadwalDivider, s.sumRow]}>
                <Text style={s.sumKey}>Estimasi Total</Text>
                <Text style={s.sumVal}>{fmtRp(subtotal)}</Text>
              </View>
            </View>

            {/* Metode pembayaran */}
            <View style={s.jadwalCard}>
              <View style={[s.jadwalSec, { gap: 10 }]}>
                <View style={s.secHead}>
                  <Text style={s.secTitle}>Metode pembayaran</Text>
                  <Text style={s.secSide}>Bayar setelah dikonfirmasi</Text>
                </View>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  {METODE_BAYAR.map((m) => {
                    const aktif = metode === m.id;
                    return (
                      <Pressable
                        key={m.id}
                        onPress={() => setMetode(m.id)}
                        accessibilityRole="radio"
                        accessibilityState={{ selected: aktif }}
                        style={[s.bayarCard, aktif && s.bayarCardOn]}
                      >
                        <View style={s.vTop}>
                          <Ionicons name={m.icon} size={20} color={aktif ? C.blue : C.sub} />
                          <Ionicons
                            name={aktif ? 'checkmark-circle' : 'ellipse-outline'}
                            size={18}
                            color={aktif ? C.blue : C.border}
                          />
                        </View>
                        <Text style={[s.bayarTitle, aktif && { color: C.blue }]}>{m.label}</Text>
                        <Text style={s.bayarSub}>{m.sub}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            </View>

            <Card style={{ gap: 18, padding: 16 }}>
              <Field
                label="Keluhan tambahan"
                labelSide="Opsional"
                value={keluhan}
                onChangeText={setKeluhan}
                placeholder="Contoh: rem bunyi saat ngerem pelan"
                multiline
                style={{ minHeight: 82, textAlignVertical: 'top' }}
              />
              <Field
                label="Kode promo"
                labelSide="Opsional"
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
            {[
              vehicles.find((v) => v.id === vehicleId)?.brand,
              vehicles.find((v) => v.id === vehicleId)?.model
            ]
              .filter(Boolean)
              .join(' ') || 'Belum pilih kendaraan'}
            {' • '}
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

  gridLabel: { fontSize: 12, fontWeight: '600', color: C.sub, paddingHorizontal: 4 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  vCard: {
    width: '48.5%',
    gap: 12,
    padding: 14,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: C.card
  },
  vCardOn: { borderWidth: 2, borderColor: C.blue },
  vTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  vIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: C.cardAlt,
    alignItems: 'center',
    justifyContent: 'center'
  },
  vName: { fontSize: 15, fontWeight: '700', color: C.ink },
  vPlate: { fontSize: 12, fontWeight: '600', color: C.ink },
  vMeta: { fontSize: 12, color: C.sub },
  addCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: 18,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: C.border,
    backgroundColor: C.card
  },
  addText: { fontSize: 13, fontWeight: '700', color: C.blue },

  bayarCard: {
    flex: 1,
    gap: 6,
    padding: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: C.bg
  },
  bayarCardOn: { borderWidth: 2, borderColor: C.blue, backgroundColor: C.badgeBg },
  bayarTitle: { fontSize: 13, fontWeight: '700', color: C.ink },
  bayarSub: { fontSize: 12, color: C.sub },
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
  branchName: { fontSize: 13, fontWeight: '700', color: C.ink },
  branchAddr: { fontSize: 13, color: C.sub },
  secTitle: { fontSize: 13, fontWeight: '700', color: C.ink },
  secSide: { fontSize: 13, color: C.sub },
  secHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  bulanNav: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  bulanText: { fontSize: 13, fontWeight: '600', color: C.ink, minWidth: 96, textAlign: 'center' },

  jadwalCard: {
    borderRadius: 20,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: C.card,
    overflow: 'hidden'
  },
  jadwalSec: { paddingHorizontal: 16, paddingVertical: 14, gap: 12 },
  jadwalDivider: { borderTopWidth: 1, borderTopColor: C.border },

  hariTray: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
    padding: 4,
    borderRadius: 16,
    backgroundColor: C.bg
  },
  hari: { width: '23.5%', borderRadius: 12, paddingVertical: 8, alignItems: 'center' },
  hariOn: { backgroundColor: C.blue },
  hariNama: { fontSize: 11, fontWeight: '600', color: C.sub },
  hariTgl: { fontSize: 13, fontWeight: '700', color: C.ink },

  slotGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  slot: {
    width: '31.5%',
    backgroundColor: C.bg,
    borderRadius: 999,
    paddingVertical: 9,
    alignItems: 'center'
  },
  slotOn: { backgroundColor: C.blue },
  slotMati: { backgroundColor: '#F1F5F9', opacity: 0.7 },
  slotJam: { fontSize: 13, fontWeight: '700', color: C.ink },
  slotInfo: { fontSize: 13, color: C.sub },

  sumRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 },
  sumKey: { fontSize: 13, color: C.sub },
  sumVal: { flex: 1, fontSize: 13, fontWeight: '700', color: C.ink, textAlign: 'right' },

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
