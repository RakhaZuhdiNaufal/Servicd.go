import React, { useEffect, useRef } from 'react';
import { Animated, Easing, ScrollView, StyleSheet, View, type DimensionValue, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppHeader } from './AppHeader';
import { C, P } from '../theme';

function usePulseOpacity() {
  const anim = useRef(new Animated.Value(0.45)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(anim, {
          toValue: 0.95,
          duration: 850,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true
        }),
        Animated.timing(anim, {
          toValue: 0.45,
          duration: 850,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true
        })
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [anim]);

  return anim;
}

export function SkeletonBox({
  width = '100%',
  height = 14,
  radius = 8,
  tone = 'light',
  style
}: {
  width?: DimensionValue;
  height?: number;
  radius?: number;
  tone?: 'light' | 'dark' | 'header';
  style?: ViewStyle;
}) {
  const opacity = usePulseOpacity();
  const backgroundColor =
    tone === 'header'
      ? 'rgba(255,255,255,0.22)'
      : tone === 'dark'
        ? 'rgba(255,255,255,0.16)'
        : '#E2E8F0';

  return (
    <Animated.View
      style={[
        { width, height, borderRadius: radius, backgroundColor, opacity },
        style
      ]}
    />
  );
}

function SkelCard({ children, style }: { children: React.ReactNode; style?: ViewStyle }) {
  return <View style={[s.card, style]}>{children}</View>;
}

/** Skeleton Beranda — meniru header sapphire + banner promo + grid 4 menu + kartu servis berjalan. */
export function HomeSkeleton() {
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: P.surface }}
      contentContainerStyle={{ paddingBottom: Math.max(24, insets.bottom + 16) }}
      showsVerticalScrollIndicator={false}
    >
      <AppHeader
        judul="ServiceGo"
        paddingBottom={58}
      />

      <View style={{ paddingHorizontal: 16, marginTop: -40, gap: 18 }}>
        {/* Poster Promo Banner Skeleton */}
        <SkelCard style={{ padding: 14, gap: 10, borderRadius: 20 }}>
          <SkeletonBox width={90} height={18} radius={9} />
          <SkeletonBox width="78%" height={20} radius={8} />
          <SkeletonBox width="52%" height={14} radius={7} />
        </SkelCard>

        {/* Grid 4 Menu Cepat */}
        <View style={s.rowBetween}>
          {[0, 1, 2, 3].map((i) => (
            <View key={i} style={{ alignItems: 'center', gap: 8, flex: 1 }}>
              <SkeletonBox width={54} height={54} radius={18} />
              <SkeletonBox width={46} height={10} radius={5} />
            </View>
          ))}
        </View>

        {/* Kartu Servis Berjalan */}
        <SkelCard style={{ gap: 14 }}>
          <View style={s.rowBetween}>
            <SkeletonBox width={88} height={24} radius={12} />
            <SkeletonBox width={96} height={14} radius={7} />
          </View>
          <SkeletonBox width="65%" height={22} radius={8} />
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {[0, 1, 2, 3].map((i) => (
              <SkeletonBox key={i} width={undefined} height={6} radius={3} style={{ flex: 1 }} />
            ))}
          </View>
          <View style={s.rowBetween}>
            <SkeletonBox width={86} height={24} radius={8} />
            <SkeletonBox width="45%" height={16} radius={7} />
          </View>
          <SkeletonBox width="100%" height={44} radius={12} />
        </SkelCard>

        {/* Layanan Populer */}
        <View style={{ gap: 10 }}>
          <View style={s.rowBetween}>
            <SkeletonBox width={135} height={18} radius={8} />
            <SkeletonBox width={70} height={14} radius={7} />
          </View>
          <View style={{ flexDirection: 'row', gap: 12 }}>
            {[0, 1].map((i) => (
              <SkelCard key={i} style={{ flex: 1, gap: 10, padding: 14 }}>
                <SkeletonBox width={36} height={36} radius={10} />
                <SkeletonBox width="85%" height={15} radius={6} />
                <SkeletonBox width="55%" height={16} radius={6} />
              </SkelCard>
            ))}
          </View>
        </View>
      </View>
    </ScrollView>
  );
}

/** Skeleton Riwayat Booking — header sapphire + search bar + filter chip + kartu booking. */
export function BookingListSkeleton() {
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: P.surface }}
      contentContainerStyle={{ paddingBottom: Math.max(24, insets.bottom + 16) }}
      showsVerticalScrollIndicator={false}
    >
      <AppHeader judul="Riwayat booking" paddingBottom={36} />
      <View style={{ paddingHorizontal: 16, marginTop: -20, gap: 14 }}>
        <SkelCard style={{ paddingVertical: 14, borderRadius: 16 }}>
          <SkeletonBox width="70%" height={16} radius={8} />
        </SkelCard>

        <View style={{ flexDirection: 'row', gap: 8 }}>
          <SkeletonBox width={76} height={34} radius={17} />
          <SkeletonBox width={104} height={34} radius={17} />
          <SkeletonBox width={96} height={34} radius={17} />
        </View>

        {[0, 1, 2].map((i) => (
          <SkelCard key={i} style={{ gap: 12 }}>
            <View style={s.rowBetween}>
              <SkeletonBox width={92} height={24} radius={12} />
              <SkeletonBox width={88} height={14} radius={7} />
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <SkeletonBox width={82} height={24} radius={7} />
              <SkeletonBox width="50%" height={16} radius={7} />
            </View>
            <SkeletonBox width="90%" height={13} radius={6} />
            <View style={s.rowBetween}>
              <SkeletonBox width={120} height={13} radius={6} />
              <SkeletonBox width={84} height={18} radius={7} />
            </View>
          </SkelCard>
        ))}
      </View>
    </ScrollView>
  );
}

/** Skeleton Pengaturan / Akun — header sapphire + kartu profil + 2 stat card + daftar menu. */
export function AccountSkeleton() {
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: P.surface }}
      contentContainerStyle={{ paddingBottom: Math.max(24, insets.bottom + 16) }}
      showsVerticalScrollIndicator={false}
    >
      <AppHeader judul="Pengaturan" paddingBottom={44} />
      <View style={{ paddingHorizontal: 16, marginTop: -28, gap: 14 }}>
        <SkelCard style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <SkeletonBox width={58} height={58} radius={29} />
          <View style={{ flex: 1, gap: 8 }}>
            <SkeletonBox width="62%" height={18} radius={8} />
            <SkeletonBox width="78%" height={13} radius={6} />
          </View>
        </SkelCard>

        <View style={{ flexDirection: 'row', gap: 12 }}>
          <SkelCard style={{ flex: 1, gap: 8 }}>
            <SkeletonBox width="55%" height={12} radius={6} />
            <SkeletonBox width="45%" height={20} radius={8} />
          </SkelCard>
          <SkelCard style={{ flex: 1, gap: 8 }}>
            <SkeletonBox width="60%" height={12} radius={6} />
            <SkeletonBox width="70%" height={20} radius={8} />
          </SkelCard>
        </View>

        <SkelCard style={{ gap: 16 }}>
          {[0, 1, 2, 3].map((i) => (
            <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <SkeletonBox width={36} height={36} radius={10} />
              <View style={{ flex: 1, gap: 6 }}>
                <SkeletonBox width="50%" height={14} radius={6} />
                <SkeletonBox width="75%" height={11} radius={5} />
              </View>
            </View>
          ))}
        </SkelCard>
      </View>
    </ScrollView>
  );
}

/** Skeleton Kotak Masuk / Notifikasi — header sapphire + filter + daftar baris notifikasi. */
export function NotificationsSkeleton() {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: P.surface }}>
      <AppHeader judul="Kotak Masuk" />
      <ScrollView
        contentContainerStyle={{
          padding: 16,
          paddingBottom: Math.max(24, insets.bottom + 14),
          gap: 12
        }}
        showsVerticalScrollIndicator={false}
      >
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <SkeletonBox width={88} height={32} radius={16} />
          <SkeletonBox width={118} height={32} radius={16} />
        </View>

        <SkelCard style={{ gap: 16 }}>
          {[0, 1, 2, 3, 4].map((i) => (
            <View key={i} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
              <SkeletonBox width={40} height={40} radius={20} />
              <View style={{ flex: 1, gap: 7 }}>
                <SkeletonBox width="64%" height={14} radius={6} />
                <SkeletonBox width="92%" height={12} radius={6} />
                <SkeletonBox width="42%" height={11} radius={5} />
              </View>
            </View>
          ))}
        </SkelCard>
      </ScrollView>
    </View>
  );
}

/** Skeleton Wizard Booking Baru — progress header + daftar kartu pilihan + bottom bar. */
export function NewBookingSkeleton() {
  const insets = useSafeAreaInsets();
  const safeBottom = Math.max(16, insets.bottom + 10);
  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <View style={s.wizardTop}>
        <View style={s.rowBetween}>
          <SkeletonBox width={110} height={14} radius={7} />
          <SkeletonBox width={116} height={15} radius={7} />
        </View>
        <View style={{ flexDirection: 'row', gap: 6 }}>
          {[0, 1, 2, 3, 4].map((i) => (
            <SkeletonBox key={i} width={undefined} height={5} radius={3} style={{ flex: 1 }} />
          ))}
        </View>
        <SkeletonBox width="78%" height={13} radius={6} />
      </View>

      <View style={{ flex: 1, padding: 16, gap: 12 }}>
        {[0, 1, 2].map((i) => (
          <SkelCard key={i} style={{ gap: 8 }}>
            <SkeletonBox width={82} height={22} radius={7} />
            <SkeletonBox width="62%" height={17} radius={7} />
            <SkeletonBox width="45%" height={13} radius={6} />
          </SkelCard>
        ))}
      </View>

      <View style={[s.bottomBar, { paddingBottom: safeBottom }]}>
        <View style={{ flex: 1, gap: 6 }}>
          <SkeletonBox width={96} height={12} radius={6} />
          <SkeletonBox width={80} height={16} radius={7} />
        </View>
        <SkeletonBox width={108} height={46} radius={12} />
      </View>
    </View>
  );
}

/** Skeleton Detail Booking — hero card status + blok gelap langkah berikutnya + kartu rincian. */
export function BookingDetailSkeleton() {
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: C.bg }}
      contentContainerStyle={{ padding: 16, paddingBottom: Math.max(28, insets.bottom + 16), gap: 16 }}
      showsVerticalScrollIndicator={false}
    >
      <View style={[s.card, { padding: 0, overflow: 'hidden' }]}>
        <View style={{ padding: 20, gap: 14 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <SkeletonBox width={96} height={26} radius={13} />
            <SkeletonBox width={92} height={14} radius={7} />
          </View>
          <SkeletonBox width="88%" height={24} radius={8} />
          <SkeletonBox width="68%" height={15} radius={7} />
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
            {[0, 1, 2, 3].map((i) => (
              <SkeletonBox key={i} width={undefined} height={8} radius={4} style={{ flex: 1 }} />
            ))}
          </View>
        </View>
        <View style={{ backgroundColor: C.dark, padding: 20, gap: 10 }}>
          <SkeletonBox width={132} height={15} radius={7} tone="dark" />
          <SkeletonBox width="92%" height={13} radius={6} tone="dark" />
          <SkeletonBox width="70%" height={13} radius={6} tone="dark" />
        </View>
      </View>

      <SkelCard style={{ gap: 16 }}>
        {[0, 1, 2].map((i) => (
          <View key={i} style={{ gap: 8 }}>
            <SkeletonBox width={110} height={16} radius={7} />
            <SkeletonBox width="84%" height={14} radius={6} />
            <SkeletonBox width="60%" height={14} radius={6} />
          </View>
        ))}
      </SkelCard>
    </ScrollView>
  );
}

/** Skeleton Harga Layanan — header sapphire + search box + filter chips + daftar layanan. */
export function ServicesSkeleton() {
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: P.surface }}
      contentContainerStyle={{ paddingBottom: Math.max(24, insets.bottom + 16) }}
      showsVerticalScrollIndicator={false}
    >
      <AppHeader judul="Harga layanan" paddingBottom={36} />
      <View style={{ paddingHorizontal: 16, marginTop: -20, gap: 12 }}>
        <SkelCard style={{ paddingVertical: 14, borderRadius: 16 }}>
          <SkeletonBox width="65%" height={16} radius={8} />
        </SkelCard>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {[68, 86, 78, 92].map((w, i) => (
            <SkeletonBox key={i} width={w} height={32} radius={16} />
          ))}
        </View>
        {[0, 1, 2, 3, 4].map((i) => (
          <SkelCard key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <SkeletonBox width={44} height={44} radius={12} />
            <View style={{ flex: 1, gap: 7 }}>
              <SkeletonBox width="72%" height={15} radius={6} />
              <SkeletonBox width="45%" height={13} radius={6} />
            </View>
            <SkeletonBox width={62} height={34} radius={10} />
          </SkelCard>
        ))}
      </View>
    </ScrollView>
  );
}

/** Skeleton Detail Layanan — header sapphire + floating summary card + blok detail. */
export function ServiceDetailSkeleton() {
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: P.surface }}
      contentContainerStyle={{ paddingBottom: Math.max(24, insets.bottom + 16) }}
      showsVerticalScrollIndicator={false}
    >
      <AppHeader judul="Detail layanan" paddingBottom={36} />
      <View style={{ paddingHorizontal: 16, marginTop: -20, gap: 14 }}>
        <SkelCard style={{ gap: 14 }}>
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <SkeletonBox width={48} height={48} radius={14} />
            <View style={{ flex: 1, gap: 8 }}>
              <SkeletonBox width="78%" height={18} radius={8} />
              <SkeletonBox width="50%" height={14} radius={6} />
            </View>
          </View>
          <SkeletonBox width="95%" height={14} radius={6} />
          <View style={s.rowBetween}>
            <SkeletonBox width={96} height={24} radius={8} />
            <SkeletonBox width={74} height={20} radius={8} />
          </View>
        </SkelCard>

        <SkelCard style={{ gap: 12 }}>
          <SkeletonBox width={140} height={17} radius={7} />
          {[0, 1, 2].map((i) => (
            <SkeletonBox key={i} width={i === 2 ? '72%' : '90%'} height={14} radius={6} />
          ))}
        </SkelCard>
      </View>
    </ScrollView>
  );
}

/** Skeleton Daftar Kendaraan. */
export function VehiclesSkeleton() {
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: P.surface }}
      contentContainerStyle={{ padding: 16, paddingBottom: Math.max(24, insets.bottom + 16), gap: 12 }}
      showsVerticalScrollIndicator={false}
    >
      <SkeletonBox width="72%" height={14} radius={6} style={{ marginBottom: 2 }} />
      {[0, 1, 2].map((i) => (
        <SkelCard key={i} style={{ gap: 10 }}>
          <View style={s.rowBetween}>
            <SkeletonBox width="54%" height={17} radius={7} />
            <SkeletonBox width={82} height={24} radius={7} />
          </View>
          <SkeletonBox width="66%" height={13} radius={6} />
          <SkeletonBox width="48%" height={12} radius={6} />
        </SkelCard>
      ))}
    </ScrollView>
  );
}

/** Skeleton Chat Admin — gelembung pesan kiri-kanan bergantian. */
export function ChatSkeleton() {
  return (
    <View style={{ flex: 1, padding: 16, gap: 14 }}>
      <View style={{ alignSelf: 'center' }}>
        <SkeletonBox width={88} height={22} radius={11} />
      </View>
      <View style={{ alignSelf: 'flex-start', maxWidth: '75%' }}>
        <SkelCard style={{ padding: 12, gap: 7, borderRadius: 16 }}>
          <SkeletonBox width={92} height={11} radius={5} />
          <SkeletonBox width={190} height={14} radius={6} />
          <SkeletonBox width={140} height={14} radius={6} />
        </SkelCard>
      </View>
      <View style={{ alignSelf: 'flex-end', maxWidth: '72%' }}>
        <View style={[s.card, { backgroundColor: '#DBEAFE', borderColor: '#BFDBFE', padding: 12, gap: 7, borderRadius: 16 }]}>
          <SkeletonBox width={165} height={14} radius={6} />
          <SkeletonBox width={110} height={14} radius={6} />
        </View>
      </View>
      <View style={{ alignSelf: 'flex-start', maxWidth: '78%' }}>
        <SkelCard style={{ padding: 12, gap: 7, borderRadius: 16 }}>
          <SkeletonBox width={92} height={11} radius={5} />
          <SkeletonBox width={210} height={14} radius={6} />
        </SkelCard>
      </View>
    </View>
  );
}

/** Skeleton QRIS saat QR sedang dibuat di halaman Pembayaran. */
export function QrisSkeleton() {
  return (
    <View style={{ alignItems: 'center', gap: 14, width: '100%', paddingVertical: 8 }}>
      <SkeletonBox width={220} height={220} radius={16} />
      <SkeletonBox width="84%" height={14} radius={7} />
      <SkeletonBox width="60%" height={14} radius={7} />
      <SkeletonBox width={170} height={32} radius={16} />
    </View>
  );
}

const s = StyleSheet.create({
  card: {
    borderRadius: 18,
    borderWidth: 1,
    borderColor: P.outlineVariant,
    backgroundColor: P.surfaceLowest,
    padding: 16
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10
  },
  wizardTop: {
    backgroundColor: C.card,
    borderBottomWidth: 1,
    borderBottomColor: C.border,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 14,
    gap: 10
  },
  bottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: C.card,
    borderTopWidth: 1,
    borderTopColor: C.border,
    paddingHorizontal: 16,
    paddingTop: 12
  }
});
