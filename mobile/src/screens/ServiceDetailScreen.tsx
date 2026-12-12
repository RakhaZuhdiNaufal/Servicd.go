import React, { useCallback, useState } from 'react';
import { Pressable, ScrollView, StatusBar, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../lib/api';
import { fmtRp } from '../lib/format';
import {
  CATEGORY_ICONS,
  SERVICE_CATEGORIES,
  formatDuration,
  getServiceCategory
} from '../lib/kategori';
import type { Service } from '../lib/types';
import { ErrorBox } from '../components/ui';
import { ServiceDetailSkeleton } from '../components/Skeletons';
import { AppHeader } from '../components/AppHeader';
import { mono, P } from '../theme';
import type { AppStackParams } from '../navigation';

type Props = NativeStackScreenProps<AppStackParams, 'ServiceDetail'>;

export default function ServiceDetailScreen({ route, navigation }: Props) {
  const { id } = route.params;
  const insets = useSafeAreaInsets();
  const [all, setAll] = useState<Service[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  // API tidak punya endpoint per layanan, jadi daftar layanan aktif diambil lalu dicari.
  const muat = useCallback(async () => {
    try {
      setAll(await api<Service[]>('/api/v1/services', { auth: false }));
      setError(null);
    } catch (e: any) {
      setError(e.message);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      muat();
      StatusBar.setBarStyle('light-content');
      return () => StatusBar.setBarStyle('dark-content');
    }, [muat])
  );

  if (!all && error) {
    return (
      <View style={s.pad}>
        <ErrorBox message={error} onRetry={muat} />
      </View>
    );
  }
  if (!all) return <ServiceDetailSkeleton />;

  const service = all.find((x) => x.id === id);
  if (!service) {
    return (
      <View style={s.pad}>
        <ErrorBox message="Layanan ini sudah tidak tersedia." />
      </View>
    );
  }

  const kat = getServiceCategory(service.name, service.description);
  const katLabel = SERVICE_CATEGORIES.find((k) => k.id === kat)?.label ?? 'Layanan';
  const sejenis = all
    .filter((x) => x.id !== id && getServiceCategory(x.name, x.description) === kat)
    .slice(0, 3);
  const barBawah = Math.max(12, insets.bottom);

  return (
    <View style={{ flex: 1, backgroundColor: P.surface }}>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingBottom: 110 + barBawah }}
        showsVerticalScrollIndicator={false}
      >
        <AppHeader judul="Detail layanan" onBack={() => navigation.goBack()} paddingBottom={36}>
          <View style={s.katChip}>
            <Ionicons name={CATEGORY_ICONS[kat]} size={13} color="#fff" />
            <Text style={s.katChipText}>{katLabel}</Text>
          </View>
        </AppHeader>

        {/* Kartu ringkasan mengambang di batas header */}
        <View style={{ paddingHorizontal: 16, marginTop: -20, zIndex: 2 }}>
          <View style={[s.kartu, s.hero]}>
            <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
              <View style={s.ikonBesar}>
                <Ionicons name={CATEGORY_ICONS[kat]} size={22} color={P.primary} />
              </View>
              <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                <Text style={s.nama}>{service.name}</Text>
                {service.description ? <Text style={s.sub}>{service.description}</Text> : null}
              </View>
            </View>

            <View style={s.heroBawah}>
              {/* Spacer selebar kotak ikon, biar lurus sama nama layanan */}
              <View style={{ width: 44 }} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={s.sub}>Harga layanan</Text>
                <Text style={s.harga}>{fmtRp(service.price)}</Text>
              </View>
              <View style={{ flex: 1, gap: 2, borderLeftWidth: 1, borderLeftColor: P.outlineVariant, paddingLeft: 12 }}>
                <Text style={s.sub}>Perkiraan waktu</Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                  <Ionicons name="time-outline" size={15} color={P.onSurfaceVariant} />
                  <Text style={s.durasiBesar}>{formatDuration(service.duration_minutes)}</Text>
                </View>
              </View>
            </View>
          </View>
        </View>

        <View style={{ paddingHorizontal: 16, paddingTop: 16, gap: 14 }}>
          {/* Yang kamu dapat */}
          <View style={[s.kartu, { gap: 12 }]}>
            <Text style={s.seksi}>Yang kamu dapat</Text>
            <Poin ikon="checkmark-circle" warna="#15803D" teks={`${service.name} dikerjakan teknisi bengkel`} />
            <Poin ikon="checkmark-circle" warna="#15803D" teks="Harga sudah termasuk biaya jasa pengerjaan bengkel" />
            <Poin
              ikon="shield-checkmark-outline"
              warna={P.primary}
              teks="Kalau mekanik menemukan pekerjaan tambahan, bengkel mengabari dulu sebelum dikerjakan"
              redup
            />
          </View>

          {/* Layanan sejenis */}
          {sejenis.length > 0 ? (
            <View style={{ gap: 10 }}>
              <View style={s.seksiRow}>
                <Text style={s.seksi}>Layanan sejenis</Text>
                <Pressable onPress={() => navigation.navigate('Services')} style={s.lihat}>
                  <Text style={s.lihatText}>Lihat semua</Text>
                  <Ionicons name="chevron-forward" size={15} color={P.primary} />
                </Pressable>
              </View>

              {sejenis.map((sv) => {
                const k = getServiceCategory(sv.name, sv.description);
                return (
                  <View key={sv.id} style={s.kartu}>
                    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
                      <View style={s.ikon}>
                        <Ionicons name={CATEGORY_ICONS[k]} size={20} color={P.primary} />
                      </View>
                      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                        <Text style={s.namaKecil}>{sv.name}</Text>
                        <Text style={s.sub} numberOfLines={2}>
                          {sv.description || 'Dikerjakan teknisi ServiceGo'}
                        </Text>
                      </View>
                    </View>
                    <View style={s.bawah}>
                      <View style={{ width: 40 }} />
                      <View style={s.durasi}>
                        <Ionicons name="time-outline" size={12} color={P.onSurfaceVariant} />
                        <Text style={s.durasiText}>{formatDuration(sv.duration_minutes)}</Text>
                      </View>
                      <Pressable
                        onPress={() => navigation.push('ServiceDetail', { id: sv.id })}
                        style={s.pilih}
                      >
                        <Text style={s.pilihText}>Lihat</Text>
                      </Pressable>
                    </View>
                  </View>
                );
              })}
            </View>
          ) : null}
        </View>
      </ScrollView>

      {/* Aksi booking, menempel di bawah */}
      <View style={[s.bar, { paddingBottom: barBawah }]}>
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Text style={s.sub}>Termasuk jasa · {formatDuration(service.duration_minutes)}</Text>
          <Text style={s.harga}>{fmtRp(service.price)}</Text>
        </View>
        <Pressable
          onPress={() => navigation.navigate('NewBooking', { services: [service.id] })}
          style={s.cta}
        >
          <Text style={s.ctaText}>Booking layanan ini</Text>
          <Ionicons name="arrow-forward" size={15} color="#fff" />
        </Pressable>
      </View>
    </View>
  );
}

function Poin({
  ikon,
  warna,
  teks,
  redup
}: {
  ikon: keyof typeof Ionicons.glyphMap;
  warna: string;
  teks: string;
  redup?: boolean;
}) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
      <Ionicons name={ikon} size={18} color={warna} style={{ marginTop: 1 }} />
      <Text style={[s.poin, redup && { color: P.onSurfaceVariant }]}>{teks}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  pad: { flex: 1, backgroundColor: P.surface, padding: 16 },

  katChip: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: P.primaryContainer,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4
  },
  katChipText: { fontSize: 11, fontWeight: '600', color: '#fff' },

  kartu: {
    backgroundColor: P.surfaceLowest,
    borderWidth: 1,
    borderColor: P.outlineVariant,
    borderRadius: 16,
    padding: 14
  },
  hero: {
    gap: 14,
    shadowColor: '#0F172A',
    shadowOpacity: 0.1,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4
  },
  heroBawah: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderTopWidth: 1,
    borderTopColor: P.outlineVariant,
    paddingTop: 14
  },
  ikonBesar: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: P.primary95,
    alignItems: 'center',
    justifyContent: 'center'
  },
  ikon: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: P.primary95,
    alignItems: 'center',
    justifyContent: 'center'
  },
  nama: { fontSize: 18, fontWeight: '700', color: P.onSurface, lineHeight: 24 },
  namaKecil: { fontSize: 14, fontWeight: '600', color: P.onSurface, lineHeight: 19 },
  sub: { fontSize: 12, color: P.onSurfaceVariant, lineHeight: 17 },
  harga: { fontFamily: mono, fontSize: 16, fontWeight: '600', color: P.primary },
  durasiBesar: { fontSize: 14, fontWeight: '600', color: P.onSurface },

  seksi: { fontSize: 16, fontWeight: '600', color: P.onSurface, flexShrink: 1 },
  seksiRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  lihat: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  lihatText: { fontSize: 12, fontWeight: '600', color: P.primary },
  poin: { flex: 1, fontSize: 12, color: P.onSurface, lineHeight: 18 },

  bawah: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderTopWidth: 1,
    borderTopColor: P.outlineVariant,
    marginTop: 12,
    paddingTop: 10
  },
  durasi: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: P.surfaceLow,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3
  },
  durasiText: { fontSize: 11, fontWeight: '600', color: P.onSurfaceVariant },
  pilih: {
    marginLeft: 'auto',
    borderRadius: 999,
    backgroundColor: P.primary95,
    paddingHorizontal: 16,
    paddingVertical: 7
  },
  pilihText: { fontSize: 12, fontWeight: '600', color: P.primary },

  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: P.surfaceLowest,
    borderTopWidth: 1,
    borderTopColor: P.outlineVariant,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 16,
    paddingTop: 12
  },
  cta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: P.primary,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 11
  },
  ctaText: { fontSize: 13, fontWeight: '600', color: '#fff' }
});
