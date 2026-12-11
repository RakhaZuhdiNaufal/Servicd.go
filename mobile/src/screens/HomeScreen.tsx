import React, { useCallback, useEffect, useState } from 'react';
import {
  Linking,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../auth';
import { api } from '../lib/api';
import { bookingCode, fmtDate, fmtRp, fmtTime } from '../lib/format';
import { CATEGORY_ICONS, formatDuration, getServiceCategory } from '../lib/kategori';
import { useMobileSupportChat } from '../lib/supportChat';
import type { BookingRingkas, Promo, Service, Vehicle } from '../lib/types';
import { ErrorBox, Loading } from '../components/ui';
import { C, mono, STATUS_BADGE, STATUS_COLOR } from '../theme';
import type { AppStackParams } from '../navigation';

type Nav = NativeStackNavigationProp<AppStackParams>;

const PROGRESS = ['Diterima', 'Dikonfirmasi', 'Dikerjakan', 'Siap diambil'];

type QuickTile = {
  id: string;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  bg: string;
  color: string;
  onPress: () => void;
};

/**
 * Beranda mobile bergaya super-app (Gojek / GoPay):
 * - Header biru dengan search bar, chat admin, dan ringkasan booking/garasi
 * - Grid menu cepat 2x4
 * - Strip status cepat & kartu booking aktif ringkas
 * - Carousel horizontal promo & layanan populer
 */
export default function HomeScreen() {
  const navigation = useNavigation<Nav>();
  const { session } = useAuth();
  const insets = useSafeAreaInsets();
  const safeTop = Math.max(16, insets.top + 10);
  const safeSide = Math.max(16, insets.left + 12, insets.right + 12);
  const { unreadFromAdmin } = useMobileSupportChat(session?.user.id ?? null);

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
    api<Service[]>('/api/v1/services', { auth: false }).then(setServices).catch(() => setServices([]));
    api<Promo[]>('/api/v1/promos', { auth: false }).then(setPromos).catch(() => setPromos([]));
  }, []);

  useFocusEffect(
    useCallback(() => {
      muat();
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
      <View style={{ flex: 1, backgroundColor: C.bg, paddingTop: safeTop + 12, paddingHorizontal: safeSide }}>
        <ErrorBox message={error} onRetry={muat} />
      </View>
    );
  }
  if (!bookings) return <Loading text="Memuat beranda…" />;

  const aktif = bookings
    .filter((b) => b.status === 'menunggu' || b.status === 'dikonfirmasi' || b.status === 'diproses')
    .sort((a, b) => +new Date(a.scheduled_at) - +new Date(b.scheduled_at));
  const next = aktif[0];

  const tiles: QuickTile[] = [
    {
      id: 'booking',
      label: 'Booking Servis',
      icon: 'calendar',
      bg: '#DBEAFE',
      color: C.blue,
      onPress: () => navigation.navigate('NewBooking')
    },
    {
      id: 'chat',
      label: 'Chat Admin',
      icon: 'chatbubbles',
      bg: '#DCFCE7',
      color: '#15803D',
      onPress: () => navigation.navigate('ChatAdmin')
    },
    {
      id: 'garasi',
      label: 'Kendaraan',
      icon: 'car-sport',
      bg: '#FFEDD5',
      color: '#C2410C',
      onPress: () => navigation.navigate('AddVehicle')
    },
    {
      id: 'harga',
      label: 'Semua Layanan',
      icon: 'grid',
      bg: '#EDE9FE',
      color: '#6D28D9',
      onPress: () => navigation.navigate('Services')
    },
    {
      id: 'mesin',
      label: 'Mesin & Oli',
      icon: 'water',
      bg: '#FEF3C7',
      color: '#B45309',
      onPress: () => navigation.navigate('Services')
    },
    {
      id: 'rem',
      label: 'Rem & Kaki',
      icon: 'disc',
      bg: '#FEE2E2',
      color: '#B91C1C',
      onPress: () => navigation.navigate('Services')
    },
    {
      id: 'ac',
      label: 'AC & Kabin',
      icon: 'snow',
      bg: '#E0F2FE',
      color: '#0369A1',
      onPress: () => navigation.navigate('Services')
    },
    {
      id: 'riwayat',
      label: 'Riwayat',
      icon: 'receipt',
      bg: '#F1F5F9',
      color: '#334155',
      onPress: () => navigation.navigate('Tabs', { screen: 'Riwayat' })
    }
  ];

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: C.bg }}
      contentContainerStyle={{ paddingBottom: Math.max(24, insets.bottom + 14) }}
      showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={refresh} onRefresh={tarikUlang} tintColor="#fff" />}
    >
      {/* Header Biru ala GoPay / Gojek */}
      <View style={[s.heroHeader, { paddingTop: safeTop, paddingHorizontal: safeSide }]}>
        {/* Search Bar + Chat + Profil */}
        <View style={s.topRow}>
          <Pressable onPress={() => navigation.navigate('Services')} style={s.searchPill}>
            <Ionicons name="search" size={18} color={C.sub} />
            <Text style={s.searchText} numberOfLines={1}>
              Cari servis, ganti oli, tune-up…
            </Text>
          </Pressable>

          <Pressable onPress={() => navigation.navigate('ChatAdmin')} style={s.iconCircle}>
            <Ionicons name="chatbubble-ellipses" size={20} color="#fff" />
            {unreadFromAdmin > 0 ? (
              <View style={s.unreadDot}>
                <Text style={s.unreadText}>{unreadFromAdmin > 9 ? '9+' : unreadFromAdmin}</Text>
              </View>
            ) : null}
          </Pressable>

          <Pressable onPress={() => navigation.navigate('Tabs', { screen: 'Akun' })} style={s.iconCircle}>
            <Ionicons name="person" size={20} color="#fff" />
          </Pressable>
        </View>

        {/* Kartu Wallet / Status Cepat */}
        <View style={s.walletCard}>
          <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
            <Text style={s.walletEyebrow}>SERVICEGO DEPOK</Text>
            <Text style={s.walletBig} numberOfLines={1}>
              {next ? STATUS_BADGE[next.status] : 'Siap Servis'}
            </Text>
            <Text style={s.walletSub} numberOfLines={2}>
              {next
                ? `${next.vehicle.brand} ${next.vehicle.model} · ${fmtDate(next.scheduled_at)}`
                : `${vehicles.length} kendaraan tersimpan`}
            </Text>
          </View>

          <View style={s.walletActions}>
            <Pressable
              onPress={() => (next ? navigation.navigate('BookingDetail', { id: next.id }) : navigation.navigate('NewBooking'))}
              style={s.walletBtn}
            >
              <Ionicons name={next ? 'eye-outline' : 'add-circle'} size={20} color="#fff" />
              <Text style={s.walletBtnText}>{next ? 'Detail' : 'Booking'}</Text>
            </Pressable>

            <Pressable onPress={() => navigation.navigate('ChatAdmin')} style={s.walletBtn}>
              <Ionicons name="headset-outline" size={20} color="#fff" />
              <Text style={s.walletBtnText}>Chat CS</Text>
            </Pressable>
          </View>
        </View>
      </View>

      {/* Body */}
      <View style={{ paddingHorizontal: safeSide, gap: 20, marginTop: 16 }}>
        {/* Grid Ikon 2x4 ala Gojek */}
        <View style={s.gridCard}>
          {tiles.map((t) => (
            <Pressable
              key={t.id}
              onPress={t.onPress}
              style={({ pressed }) => [s.tileItem, pressed && { opacity: 0.75 }]}
            >
              <View style={[s.tileIcon, { backgroundColor: t.bg }]}>
                <Ionicons name={t.icon} size={24} color={t.color} />
              </View>
              <Text style={s.tileLabel} numberOfLines={2}>
                {t.label}
              </Text>
            </Pressable>
          ))}
        </View>

        {/* Strip Ringkas Horizontal ala Gojek */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
          <Pressable
            onPress={() => (next ? navigation.navigate('BookingDetail', { id: next.id }) : navigation.navigate('NewBooking'))}
            style={s.miniPill}
          >
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={s.miniLabel}>Booking Aktif</Text>
              <Text style={s.miniVal} numberOfLines={1}>
                {aktif.length > 0 ? `${aktif.length} Berjalan` : 'Buat Baru'}
              </Text>
            </View>
            <Ionicons name="calendar-outline" size={20} color={C.blue} />
          </Pressable>

          <Pressable onPress={() => navigation.navigate('Tabs', { screen: 'Akun' })} style={s.miniPill}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={s.miniLabel}>Garasi Saya</Text>
              <Text style={s.miniVal} numberOfLines={1}>
                {vehicles.length} Kendaraan
              </Text>
            </View>
            <Ionicons name="car-outline" size={20} color={C.accent} />
          </Pressable>

          <Pressable onPress={() => navigation.navigate('ChatAdmin')} style={s.miniPill}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={s.miniLabel}>Bantuan CS</Text>
              <Text style={s.miniVal} numberOfLines={1}>
                Chat Admin
              </Text>
            </View>
            <Ionicons name="chatbubble-outline" size={20} color="#059669" />
          </Pressable>
        </ScrollView>

        {/* Kartu Booking Aktif (Ringkas & Mobile-Friendly) */}
        {next ? <ActiveBookingCompact b={next} nav={navigation} /> : null}

        {/* Spesial Buat Kamu (Carousel Promo Horizontal) */}
        {promos.length > 0 ? (
          <View style={{ gap: 10 }}>
            <View style={s.secHead}>
              <Text style={s.secTitle}>Spesial buat kamu</Text>
              <Pressable onPress={() => navigation.navigate('NewBooking')} hitSlop={8}>
                <Text style={s.secLink}>Pakai promo →</Text>
              </Pressable>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
              {promos.map((p) => (
                <Pressable key={p.id} onPress={() => navigation.navigate('NewBooking')} style={s.promoCard}>
                  <View style={s.promoBadge}>
                    <Text style={s.promoBadgeText}>
                      {p.discount_type === 'nominal' ? `HEMAT ${fmtRp(p.discount_value)}` : `DISKON ${p.discount_value}%`}
                    </Text>
                  </View>
                  <Text style={s.promoTitle} numberOfLines={2}>
                    {p.title}
                  </Text>
                  <View style={s.promoFoot}>
                    <View style={s.promoCodeBox}>
                      <Text style={s.promoCode}>{p.code}</Text>
                    </View>
                    <Text style={s.promoExp} numberOfLines={1}>
                      {p.valid_until ? `s/d ${fmtDate(p.valid_until)}` : 'Berlaku'}
                    </Text>
                  </View>
                </Pressable>
              ))}
            </ScrollView>
          </View>
        ) : null}

        {/* Layanan Populer (Carousel Horizontal) */}
        {services.length > 0 ? (
          <View style={{ gap: 10 }}>
            <View style={s.secHead}>
              <Text style={s.secTitle}>Layanan populer</Text>
              <Pressable onPress={() => navigation.navigate('Services')} hitSlop={8}>
                <Text style={s.secLink}>Lihat semua →</Text>
              </Pressable>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
              {services.slice(0, 6).map((sv) => {
                const cat = getServiceCategory(sv.name, sv.description);
                return (
                  <Pressable
                    key={sv.id}
                    onPress={() => navigation.navigate('ServiceDetail', { id: sv.id })}
                    style={s.svcCard}
                  >
                    <View style={s.svcTop}>
                      <Ionicons name={CATEGORY_ICONS[cat]} size={20} color={C.blue} />
                      <Text style={s.svcDur}>{formatDuration(sv.duration_minutes)}</Text>
                    </View>
                    <Text style={s.svcName} numberOfLines={2}>
                      {sv.name}
                    </Text>
                    <Text style={s.svcPrice}>{fmtRp(sv.price)}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        ) : null}

        {/* Garasi Saya (Carousel Horizontal Kendaraan) */}
        <View style={{ gap: 10 }}>
          <View style={s.secHead}>
            <Text style={s.secTitle}>Kendaraan kamu</Text>
            <Pressable onPress={() => navigation.navigate('AddVehicle')} hitSlop={8}>
              <Text style={s.secLink}>+ Tambah</Text>
            </Pressable>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
            {vehicles.map((v) => (
              <Pressable
                key={v.id}
                onPress={() => navigation.navigate('NewBooking')}
                style={s.vehCard}
              >
                <View style={s.plate}>
                  <Text style={s.plateText}>{v.plate_number}</Text>
                </View>
                <Text style={s.vehName} numberOfLines={1}>
                  {v.brand} {v.model}
                </Text>
                <Text style={s.vehSub}>
                  {v.vehicle_type} · {v.year}
                </Text>
              </Pressable>
            ))}
            <Pressable onPress={() => navigation.navigate('AddVehicle')} style={s.vehAddCard}>
              <Ionicons name="add-circle-outline" size={26} color={C.blue} />
              <Text style={s.vehAddText}>Tambah Mobil/Motor</Text>
            </Pressable>
          </ScrollView>
        </View>
      </View>
    </ScrollView>
  );
}

function ActiveBookingCompact({ b, nav }: { b: BookingRingkas; nav: Nav }) {
  const step = b.status === 'diproses' ? 3 : b.status === 'dikonfirmasi' ? 2 : 1;
  const layanan = b.booking_services.map((bs) => bs.service.name).join(', ');

  return (
    <Pressable onPress={() => nav.navigate('BookingDetail', { id: b.id })} style={s.activeCard}>
      <View style={s.activeHead}>
        <View style={[s.badge, { backgroundColor: `${STATUS_COLOR[b.status]}1A` }]}>
          <Text style={[s.badgeText, { color: STATUS_COLOR[b.status] }]}>{STATUS_BADGE[b.status]}</Text>
        </View>
        <Text style={s.activeCode}>{bookingCode(b.id)}</Text>
      </View>

      <View style={{ gap: 3 }}>
        <Text style={s.activeTitle} numberOfLines={1}>
          {b.vehicle.brand} {b.vehicle.model} · {b.vehicle.plate_number}
        </Text>
        <Text style={s.activeSub} numberOfLines={1}>
          {fmtDate(b.scheduled_at)} · {fmtTime(b.scheduled_at)} WIB
        </Text>
        {layanan ? (
          <Text style={s.activeSvc} numberOfLines={2}>
            {layanan}
          </Text>
        ) : null}
      </View>

      <View style={{ flexDirection: 'row', gap: 5 }}>
        {PROGRESS.map((p, i) => (
          <View key={p} style={{ flex: 1, gap: 4 }}>
            <View style={[s.progBar, { backgroundColor: i < step ? C.accent : C.border }]} />
            <Text style={[s.progLbl, i === step - 1 && { color: C.ink, fontWeight: '700' }]} numberOfLines={1}>
              {p}
            </Text>
          </View>
        ))}
      </View>

      <View style={s.activeFoot}>
        <Text style={s.activePrice}>{fmtRp(b.final_cost ?? b.estimated_cost)}</Text>
        <View style={s.activeBtns}>
          {b.branch?.phone ? (
            <Pressable
              onPress={() => Linking.openURL(`tel:${b.branch!.phone.replace(/[^0-9+]/g, '')}`)}
              style={s.smallOutlineBtn}
            >
              <Ionicons name="call-outline" size={14} color={C.ink} />
              <Text style={s.smallOutlineText}>Telepon</Text>
            </Pressable>
          ) : null}
          <View style={s.smallBlueBtn}>
            <Text style={s.smallBlueText}>Lihat Detail</Text>
          </View>
        </View>
      </View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  heroHeader: {
    backgroundColor: '#1E3A8A',
    paddingBottom: 20,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    gap: 14
  },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  searchPill: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#fff',
    borderRadius: 999,
    paddingHorizontal: 14,
    minHeight: 42
  },
  searchText: { flex: 1, fontSize: 13, color: C.sub },
  iconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center'
  },
  unreadDot: {
    position: 'absolute',
    top: -3,
    right: -3,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#EF4444',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4
  },
  unreadText: { color: '#fff', fontSize: 10, fontWeight: '800' },

  walletCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: 'rgba(15,23,42,0.45)',
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)'
  },
  walletEyebrow: { fontSize: 10, fontWeight: '800', letterSpacing: 1, color: '#93C5FD' },
  walletBig: { fontSize: 20, fontWeight: '800', color: '#fff' },
  walletSub: { fontSize: 12, color: '#E2E8F0', lineHeight: 16 },
  walletActions: { flexDirection: 'row', gap: 8 },
  walletBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderRadius: 12,
    paddingHorizontal: 11,
    paddingVertical: 9,
    minWidth: 62
  },
  walletBtnText: { fontSize: 11, fontWeight: '700', color: '#fff' },

  gridCard: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    backgroundColor: C.card,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: C.border,
    paddingVertical: 14,
    paddingHorizontal: 6,
    rowGap: 14
  },
  tileItem: { width: '25%', alignItems: 'center', gap: 6, paddingHorizontal: 4 },
  tileIcon: { width: 50, height: 50, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  tileLabel: { fontSize: 12, fontWeight: '600', color: C.ink, textAlign: 'center', lineHeight: 15 },

  miniPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: C.card,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: C.border,
    paddingHorizontal: 14,
    paddingVertical: 11,
    minWidth: 148
  },
  miniLabel: { fontSize: 11, color: C.sub },
  miniVal: { fontSize: 14, fontWeight: '800', color: C.ink },

  secHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  secTitle: { fontSize: 17, fontWeight: '800', color: C.ink, flexShrink: 1 },
  secLink: { fontSize: 13, fontWeight: '700', color: C.blue },

  promoCard: {
    width: 224,
    backgroundColor: '#0F172A',
    borderRadius: 16,
    padding: 14,
    gap: 10,
    justifyContent: 'space-between'
  },
  promoBadge: { alignSelf: 'flex-start', backgroundColor: C.accent, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3 },
  promoBadgeText: { fontSize: 11, fontWeight: '800', color: '#fff' },
  promoTitle: { fontSize: 14, fontWeight: '700', color: '#fff', lineHeight: 19 },
  promoFoot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  promoCodeBox: { backgroundColor: 'rgba(255,255,255,0.14)', borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3 },
  promoCode: { fontFamily: mono, fontSize: 11, fontWeight: '700', color: '#fff' },
  promoExp: { fontSize: 11, color: '#CBD5E1', flexShrink: 1 },

  svcCard: {
    width: 176,
    backgroundColor: C.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: C.border,
    padding: 14,
    gap: 8,
    justifyContent: 'space-between'
  },
  svcTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  svcDur: { fontSize: 11, color: C.sub, fontWeight: '600' },
  svcName: { fontSize: 14, fontWeight: '700', color: C.ink, lineHeight: 19 },
  svcPrice: { fontSize: 15, fontWeight: '800', color: C.blue },

  vehCard: {
    width: 164,
    backgroundColor: C.card,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: C.border,
    padding: 12,
    gap: 6
  },
  plate: { alignSelf: 'flex-start', backgroundColor: '#111827', borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3 },
  plateText: { color: '#fff', fontFamily: mono, fontWeight: '700', fontSize: 11, letterSpacing: 0.8 },
  vehName: { fontSize: 14, fontWeight: '700', color: C.ink },
  vehSub: { fontSize: 12, color: C.sub },
  vehAddCard: {
    width: 130,
    backgroundColor: C.card,
    borderRadius: 14,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#93C5FD',
    padding: 12,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6
  },
  vehAddText: { fontSize: 12, fontWeight: '700', color: C.blue, textAlign: 'center' },

  activeCard: {
    backgroundColor: C.card,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: C.border,
    padding: 16,
    gap: 12
  },
  activeHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' },
  badge: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  badgeText: { fontSize: 12, fontWeight: '700' },
  activeCode: { fontFamily: mono, fontSize: 12, color: C.sub },
  activeTitle: { fontSize: 15, fontWeight: '800', color: C.ink },
  activeSub: { fontSize: 13, color: C.sub },
  activeSvc: { fontSize: 13, color: '#334155', lineHeight: 18 },
  progBar: { height: 5, borderRadius: 3 },
  progLbl: { fontSize: 10, color: C.sub },
  activeFoot: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    borderTopWidth: 1,
    borderTopColor: C.border,
    paddingTop: 10,
    flexWrap: 'wrap'
  },
  activePrice: { fontSize: 16, fontWeight: '800', color: C.ink },
  activeBtns: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  smallOutlineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7
  },
  smallOutlineText: { fontSize: 12, fontWeight: '700', color: C.ink },
  smallBlueBtn: { backgroundColor: C.blue, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 7 },
  smallBlueText: { fontSize: 12, fontWeight: '700', color: '#fff' }
});
