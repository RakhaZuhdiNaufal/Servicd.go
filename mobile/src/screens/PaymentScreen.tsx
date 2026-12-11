import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { api } from '../lib/api';
import { fmtRp } from '../lib/format';
import type { PayResponse } from '../lib/types';
import { Alert, Button, Card, Loading } from '../components/ui';
import { C, mono } from '../theme';
import type { AppStackParams } from '../navigation';

type Props = NativeStackScreenProps<AppStackParams, 'Payment'>;

/** Jeda pengecekan status ke server. KiPay tidak mengabari HP, jadi kita yang bertanya. */
const JEDA_CEK_MS = 4000;

function sisaWaktu(expires_at?: string): string | null {
  if (!expires_at) return null;
  const detik = Math.round((new Date(expires_at).getTime() - Date.now()) / 1000);
  if (detik <= 0) return 'kedaluwarsa';
  const m = Math.floor(detik / 60);
  return `${m}:${String(detik % 60).padStart(2, '0')}`;
}

export default function PaymentScreen({ route, navigation }: Props) {
  const { id, sisa } = route.params;
  const [qr, setQr] = useState<PayResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [lunas, setLunas] = useState(false);
  const [buat, setBuat] = useState(true);
  const [tick, setTick] = useState(0); // memicu hitung mundur ditulis ulang tiap detik
  const berhenti = useRef(false);

  const buatQr = useCallback(async () => {
    setBuat(true);
    setError(null);
    try {
      const r = await api<PayResponse>(`/api/v1/bookings/${id}/pay`, { method: 'POST' });
      if (r.status === 'paid') {
        setLunas(true);
      } else {
        setQr(r);
      }
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBuat(false);
    }
  }, [id]);

  useEffect(() => {
    buatQr();
    return () => {
      berhenti.current = true;
    };
  }, [buatQr]);

  // Tanya status ke server sampai lunas, gagal, atau layar ditinggalkan.
  useEffect(() => {
    if (!qr || lunas) return;
    const timer = setInterval(async () => {
      if (berhenti.current) return;
      try {
        const r = await api<PayResponse>(`/api/v1/bookings/${id}/pay`);
        if (r.status === 'paid') setLunas(true);
        else if (r.status === 'failed') setError('Pembayaran gagal atau QR sudah kedaluwarsa. Buat QR baru.');
      } catch {
        // Gangguan jaringan sesaat: biarkan, percobaan berikutnya 4 detik lagi.
      }
    }, JEDA_CEK_MS);
    return () => clearInterval(timer);
  }, [qr, lunas, id]);

  // Hitung mundur masa berlaku QR.
  useEffect(() => {
    if (!qr?.expires_at || lunas) return;
    const t = setInterval(() => setTick((v) => v + 1), 1000);
    return () => clearInterval(t);
  }, [qr?.expires_at, lunas]);

  if (lunas) {
    return (
      <View style={s.wrap}>
        <Card style={{ alignItems: 'center', gap: 14, paddingVertical: 36 }}>
          <Text style={s.ceklis}>✓</Text>
          <Text style={s.h1}>Pembayaran diterima</Text>
          <Text style={s.sub}>Struk di detail booking sudah ditandai lunas.</Text>
          <Button label="Kembali ke detail booking" onPress={() => navigation.goBack()} />
        </Card>
      </View>
    );
  }

  if (buat && !qr) return <Loading text="Membuat QR pembayaran…" />;

  return (
    <ScrollView contentContainerStyle={s.scroll}>
      <Card style={{ alignItems: 'center', gap: 14 }}>
        <Text style={s.label}>Total yang harus dibayar</Text>
        <Text style={s.nominal}>{fmtRp(qr?.amount ?? sisa)}</Text>

        {error ? <Alert message={error} /> : null}

        {qr?.qr_url ? (
          <>
            <Image source={{ uri: qr.qr_url }} style={s.qr} resizeMode="contain" />
            <Text style={s.sub}>
              Buka aplikasi bank atau e-wallet kamu, pilih <Text style={{ fontWeight: '700' }}>Bayar / Scan QRIS</Text>,
              lalu pindai kode di atas.
            </Text>
            <View style={s.status}>
              <Text style={s.statusText}>Menunggu pembayaran…</Text>
              {qr.expires_at ? (
                <Text key={tick} style={s.statusText}>Berlaku {sisaWaktu(qr.expires_at)}</Text>
              ) : null}
            </View>
            {qr.trx_id ? <Text style={s.trx}>ID transaksi: {qr.trx_id}</Text> : null}
          </>
        ) : (
          <Button label="Buat QR baru" onPress={buatQr} loading={buat} />
        )}
      </Card>

      <Text style={s.catatan}>
        Status diperbarui otomatis beberapa detik setelah kamu membayar. Layar ini tidak perlu ditutup.
      </Text>

      {qr?.qr_url ? <Button label="Buat QR baru" variant="outline" onPress={buatQr} loading={buat} /> : null}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  wrap: { flex: 1, padding: 16, justifyContent: 'center', backgroundColor: C.bg },
  scroll: { padding: 16, gap: 14, backgroundColor: C.bg, flexGrow: 1 },
  label: { fontSize: 13, color: C.sub },
  nominal: { fontSize: 32, fontWeight: '800', color: C.ink, letterSpacing: -0.5 },
  qr: { width: 240, height: 240, backgroundColor: '#fff', borderRadius: 12 },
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
  catatan: { fontSize: 13, color: C.muted, textAlign: 'center', lineHeight: 19 },
  ceklis: { fontSize: 44, color: C.success, fontWeight: '800' },
  h1: { fontSize: 22, fontWeight: '800', color: C.ink }
});
