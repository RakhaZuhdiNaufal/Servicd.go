import React, { useCallback, useEffect, useState } from 'react';
import {
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  View,
  useWindowDimensions
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../auth';
import { api } from '../lib/api';
import { bookingCode, fmtDate, fmtRp } from '../lib/format';
import { CATEGORY_ICONS, getServiceCategory } from '../lib/kategori';
import { useMobileSupportChat } from '../lib/supportChat';
import type { BookingRingkas, NotificationResponse, Promo, Service, Vehicle } from '../lib/types';
import { ErrorBox } from '../components/ui';
import { HomeSkeleton } from '../components/Skeletons';
import { AppHeader } from '../components/AppHeader';
import { PromoPopup } from '../components/PromoPopup';
import { mono, P, STATUS_BADGE } from '../theme';
import type { AppStackParams } from '../navigation';

type Nav = NativeStackNavigationProp<AppStackParams>;

/** Satu track progres, 4 tahap. */
const TAHAP = ['Diterima', 'Dikonfirmasi', 'Sedang dikerjakan', 'Siap diambil'];

export default function HomeScreen() {
  const navigation = useNavigation<Nav>();
  const { session } = useAuth();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const safeTop = Math.max(14, insets.top + 8);
  const pad = 16;
  const { unreadFromAdmin } = useMobileSupportChat(session?.user.id ?? null);

  const [bookings, setBookings] = useState<BookingRingkas[] | null>(null);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [promos, setPromos] = useState<Promo[]>([]);
  const [belumDibaca, setBelumDibaca] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [refresh, setRefresh] = useState(false);
  const [slide, setSlide] = useState(0);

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
    api<NotificationResponse>('/api/v1/notifications')
      .then((n) => setBelumDibaca(n.unread_count))
      .catch(() => setBelumDibaca(0));
    api<Service[]>('/api/v1/services', { auth: false }).then(setServices).catch(() => setServices([]));
    api<Promo[]>('/api/v1/promos', { auth: false }).then(setPromos).catch(() => setPromos([]));
  }, []);

  useFocusEffect(
    useCallback(() => {
      muat();
      // Header beranda biru gelap; tab lain tetap terang.
      StatusBar.setBarStyle('light-content');
      return () => StatusBar.setBarStyle('dark-content');
    }, [muat])
  );

  useEffect(() => {
    const t = setInterval(muat, 10_000);
    return () => clearInterval(t);
  }, [muat]);

  async function tarikUlang() {
    setRefresh(true);
    await muat();
    setRefresh(false);
  }

  if (!bookings && error) {
    return (
      <View style={{ flex: 1, backgroundColor: P.surface, paddingTop: safeTop + 12, paddingHorizontal: pad }}>
        <ErrorBox message={error} onRetry={muat} />
      </View>
    );
  }
  if (!bookings) return <HomeSkeleton />;

  const aktif = bookings
    .filter((b) => b.status === 'menunggu' || b.status === 'dikonfirmasi' || b.status === 'diproses')
    .sort((a, b) => +new Date(a.scheduled_at) - +new Date(b.scheduled_at));
  const next = aktif[0];
  const slideW = Math.round((width - pad * 2) * 0.88);

  const menu = [
    { id: 'booking', label: 'Booking', icon: 'calendar' as const, isi: true, go: () => navigation.navigate('NewBooking') },
    { id: 'oli', label: 'Mesin & Oli', icon: 'water-outline' as const, isi: false, go: () => navigation.navigate('Services') },
    { id: 'ac', label: 'AC & Kabin', icon: 'snow-outline' as const, isi: false, go: () => navigation.navigate('Services') },
    { id: 'lain', label: 'Lainnya', icon: 'grid-outline' as const, isi: false, go: () => navigation.navigate('Services') }
  ];

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: P.surface }}
      contentContainerStyle={{ paddingBottom: Math.max(24, insets.bottom + 16) }}
      showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={refresh} onRefresh={tarikUlang} tintColor={P.primary} />}
    >
      <PromoPopup onBooking={() => navigation.navigate('NewBooking')} />

      <AppHeader
        judul="ServiceGo"
        onChat={() => navigation.navigate('ChatAdmin')}
        unread={unreadFromAdmin}
        onNotif={() => navigation.navigate('Notifikasi')}
        belumDibaca={belumDibaca}
        onProfile={() => navigation.navigate('Tabs', { screen: 'Akun' })}
        paddingBottom={36}
      />

      {/* Search bar mengambang di batas header & isi */}
      <View style={{ paddingHorizontal: pad, marginTop: -20, zIndex: 2 }}>
        <Pressable onPress={() => navigation.navigate('Services')} style={s.search}>
          <Ionicons name="search" size={18} color={P.primary} />
          <Text style={s.searchText} numberOfLines={1}>
            Cari servis, ganti oli, tune-up...
          </Text>
        </Pressable>
      </View>

      <View style={{ paddingHorizontal: pad, paddingTop: 16, gap: 20 }}>
        {/* Carousel promo unggulan */}
        {promos.length > 0 ? (
          <View style={{ gap: 8 }}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              snapToInterval={slideW + 12}
              decelerationRate="fast"
              contentContainerStyle={{ gap: 12 }}
              onMomentumScrollEnd={(e) =>
                setSlide(Math.round(e.nativeEvent.contentOffset.x / (slideW + 12)))
              }
            >
              {promos.map((p) => (
                <Pressable
                  key={p.id}
                  onPress={() => navigation.navigate('NewBooking')}
                  style={[s.slide, { width: slideW }]}
                >
                  {/* Poster yang sama dengan iklan pembuka; teksnya sudah ada di gambar. */}
                  <Image
                    source={require('../../assets/promo-pengguna-awal.webp')}
                    style={s.slideImg}
                    resizeMode="cover"
                  />
                </Pressable>
              ))}
            </ScrollView>

            <View style={s.dots}>
              {promos.map((p, i) => (
                <View key={p.id} style={[s.dot, i === slide && s.dotOn]} />
              ))}
            </View>
          </View>
        ) : null}

        {/* Kartu servis berjalan */}
        {next ? <KartuAktif b={next} nav={navigation} /> : null}

        {/* Menu cepat 4 aksi */}
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {menu.map((m) => (
            <Pressable
              key={m.id}
              onPress={m.go}
              style={({ pressed }) => [{ flex: 1, alignItems: 'center', gap: 6 }, pressed && { opacity: 0.7 }]}
            >
              <Ionicons name={m.icon} size={26} color={P.primary} />
              <Text style={[s.menuLabel, m.isi && { color: P.primary, fontWeight: '700' }]} numberOfLines={1}>
                {m.label}
              </Text>
            </Pressable>
          ))}
        </View>

        {/* Spesial buat kamu */}
        {promos.length > 0 ? (
          <View style={{ gap: 12 }}>
            <Judul
              teks="Spesial buat kamu"
              aksi="Pakai promo"
              onPress={() => navigation.navigate('NewBooking')}
            />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
              {promos.map((p) => (
                <Pressable
                  key={p.id}
                  onPress={() => navigation.navigate('NewBooking')}
                  style={s.promoCard}
                >
                  <View style={s.promoBlob} pointerEvents="none" />
                  <View style={{ gap: 8 }}>
                    <View style={s.promoBadge}>
                      <Text style={s.promoBadgeText}>
                        {p.discount_type === 'nominal'
                          ? `HEMAT ${fmtRp(p.discount_value)}`
                          : `DISKON ${p.discount_value}%`}
                      </Text>
                    </View>
                    <Text style={s.promoTitle} numberOfLines={2}>
                      {p.title}
                    </Text>
                  </View>
                  <View style={s.promoFoot}>
                    <View style={s.promoCode}>
                      <Text style={s.promoCodeText}>{p.code}</Text>
                    </View>
                    <Text style={s.promoExp} numberOfLines={1}>
                      {p.valid_until ? `s/d ${fmtDate(p.valid_until)}` : 'Tanpa batas'}
                    </Text>
                  </View>
                </Pressable>
              ))}
            </ScrollView>
          </View>
        ) : null}

        {/* Layanan populer — grid 2 kolom */}
        {services.length > 0 ? (
          <View style={{ gap: 12 }}>
            <Judul teks="Layanan populer" aksi="Lihat semua" onPress={() => navigation.navigate('Services')} />
            <View style={s.grid}>
              {services.slice(0, 4).map((sv) => (
                <Pressable
                  key={sv.id}
                  onPress={() => navigation.navigate('ServiceDetail', { id: sv.id })}
                  style={s.svcCard}
                >
                  <View style={s.svcIcon}>
                    <Ionicons
                      name={CATEGORY_ICONS[getServiceCategory(sv.name, sv.description)]}
                      size={18}
                      color={P.primary}
                    />
                  </View>
                  <View style={{ gap: 4, paddingHorizontal: 14, paddingBottom: 14 }}>
                    <Text style={s.svcName} numberOfLines={2}>
                      {sv.name}
                    </Text>
                    <Text style={s.svcSub} numberOfLines={2}>
                      {sv.description || 'Dikerjakan teknisi ServiceGo'}
                    </Text>
                    <View style={s.svcFoot}>
                      <Text style={s.svcPrice}>{fmtRp(sv.price)}</Text>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
                        <Text style={s.link}>Detail</Text>
                        <Ionicons name="arrow-forward" size={13} color={P.primary} />
                      </View>
                    </View>
                  </View>
                </Pressable>
              ))}
            </View>
          </View>
        ) : null}

        {/* Kendaraan kamu — daftar garasi */}
        <View style={{ gap: 12 }}>
          <Judul teks="Kendaraan kamu" aksi="Tambah" ikon="add" onPress={() => navigation.navigate('AddVehicle')} />
          {vehicles.length === 0 ? (
            <Pressable onPress={() => navigation.navigate('AddVehicle')} style={s.vehEmpty}>
              <Ionicons name="car-outline" size={22} color={P.onSurfaceVariant} />
              <Text style={s.vehEmptyText}>Belum ada kendaraan. Tambah dulu sebelum booking.</Text>
            </Pressable>
          ) : (
            <View style={s.vehList}>
              {vehicles.map((v, i) => {
                const diservis = next?.vehicle.id === v.id;
                return (
                  <Pressable
                    key={v.id}
                    onPress={() => navigation.navigate('NewBooking')}
                    style={[s.vehRow, i > 0 && { borderTopWidth: 1, borderTopColor: P.outlineVariant }]}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1, minWidth: 0 }}>
                      <View style={[s.vehIcon, diservis && { backgroundColor: P.secondary95 }]}>
                        <Ionicons
                          name="car-sport"
                          size={18}
                          color={diservis ? P.secondary : P.onSurfaceVariant}
                        />
                      </View>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={s.vehName} numberOfLines={1}>
                          {v.brand} {v.model}
                        </Text>
                        <Text style={[s.vehSub, diservis && { color: P.secondary }]} numberOfLines={1}>
                          {diservis ? `${v.year} · Sedang diservis` : `${v.vehicle_type} · ${v.year}`}
                        </Text>
                      </View>
                    </View>
                    <View style={[s.plate, diservis && { backgroundColor: P.inverseSurface }]}>
                      <Text style={[s.plateText, diservis && { color: P.inverseOnSurface }]}>
                        {v.plate_number}
                      </Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          )}
        </View>
      </View>
    </ScrollView>
  );
}

function Judul({
  teks,
  aksi,
  ikon,
  onPress
}: {
  teks: string;
  aksi: string;
  ikon?: 'add';
  onPress: () => void;
}) {
  return (
    <View style={s.judulRow}>
      <Text style={s.judul}>{teks}</Text>
      <Pressable onPress={onPress} hitSlop={8} style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
        {ikon === 'add' ? <Ionicons name="add" size={16} color={P.primary} /> : null}
        <Text style={s.link}>{aksi}</Text>
        {ikon ? null : <Ionicons name="arrow-forward" size={13} color={P.primary} />}
      </Pressable>
    </View>
  );
}

function KartuAktif({ b, nav }: { b: BookingRingkas; nav: Nav }) {
  const step = b.status === 'diproses' ? 3 : b.status === 'dikonfirmasi' ? 2 : 1;

  return (
    <View style={s.aktif}>
      <View style={s.aktifHead}>
        <View style={s.statusBadge}>
          <View style={s.statusDot} />
          <Text style={s.statusText}>{STATUS_BADGE[b.status]}</Text>
        </View>
        <Text style={s.kode}>{bookingCode(b.id)}</Text>
      </View>

      <View style={{ gap: 2 }}>
        <Text style={s.aktifTitle} numberOfLines={2}>
          {b.vehicle.brand} {b.vehicle.model} · {b.vehicle.plate_number}
        </Text>
        <Text style={s.aktifSub}>
          {b.booking_services.length} layanan · {fmtDate(b.scheduled_at)}
        </Text>
      </View>

      <View style={{ gap: 6 }}>
        <View style={s.trackHead}>
          <Text style={s.trackNow}>{TAHAP[step - 1]}</Text>
          <Text style={s.trackStep}>Tahap {step}/4</Text>
        </View>
        <View style={s.track}>
          <View style={[s.trackFill, { width: `${(step / 4) * 100}%` }]} />
        </View>
      </View>

      <View style={s.aktifFoot}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 }}>
          <Text style={s.aktifSub}>Estimasi:</Text>
          <Text style={s.aktifPrice}>{fmtRp(b.final_cost ?? b.estimated_cost)}</Text>
        </View>
        <Pressable onPress={() => nav.navigate('BookingDetail', { id: b.id })} style={s.aktifBtn}>
          <Text style={s.aktifBtnText}>Lihat Detail</Text>
          <Ionicons name="arrow-forward" size={14} color="#fff" />
        </Pressable>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: P.surfaceLowest,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: P.outlineVariant,
    paddingHorizontal: 16,
    minHeight: 44,
    shadowColor: '#0F172A',
    shadowOpacity: 0.12,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4
  },
  searchText: { flex: 1, fontSize: 14, color: P.onSurfaceVariant },

  slide: {
    height: 156,
    borderRadius: 16,
    backgroundColor: P.inverseSurface,
    overflow: 'hidden'
  },
  slideImg: { width: '100%', height: '100%' },
  dots: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: P.outlineVariant },
  dotOn: { width: 16, backgroundColor: P.primary },

  aktif: {
    backgroundColor: P.surfaceLowest,
    borderWidth: 1,
    borderColor: P.outlineVariant,
    borderRadius: 16,
    padding: 16,
    gap: 12
  },
  aktifHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: P.secondary95,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4
  },
  statusDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: P.secondary },
  statusText: { fontSize: 12, fontWeight: '600', color: P.secondary },
  kode: { fontFamily: mono, fontSize: 12, fontWeight: '600', color: P.onSurfaceVariant, letterSpacing: 0.4 },
  aktifTitle: { fontSize: 20, fontWeight: '600', color: P.onSurface, lineHeight: 28, letterSpacing: -0.15 },
  aktifSub: { fontSize: 12, color: P.onSurfaceVariant },
  trackHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  trackNow: { fontSize: 11, fontWeight: '600', color: P.onSurface },
  trackStep: { fontSize: 11, fontWeight: '600', color: P.onSurfaceVariant },
  track: { height: 6, borderRadius: 3, backgroundColor: P.surfaceHigh, overflow: 'hidden' },
  trackFill: { height: '100%', borderRadius: 3, backgroundColor: P.primary },
  aktifFoot: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    borderTopWidth: 1,
    borderTopColor: P.outlineVariant,
    paddingTop: 10
  },
  aktifPrice: { fontFamily: mono, fontSize: 13, fontWeight: '600', color: P.onSurface },
  aktifBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: P.primary,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 9
  },
  aktifBtnText: { fontSize: 12, fontWeight: '600', color: '#fff' },

  menuLabel: { fontSize: 11, fontWeight: '600', color: P.onSurface },

  judulRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  judul: { fontSize: 16, fontWeight: '600', color: P.onSurface, flexShrink: 1 },
  link: { fontSize: 12, fontWeight: '600', color: P.primary },

  promoCard: {
    width: 236,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: P.primary90,
    backgroundColor: P.primary95,
    padding: 14,
    gap: 16,
    overflow: 'hidden',
    justifyContent: 'space-between'
  },
  promoBlob: {
    position: 'absolute',
    top: -24,
    right: -24,
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: 'rgba(255,255,255,0.5)'
  },
  promoBadge: {
    alignSelf: 'flex-start',
    backgroundColor: P.surfaceLowest,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 2
  },
  promoBadgeText: { fontSize: 11, fontWeight: '600', color: P.primary, letterSpacing: 0.3 },
  promoTitle: { fontSize: 14, fontWeight: '600', color: P.onSurface, lineHeight: 19 },
  promoFoot: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    borderTopWidth: 1,
    borderTopColor: P.primary90,
    borderStyle: 'dashed',
    paddingTop: 10
  },
  promoCode: {
    backgroundColor: P.surfaceLowest,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 4
  },
  promoCodeText: { fontFamily: mono, fontSize: 12, fontWeight: '600', color: P.primary, letterSpacing: 0.4 },
  promoExp: { fontSize: 12, color: P.onSurface, flexShrink: 1 },

  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  svcCard: {
    width: '47.6%',
    flexGrow: 1,
    backgroundColor: P.surfaceLowest,
    borderWidth: 1,
    borderColor: P.outlineVariant,
    borderRadius: 16,
    overflow: 'hidden',
    justifyContent: 'space-between',
    gap: 10
  },
  svcIcon: {
    width: 40,
    height: 40,
    borderBottomRightRadius: 16,
    backgroundColor: P.primary95,
    alignItems: 'center',
    justifyContent: 'center'
  },
  svcName: { fontSize: 14, fontWeight: '600', color: P.onSurface, lineHeight: 19 },
  svcSub: { fontSize: 12, color: P.onSurfaceVariant, lineHeight: 16 },
  svcFoot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6, paddingTop: 6 },
  svcPrice: { fontFamily: mono, fontSize: 12, fontWeight: '600', color: P.onSurface, flexShrink: 1 },

  vehList: {
    backgroundColor: P.surfaceLowest,
    borderWidth: 1,
    borderColor: P.outlineVariant,
    borderRadius: 16,
    overflow: 'hidden'
  },
  vehRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12
  },
  vehIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: P.surfaceLow,
    alignItems: 'center',
    justifyContent: 'center'
  },
  vehName: { fontSize: 14, fontWeight: '600', color: P.onSurface },
  vehSub: { fontSize: 12, color: P.onSurfaceVariant },
  plate: {
    backgroundColor: P.surfaceLow,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 5
  },
  plateText: { fontFamily: mono, fontSize: 12, fontWeight: '600', color: P.onSurface, letterSpacing: 0.4 },
  vehEmpty: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: P.surfaceLowest,
    borderWidth: 1,
    borderColor: P.outlineVariant,
    borderRadius: 16,
    padding: 16
  },
  vehEmptyText: { flex: 1, fontSize: 13, color: P.onSurfaceVariant, lineHeight: 18 }
});
