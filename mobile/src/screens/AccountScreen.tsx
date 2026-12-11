import React, { useCallback, useState } from 'react';
import { Linking, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../lib/api';
import { supabase } from '../lib/supabase';
import { fmtDate, fmtRp } from '../lib/format';
import type { Branch, ProfileResponse, Vehicle } from '../lib/types';
import { Alert, Button, Card, ErrorBox, Field, KeyboardScreen, Loading } from '../components/ui';
import { useAuth } from '../auth';
import { C } from '../theme';
import type { AppStackParams } from '../navigation';

type Nav = NativeStackNavigationProp<AppStackParams>;
type TabId = 'kendaraan' | 'akun' | 'bantuan';

/** Bagian-bagian halaman, mengikuti SECTIONS di /settings web (tanpa "Tampilan"). */
const SECTIONS: Array<{ id: TabId; label: string; icon: keyof typeof Ionicons.glyphMap }> = [
  { id: 'kendaraan', label: 'Kendaraan', icon: 'car-sport' },
  { id: 'akun', label: 'Akun & Profil', icon: 'person' },
  { id: 'bantuan', label: 'Bantuan', icon: 'help-circle' }
];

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
  const safeTop = Math.max(20, insets.top + 14);
  const safeSide = Math.max(18, insets.left + 14, insets.right + 14);
  const { keluar } = useAuth();
  const [tab, setTab] = useState<TabId>('akun');

  const [data, setData] = useState<ProfileResponse | null>(null);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [refresh, setRefresh] = useState(false);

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
    }, [muat])
  );

  async function tarikUlang() {
    setRefresh(true);
    await muat();
    setRefresh(false);
  }

  if (!data && error) {
    return (
      <View style={[s.pad, { paddingTop: safeTop, paddingHorizontal: safeSide }]}>
        <ErrorBox message={error} onRetry={muat} />
      </View>
    );
  }
  if (!data) return <Loading text="Memuat pengaturan…" />;

  return (
    <KeyboardScreen
      hasHeader={false}
      contentStyle={{ paddingTop: safeTop, paddingHorizontal: safeSide, gap: 16 }}
      refreshControl={<RefreshControl refreshing={refresh} onRefresh={tarikUlang} tintColor={C.blue} />}
    >
      <Text style={s.h1}>Pengaturan</Text>

      {/* Pemilih bagian — di web ini daftar menu di sisi kiri */}
      <View style={s.tabs}>
        {SECTIONS.map((sec) => {
          const on = sec.id === tab;
          return (
            <Pressable key={sec.id} onPress={() => setTab(sec.id)} style={[s.tab, on && s.tabOn]}>
              <Ionicons name={sec.icon} size={16} color={on ? '#fff' : C.sub} />
              <Text style={[s.tabText, on && { color: '#fff' }]}>{sec.label}</Text>
            </Pressable>
          );
        })}
      </View>

      {tab === 'kendaraan' && (
        <KendaraanSection vehicles={vehicles} onTambah={() => navigation.navigate('AddVehicle')} />
      )}
      {tab === 'akun' && <AkunSection data={data} onTersimpan={muat} onKeluar={keluar} />}
      {tab === 'bantuan' && (
        <BantuanSection
          branches={branches}
          onBooking={() => navigation.navigate('NewBooking')}
          onChat={() => navigation.navigate('ChatAdmin')}
        />
      )}

      <View style={{ height: 16 }} />
    </KeyboardScreen>
  );
}

function KendaraanSection({ vehicles, onTambah }: { vehicles: Vehicle[]; onTambah: () => void }) {
  return (
    <View style={{ gap: 12 }}>
      <Card style={{ gap: 6 }}>
        <Text style={s.h2}>Kendaraan saya</Text>
        <Text style={s.sub}>Kendaraan yang tersimpan bisa langsung dipilih saat membuat booking.</Text>
      </Card>

      {vehicles.length === 0 ? (
        <Card style={{ alignItems: 'center', gap: 10, paddingVertical: 28 }}>
          <Ionicons name="car-outline" size={32} color={C.muted} />
          <Text style={s.h2}>Belum ada kendaraan terdaftar</Text>
          <Button label="Tambah kendaraan pertama" onPress={onTambah} />
        </Card>
      ) : (
        vehicles.map((v) => (
          <Card key={v.id} style={{ gap: 4 }}>
            <View style={s.rowBetween}>
              <Text style={s.kendaraanNama}>
                {v.brand} {v.model}
              </Text>
              <View style={s.plate}>
                <Text style={s.plateText}>{v.plate_number}</Text>
              </View>
            </View>
            <Text style={s.sub}>
              {v.vehicle_type} · {v.year} · {v.last_odometer_km.toLocaleString('id-ID')} km
            </Text>
            <Text style={s.sub}>
              Servis terakhir: {v.last_service_date ? fmtDate(v.last_service_date) : 'belum ada'}
            </Text>
          </Card>
        ))
      )}

      {vehicles.length > 0 && <Button label="+ Tambah kendaraan" variant="outline" onPress={onTambah} />}
    </View>
  );
}

function AkunSection({
  data,
  onTersimpan,
  onKeluar
}: {
  data: ProfileResponse;
  onTersimpan: () => Promise<void>;
  onKeluar: () => Promise<void>;
}) {
  const { profile, stats } = data;
  const [ubahProfil, setUbahProfil] = useState(false);
  const [form, setForm] = useState({ full_name: profile.full_name, phone: profile.phone });
  const [pesanProfil, setPesanProfil] = useState<string | null>(null);
  const [simpan, setSimpan] = useState(false);

  const [ubahPw, setUbahPw] = useState(false);
  const [pw, setPw] = useState({ baru: '', ulang: '' });
  const [pesanPw, setPesanPw] = useState<string | null>(null);
  const [pwOk, setPwOk] = useState<string | null>(null);
  const [simpanPw, setSimpanPw] = useState(false);

  const inisial = profile.full_name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase();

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
    <View style={{ gap: 14 }}>
      <Card style={{ alignItems: 'center', gap: 6 }}>
        <View style={s.avatar}>
          <Text style={s.avatarText}>{inisial}</Text>
        </View>
        <Text style={s.nama}>{profile.full_name}</Text>
        <Text style={s.sub}>{profile.email}</Text>
      </Card>

      <View style={{ flexDirection: 'row', gap: 12 }}>
        <Stat label="Total booking" value={String(stats.total_bookings)} />
        <Stat label="Total belanja" value={fmtRp(stats.total_spent)} />
      </View>
      <Card style={{ gap: 2 }}>
        <Text style={s.sub}>Servis terakhir</Text>
        <Text style={s.statNilai}>
          {stats.last_service_date ? fmtDate(stats.last_service_date) : 'Belum pernah servis'}
        </Text>
      </Card>

      {/* Data diri */}
      <Card style={{ gap: 12 }}>
        <View style={s.rowBetween}>
          <Text style={s.h2}>Data diri</Text>
          <Pressable onPress={() => { setUbahProfil((v) => !v); setPesanProfil(null); }} hitSlop={8}>
            <Text style={s.tautan}>{ubahProfil ? 'Batal' : 'Ubah'}</Text>
          </Pressable>
        </View>

        {!ubahProfil ? (
          <View style={{ gap: 10 }}>
            <Baris label="Nama" nilai={profile.full_name} />
            <Baris label="No. HP" nilai={profile.phone || 'Belum diisi'} />
            <Baris label="Email" nilai={profile.email} />
          </View>
        ) : (
          <View style={{ gap: 14 }}>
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
        )}
      </Card>

      {/* Password */}
      <Card style={{ gap: 12 }}>
        <View style={s.rowBetween}>
          <Text style={s.h2}>Password</Text>
          <Pressable onPress={() => { setUbahPw((v) => !v); setPesanPw(null); setPwOk(null); }} hitSlop={8}>
            <Text style={s.tautan}>{ubahPw ? 'Batal' : 'Ubah'}</Text>
          </Pressable>
        </View>
        {pwOk ? <Text style={s.ok}>{pwOk}</Text> : null}
        {ubahPw && (
          <View style={{ gap: 14 }}>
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
        )}
      </Card>

      <Button label="Keluar dari akun" variant="danger" onPress={onKeluar} />
    </View>
  );
}

function BantuanSection({
  branches,
  onBooking,
  onChat
}: {
  branches: Branch[];
  onBooking: () => void;
  onChat: () => void;
}) {
  const [buka, setBuka] = useState<string | null>(HELP_FAQS[0]?.id ?? null);

  return (
    <View style={{ gap: 14 }}>
      <Card style={{ gap: 12 }}>
        <View style={{ gap: 4 }}>
          <Text style={s.h2}>Butuh bantuan?</Text>
          <Text style={s.sub}>
            Hubungi tim ServiceGo untuk tanya status booking, pembayaran, atau kendala lainnya.
          </Text>
        </View>
        <Button label="Chat langsung dengan Admin" onPress={onChat} />
        <Button label="Buat booking servis" variant="outline" onPress={onBooking} />
      </Card>

      {/* Pertanyaan umum */}
      <View style={{ gap: 10 }}>
        <Text style={s.h2}>Pertanyaan umum</Text>
        {HELP_FAQS.map((f) => {
          const on = buka === f.id;
          return (
            <Pressable key={f.id} onPress={() => setBuka(on ? null : f.id)}>
              <Card style={{ gap: 8 }}>
                <View style={s.rowBetween}>
                  <Text style={s.faqTanya}>{f.question}</Text>
                  <Ionicons name={on ? 'chevron-up' : 'chevron-down'} size={18} color={C.sub} />
                </View>
                {on && <Text style={s.faqJawab}>{f.answer}</Text>}
              </Card>
            </Pressable>
          );
        })}
      </View>

      {/* Kontak cabang */}
      {branches.length > 0 && (
        <View style={{ gap: 10 }}>
          <Text style={s.h2}>Kontak cabang</Text>
          {branches.map((b) => {
            const wa = waNumber(b.phone);
            return (
              <Card key={b.id} style={{ gap: 10 }}>
                <Text style={s.kendaraanNama}>{b.name}</Text>
                <Text style={s.sub}>📍 {b.address}</Text>
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <Pressable style={s.telp} onPress={() => Linking.openURL(`tel:${b.phone}`)}>
                    <Ionicons name="call" size={14} color={C.ink} />
                    <Text style={s.telpText}>{b.phone}</Text>
                  </Pressable>
                  {wa && (
                    <Pressable style={s.wa} onPress={() => Linking.openURL(`https://wa.me/${wa}`)}>
                      <Ionicons name="logo-whatsapp" size={14} color="#fff" />
                      <Text style={s.waText}>Chat WhatsApp</Text>
                    </Pressable>
                  )}
                </View>
              </Card>
            );
          })}
        </View>
      )}
    </View>
  );
}

function Baris({ label, nilai }: { label: string; nilai: string }) {
  return (
    <View style={s.rowBetween}>
      <Text style={s.sub}>{label}</Text>
      <Text style={s.barisNilai} numberOfLines={1}>
        {nilai}
      </Text>
    </View>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={s.stat}>
      <Text style={s.sub}>{label}</Text>
      <Text style={s.statNilai}>{value}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  scroll: { padding: 16, gap: 16 },
  pad: { padding: 16 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' },
  h1: { fontSize: 26, fontWeight: '800', color: C.ink, letterSpacing: -0.4 },
  h2: { fontSize: 17, fontWeight: '700', color: C.ink, flexShrink: 1 },
  sub: { fontSize: 13, color: C.sub, lineHeight: 19, flexShrink: 1 },
  tautan: { fontSize: 14, fontWeight: '700', color: C.blue },
  ok: { fontSize: 13, color: C.success, fontWeight: '600' },

  tabs: { flexDirection: 'row', gap: 8 },
  tab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 42,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: C.card,
    paddingHorizontal: 8
  },
  tabOn: { backgroundColor: C.ink, borderColor: C.ink },
  tabText: { fontSize: 12, fontWeight: '700', color: C.sub },

  avatar: { width: 72, height: 72, borderRadius: 36, backgroundColor: '#FFEDD5', alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontSize: 24, fontWeight: '800', color: '#C2410C' },
  nama: { fontSize: 20, fontWeight: '800', color: C.ink },
  barisNilai: { flex: 1, fontSize: 14, fontWeight: '600', color: C.ink, textAlign: 'right' },

  stat: { flex: 1, borderRadius: 16, borderWidth: 1, borderColor: C.border, backgroundColor: C.card, padding: 16, gap: 2 },
  statNilai: { fontSize: 18, fontWeight: '800', color: C.ink },

  kendaraanNama: { fontSize: 16, fontWeight: '700', color: C.ink, flex: 1 },
  plate: { backgroundColor: '#111827', borderRadius: 7, paddingHorizontal: 8, paddingVertical: 3 },
  plateText: { color: '#fff', fontWeight: '700', fontSize: 12, letterSpacing: 1 },

  faqTanya: { flex: 1, fontSize: 15, fontWeight: '600', color: C.ink, lineHeight: 21 },
  faqJawab: { fontSize: 14, color: C.sub, lineHeight: 21 },

  telp: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 40, borderRadius: 10, borderWidth: 1, borderColor: '#CBD5E1', paddingHorizontal: 12 },
  telpText: { fontSize: 13, fontWeight: '600', color: C.ink },
  wa: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 40, borderRadius: 10, backgroundColor: '#059669', paddingHorizontal: 12 },
  waText: { fontSize: 13, fontWeight: '700', color: '#fff' }
});
