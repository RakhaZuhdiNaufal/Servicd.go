import React from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { P } from '../theme';

/**
 * Header sapphire yang dipakai semua tab: logo, judul, dan tombol ikon.
 *
 * `paddingBottom` dilebihkan kalau ada kartu yang mengambang menindih header.
 */
export function AppHeader({
  judul,
  onBack,
  onChat,
  unread = 0,
  onNotif,
  belumDibaca = 0,
  onProfile,
  paddingBottom = 16,
  children
}: {
  judul: string;
  onBack?: () => void;
  onChat?: () => void;
  unread?: number;
  onNotif?: () => void;
  belumDibaca?: number;
  onProfile?: () => void;
  paddingBottom?: number;
  children?: React.ReactNode;
}) {
  const insets = useSafeAreaInsets();

  return (
    <View style={[s.header, { paddingTop: Math.max(14, insets.top + 8), paddingBottom }]}>
      <View style={s.blobA} pointerEvents="none" />
      <View style={s.blobB} pointerEvents="none" />
      <View style={s.blobC} pointerEvents="none" />

      <View style={s.row}>
        <View style={s.brand}>
          {onBack ? (
            <Pressable onPress={onBack} style={s.ikon} hitSlop={6} accessibilityLabel="Kembali">
              <Ionicons name="arrow-back" size={22} color="#fff" />
            </Pressable>
          ) : (
            <Image source={require('../../assets/icon.png')} style={s.logo} resizeMode="contain" />
          )}
          <Text style={s.judul} numberOfLines={1}>
            {judul}
          </Text>
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
          {onChat ? (
            <Pressable onPress={onChat} style={s.ikon} accessibilityLabel="Chat CS">
              <Ionicons name="chatbubble-outline" size={22} color="#fff" />
              {unread > 0 ? (
                <View style={s.unread}>
                  <Text style={s.unreadText}>{unread > 9 ? '9+' : unread}</Text>
                </View>
              ) : null}
            </Pressable>
          ) : null}
          {onNotif ? (
            <Pressable onPress={onNotif} style={s.ikon} accessibilityLabel="Notifikasi">
              <Ionicons name="notifications-outline" size={22} color="#fff" />
              {belumDibaca > 0 ? (
                <View style={s.unread}>
                  <Text style={s.unreadText}>{belumDibaca > 9 ? '9+' : belumDibaca}</Text>
                </View>
              ) : null}
            </Pressable>
          ) : null}
          {onProfile ? (
            <Pressable onPress={onProfile} style={s.ikon} accessibilityLabel="Profil akun">
              <Ionicons name="person-circle-outline" size={25} color="#fff" />
            </Pressable>
          ) : null}
        </View>
      </View>

      {children}
    </View>
  );
}

const s = StyleSheet.create({
  header: {
    backgroundColor: P.primary,
    paddingHorizontal: 16,
    borderBottomLeftRadius: 20,
    borderBottomRightRadius: 20,
    overflow: 'hidden',
    gap: 14
  },
  blobA: {
    position: 'absolute',
    top: -64,
    right: -48,
    width: 192,
    height: 192,
    borderRadius: 96,
    backgroundColor: P.primaryContainer,
    opacity: 0.6
  },
  blobB: {
    position: 'absolute',
    top: -32,
    right: -16,
    width: 128,
    height: 128,
    borderRadius: 64,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)'
  },
  blobC: {
    position: 'absolute',
    bottom: -56,
    left: -40,
    width: 144,
    height: 144,
    borderRadius: 72,
    backgroundColor: 'rgba(255,255,255,0.05)'
  },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, zIndex: 1 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1, minWidth: 0 },
  logo: { width: 52, height: 26 },
  judul: { fontSize: 20, fontWeight: '700', color: '#fff', letterSpacing: -0.15, flexShrink: 1 },
  ikon: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 18 },
  unread: {
    position: 'absolute',
    top: 2,
    right: 2,
    minWidth: 17,
    height: 17,
    borderRadius: 9,
    backgroundColor: '#BA1A1A',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4
  },
  unreadText: { color: '#fff', fontSize: 10, fontWeight: '700' }
});
