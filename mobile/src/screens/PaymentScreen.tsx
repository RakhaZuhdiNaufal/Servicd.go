import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../lib/api';
import { fmtRp } from '../lib/format';
import type { Booking, PayResponse } from '../lib/types';
import { bacaMetode } from '../lib/payPref';
import { Alert, Button, Card, Field, KeyboardScreen, Loading } from '../components/ui';
import { C, mono } from '../theme';
import type { AppStackParams } from '../navigation';

type Props = NativeStackScreenProps<AppStackParams, 'Payment'>;
type PayMethodTab = 'qris' | 'transfer';
type PayPlan = 'dp' | 'pelunasan';

const JEDA_CEK_MS = 4000;

const BANK_ACCOUNTS = [
  { bank: 'BCA', number: '5460881230', holder: 'PT ServiceGo Otomotif Indonesia' },
  { bank: 'Mandiri', number: '1240009812345', holder: 'PT ServiceGo Otomotif Indonesia' }
] as const;

function sisaWaktu(expires_at?: string): string | null {
  if (!expires_at) return null;
  const detik = Math.round((new Date(expires_at).getTime() - Date.now()) / 1000);
  if (detik <= 0) return 'kedaluwarsa';
  const m = Math.floor(detik / 60);
  return `${m}:${String(detik % 60).padStart(2, '0')}`;
}

export default function PaymentScreen({ route, navigation }: Props) {
  const { id, sisa: initialSisa } = route.params;
  const [booking, setBooking] = useState<Booking | null>(null);
  const [method, setMethod] = useState<PayMethodTab>('qris');
  // Metode yang dipilih pelanggan waktu membuat booking dipakai sebagai pilihan awal.
  useEffect(() => {
    let batal = false;
    bacaMetode(id).then((m) => {
      if (!batal && m) setMethod(m);
    });
    return () => {
      batal = true;
    };
  }, [id]);
  const [plan, setPlan] = useState<PayPlan>('pelunasan');

  const [qr, setQr] = useState<PayResponse | null>(null);
  const [buatQrLoading, setBuatQrLoading] = useState(false);
  const [transferNote, setTransferNote] = useState('');
  const [transferLoading, setTransferLoading] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [lunas, setLunas] = useState(false);
  const [tick, setTick] = useState(0);
  const berhenti = useRef(false);

  const loadBooking = useCallback(async () => {
    try {
      const b = await api<Booking>(`/api/v1/bookings/${id}`);
      setBooking(b);
      const total = Number(b.final_cost ?? b.estimated_cost);
      const paid = (b.payments ?? [])
        .filter((p) => p.status === 'paid')
        .reduce((sum, p) => sum + Number(p.amount), 0);
      if (Math.max(0, Math.round(total - paid)) === 0) {
        setLunas(true);
      }
    } catch {
      // Fallback pakai nominal sisa dari parameter navigasi.
    }
  }, [id]);

  useEffect(() => {
    loadBooking();
    return () => {
      berhenti.current = true;
    };
  }, [loadBooking]);

  const totalTagihan = booking ? Number(booking.final_cost ?? booking.estimated_cost) : initialSisa;
  const sudahDibayar = (booking?.payments ?? [])
    .filter((p) => p.status === 'paid')
    .reduce((sum, p) => sum + Number(p.amount), 0);
  const sisaTagihan = Math.max(0, Math.round(totalTagihan - sudahDibayar));
  const bisaDp = sudahDibayar === 0 && sisaTagihan > 0;
  const activePlan: PayPlan = bisaDp ? plan : 'pelunasan';
  const targetAmount = activePlan === 'dp' ? Math.max(1, Math.round(totalTagihan * 0.3)) : sisaTagihan;

  const buatQr = useCallback(async () => {
    setBuatQrLoading(true);
    setError(null);
    try {
      const r = await api<PayResponse>(`/api/v1/bookings/${id}/pay`, {
        method: 'POST',
        body: { payment_type: activePlan }
      });
      if (r.status === 'paid') {
        setLunas(true);
      } else {
        setQr(r);
      }
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBuatQrLoading(false);
    }
  }, [id, activePlan]);

  useEffect(() => {
    if (method === 'qris' && !lunas) {
      buatQr();
    }
  }, [method, activePlan, lunas, buatQr]);

  // Polling status QRIS sampai lunas/gagal.
  useEffect(() => {
    if (method !== 'qris' || !qr || lunas) return;
    const timer = setInterval(async () => {
      if (berhenti.current) return;
      try {
        const r = await api<PayResponse>(`/api/v1/bookings/${id}/pay`);
        if (r.status === 'paid') setLunas(true);
        else if (r.status === 'failed') setError('Pembayaran gagal atau QR sudah kedaluwarsa. Buat QR baru.');
      } catch {
        // Abaikan gangguan jaringan sesaat.
      }
    }, JEDA_CEK_MS);
    return () => clearInterval(timer);
  }, [method, qr, lunas, id]);

  useEffect(() => {
    if (!qr?.expires_at || lunas) return;
    const t = setInterval(() => setTick((v) => v + 1), 1000);
    return () => clearInterval(t);
  }, [qr?.expires_at, lunas]);

  async function onSimulateTransfer() {
    setError(null);
    setTransferLoading(true);
    try {
      await api<unknown>(`/api/v1/bookings/${id}/payments`, {
        method: 'POST',
        body: {
          method: 'transfer',
          payment_type: activePlan,
          simulate_paid: true,
          note: transferNote.trim() || undefined
        }
      });
      setLunas(true);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setTransferLoading(false);
    }
  }

  if (lunas) {
    return (
      <View style={s.wrap}>
        <Card style={{ alignItems: 'center', gap: 14, paddingVertical: 36 }}>
          <Ionicons name="checkmark-circle" size={56} color={C.success} />
          <Text style={s.h1}>Pembayaran diterima</Text>
          <Text style={s.sub}>
            Pembayaran melalui {method === 'transfer' ? 'Transfer Bank' : 'QRIS'} berhasil dicatat. Struk sudah tersedia di detail booking.
          </Text>
          <Button label="Kembali ke detail booking" onPress={() => navigation.goBack()} />
        </Card>
      </View>
    );
  }

  return (
    <KeyboardScreen contentStyle={{ gap: 14 }}>
      {/* Banner Total yang Harus Dibayar */}
      <Card style={s.totalCard}>
        <Text style={s.totalEyebrow}>
          TOTAL YANG HARUS DIBAYAR ({activePlan === 'dp' ? 'DP 30%' : sudahDibayar > 0 ? 'PELUNASAN SISA' : 'LUNAS 100%'})
        </Text>
        <Text style={s.nominal}>{fmtRp(method === 'qris' && qr?.amount ? qr.amount : targetAmount)}</Text>
        <Text style={s.totalMeta}>
          Total tagihan {fmtRp(totalTagihan)} · Sudah dibayar {fmtRp(sudahDibayar)} · Sisa {fmtRp(sisaTagihan)}
        </Text>
      </Card>

      {/* Pilih Skema (hanya jika belum ada pembayaran masuk) */}
      {bisaDp ? (
        <View style={s.segmentWrap}>
          <Pressable onPress={() => setPlan('dp')} style={[s.segmentBtn, activePlan === 'dp' && s.segmentOn]}>
            <Text style={[s.segmentText, activePlan === 'dp' && s.segmentTextOn]}>
              DP 30% ({fmtRp(Math.round(totalTagihan * 0.3))})
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setPlan('pelunasan')}
            style={[s.segmentBtn, activePlan === 'pelunasan' && s.segmentOn]}
          >
            <Text style={[s.segmentText, activePlan === 'pelunasan' && s.segmentTextOn]}>
              Pelunasan ({fmtRp(sisaTagihan)})
            </Text>
          </Pressable>
        </View>
      ) : null}

      {/* Pilih Metode: QRIS vs Transfer Bank */}
      <View style={s.methodRow}>
        <Pressable
          onPress={() => {
            setError(null);
            setMethod('qris');
          }}
          style={[s.methodCard, method === 'qris' && s.methodCardOn]}
        >
          <Ionicons name="qr-code-outline" size={22} color={method === 'qris' ? C.blue : C.sub} />
          <Text style={[s.methodTitle, method === 'qris' && { color: C.blue }]}>QRIS</Text>
          <Text style={s.methodSub}>Verifikasi otomatis</Text>
        </Pressable>

        <Pressable
          onPress={() => {
            setError(null);
            setMethod('transfer');
          }}
          style={[s.methodCard, method === 'transfer' && s.methodCardOn]}
        >
          <Ionicons name="business-outline" size={22} color={method === 'transfer' ? C.blue : C.sub} />
          <Text style={[s.methodTitle, method === 'transfer' && { color: C.blue }]}>Transfer Bank</Text>
          <Text style={s.methodSub}>BCA / Mandiri</Text>
        </Pressable>
      </View>

      {error ? <Alert message={error} /> : null}

      {method === 'qris' ? (
        <Card style={{ alignItems: 'center', gap: 14 }}>
          {buatQrLoading && !qr ? (
            <Loading text="Membuat kode QRIS…" />
          ) : qr?.qr_url ? (
            <>
              <Image source={{ uri: qr.qr_url }} style={s.qr} resizeMode="contain" />
              <Text style={s.sub}>
                Buka aplikasi bank atau e-wallet kamu, pilih <Text style={{ fontWeight: '700' }}>Scan QRIS</Text>, lalu pindai kode di atas.
              </Text>
              <View style={s.status}>
                <Text style={s.statusText}>Menunggu pembayaran…</Text>
                {qr.expires_at ? <Text key={tick} style={s.statusText}>Berlaku {sisaWaktu(qr.expires_at)}</Text> : null}
              </View>
              {qr.trx_id ? <Text style={s.trx}>ID transaksi: {qr.trx_id}</Text> : null}
              <Button label="Buat QR baru" variant="outline" onPress={buatQr} loading={buatQrLoading} />
            </>
          ) : (
            <Button label="Buat QRIS" onPress={buatQr} loading={buatQrLoading} />
          )}
        </Card>
      ) : (
        <Card style={{ gap: 14 }}>
          <Text style={s.bankHeading}>Rekening Tujuan Resmi</Text>
          {BANK_ACCOUNTS.map((acc) => (
            <View key={acc.bank} style={s.bankBox}>
              <Text style={s.bankName}>{acc.bank}</Text>
              <Text style={s.bankNo}>{acc.number}</Text>
              <Text style={s.bankHolder}>a.n. {acc.holder}</Text>
            </View>
          ))}

          <Field
            label="Nama pengirim / catatan (opsional)"
            value={transferNote}
            onChangeText={setTransferNote}
            placeholder="Misal: Budi BCA / Ref #1234"
            maxLength={100}
          />

          <Button
            label={transferLoading ? 'Memproses konfirmasi…' : `Simulasikan Sudah Bayar (${fmtRp(targetAmount)})`}
            onPress={onSimulateTransfer}
            loading={transferLoading}
          />
          <Text style={s.catatan}>
            Setelah dikonfirmasi, status pembayaran langsung diperbarui dan struk tersedia di halaman detail booking.
          </Text>
        </Card>
      )}
    </KeyboardScreen>
  );
}

const s = StyleSheet.create({
  wrap: { flex: 1, padding: 18, justifyContent: 'center', backgroundColor: C.bg },
  totalCard: { backgroundColor: '#0F172A', borderColor: '#1E293B', gap: 6 },
  totalEyebrow: { fontSize: 11, fontWeight: '800', letterSpacing: 0.8, color: '#93C5FD' },
  nominal: { fontSize: 30, fontWeight: '800', color: '#fff', letterSpacing: -0.5 },
  totalMeta: { fontSize: 12, color: '#CBD5E1', lineHeight: 18 },

  segmentWrap: {
    flexDirection: 'row',
    backgroundColor: C.card,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: C.border,
    padding: 4,
    gap: 4
  },
  segmentBtn: { flex: 1, borderRadius: 9, paddingVertical: 10, paddingHorizontal: 8, alignItems: 'center' },
  segmentOn: { backgroundColor: C.ink },
  segmentText: { fontSize: 12, fontWeight: '700', color: C.sub, textAlign: 'center' },
  segmentTextOn: { color: '#fff' },

  methodRow: { flexDirection: 'row', gap: 10 },
  methodCard: {
    flex: 1,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: C.border,
    backgroundColor: C.card,
    padding: 12,
    alignItems: 'center',
    gap: 4
  },
  methodCardOn: { borderColor: C.blue, backgroundColor: C.badgeBg },
  methodTitle: { fontSize: 14, fontWeight: '800', color: C.ink },
  methodSub: { fontSize: 11, color: C.sub },

  qr: { width: 220, height: 220, backgroundColor: '#fff', borderRadius: 12 },
  sub: { fontSize: 14, color: C.sub, lineHeight: 20, textAlign: 'center' },
  status: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'center',
    backgroundColor: C.badgeBg,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8
  },
  statusText: { fontSize: 13, color: C.badgeInk, fontWeight: '600' },
  trx: { fontFamily: mono, fontSize: 11, color: C.muted },
  catatan: { fontSize: 12, color: C.muted, textAlign: 'center', lineHeight: 18 },
  h1: { fontSize: 22, fontWeight: '800', color: C.ink },

  bankHeading: { fontSize: 15, fontWeight: '800', color: C.ink },
  bankBox: {
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: C.bg,
    borderRadius: 12,
    padding: 12,
    gap: 2
  },
  bankName: { fontSize: 12, fontWeight: '800', color: C.blue },
  bankNo: { fontFamily: mono, fontSize: 17, fontWeight: '800', color: C.ink, letterSpacing: 0.5 },
  bankHolder: { fontSize: 12, color: C.sub }
});
