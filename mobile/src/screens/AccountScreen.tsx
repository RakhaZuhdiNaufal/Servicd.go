import React, { useCallback, useState } from 'react';
import {
  Image,
  Linking,
  Pressable,
  RefreshControl,
  StatusBar,
  StyleSheet,
  Text,
  View
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../lib/api';
import { supabase } from '../lib/supabase';
import { fmtDate, fmtRp } from '../lib/format';
import type { Branch, ProfileResponse, Vehicle } from '../lib/types';
import { Alert, Button, Field, KeyboardScreen, ErrorBox } from '../components/ui';
import { AccountSkeleton } from '../components/Skeletons';
import { AppHeader } from '../components/AppHeader';
import { useAuth } from '../auth';
import { mono, P } from '../theme';
import type { AppStackParams } from '../navigation';

type Nav = NativeStackNavigationProp<AppStackParams>;

/** Pertanyaan umum, disalin dari HELP_FAQS di /settings web. */
const HELP_FAQS = [
  {
    id: 'booking-flow',
    question: 'Bagaimana alur booking sampai konfirmasi bengkel?',
    answer:
      'Setelah kamu mengirim pengajuan booking, jadwal langsung tercatat dengan status Menunggu. Admin bengkel akan memeriksa ketersediaan mekanik dan mengonfirmasi booking kamu. Begitu dikonfirmasi, opsi pembayaran akan muncul di halaman detail booking.'
  },
  {
    id: 'payment-methods',
    question: 'Apa beda pembayaran QRIS dan Transfer Bank (DP 30% vs Pelunasan)?',
    answer:
      'Setelah booking dikonfirmasi admin, kamu bisa memilih bayar DP 30% atau langsung Pelunasan 100%. Pembayaran QRIS terverifikasi otomatis, sedangkan Transfer Bank menyediakan rekening tujuan resmi dengan opsi simulasi/konfirmasi bayar. Selama tagihan belum lunas, kamu juga bisa mengganti metode pembayaran kapan saja.'
  },
  {
    id: 'reschedule-cancel',
    question: 'Bisakah mengubah jadwal atau membatalkan booking?',
    answer:
      'Bisa. Hubungi CS ServiceGo lewat telepon/WhatsApp cabang bengkel terkait sebelum waktu kedatangan agar tim kami bisa membantu penjadwalan ulang atau pembatalan.'
  },
  {
    id: 'digital-receipt',
    question: 'Di mana saya bisa melihat dan mencetak struk servis?',
    answer:
      'Struk pembayaran digital otomatis tampil di halaman detail booking setelah pembayaran selesai/lunas. Dari sana kamu juga bisa membuka tampilan khusus struk untuk dicetak atau disimpan.'
  }
];

/** 08xx -> 62xx untuk tautan wa.me; sama dengan waNumber() di web. */
function waNumber(phone: string): string | null {
  const digits = phone.replace(/\D/g, '');
  if (digits.startsWith('08')) return `62${digits.slice(1)}`;
  if (digits.startsWith('628')) return digits;
  return null;
}

export default function AccountScreen() {
  const navigation = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const safeTop = Math.max(14, insets.top + 8);
  const pad = 16;
  const { keluar } = useAuth();

  const [data, setData] = useState<ProfileResponse | null>(null);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [refresh, setRefresh] = useState(false);
  const [bantuan, setBantuan] = useState(false);

  const muat = useCallback(async () => {
    try {
      const [p, v] = await Promise.all([
        api<ProfileResponse>('/api/v1/profile'),
        api<Vehicle[]>('/api/v1/vehicles')
      ]);
      setData(p);
      setVehicles(v);
      setError(null);
    } catch (e: any) {
      setError(e.message);
    }
    api<Branch[]>('/api/v1/branches', { auth: false })
      .then(setBranches)
      .catch(() => setBranches([]));
  }, []);

  useFocusEffect(
    useCallback(() => {
      muat();
      // Header halaman ini biru gelap, sama seperti beranda.
      StatusBar.setBarStyle('light-content');
      return () => StatusBar.setBarStyle('dark-content');
    }, [muat])
  );

  async function tarikUlang() {
    setRefresh(true);
    await muat();
    setRefresh(false);
  }

  if (!data && error) {
    return (
      <View style={{ flex: 1, backgroundColor: P.surface, paddingTop: safeTop + 12, paddingHorizontal: pad }}>
        <ErrorBox message={error} onRetry={muat} />
      </View>
    );
  }
  if (!data) return <AccountSkeleton />;

  const { profile, stats } = data;
  const inisial = profile.full_name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase();

  return (
    <KeyboardScreen
      hasHeader={false}
      contentStyle={{ paddingTop: 0, paddingHorizontal: 0, gap: 0 }}
      refreshControl={<RefreshControl refreshing={refresh} onRefresh={tarikUlang} tintColor={P.primary} />}
    >
      <AppHeader
        judul="Pengaturan"
        onChat={() => navigation.navigate('ChatAdmin')}
        onNotif={() => navigation.navigate('Notifikasi')}
        paddingBottom={48}
      />

      {/* Kartu profil mengambang + ringkasan */}
      <View style={{ paddingHorizontal: pad, marginTop: -32, zIndex: 2 }}>
        <View style={s.kartu}>
          <View style={s.identitas}>
            <View style={s.avatar}>
              <Text style={s.avatarText}>{inisial}</Text>
            </View>
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Text style={s.nama} numberOfLines={1}>
                  {profile.full_name}
                </Text>
                <View style={s.chip}>
                  <Text style={s.chipText}>Member</Text>
                </View>
              </View>
              <Text style={s.sub} numberOfLines={1}>
                {profile.email}
              </Text>
            </View>
          </View>

          <View style={s.ringkasRow}>
            <View style={s.ringkasSel}>
              <Text style={s.sub}>Total booking</Text>
              <Text style={s.ringkasNilai}>{stats.total_bookings}</Text>
            </View>
            <View style={s.ringkasGaris} />
            <View style={s.ringkasSel}>
              <Text style={s.sub}>Total belanja</Text>
              <Text style={s.ringkasNilai} numberOfLines={1}>
                {fmtRp(stats.total_spent)}
              </Text>
            </View>
          </View>

          <View style={s.ringkasBawah}>
            <Text style={s.sub}>Servis terakhir</Text>
            <Text style={s.ringkasTgl}>
              {stats.last_service_date ? fmtDate(stats.last_service_date) : 'Belum pernah'}
            </Text>
          </View>
        </View>
      </View>

      <View style={{ paddingHorizontal: pad, paddingTop: 16, paddingBottom: 24, gap: 16 }}>
        <DataDiri profile={profile} onTersimpan={muat} />

        {/* Setting dan lainnya */}
        <View style={s.kartu}>
          <View style={s.kartuHead}>
            <Text style={s.h2}>Setting dan lainnya</Text>
          </View>

          <MenuBaris
            ikon="car-sport"
            judul="Kendaraan saya"
            sub={
              vehicles.length === 0
                ? 'Belum ada kendaraan terdaftar'
                : `${vehicles.length} kendaraan · ${vehicles[0].plate_number}`
            }
            onPress={() => navigation.navigate('Vehicles')}
          />
          <MenuBaris
            ikon="time"
            judul="Riwayat"
            sub={`${stats.total_bookings} transaksi & nota servis`}
            onPress={() => navigation.navigate('Tabs', { screen: 'Riwayat' })}
          />
          <MenuBaris
            ikon="help-circle"
            judul="Pusat Bantuan & FAQ"
            sub="Info booking, estimasi & garansi"
            terbuka={bantuan}
            onPress={() => setBantuan((v) => !v)}
          />
          <MenuBaris
            ikon="headset"
            judul="Hubungi Bengkel"
            sub="Chat CS · 08.00 – 17.00 WIB"
            onPress={() => navigation.navigate('ChatAdmin')}
          />
        </View>

        {bantuan ? <Bantuan branches={branches} /> : null}

        <Pressable onPress={keluar} style={s.keluar}>
          <Ionicons name="log-out-outline" size={18} color={P.onErrorContainer} />
          <Text style={s.keluarText}>Keluar dari akun</Text>
        </Pressable>
      </View>
    </KeyboardScreen>
  );
}

/** Kartu "Data diri & keamanan": baris data, form ubah profil, dan ganti password. */
function DataDiri({
  profile,
  onTersimpan
}: {
  profile: ProfileResponse['profile'];
  onTersimpan: () => Promise<void>;
}) {
  const [ubahProfil, setUbahProfil] = useState(false);
  const [form, setForm] = useState({ full_name: profile.full_name, phone: profile.phone });
  const [pesanProfil, setPesanProfil] = useState<string | null>(null);
  const [simpan, setSimpan] = useState(false);

  const [ubahPw, setUbahPw] = useState(false);
  const [pw, setPw] = useState({ baru: '', ulang: '' });
  const [pesanPw, setPesanPw] = useState<string | null>(null);
  const [pwOk, setPwOk] = useState<string | null>(null);
  const [simpanPw, setSimpanPw] = useState(false);

  async function simpanProfil() {
    setPesanProfil(null);
    if (form.full_name.trim().length < 2) return setPesanProfil('Nama lengkap minimal 2 karakter');
    if (form.phone.trim().length < 8) return setPesanProfil('Nomor HP minimal 8 digit');
    setSimpan(true);
    try {
      await api<unknown>('/api/v1/profile', {
        method: 'PUT',
        body: { full_name: form.full_name.trim(), phone: form.phone.trim() }
      });
      setUbahProfil(false);
      await onTersimpan();
    } catch (e: any) {
      setPesanProfil(e.message);
    } finally {
      setSimpan(false);
    }
  }

  async function gantiPassword() {
    setPesanPw(null);
    setPwOk(null);
    if (pw.baru.length < 6) return setPesanPw('Password minimal 6 karakter');
    if (pw.baru !== pw.ulang) return setPesanPw('Ulangi password belum sama');
    setSimpanPw(true);
    // Password diubah langsung lewat Supabase, bukan API web — sama dengan halaman web.
    const { error } = await supabase.auth.updateUser({ password: pw.baru });
    setSimpanPw(false);
    if (error) return setPesanPw(error.message);
    setPw({ baru: '', ulang: '' });
    setUbahPw(false);
    setPwOk('Password berhasil diubah.');
  }

  return (
    <View style={s.kartu}>
      <View style={[s.kartuHead, s.rowBetween]}>
        <Text style={s.h2}>Data diri & keamanan</Text>
        <Pressable
          onPress={() => {
            setUbahProfil((v) => !v);
            setPesanProfil(null);
          }}
          hitSlop={8}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
        >
          <Ionicons name={ubahProfil ? 'close' : 'create-outline'} size={15} color={P.primary} />
          <Text style={s.tautan}>{ubahProfil ? 'Batal' : 'Ubah'}</Text>
        </Pressable>
      </View>

      {ubahProfil ? (
        <View style={{ padding: 16, gap: 14 }}>
          {pesanProfil ? <Alert message={pesanProfil} /> : null}
          <Field
            label="Nama lengkap"
            value={form.full_name}
            onChangeText={(v) => setForm((f) => ({ ...f, full_name: v }))}
          />
          <Field
            label="No. HP (WhatsApp)"
            value={form.phone}
            onChangeText={(v) => setForm((f) => ({ ...f, phone: v }))}
            keyboardType="phone-pad"
          />
          <Button label={simpan ? 'Menyimpan…' : 'Simpan perubahan'} onPress={simpanProfil} loading={simpan} />
        </View>
      ) : (
        <>
          <DataBaris ikon="person-outline" label="Nama" nilai={profile.full_name} />
          <DataBaris ikon="call-outline" label="No. HP" nilai={profile.phone || 'Belum diisi'} angka />
          <DataBaris ikon="mail-outline" label="Email" nilai={profile.email} />
        </>
      )}

      {/* Password selalu di baris terakhir, ikut pola mockup */}
      <View style={[s.baris, s.barisAtas]}>
        <View style={s.barisKiri}>
          <View style={s.barisIkon}>
            <Ionicons name="lock-closed-outline" size={17} color={P.primary} />
          </View>
          <Text style={s.barisLabel}>Password</Text>
        </View>
        <Pressable
          onPress={() => {
            setUbahPw((v) => !v);
            setPesanPw(null);
            setPwOk(null);
          }}
          style={s.chipTombol}
        >
          <Text style={s.chipTombolText}>{ubahPw ? 'Batal' : 'Ubah'}</Text>
        </Pressable>
      </View>

      {pwOk ? <Text style={s.ok}>{pwOk}</Text> : null}

      {ubahPw ? (
        <View style={{ padding: 16, paddingTop: 0, gap: 14 }}>
          {pesanPw ? <Alert message={pesanPw} /> : null}
          <Field
            label="Password baru"
            value={pw.baru}
            onChangeText={(v) => setPw((p) => ({ ...p, baru: v }))}
            passwordToggle
            autoCapitalize="none"
            hint="Minimal 6 karakter."
          />
          <Field
            label="Ulangi password baru"
            value={pw.ulang}
            onChangeText={(v) => setPw((p) => ({ ...p, ulang: v }))}
            passwordToggle
            autoCapitalize="none"
          />
          <Button label={simpanPw ? 'Menyimpan…' : 'Simpan password'} onPress={gantiPassword} loading={simpanPw} />
        </View>
      ) : null}
    </View>
  );
}

function Bantuan({ branches }: { branches: Branch[] }) {
  const [buka, setBuka] = useState<string | null>(HELP_FAQS[0]?.id ?? null);

  return (
    <View style={{ gap: 12 }}>
      <View style={s.kartu}>
        <View style={s.kartuHead}>
          <Text style={s.h2}>Pertanyaan umum</Text>
        </View>
        {HELP_FAQS.map((f, i) => {
          const on = buka === f.id;
          return (
            <Pressable
              key={f.id}
              onPress={() => setBuka(on ? null : f.id)}
              style={[s.faq, i > 0 && s.barisAtas]}
            >
              {/* Chevron disejajarkan ke baris pertama, bukan ke tengah blok */}
              <View style={s.faqHead}>
                <Text style={s.faqTanya}>{f.question}</Text>
                <Ionicons
                  name={on ? 'chevron-up' : 'chevron-down'}
                  size={18}
                  color={P.onSurfaceVariant}
                  style={{ marginTop: 1 }}
                />
              </View>
              {on ? <Text style={s.faqJawab}>{f.answer}</Text> : null}
            </Pressable>
          );
        })}
      </View>

      {branches.length > 0 ? (
        <View style={s.kartu}>
          <View style={s.kartuHead}>
            <Text style={s.h2}>Kontak cabang</Text>
          </View>
          {branches.map((b, i) => {
            const wa = waNumber(b.phone);
            return (
              <View key={b.id} style={[{ padding: 16, gap: 10 }, i > 0 && s.barisAtas]}>
                <Text style={s.cabangNama}>{b.name}</Text>
                <Text style={s.sub}>{b.address}</Text>
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <Pressable style={s.telp} onPress={() => Linking.openURL(`tel:${b.phone}`)}>
                    <Ionicons name="call" size={14} color={P.onSurface} />
                    <Text style={s.telpText}>{b.phone}</Text>
                  </Pressable>
                  {wa ? (
                    <Pressable style={s.wa} onPress={() => Linking.openURL(`https://wa.me/${wa}`)}>
                      <Ionicons name="logo-whatsapp" size={14} color="#fff" />
                      <Text style={s.waText}>WhatsApp</Text>
                    </Pressable>
                  ) : null}
                </View>
              </View>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

function DataBaris({
  ikon,
  label,
  nilai,
  angka
}: {
  ikon: keyof typeof Ionicons.glyphMap;
  label: string;
  nilai: string;
  angka?: boolean;
}) {
  return (
    <View style={[s.baris, s.barisAtas]}>
      <View style={s.barisKiri}>
        <View style={s.barisIkon}>
          <Ionicons name={ikon} size={17} color={P.primary} />
        </View>
        <Text style={s.barisLabel}>{label}</Text>
      </View>
      <Text style={[s.barisNilai, angka && { fontFamily: mono, fontSize: 12 }]} numberOfLines={1}>
        {nilai}
      </Text>
    </View>
  );
}

function MenuBaris({
  ikon,
  judul,
  sub,
  onPress,
  terbuka
}: {
  ikon: keyof typeof Ionicons.glyphMap;
  judul: string;
  sub: string;
  onPress: () => void;
  terbuka?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [s.menu, s.barisAtas, pressed && { backgroundColor: P.surfaceLow }]}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1, minWidth: 0 }}>
        <View style={s.menuIkon}>
          <Ionicons name={ikon} size={18} color={P.primary} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={s.menuJudul} numberOfLines={1}>
            {judul}
          </Text>
          <Text style={s.sub} numberOfLines={1}>
            {sub}
          </Text>
        </View>
      </View>
      <Ionicons
        name={terbuka === undefined ? 'chevron-forward' : terbuka ? 'chevron-up' : 'chevron-down'}
        size={18}
        color={P.onSurfaceVariant}
      />
    </Pressable>
  );
}

const s = StyleSheet.create({
  kartu: {
    backgroundColor: P.surfaceLowest,
    borderWidth: 1,
    borderColor: P.outlineVariant,
    borderRadius: 16,
    overflow: 'hidden'
  },
  kartuHead: { paddingHorizontal: 16, paddingVertical: 12 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  h2: { fontSize: 16, fontWeight: '600', color: P.onSurface, flexShrink: 1 },
  sub: { fontSize: 12, color: P.onSurfaceVariant, lineHeight: 17, flexShrink: 1 },
  tautan: { fontSize: 12, fontWeight: '600', color: P.primary },
  ok: { fontSize: 12, color: '#15803D', fontWeight: '600', paddingHorizontal: 16, paddingBottom: 12 },

  identitas: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: P.secondary95,
    borderWidth: 1,
    borderColor: P.secondary90,
    alignItems: 'center',
    justifyContent: 'center'
  },
  avatarText: { fontSize: 15, fontWeight: '600', color: P.secondary },
  nama: { fontSize: 16, fontWeight: '600', color: P.onSurface, flexShrink: 1 },
  chip: { backgroundColor: P.primary95, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  chipText: { fontSize: 11, fontWeight: '600', color: P.primary, letterSpacing: 0.3 },

  ringkasRow: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: P.outlineVariant,
    backgroundColor: P.surfaceLow
  },
  ringkasSel: { flex: 1, paddingHorizontal: 16, paddingVertical: 10, gap: 2 },
  ringkasGaris: { width: 1, backgroundColor: P.outlineVariant },
  ringkasNilai: { fontSize: 14, fontWeight: '600', color: P.onSurface },
  ringkasBawah: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderTopWidth: 1,
    borderTopColor: P.outlineVariant,
    backgroundColor: P.surfaceLow
  },
  ringkasTgl: { fontSize: 12, fontWeight: '600', color: P.onSurface },

  baris: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12
  },
  barisAtas: { borderTopWidth: 1, borderTopColor: P.outlineVariant },
  barisKiri: { flexDirection: 'row', alignItems: 'center', gap: 10, flexShrink: 0 },
  barisIkon: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: P.primary95,
    alignItems: 'center',
    justifyContent: 'center'
  },
  barisLabel: { fontSize: 14, color: P.onSurfaceVariant },
  barisNilai: { flex: 1, fontSize: 14, fontWeight: '600', color: P.onSurface, textAlign: 'right' },
  chipTombol: { backgroundColor: P.primary95, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 6 },
  chipTombolText: { fontSize: 12, fontWeight: '600', color: P.primary },

  menu: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 13
  },
  menuIkon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: P.primary95,
    alignItems: 'center',
    justifyContent: 'center'
  },
  menuJudul: { fontSize: 14, fontWeight: '600', color: P.onSurface },

  faq: { paddingHorizontal: 16, paddingVertical: 12, gap: 8 },
  faqHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  faqTanya: { flex: 1, fontSize: 14, fontWeight: '600', color: P.onSurface, lineHeight: 20 },
  // textAlign justify: tepi kanan tiap baris rata, tidak bergerigi.
  faqJawab: { fontSize: 13, color: P.onSurfaceVariant, lineHeight: 20, textAlign: 'justify' },

  cabangNama: { fontSize: 14, fontWeight: '600', color: P.onSurface },
  telp: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 38,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: P.outlineVariant,
    paddingHorizontal: 12
  },
  telpText: { fontSize: 12, fontWeight: '600', color: P.onSurface },
  wa: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 38,
    borderRadius: 10,
    backgroundColor: '#059669',
    paddingHorizontal: 12
  },
  waText: { fontSize: 12, fontWeight: '600', color: '#fff' },

  keluar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 48,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(186,26,26,0.2)',
    backgroundColor: P.errorContainer
  },
  keluarText: { fontSize: 14, fontWeight: '600', color: P.onErrorContainer }
});
