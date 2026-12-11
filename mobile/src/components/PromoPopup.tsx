import React, { useEffect, useState } from 'react';
import { Image, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';

/**
 * Iklan promo pengguna awal — kembaran PromoPopup di web.
 *
 * Tanggal tampil terakhir disimpan di HP (AsyncStorage), bukan di server:
 * promonya sama untuk semua orang, jadi tidak perlu dicatat per akun.
 */

const KUNCI = 'sg-promo-terakhir';
const JEDA_HARI = 30;

/** Murni, biar gampang dibaca & diuji: null = belum pernah tampil. */
export function bolehTampil(terakhir: string | null, sekarang = Date.now()): boolean {
  if (!terakhir) return true;
  const hari = (sekarang - Number(terakhir)) / 86_400_000;
  return !Number.isFinite(hari) || hari >= JEDA_HARI;
}

export function PromoPopup({ onBooking }: { onBooking: () => void }) {
  const [buka, setBuka] = useState(false);

  useEffect(() => {
    let batal = false;

    // Jeda sebentar supaya beranda sempat tampil dulu, tidak menimpa saat masih memuat.
    const t = setTimeout(async () => {
      let boleh: boolean;
      try {
        boleh = bolehTampil(await AsyncStorage.getItem(KUNCI));
      } catch {
        // Penyimpanan bisa gagal: jangan munculkan iklan berulang kali.
        boleh = false;
      }
      if (batal || !boleh) return;
      setBuka(true);
      AsyncStorage.setItem(KUNCI, String(Date.now())).catch(() => {});
    }, 900);

    return () => {
      batal = true;
      clearTimeout(t);
    };
  }, []);

  if (!buka) return null;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={() => setBuka(false)}>
      <View style={s.wrap}>
        <Pressable style={StyleSheet.absoluteFill} onPress={() => setBuka(false)} accessibilityLabel="Tutup iklan" />

        <View style={s.poster}>
          <View style={{ borderRadius: 20, overflow: 'hidden' }}>
          <Pressable
            onPress={() => {
              setBuka(false);
              onBooking();
            }}
            accessibilityLabel="Booking sekarang"
          >
            <Image
              source={require('../../assets/promo-pengguna-awal.webp')}
              style={s.img}
              resizeMode="contain"
            />
          </Pressable>
          </View>

          <Pressable onPress={() => setBuka(false)} style={s.silang} hitSlop={8} accessibilityLabel="Tutup iklan">
            <Ionicons name="close" size={20} color="#0F172A" />
          </Pressable>

          <Pressable onPress={() => setBuka(false)} style={s.tutup}>
            <Ionicons name="close" size={16} color="#fff" />
            <Text style={s.tutupText}>Tutup</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  wrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
    backgroundColor: 'rgba(2,6,23,0.72)'
  },
  poster: { width: '100%', maxWidth: 520 },
  img: { width: '100%', aspectRatio: 1659 / 931, borderRadius: 20 },
  tutup: {
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 16,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.35)',
    backgroundColor: 'rgba(255,255,255,0.12)',
    paddingHorizontal: 20,
    paddingVertical: 10
  },
  tutupText: { fontSize: 14, fontWeight: '600', color: '#fff' },
  silang: {
    position: 'absolute',
    top: 10,
    right: 10,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0F172A',
    shadowOpacity: 0.25,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 6
  }
});
