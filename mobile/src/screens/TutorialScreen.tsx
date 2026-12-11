import React, { useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Card } from '../components/ui';
import { API_BASE } from '../lib/config';
import { C } from '../theme';

/**
 * Daftar tutorial disalin dari halaman /tutorial di web dan sengaja statis:
 * ini materi tetap, bukan data dari bengkel. Videonya disajikan server web
 * (apps/web/public/videos), jadi di sini dibuka lewat pemutar bawaan HP.
 */
type Tutorial = {
  id: string;
  title: string;
  description: string;
  category: string;
  file: string;
  duration: string;
};

const TUTORIALS: Tutorial[] = [
  {
    id: 'ganti-oli',
    title: 'Ganti Oli Mesin Sendiri',
    description: 'Dari buka baut pembuangan, ganti filter oli, sampai takaran oli baru yang pas.',
    category: 'oli',
    file: 'ganti-oli-mesin.mp4',
    duration: '8 menit'
  },
  {
    id: 'filter-udara',
    title: 'Bersihkan & Ganti Filter Udara',
    description: 'Cara buka boks filter, bedanya filter yang masih layak dan yang harus diganti.',
    category: 'mesin',
    file: 'ganti-filter-udara.mp4',
    duration: '5 menit'
  },
  {
    id: 'cek-aki',
    title: 'Cek Kondisi Aki & Bersihkan Terminal',
    description: 'Ukur tegangan aki pakai multimeter dan bersihkan kerak di kutub aki.',
    category: 'kelistrikan',
    file: 'cek-aki.mp4',
    duration: '6 menit'
  },
  {
    id: 'kampas-rem',
    title: 'Ganti Kampas Rem Depan',
    description: 'Buka kaliper, ukur ketebalan kampas, dan pasang kampas baru dengan benar.',
    category: 'rem',
    file: 'ganti-kampas-rem.mp4',
    duration: '12 menit'
  },
  {
    id: 'air-radiator',
    title: 'Isi Ulang Air Radiator',
    description: 'Cek level coolant saat mesin dingin dan cara isi ulang tanpa masuk angin.',
    category: 'mesin',
    file: 'isi-air-radiator.mp4',
    duration: '4 menit'
  },
  {
    id: 'filter-ac',
    title: 'Ganti Filter AC Kabin',
    description: 'Lokasi filter kabin di balik dashboard dan cara pasang ulang yang rapat.',
    category: 'ac',
    file: 'ganti-filter-ac.mp4',
    duration: '7 menit'
  }
];

const KATEGORI = ['semua', ...Array.from(new Set(TUTORIALS.map((t) => t.category)))];

export default function TutorialScreen() {
  const [pilih, setPilih] = useState('semua');
  const tampil = pilih === 'semua' ? TUTORIALS : TUTORIALS.filter((t) => t.category === pilih);

  return (
    <ScrollView contentContainerStyle={s.scroll}>
      <Text style={s.sub}>
        Panduan merawat kendaraan sendiri di rumah. Ketuk salah satu untuk memutar videonya.
      </Text>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {KATEGORI.map((k) => {
          const aktif = k === pilih;
          return (
            <Pressable key={k} onPress={() => setPilih(k)} style={[s.chip, aktif && s.chipOn]}>
              <Text style={[s.chipText, aktif && { color: '#fff' }]}>{k}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {tampil.map((t) => (
        <Pressable key={t.id} onPress={() => Linking.openURL(`${API_BASE}/videos/${t.file}`)}>
          <Card style={{ gap: 6 }}>
            <View style={s.judulRow}>
              <View style={s.play}>
                <Text style={s.playIkon}>▶</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={s.judul}>{t.title}</Text>
                <Text style={s.meta}>
                  {t.category} · {t.duration}
                </Text>
              </View>
            </View>
            <Text style={s.body}>{t.description}</Text>
          </Card>
        </Pressable>
      ))}

      <Text style={s.catatan}>
        Video diputar dari server ServiceGo, jadi perangkat ini harus terhubung ke jaringan yang sama dengan server.
      </Text>
      <View style={{ height: 16 }} />
    </ScrollView>
  );
}

const s = StyleSheet.create({
  scroll: { padding: 16, gap: 12, backgroundColor: C.bg },
  sub: { fontSize: 13, color: C.sub, lineHeight: 19 },
  chip: { borderWidth: 1, borderColor: C.border, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8, backgroundColor: C.card },
  chipOn: { backgroundColor: C.ink, borderColor: C.ink },
  chipText: { fontSize: 13, fontWeight: '600', color: C.ink, textTransform: 'capitalize' },
  judulRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  play: { width: 40, height: 40, borderRadius: 20, backgroundColor: C.badgeBg, alignItems: 'center', justifyContent: 'center' },
  playIkon: { color: C.badgeInk, fontSize: 15 },
  judul: { fontSize: 16, fontWeight: '700', color: C.ink },
  meta: { fontSize: 12, color: C.muted, textTransform: 'capitalize', marginTop: 1 },
  body: { fontSize: 14, color: '#334155', lineHeight: 20 },
  catatan: { fontSize: 12, color: C.muted, lineHeight: 18 }
});
