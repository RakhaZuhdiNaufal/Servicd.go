import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Linking, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../lib/api';
import { bookingCode, fmtDate, fmtRp, fmtTime } from '../lib/format';
import {
  CATEGORY_ICONS,
  SERVICE_CATEGORIES,
  formatDuration,
  getServiceCategory,
  type ServiceCategoryId
} from '../lib/kategori';
import type { BookingRingkas, Promo, Service, Vehicle } from '../lib/types';
import { Button, Card, Empty, ErrorBox, Loading } from '../components/ui';
import { C, mono, STATUS_BADGE, STATUS_COLOR } from '../theme';
import type { AppStackParams } from '../navigation';

type Nav = NativeStackNavigationProp<AppStackParams>;

/** Tahap servis di panel booking aktif — sama dengan PROGRESS di beranda web. */
const PROGRESS = ['Diterima', 'Dikonfirmasi', 'Dikerjakan', 'Siap diambil'];

/**
 * Beranda pelanggan — meniru MemberHome di apps/web/app/(customer)/page.tsx:
 * panel booking aktif, kendaraan kamu, layanan dan harga, lalu kode voucher.
 */
export default function HomeScreen() {
  const navigation = useNavigation<Nav>();
  const [bookings, setBookings] = useState<BookingRingkas[] | null>(null);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [promos, setPromos] = useState<Promo[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [refresh, setRefresh] = useState(false);

  const muat = useCallback(async () => {
    try {
      const [bk, vh] = await Promise.all([
        api<BookingRingkas[]>('/api/v1/bookings'),
        api<Vehicle[]>('/api/v1/vehicles')
      ]);
      setBookings(bk);
      setVehicles(vh);
      setError(null);
    } catch (e: any) {
      setError(e.message);
    }
    // Data publik: kalau gagal, bagiannya saja yang kosong.
    api<Service[]>('/api/v1/services', { auth: false }).then(setServices).catch(() => setServices([]));
    api<Promo[]>('/api/v1/promos', { auth: false }).then(setPromos).catch(() => setPromos([]));
  }, []);

  useFocusEffect(
    useCallback(() => {
      muat();
    }, [muat])
  );

  // Web menyegarkan tiap 10 detik (refetchInterval); di sini sama.
  useEffect(() => {
    const t = setInterval(muat, 10_000);
    return () => clearInterval(t);
  }, [muat]);

  async function tarikUlang() {
    setRefresh(true);
    await muat();
    setRefresh(false);
  }

  if (!bookings && error) return <View style={s.pad}><ErrorBox message={error} onRetry={muat} /></View>;
  if (!bookings) return <Loading text="Memuat beranda…" />;

  const aktif = bookings
    .filter((b) => b.status === 'menunggu' || b.status === 'dikonfirmasi' || b.status === 'diproses')
    .sort((a, b) => +new Date(a.scheduled_at) - +new Date(b.scheduled_at));

  return (
    <ScrollView
      style={{ backgroundColor: C.bg }}
      contentContainerStyle={s.scroll}
      refreshControl={<RefreshControl refreshing={refresh} onRefresh={tarikUlang} tintColor={C.blue} />}
    >
      <Button label="Booking servis baru" onPress={() => navigation.navigate('NewBooking')} />

      <PanelBookingAktif aktif={aktif} nav={navigation} />
      <SeksiKendaraan vehicles={vehicles} bookings={bookings} nav={navigation} />
      <SeksiLayanan services={services} nav={navigation} />
      <SeksiPromo promos={promos} nav={navigation} />

      <View style={{ height: 8 }} />
    </ScrollView>
  );
}

// ---------------------------------------------------------------------------

function PanelBookingAktif({ aktif, nav }: { aktif: BookingRingkas[]; nav: Nav }) {
  const next = aktif[0];
  const lain = aktif.length - 1;

  if (!next) {
    return (
      <View style={s.kosongPanel}>
        <View style={s.kosongIkon}>
          <Ionicons name="clipboard-outline" size={24} color={C.sub} />
        </View>
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={s.kosongJudul}>Belum ada booking yang berjalan</Text>
          <Text style={s.lead}>
            Booking yang menunggu konfirmasi atau sedang dikerjakan akan tampil di sini, lengkap dengan statusnya.
          </Text>
        </View>
      </View>
    );
  }

  const step = next.status === 'diproses' ? 3 : next.status === 'dikonfirmasi' ? 2 : 1;
  const layanan = next.booking_services.map((bs) => bs.service.name).join(', ');

  return (
    <View style={{ gap: 8 }}>
      <Card style={{ gap: 22, padding: 22 }}>
        <View style={s.rowBetween}>
          <View style={[s.badge, { backgroundColor: `${STATUS_COLOR[next.status]}1A` }]}>
            <Text style={[s.badgeText, { color: STATUS_COLOR[next.status] }]}>{STATUS_BADGE[next.status]}</Text>
          </View>
          <Text style={s.meta}>
            Kode booking <Text style={s.kode}>{bookingCode(next.id)}</Text>
          </Text>
        </View>

        <View style={{ gap: 2 }}>
          <Text style={s.seksiKecil}>BOOKING AKTIF</Text>
          <Text style={s.tanggalBesar}>{fmtDate(next.scheduled_at)}</Text>
          <Text style={s.lead}>Datang pukul {fmtTime(next.scheduled_at)} WIB</Text>
        </View>

        <View style={{ gap: 8 }}>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {PROGRESS.map((p, i) => (
              <View key={p} style={[s.progressBar, { backgroundColor: i < step ? C.accent : C.border }]} />
            ))}
          </View>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {PROGRESS.map((p, i) => (
              <Text key={p} style={[s.progressLabel, i === step - 1 && s.progressLabelNow]}>
                {p}
              </Text>
            ))}
          </View>
        </View>

        <View style={s.rincian}>
          <View style={{ gap: 6 }}>
            <Text style={s.meta}>Kendaraan</Text>
            <View style={s.metaRow}>
              <View style={s.plate}>
                <Text style={s.plateText}>{next.vehicle.plate_number}</Text>
              </View>
              <Text style={s.nilai}>
                {next.vehicle.brand} {next.vehicle.model}
              </Text>
            </View>
          </View>

          <View style={{ gap: 4 }}>
            <Text style={s.meta}>Bengkel</Text>
            <Text style={s.nilai}>{next.branch?.name ?? 'Bengkel belum tercatat'}</Text>
            {next.branch?.address ? <Text style={s.meta}>{next.branch.address}</Text> : null}
          </View>

          <View style={{ gap: 4 }}>
            <Text style={s.meta}>Layanan</Text>
            <Text style={s.nilai}>{layanan || 'Layanan belum tercatat'}</Text>
            <Text style={s.meta}>
              Estimasi <Text style={s.biaya}>{fmtRp(next.estimated_cost)}</Text>
            </Text>
          </View>
        </View>

        <View style={{ gap: 10 }}>
          <Button label="Lihat detail booking" onPress={() => nav.navigate('BookingDetail', { id: next.id })} />
          {next.branch?.phone ? (
            <Button
              label="Telepon bengkel"
              variant="outline"
              onPress={() => Linking.openURL(`tel:${next.branch!.phone.replace(/[^0-9+]/g, '')}`)}
            />
          ) : null}
        </View>
      </Card>

      {lain > 0 && (
        <Pressable onPress={() => nav.navigate('Tabs', { screen: 'Riwayat' })}>
          <Text style={s.tautan}>Lihat {lain} booking aktif lainnya di Riwayat</Text>
        </Pressable>
      )}
    </View>
  );
}

// ---------------------------------------------------------------------------

function SeksiKendaraan({
  vehicles,
  bookings,
  nav
}: {
  vehicles: Vehicle[];
  bookings: BookingRingkas[];
  nav: Nav;
}) {
  // Booking selesai terbaru per kendaraan, dari data /bookings yang sudah ada.
  const terakhir = useMemo(() => {
    const map = new Map<string, BookingRingkas>();
    const selesai = bookings
      .filter((b) => b.status === 'selesai')
      .sort((a, b) => +new Date(b.scheduled_at) - +new Date(a.scheduled_at));
    for (const b of selesai) {
      const vid = b.vehicle.id;
      if (vid && !map.has(vid)) map.set(vid, b);
    }
    return map;
  }, [bookings]);

  return (
    <View style={{ gap: 14 }}>
      <View style={{ gap: 4 }}>
        <Text style={s.h2}>Kendaraan kamu</Text>
        <Text style={s.lead}>Booking ulang servis terakhir, atau mulai booking baru untuk kendaraan tertentu.</Text>
      </View>

      {vehicles.length === 0 ? (
        <Empty
          title="Belum ada kendaraan terdaftar"
          text="Tambahkan mobil atau motor kamu di Akun atau langsung saat membuat booking."
          action={<Button label="Tambah kendaraan" onPress={() => nav.navigate('AddVehicle')} />}
        />
      ) : (
        vehicles.map((v) => {
          const last = terakhir.get(v.id);
          return (
            <Card key={v.id} style={{ gap: 16 }}>
              <View style={s.rowBetween}>
                <View style={{ gap: 8, flex: 1 }}>
                  <View style={[s.plate, { alignSelf: 'flex-start' }]}>
                    <Text style={s.plateText}>{v.plate_number}</Text>
                  </View>
                  <Text style={s.kendaraanNama}>
                    {v.brand} {v.model}
                  </Text>
                </View>
                <View style={s.chip}>
                  <Text style={s.chipText}>{v.vehicle_type}</Text>
                </View>
              </View>

              <View style={s.tabel}>
                <BarisTabel label="Tahun" nilai={String(v.year)} />
                <BarisTabel label="Odometer" nilai={`${v.last_odometer_km.toLocaleString('id-ID')} km`} />
                <BarisTabel
                  label="Servis terakhir"
                  nilai={
                    last
                      ? fmtDate(last.scheduled_at)
                      : v.last_service_date
                        ? fmtDate(v.last_service_date)
                        : 'Belum ada'
                  }
                  sub={last ? last.booking_services.map((bs) => bs.service.name).join(', ') : undefined}
                />
              </View>

              {last ? (
                <Button
                  label="Lihat servis terakhir"
                  variant="outline"
                  onPress={() => nav.navigate('BookingDetail', { id: last.id })}
                />
              ) : (
                <Button label="Booking servis" variant="outline" onPress={() => nav.navigate('NewBooking')} />
              )}
            </Card>
          );
        })
      )}

      {vehicles.length > 0 && (
        <Button label="+ Tambah kendaraan" variant="ghost" onPress={() => nav.navigate('AddVehicle')} />
      )}
    </View>
  );
}

function BarisTabel({ label, nilai, sub }: { label: string; nilai: string; sub?: string }) {
  return (
    <View style={s.barisTabel}>
      <Text style={s.meta}>{label}</Text>
      <View style={{ flex: 1 }}>
        <Text style={s.barisNilai}>{nilai}</Text>
        {sub ? (
          <Text style={[s.meta, { textAlign: 'right' }]} numberOfLines={1}>
            {sub}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

// ---------------------------------------------------------------------------

const LIMIT = 6;

function SeksiLayanan({ services, nav }: { services: Service[]; nav: Nav }) {
  const grouped = useMemo(() => {
    const map = new Map<ServiceCategoryId, Service[]>();
    for (const sv of services) {
      const c = getServiceCategory(sv.name, sv.description);
      map.set(c, [...(map.get(c) ?? []), sv]);
    }
    return map;
  }, [services]);

  const cats = SERVICE_CATEGORIES.filter((c) => grouped.has(c.id));
  const [picked, setPicked] = useState<ServiceCategoryId | 'all'>('all');
  const [catsOpen, setCatsOpen] = useState(false);
  const [showAll, setShowAll] = useState(false);

  const active = picked !== 'all' && grouped.has(picked) ? picked : 'all';
  const list = active === 'all' ? services : grouped.get(active) ?? [];
  const shown = showAll ? list : list.slice(0, LIMIT);

  if (services.length === 0) return null;

  return (
    <View style={{ gap: 14 }}>
      <View style={{ gap: 4, alignItems: 'center' }}>
        <Text style={s.h2}>Layanan dan harga</Text>
        <Text style={[s.lead, { textAlign: 'center' }]}>
          Pilih layanan, lalu lanjut booking dengan estimasi biaya yang sudah terhitung.
        </Text>
      </View>

      {/* Panel kategori, bentuknya sama dengan di web */}
      <View style={s.panel}>
        <Text style={s.panelJudul}>KATEGORI</Text>
        <View style={s.garis} />
        <Pressable
          onPress={() => { setPicked('all'); setShowAll(false); }}
          style={[s.catBtn, active === 'all' && s.catBtnOn]}
        >
          <Ionicons name="grid" size={18} color={active === 'all' ? '#fff' : C.sub} />
          <Text style={[s.catText, active === 'all' && { color: '#fff' }]}>Semua</Text>
        </Pressable>
        <Pressable onPress={() => setCatsOpen((v) => !v)} style={s.catBtn}>
          <Text style={[s.catText, { flex: 1 }]}>Per kategori</Text>
          <Ionicons name={catsOpen ? 'chevron-up' : 'chevron-down'} size={16} color={C.ink} />
        </Pressable>
        {catsOpen &&
          cats.map((c) => {
            const on = c.id === active;
            return (
              <Pressable
                key={c.id}
                onPress={() => { setPicked(c.id); setShowAll(false); }}
                style={[s.catBtn, on && s.catBtnOn]}
              >
                <Ionicons name={CATEGORY_ICONS[c.id]} size={18} color={on ? '#fff' : C.sub} />
                <Text style={[s.catText, on && { color: '#fff' }]}>{c.label}</Text>
              </Pressable>
            );
          })}
      </View>

      {shown.map((sv) => (
        <Pressable key={sv.id} onPress={() => nav.navigate('ServiceDetail', { id: sv.id })} style={s.kartuLayanan}>
          <View style={s.gambar}>
            <Ionicons name={CATEGORY_ICONS[getServiceCategory(sv.name, sv.description)]} size={56} color={C.accent} />
          </View>
          <View style={{ padding: 18, gap: 12 }}>
            <Text style={s.layananNama}>{sv.name}</Text>
            <View style={s.metaRow}>
              <Ionicons name="time-outline" size={14} color={C.sub} />
              <Text style={s.meta}>{formatDuration(sv.duration_minutes)}</Text>
            </View>
            <View style={s.rowBetween}>
              <Text style={s.lead}>{fmtRp(sv.price)}</Text>
              <Pressable style={s.bookingKecil} onPress={() => nav.navigate('NewBooking')}>
                <Text style={s.bookingKecilText}>Booking</Text>
              </Pressable>
            </View>
          </View>
        </Pressable>
      ))}

      {!showAll && list.length > LIMIT && (
        <Pressable onPress={() => setShowAll(true)} style={s.lagiBtn}>
          <Ionicons name="chevron-down" size={20} color={C.sub} />
          <Text style={s.lagiText}>Lihat lebih banyak</Text>
          <Text style={s.meta}>{list.length - LIMIT} layanan lainnya</Text>
        </Pressable>
      )}
    </View>
  );
}

// ---------------------------------------------------------------------------

function SeksiPromo({ promos, nav }: { promos: Promo[]; nav: Nav }) {
  if (promos.length === 0) return null;

  return (
    <View style={{ gap: 14 }}>
      <Text style={[s.h2, { textAlign: 'center' }]}>Kode voucher</Text>

      {promos.map((p) => (
        <Pressable key={p.id} onPress={() => nav.navigate('NewBooking')} style={s.tiket}>
          <View style={s.stub}>
            <Text style={s.stubNilai}>
              {p.discount_type === 'nominal' ? fmtRp(p.discount_value) : `${p.discount_value}%`}
            </Text>
          </View>

          {/* Sobekan: garis putus-putus dengan gigitan bulat di atas & bawah */}
          <View style={s.sobek}>
            <View style={[s.lubang, { top: -8 }]} />
            <View style={[s.lubang, { bottom: -8 }]} />
          </View>

          <View style={s.tiketIsi}>
            <Text style={s.tiketJudul} numberOfLines={1}>
              {p.title}
            </Text>
            <View style={s.metaRow}>
              <View style={s.kodeChip}>
                <Text style={s.kodeChipText}>{p.code}</Text>
              </View>
              <Text style={s.meta}>{p.valid_until ? `s/d ${fmtDate(p.valid_until)}` : 'Tanpa batas waktu'}</Text>
            </View>
          </View>
          <Ionicons name="chevron-forward" size={18} color={C.muted} style={{ alignSelf: 'center', marginRight: 10 }} />
        </Pressable>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  scroll: { padding: 16, gap: 28 },
  pad: { padding: 16 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },

  h2: { fontSize: 24, fontWeight: '800', color: C.ink, letterSpacing: -0.4 },
  lead: { fontSize: 15, color: C.sub, lineHeight: 22 },
  meta: { fontSize: 13, color: C.sub },
  nilai: { fontSize: 15, fontWeight: '700', color: C.ink },
  kode: { fontFamily: mono, color: C.ink, fontWeight: '600' },
  tautan: { fontSize: 14, fontWeight: '700', color: C.blue },
  seksiKecil: { fontSize: 13, fontWeight: '700', color: C.sub, letterSpacing: 1 },
  tanggalBesar: { fontSize: 26, fontWeight: '800', color: C.ink, letterSpacing: -0.5, lineHeight: 30 },
  biaya: { fontSize: 17, fontWeight: '800', color: C.ink },

  badge: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  badgeText: { fontSize: 12, fontWeight: '700' },

  progressBar: { flex: 1, height: 6, borderRadius: 3 },
  progressLabel: { flex: 1, fontSize: 11, color: C.sub, lineHeight: 15 },
  progressLabelNow: { fontWeight: '700', color: C.ink },

  rincian: { borderTopWidth: 1, borderTopColor: C.border, paddingTop: 18, gap: 18 },

  kosongPanel: {
    flexDirection: 'row',
    gap: 16,
    borderRadius: 20,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#CBD5E1',
    paddingHorizontal: 22,
    paddingVertical: 26
  },
  kosongIkon: { width: 48, height: 48, borderRadius: 12, backgroundColor: '#F1F5F9', alignItems: 'center', justifyContent: 'center' },
  kosongJudul: { fontSize: 17, fontWeight: '800', color: C.ink },

  plate: { backgroundColor: '#111827', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 4 },
  plateText: { color: '#fff', fontFamily: mono, fontWeight: '700', fontSize: 14, letterSpacing: 1 },
  kendaraanNama: { fontSize: 17, fontWeight: '700', color: C.ink },
  chip: { borderRadius: 999, backgroundColor: '#F1F5F9', paddingHorizontal: 10, paddingVertical: 4 },
  chipText: { fontSize: 13, fontWeight: '700', color: '#334155' },

  tabel: { borderTopWidth: 1, borderBottomWidth: 1, borderColor: C.border },
  barisTabel: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: C.border
  },
  barisNilai: { fontSize: 14, color: C.ink, textAlign: 'right' },

  panel: { borderRadius: 20, borderWidth: 1, borderColor: C.border, backgroundColor: C.card, padding: 12, gap: 6 },
  panelJudul: { textAlign: 'center', fontSize: 13, fontWeight: '800', color: C.sub, letterSpacing: 1.2, paddingVertical: 4 },
  garis: { height: 1, backgroundColor: C.border, marginHorizontal: 8, marginBottom: 4 },
  catBtn: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44, borderRadius: 12, paddingHorizontal: 16 },
  catBtnOn: { backgroundColor: C.ink },
  catText: { fontSize: 15, fontWeight: '600', color: C.ink },

  kartuLayanan: { borderRadius: 16, borderWidth: 1, borderColor: C.border, backgroundColor: C.card, overflow: 'hidden' },
  gambar: { height: 170, alignItems: 'center', justifyContent: 'center', backgroundColor: '#1E293B' },
  layananNama: { fontSize: 16, color: C.ink, lineHeight: 22 },
  bookingKecil: { minHeight: 40, borderRadius: 10, borderWidth: 1, borderColor: '#CBD5E1', paddingHorizontal: 16, justifyContent: 'center' },
  bookingKecilText: { fontSize: 14, fontWeight: '700', color: C.ink },

  lagiBtn: {
    alignItems: 'center',
    gap: 4,
    borderRadius: 16,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#CBD5E1',
    paddingVertical: 20
  },
  lagiText: { fontSize: 15, fontWeight: '700', color: C.ink },

  tiket: { flexDirection: 'row', borderRadius: 14, borderWidth: 1, borderColor: C.border, backgroundColor: C.card, overflow: 'hidden' },
  stub: { width: 84, alignItems: 'center', justifyContent: 'center', backgroundColor: '#0F172A', paddingHorizontal: 6 },
  stubNilai: { fontSize: 18, fontWeight: '800', color: C.accent, textAlign: 'center' },
  sobek: { width: 2, borderLeftWidth: 1, borderStyle: 'dashed', borderColor: '#CBD5E1' },
  lubang: { position: 'absolute', left: -8, width: 16, height: 16, borderRadius: 8, backgroundColor: C.bg },
  tiketIsi: { flex: 1, paddingHorizontal: 14, paddingVertical: 12, gap: 8 },
  tiketJudul: { fontSize: 14, fontWeight: '700', color: C.ink },
  kodeChip: { borderRadius: 4, backgroundColor: '#F1F5F9', paddingHorizontal: 6, paddingVertical: 2 },
  kodeChipText: { fontFamily: mono, fontSize: 11, fontWeight: '700', color: '#334155', letterSpacing: 0.5 }
});
