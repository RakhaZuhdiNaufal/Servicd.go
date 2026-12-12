import React, { useCallback, useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  View
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../lib/api';
import { fmtRp } from '../lib/format';
import {
  CATEGORY_ICONS,
  SERVICE_CATEGORIES,
  formatDuration,
  getServiceCategory
} from '../lib/kategori';
import type { ServiceCategoryId } from '../lib/kategori';
import type { Service } from '../lib/types';
import { Empty, ErrorBox } from '../components/ui';
import { ServicesSkeleton } from '../components/Skeletons';
import { AppHeader } from '../components/AppHeader';
import { mono, P } from '../theme';
import type { AppStackParams } from '../navigation';

type Nav = NativeStackNavigationProp<AppStackParams>;

/** Warna kotak ikon berselang-seling per kategori, meniru mockup. */
const IKON_WARNA: Record<ServiceCategoryId, { bg: string; ink: string }> = {
  mesin: { bg: P.primary95, ink: P.primary },
  oli: { bg: P.primary95, ink: P.primary },
  rem: { bg: '#F1F5F9', ink: '#475569' },
  kelistrikan: { bg: P.secondary95, ink: P.secondary },
  ac: { bg: P.primary95, ink: P.primary },
  'kaca-film': { bg: '#F1F5F9', ink: '#475569' },
  'kaki-kaki': { bg: '#F1F5F9', ink: '#475569' }
};

export default function ServicesScreen() {
  const navigation = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const [services, setServices] = useState<Service[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [kategori, setKategori] = useState<ServiceCategoryId | 'semua'>('semua');
  const [cari, setCari] = useState('');
  const [dipilih, setDipilih] = useState<string[]>([]);

  const muat = useCallback(async () => {
    try {
      setServices(await api<Service[]>('/api/v1/services', { auth: false }));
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

  /** Hanya kategori yang benar-benar punya layanan yang dijadikan pil. */
  const pills = useMemo(() => {
    const ada = new Set((services ?? []).map((sv) => getServiceCategory(sv.name, sv.description)));
    return SERVICE_CATEGORIES.filter((k) => ada.has(k.id));
  }, [services]);

  const tampil = useMemo(() => {
    const q = cari.trim().toLowerCase();
    return (services ?? []).filter((sv) => {
      const cocokKategori = kategori === 'semua' || getServiceCategory(sv.name, sv.description) === kategori;
      const cocokCari = !q || `${sv.name} ${sv.description ?? ''}`.toLowerCase().includes(q);
      return cocokKategori && cocokCari;
    });
  }, [services, kategori, cari]);

  if (!services && error) {
    return (
      <View style={{ flex: 1, backgroundColor: P.surface, padding: 16 }}>
        <ErrorBox message={error} onRetry={muat} />
      </View>
    );
  }
  if (!services) return <ServicesSkeleton />;

  const terpilih = services.filter((sv) => dipilih.includes(sv.id));
  const total = terpilih.reduce((n, sv) => n + Number(sv.price), 0);
  const barBawah = Math.max(12, insets.bottom);

  function toggle(id: string) {
    setDipilih((v) => (v.includes(id) ? v.filter((x) => x !== id) : [...v, id]));
  }

  return (
    <View style={{ flex: 1, backgroundColor: P.surface }}>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingBottom: 110 + barBawah }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <AppHeader judul="Harga layanan" onBack={() => navigation.goBack()} paddingBottom={36} />

        {/* Kolom cari mengambang di batas header */}
        <View style={{ paddingHorizontal: 16, marginTop: -20, zIndex: 2 }}>
          <View style={s.cari}>
            <Ionicons name="search" size={18} color={P.primary} />
            <TextInput
              value={cari}
              onChangeText={setCari}
              placeholder="Cari layanan, ganti oli, aki..."
              placeholderTextColor={P.onSurfaceVariant}
              style={s.cariInput}
              returnKeyType="search"
            />
            {cari ? (
              <Pressable onPress={() => setCari('')} hitSlop={8}>
                <Ionicons name="close-circle" size={16} color={P.onSurfaceVariant} />
              </Pressable>
            ) : null}
          </View>
        </View>

        <View style={{ paddingHorizontal: 16, paddingTop: 16, gap: 14 }}>
          {/* Pil kategori */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            <Pressable
              onPress={() => setKategori('semua')}
              style={[s.pil, kategori === 'semua' && s.pilOn]}
            >
              <Text style={[s.pilText, kategori === 'semua' && { color: '#fff' }]}>Semua</Text>
            </Pressable>
            {pills.map((k) => {
              const on = kategori === k.id;
              return (
                <Pressable key={k.id} onPress={() => setKategori(k.id)} style={[s.pil, on && s.pilOn]}>
                  <Text style={[s.pilText, on && { color: '#fff' }]}>{k.label}</Text>
                </Pressable>
              );
            })}
          </ScrollView>

          <View style={s.judulRow}>
            <Text style={s.judul}>Layanan bengkel</Text>
            <Text style={s.judulKanan}>{tampil.length} layanan</Text>
          </View>

          {tampil.length === 0 ? (
            <Empty
              title="Tidak ada layanan"
              text="Coba ubah kata kunci pencarian atau pilih kategori lain."
            />
          ) : (
            <View style={{ gap: 10 }}>
              {tampil.map((sv) => {
                const kat = getServiceCategory(sv.name, sv.description);
                const warna = IKON_WARNA[kat];
                const on = dipilih.includes(sv.id);
                return (
                  <View key={sv.id} style={[s.kartu, on && { borderColor: P.primary }]}>
                    <Pressable
                      onPress={() => navigation.navigate('ServiceDetail', { id: sv.id })}
                      style={s.atas}
                    >
                      <View style={[s.ikon, { backgroundColor: warna.bg }]}>
                        <Ionicons name={CATEGORY_ICONS[kat]} size={20} color={warna.ink} />
                      </View>
                      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                        <Text style={s.nama}>{sv.name}</Text>
                        <Text style={s.sub} numberOfLines={2}>
                          {sv.description || 'Dikerjakan teknisi ServiceGo'}
                        </Text>
                      </View>
                    </Pressable>

                    <View style={s.bawah}>
                      {/* Spacer selebar kotak ikon: chip durasi lurus dengan nama layanan */}
                      <View style={{ width: 40 }} />
                      <View style={s.durasi}>
                        <Ionicons name="time-outline" size={12} color={P.onSurfaceVariant} />
                        <Text style={s.durasiText}>{formatDuration(sv.duration_minutes)}</Text>
                      </View>

                      <Pressable onPress={() => toggle(sv.id)} style={[s.pilih, on && s.pilihOn]}>
                        <Text style={[s.pilihText, on && { color: '#fff' }]}>
                          {on ? 'Dipilih' : 'Pilih'}
                        </Text>
                      </Pressable>
                    </View>
                  </View>
                );
              })}
            </View>
          )}
        </View>
      </ScrollView>

      {/* Ringkasan pilihan, menempel di bawah */}
      <View style={[s.bar, { paddingBottom: barBawah }]}>
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Text style={s.sub}>
            {terpilih.length === 0 ? 'Pilih layanan untuk booking' : `${terpilih.length} layanan dipilih`}
          </Text>
          <Text style={s.total}>{fmtRp(total)}</Text>
        </View>
        <Pressable
          onPress={() => navigation.navigate('NewBooking', { services: dipilih })}
          style={[s.cta, terpilih.length === 0 && { opacity: 0.5 }]}
          disabled={terpilih.length === 0}
        >
          <Text style={s.ctaText}>Buat Booking</Text>
          <Ionicons name="arrow-forward" size={15} color="#fff" />
        </Pressable>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  cari: {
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
  cariInput: { flex: 1, minWidth: 0, fontSize: 14, color: P.onSurface, paddingVertical: 0 },

  pil: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: P.outlineVariant,
    backgroundColor: P.surfaceLowest,
    paddingHorizontal: 14,
    paddingVertical: 6
  },
  pilOn: { backgroundColor: P.primary, borderColor: P.primary },
  pilText: { fontSize: 12, fontWeight: '600', color: P.onSurfaceVariant },

  judulRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  judul: { fontSize: 16, fontWeight: '600', color: P.onSurface, flexShrink: 1 },
  judulKanan: { fontSize: 11, fontWeight: '600', color: P.onSurfaceVariant },

  kartu: {
    backgroundColor: P.surfaceLowest,
    borderWidth: 1,
    borderColor: P.outlineVariant,
    borderRadius: 16,
    padding: 14
  },
  atas: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  ikon: {
    width: 40,
    height: 40,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center'
  },
  nama: { fontSize: 14, fontWeight: '600', color: P.onSurface, lineHeight: 19 },
  sub: { fontSize: 12, color: P.onSurfaceVariant, lineHeight: 17 },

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
  pilihOn: { backgroundColor: P.primary },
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
  total: { fontFamily: mono, fontSize: 15, fontWeight: '600', color: P.onSurface },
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
