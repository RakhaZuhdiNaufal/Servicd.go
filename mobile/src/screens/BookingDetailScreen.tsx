import React, { useCallback, useMemo, useState } from 'react';
import { Image, Linking, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { api } from '../lib/api';
import { bookingCode, fmtDate, fmtRp, fmtTime } from '../lib/format';
import type { Booking, BookingStatus, Payment } from '../lib/types';
import { Button, ErrorBox, Loading } from '../components/ui';
import { C, mono, STATUS_BADGE } from '../theme';
import type { AppStackParams } from '../navigation';

type Props = NativeStackScreenProps<AppStackParams, 'BookingDetail'>;

const PROGRESS: Array<{ status: BookingStatus; label: string }> = [
  { status: 'menunggu', label: 'Diterima' },
  { status: 'dikonfirmasi', label: 'Dikonfirmasi' },
  { status: 'diproses', label: 'Dikerjakan' },
  { status: 'selesai', label: 'Siap diambil' }
];
const HISTORY_LABEL: Record<BookingStatus, string> = {
  menunggu: 'Booking dibuat',
  dikonfirmasi: 'Dikonfirmasi bengkel',
  diproses: 'Mulai dikerjakan',
  selesai: 'Selesai, siap diambil',
  dibatalkan: 'Booking dibatalkan'
};
const HISTORY_DOT: Record<BookingStatus, string> = {
  menunggu: '#F59E0B',
  dikonfirmasi: '#0EA5E9',
  diproses: '#2563EB',
  selesai: '#16A34A',
  dibatalkan: '#DC2626'
};
const PHOTO_STAGE: Record<'checkin' | 'checkout', string> = {
  checkin: 'Saat kendaraan datang',
  checkout: 'Saat servis selesai'
};
const PAYMENT_TYPE: Record<Payment['payment_type'], string> = { dp: 'Uang muka (DP)', pelunasan: 'Pelunasan' };
const PAYMENT_METHOD: Record<Payment['method'], string> = {
  tunai: 'Tunai',
  transfer: 'Transfer bank',
  kartu: 'Kartu debit/kredit',
  ewallet: 'E-wallet'
};
const PAYMENT_STATUS: Record<Payment['status'], string> = {
  pending: 'Menunggu pembayaran',
  paid: 'Lunas',
  failed: 'Gagal'
};

function sudahDibayar(payments: Payment[]) {
  return payments.filter((p) => p.status === 'paid').reduce((s, p) => s + Number(p.amount), 0);
}

function headline(b: Booking): string {
  const kind = b.vehicle.vehicle_type?.toLowerCase() === 'motor' ? 'Motor' : 'Mobil';
  const where = b.branch ? ` di ${b.branch.name}` : '';
  switch (b.status) {
    case 'menunggu':
      return 'Booking kamu menunggu konfirmasi bengkel';
    case 'dikonfirmasi':
      return `Booking kamu sudah dikonfirmasi${where}`;
    case 'diproses':
      return `${kind} kamu sedang dikerjakan${where}`;
    case 'selesai':
      return `${kind} kamu sudah selesai diservis`;
    case 'dibatalkan':
      return 'Booking ini dibatalkan';
  }
}

function nextStep(b: Booking): string {
  const when = `${fmtDate(b.scheduled_at, { weekday: 'long', day: 'numeric', month: 'long' })}, pukul ${fmtTime(b.scheduled_at)}`;
  const where = b.branch ? b.branch.name : 'bengkel';
  switch (b.status) {
    case 'menunggu':
      return `Bengkel akan mengonfirmasi jadwalmu (${when}). Status di halaman ini berubah otomatis.`;
    case 'dikonfirmasi':
      return `Datang ke ${where} pada ${when}. Status berubah otomatis saat mekanik mulai mengerjakan.`;
    case 'diproses':
      return 'Mekanik sedang bekerja. Halaman ini diperbarui otomatis begitu servis selesai.';
    case 'selesai':
      return `Kendaraan bisa diambil di ${where}. Terima kasih sudah servis di ServiceGo.`;
    case 'dibatalkan':
      return 'Kalau masih perlu servis, kamu bisa buat booking baru kapan saja.';
  }
}

export default function BookingDetailScreen({ route, navigation }: Props) {
  const { id } = route.params;
  const insets = useSafeAreaInsets();
  const safeSide = Math.max(18, insets.left + 14, insets.right + 14);
  const safeBottom = Math.max(24, insets.bottom + 14);
  const [data, setData] = useState<Booking | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refresh, setRefresh] = useState(false);

  const muat = useCallback(async () => {
    try {
      setData(await api<Booking>(`/api/v1/bookings/${id}`));
      setError(null);
    } catch (e: any) {
      setError(e.message);
    }
  }, [id]);

  // Dimuat ulang saat kembali dari layar pembayaran, supaya struk langsung menunjukkan status lunas.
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

  if (!data && error) return <View style={{ padding: 16 }}><ErrorBox message={error} onRetry={muat} /></View>;
  if (!data) return <Loading text="Memuat detail booking…" />;

  const total = Number(data.final_cost ?? data.estimated_cost);
  const sisa = Math.max(0, Math.round(total - sudahDibayar(data.payments ?? [])));
  const bisaBayar = sisa > 0 && data.status !== 'menunggu' && data.status !== 'dibatalkan';

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <ScrollView
        contentContainerStyle={[
          s.scroll,
          { paddingHorizontal: safeSide, paddingBottom: bisaBayar ? Math.max(118, 96 + insets.bottom) : safeBottom }
        ]}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refresh} onRefresh={tarikUlang} tintColor={C.blue} />}
      >
        <StatusHeader b={data} />
        <DetailCard b={data} />
      </ScrollView>

      {bisaBayar && (
        <View style={[s.bar, { paddingHorizontal: safeSide, paddingBottom: safeBottom }]}>
          <View style={{ flex: 1 }}>
            <Text style={s.barLabel}>Sisa tagihan</Text>
            <Text style={s.barAmount}>{fmtRp(sisa)}</Text>
          </View>
          <Button label="Bayar sekarang" onPress={() => navigation.navigate('Payment', { id: data.id, sisa })} />
        </View>
      )}
    </View>
  );
}

function StatusHeader({ b }: { b: Booking }) {
  const cancelled = b.status === 'dibatalkan';
  const currentIdx = PROGRESS.findIndex((p) => p.status === b.status);
  return (
    <View style={s.heroCard}>
      <View style={s.heroTop}>
        <View style={s.badgeRow}>
          <View style={s.badge}>
            <Text style={s.badgeText}>{STATUS_BADGE[b.status]}</Text>
          </View>
          <Text style={s.code}>{bookingCode(b.id)}</Text>
        </View>

        <Text style={s.headline}>{headline(b)}</Text>

        <View style={{ gap: 3 }}>
          <Text style={s.metaStrong}>
            {b.vehicle.brand} {b.vehicle.model} • {b.vehicle.plate_number}
          </Text>
          <Text style={s.metaSub}>
            {fmtDate(b.scheduled_at)} • {fmtTime(b.scheduled_at)} WIB
          </Text>
        </View>

        {!cancelled && (
          <View style={s.progressRow}>
            {PROGRESS.map((step, i) => {
              const done = i <= currentIdx;
              return (
                <View key={step.status} style={s.progressItem}>
                  <View style={[s.progressBar, done && { backgroundColor: C.blue }]} />
                  <Text style={[s.progressLabel, done && s.progressLabelOn]}>{step.label}</Text>
                </View>
              );
            })}
          </View>
        )}
      </View>

      <View style={s.heroFoot}>
        <View style={{ gap: 3 }}>
          <Text style={s.nextTitle}>Langkah berikutnya</Text>
          <Text style={s.nextText}>{nextStep(b)}</Text>
        </View>
        {b.branch?.phone ? (
          <Pressable style={s.callBtn} onPress={() => Linking.openURL(`tel:${b.branch!.phone}`)}>
            <Ionicons name="call" size={15} color={C.blue} />
            <Text style={s.callBtnText}>Telepon bengkel</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

function DetailCard({ b }: { b: Booking }) {
  const [strukOpen, setStrukOpen] = useState(false);
  const cancelled = b.status === 'dibatalkan';
  const complaintLines = useMemo(
    () =>
      (b.complaint_notes ?? '')
        .replace(/^\s*\[[^\]]*\]\s*:?\s*/, '')
        .split(/\s*[·•]\s*/)
        .map((x) => x.trim())
        .filter(Boolean),
    [b.complaint_notes]
  );
  const photos = b.photos ?? [];

  return (
    <>
      {/* Struk pembayaran */}
      <View style={s.card}>
        <Pressable style={s.strukHead} onPress={() => setStrukOpen((v) => !v)}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1, minWidth: 0 }}>
            <Ionicons name="receipt-outline" size={19} color={C.blue} />
            <Text style={s.sectionTitle}>Struk pembayaran</Text>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Text style={s.strukToggle}>{strukOpen ? 'Tutup struk' : 'Lihat struk'}</Text>
            <Ionicons name={strukOpen ? 'chevron-up' : 'chevron-down'} size={17} color={C.blue} />
          </View>
        </Pressable>
        {strukOpen ? (
          <View style={[s.cardPart, { padding: 14, backgroundColor: C.bg }]}>
            <Receipt b={b} />
          </View>
        ) : null}
      </View>

      {b.complaint_notes ? (
        <Section label="Keluhan">
          {complaintLines.map((line, i) => (
            <Text key={i} style={s.body}>
              {line}
            </Text>
          ))}
        </Section>
      ) : null}

      {/* Riwayat status + mekanik */}
      <View style={s.card}>
        <View style={s.cardSec}>
          <Text style={s.sectionTitle}>Riwayat status</Text>
          {b.status_history.length === 0 ? (
            <Text style={s.bodyMuted}>Belum ada perubahan status.</Text>
          ) : (
            <View>
              {b.status_history.map((h, i) => (
                <View key={i} style={s.histRow}>
                  <View style={s.histLine}>
                    <View style={[s.histDot, { backgroundColor: HISTORY_DOT[h.status] }]} />
                    {i < b.status_history.length - 1 && <View style={s.histConn} />}
                  </View>
                  <View style={{ flex: 1, paddingBottom: 14, gap: 2 }}>
                    <View style={s.histTop}>
                      <Text style={s.histLabel}>{HISTORY_LABEL[h.status]}</Text>
                      <Text style={s.histAt}>
                        {fmtDate(h.changed_at, { day: 'numeric', month: 'short', year: 'numeric' })} •{' '}
                        {fmtTime(h.changed_at)}
                      </Text>
                    </View>
                    {h.note ? <Text style={s.bodyMuted}>{h.note}</Text> : null}
                  </View>
                </View>
              ))}
            </View>
          )}
        </View>

        <View style={[s.cardSec, s.cardPart]}>
          <Text style={s.sectionTitle}>Mekanik</Text>
          {b.mechanic ? (
            <View style={s.mechRow}>
              <View style={s.avatar}>
                <Text style={s.avatarText}>
                  {b.mechanic.full_name
                    .split(/\s+/)
                    .slice(0, 2)
                    .map((w) => w[0])
                    .join('')
                    .toUpperCase()}
                </Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={s.mechName}>{b.mechanic.full_name}</Text>
                <Text style={s.histAt}>{b.mechanic.specialty}</Text>
              </View>
            </View>
          ) : (
            <Text style={s.bodyMuted}>
              {cancelled
                ? 'Tidak ada mekanik untuk booking ini.'
                : 'Mekanik ditentukan bengkel setelah booking dikonfirmasi.'}
            </Text>
          )}
        </View>
      </View>

      {b.branch ? (
        <Section label="Lokasi bengkel">
          <Text style={s.branchName}>{b.branch.name}</Text>
          <Text style={s.bodyMuted}>{b.branch.address}</Text>
          <Pressable style={s.phoneBtn} onPress={() => Linking.openURL(`tel:${b.branch!.phone}`)}>
            <Ionicons name="call" size={15} color={C.blue} />
            <Text style={s.phoneBtnText}>{b.branch.phone}</Text>
          </Pressable>
        </Section>
      ) : null}

      {!cancelled ? (
        <Section label="Foto kondisi kendaraan">
          {photos.length === 0 ? (
            <Text style={s.bodyMuted}>
              Belum ada foto. Bengkel memotret kondisi kendaraan saat datang dan selesai, lalu fotonya muncul di sini.
            </Text>
          ) : (
            <View style={{ gap: 12 }}>
              {(['checkin', 'checkout'] as const).map((stage) => {
                const list = photos.filter((p) => p.stage === stage);
                if (list.length === 0) return null;
                return (
                  <View key={stage} style={{ gap: 6 }}>
                    <Text style={s.histAt}>{PHOTO_STAGE[stage]}</Text>
                    <View style={s.photoGrid}>
                      {list.map((p) => (
                        <Image key={p.id} source={{ uri: p.photo_url }} style={s.photo} />
                      ))}
                    </View>
                  </View>
                );
              })}
            </View>
          )}
        </Section>
      ) : null}

      {b.review ? (
        <Section label="Ulasan kamu">
          <Text style={s.body}>{'★'.repeat(b.review.rating) + '☆'.repeat(5 - b.review.rating)}</Text>
          {b.review.comment ? <Text style={[s.body, { marginTop: 4 }]}>{b.review.comment}</Text> : null}
        </Section>
      ) : null}
    </>
  );
}

/** Satu kartu berisi judul dan isinya. */
function Section({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={[s.card, s.cardSec]}>
      <Text style={s.sectionTitle}>{label}</Text>
      {children}
    </View>
  );
}

function Receipt({ b }: { b: Booking }) {
  const payments = b.payments ?? [];
  const total = Number(b.final_cost ?? b.estimated_cost);
  const dibayar = sudahDibayar(payments);
  const sisa = Math.max(0, total - dibayar);
  const Row = ({ k, v }: { k: string; v: string }) => (
    <View style={s.rRow}>
      <Text style={s.rKey}>{k}</Text>
      <Text style={s.rVal}>{v}</Text>
    </View>
  );
  const Dash = () => <View style={s.rDash} />;
  return (
    <View style={s.receipt}>
      <Text style={s.rBrand}>SERVICEGO</Text>
      {b.branch ? (
        <>
          <Text style={s.rCenterSub}>{b.branch.name}</Text>
          <Text style={s.rCenterSub}>{b.branch.address}</Text>
          <Text style={s.rCenterSub}>Telp {b.branch.phone}</Text>
        </>
      ) : null}
      <Dash />
      <Row k="No. Struk" v={bookingCode(b.id)} />
      {b.customer?.full_name ? <Row k="Pelanggan" v={b.customer.full_name} /> : null}
      <Row k="Kendaraan" v={b.vehicle.plate_number} />
      <Text style={[s.rVal, { textAlign: 'right' }]}>
        {b.vehicle.brand} {b.vehicle.model}
      </Text>
      <Row k="Tanggal" v={`${fmtDate(b.scheduled_at)} ${fmtTime(b.scheduled_at)}`} />
      <Dash />
      {b.booking_services.map((bs, i) => (
        <View key={i} style={{ marginBottom: 6 }}>
          <Text style={s.rItem}>{bs.service.name.toUpperCase()}</Text>
          <View style={s.rRow}>
            <Text style={s.rKey}>1 x</Text>
            <Text style={s.rKey}>{fmtRp(bs.price_at_booking ?? bs.service.price ?? 0)}</Text>
          </View>
        </View>
      ))}
      <Dash />
      <View style={s.rRow}>
        <Text style={s.rTotal}>{b.final_cost != null ? 'TOTAL' : 'ESTIMASI'}</Text>
        <Text style={s.rTotal}>{fmtRp(total)}</Text>
      </View>
      <Dash />
      {payments.length === 0 ? (
        <Text style={[s.rKey, { textAlign: 'center' }]}>- Belum ada pembayaran -</Text>
      ) : (
        payments.map((p) => (
          <View key={p.id}>
            <Row k={PAYMENT_METHOD[p.method]} v={fmtRp(p.amount)} />
            <Text style={s.rNote}>
              {PAYMENT_TYPE[p.payment_type]} · {PAYMENT_STATUS[p.status]}
              {p.paid_at ? ` · ${fmtDate(p.paid_at)}` : ''}
            </Text>
          </View>
        ))
      )}
      <Row k="Dibayar" v={fmtRp(dibayar)} />
      <Dash />
      <Text style={s.rBig}>{sisa > 0 ? `SISA ${fmtRp(sisa)}` : 'LUNAS'}</Text>
      <Dash />
      <Text style={s.rFoot}>TERIMA KASIH</Text>
      <Text style={s.rFoot}>SIMPAN STRUK INI SEBAGAI BUKTI</Text>
    </View>
  );
}

const s = StyleSheet.create({
  scroll: { padding: 16, gap: 16 },

  heroCard: { borderRadius: 20, borderWidth: 1, borderColor: C.border, backgroundColor: C.card, overflow: 'hidden' },
  heroTop: { padding: 20, gap: 14 },
  badgeRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  badge: { backgroundColor: C.badgeBg, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  badgeText: { color: C.badgeInk, fontSize: 13, fontWeight: '600' },
  code: { fontFamily: mono, fontSize: 13, color: C.sub },
  headline: { fontSize: 19, fontWeight: '700', color: C.ink, lineHeight: 25, letterSpacing: -0.15 },
  metaStrong: { color: C.ink, fontWeight: '600', fontSize: 13 },
  metaSub: { color: C.sub, fontSize: 13 },

  progressRow: { flexDirection: 'row', gap: 6, marginTop: 2 },
  progressItem: { flex: 1, gap: 6 },
  progressBar: { height: 4, borderRadius: 2, backgroundColor: C.border },
  progressLabel: { fontSize: 11, color: C.muted, letterSpacing: 0.2 },
  progressLabelOn: { color: C.blue, fontWeight: '600' },

  heroFoot: { backgroundColor: C.bg, borderTopWidth: 1, borderTopColor: C.border, padding: 18, gap: 14 },
  nextTitle: { color: C.ink, fontWeight: '700', fontSize: 13 },
  nextText: { color: C.sub, fontSize: 13, lineHeight: 19 },
  callBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 999,
    backgroundColor: C.card,
    paddingVertical: 11
  },
  callBtnText: { color: C.ink, fontWeight: '600', fontSize: 13 },

  card: { borderRadius: 20, borderWidth: 1, borderColor: C.border, backgroundColor: C.card, overflow: 'hidden' },
  cardSec: { padding: 18, gap: 8 },
  cardPart: { borderTopWidth: 1, borderTopColor: C.border },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: C.ink },
  body: { fontSize: 14, color: '#334155', lineHeight: 20 },
  bodyMuted: { fontSize: 13, color: C.sub, lineHeight: 19 },

  strukHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 18,
    paddingVertical: 15
  },
  strukToggle: { color: C.blue, fontWeight: '600', fontSize: 13 },

  histRow: { flexDirection: 'row', gap: 12 },
  histLine: { width: 12, alignItems: 'center' },
  histDot: { width: 12, height: 12, borderRadius: 6, marginTop: 4 },
  histConn: { flex: 1, width: 2, backgroundColor: C.border, marginTop: 2 },
  histTop: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 },
  histLabel: { fontWeight: '600', color: C.ink, fontSize: 13, flexShrink: 1 },
  histAt: { fontSize: 12, color: C.sub },

  photoGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  photo: { width: 96, height: 72, borderRadius: 10, backgroundColor: '#E2E8F0' },

  branchName: { fontSize: 13, fontWeight: '600', color: C.ink },
  phoneBtn: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 6,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 999,
    backgroundColor: C.bg,
    paddingHorizontal: 14,
    paddingVertical: 9
  },
  phoneBtnText: { fontSize: 13, fontWeight: '600', color: C.ink },

  mechRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: { width: 48, height: 48, borderRadius: 24, backgroundColor: '#FFEDD5', alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: '#C2410C', fontWeight: '700' },
  mechName: { fontSize: 15, fontWeight: '600', color: C.ink, flexShrink: 1 },

  receipt: { backgroundColor: '#fff', borderWidth: 1, borderColor: C.border, borderRadius: 12, padding: 18, marginTop: 10, marginBottom: 4 },
  rBrand: { textAlign: 'center', fontFamily: mono, fontSize: 17, fontWeight: '700', letterSpacing: 3, color: '#0F172A' },
  rCenterSub: { textAlign: 'center', fontFamily: mono, fontSize: 12, color: C.sub },
  rDash: { borderBottomWidth: 1, borderStyle: 'dashed', borderColor: '#94A3B8', marginVertical: 10 },
  rRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 10 },
  rKey: { fontFamily: mono, fontSize: 13, color: C.sub, flexShrink: 1 },
  rVal: { fontFamily: mono, fontSize: 13, color: '#0F172A', flexShrink: 1, textAlign: 'right' },
  rItem: { fontFamily: mono, fontSize: 13, color: '#0F172A' },
  rTotal: { fontFamily: mono, fontSize: 15, fontWeight: '700', color: '#0F172A' },
  rNote: { fontFamily: mono, fontSize: 11, color: C.muted, marginTop: 1 },
  rBig: { textAlign: 'center', fontFamily: mono, fontSize: 22, fontWeight: '700', letterSpacing: 3, color: '#0F172A' },
  rFoot: { textAlign: 'center', fontFamily: mono, fontSize: 11, color: C.muted },

  bar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 16,
    paddingBottom: 24,
    backgroundColor: C.card,
    borderTopWidth: 1,
    borderTopColor: C.border
  },
  barLabel: { fontSize: 12, color: C.sub },
  barAmount: { fontSize: 20, fontWeight: '800', color: C.ink }
});
