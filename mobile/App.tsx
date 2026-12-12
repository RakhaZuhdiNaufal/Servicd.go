/**
 * ServiceGo — aplikasi pelanggan (Expo / React Native).
 *
 * Isinya disamakan dengan portal pelanggan di web: beranda (promo, harga, lokasi,
 * cara kerja), riwayat booking, notifikasi, akun, booking baru, dan bayar QRIS.
 * Semua data lewat API web (apps/web, /api/v1/**) dengan access_token Supabase
 * sebagai Bearer.
 *
 * Sebelum jalan: salin .env.example jadi .env lalu isi EXPO_PUBLIC_API_BASE dengan
 * IP LAN komputer yang menjalankan `next dev` (HP tidak bisa pakai localhost).
 */

import React from 'react';
import { ActivityIndicator, Image, StatusBar, Text, View } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useFonts } from 'expo-font';

import { FONT_MAP } from './src/fonts';
import { AuthProvider, useAuth } from './src/auth';
import { C } from './src/theme';
import type { AppStackParams, AuthStackParams, TabParams } from './src/navigation';

import LoginScreen from './src/screens/LoginScreen';
import RegisterScreen from './src/screens/RegisterScreen';
import HomeScreen from './src/screens/HomeScreen';
import BookingListScreen from './src/screens/BookingListScreen';
import BookingDetailScreen from './src/screens/BookingDetailScreen';
import NewBookingScreen from './src/screens/NewBookingScreen';
import VehiclesScreen from './src/screens/VehiclesScreen';
import AddVehicleScreen from './src/screens/AddVehicleScreen';
import PaymentScreen from './src/screens/PaymentScreen';
import NotificationsScreen from './src/screens/NotificationsScreen';
import AccountScreen from './src/screens/AccountScreen';
import ServicesScreen from './src/screens/ServicesScreen';
import ServiceDetailScreen from './src/screens/ServiceDetailScreen';
import TutorialScreen from './src/screens/TutorialScreen';
import ChatAdminScreen from './src/screens/ChatAdminScreen';

const AuthStack = createNativeStackNavigator<AuthStackParams>();
const AppStack = createNativeStackNavigator<AppStackParams>();
const Tab = createBottomTabNavigator<TabParams>();

const headerStyle = {
  headerStyle: { backgroundColor: C.bg },
  headerTitleStyle: { color: C.ink, fontWeight: '700' as const },
  headerTintColor: C.blue,
  headerShadowVisible: false
};

/** Ikon tiap tab; namanya mengikuti Ionicons. */
const TAB_IKON: Record<keyof TabParams, keyof typeof Ionicons.glyphMap> = {
  Beranda: 'home',
  Riwayat: 'time',
  Booking: 'add-circle',
  Akun: 'person'
};

function Tabs() {
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        ...headerStyle,
        headerShown: false,
        tabBarActiveTintColor: '#3B6287',
        tabBarInactiveTintColor: C.muted,
        tabBarStyle: { backgroundColor: C.card, borderTopColor: C.border },
        tabBarIcon: ({ color, size, focused }) => (
          <Ionicons
            name={focused ? TAB_IKON[route.name] : (`${TAB_IKON[route.name]}-outline` as keyof typeof Ionicons.glyphMap)}
            color={color}
            size={size}
          />
        )
      })}
    >
      <Tab.Screen name="Beranda" component={HomeScreen} />
      <Tab.Screen name="Riwayat" component={BookingListScreen} />
      {/* Tab Booking cuma pintasan: ketukannya dibelokkan ke layar NewBooking. */}
      <Tab.Screen
        name="Booking"
        component={HomeScreen}
        listeners={({ navigation }) => ({
          tabPress: (e) => {
            e.preventDefault();
            // Tujuannya ada di stack induk, bukan di tab ini.
            navigation.getParent<NativeStackNavigationProp<AppStackParams>>()?.navigate('NewBooking');
          }
        })}
      />
      <Tab.Screen name="Akun" component={AccountScreen} />
    </Tab.Navigator>
  );
}

function Routes() {
  const { session, memuat } = useAuth();
  const [splashDone, setSplashDone] = React.useState(false);

  React.useEffect(() => {
    const t = setTimeout(() => setSplashDone(true), 1600);
    return () => clearTimeout(t);
  }, []);

  if (memuat || !splashDone) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFFFFF', gap: 18, padding: 24 }}>
        <Image source={require('./assets/splash-icon.png')} style={{ width: 210, height: 84 }} resizeMode="contain" />
        <ActivityIndicator color={C.blue} />
      </View>
    );
  }

  // Sesi tersimpan di HP, jadi pengguna tidak perlu masuk lagi tiap buka app.
  if (!session) {
    return (
      <AuthStack.Navigator screenOptions={headerStyle}>
        <AuthStack.Screen name="Login" component={LoginScreen} options={{ headerShown: false }} />
        <AuthStack.Screen name="Register" component={RegisterScreen} options={{ title: 'Daftar' }} />
      </AuthStack.Navigator>
    );
  }

  return (
    <AppStack.Navigator screenOptions={headerStyle}>
      <AppStack.Screen name="Tabs" component={Tabs} options={{ headerShown: false }} />
      <AppStack.Screen name="BookingDetail" component={BookingDetailScreen} options={{ title: 'Detail booking' }} />
      <AppStack.Screen name="NewBooking" component={NewBookingScreen} options={{ title: 'Booking baru' }} />
      <AppStack.Screen name="Notifikasi" component={NotificationsScreen} options={{ headerShown: false }} />
      <AppStack.Screen name="Vehicles" component={VehiclesScreen} options={{ title: 'Kendaraan saya' }} />
      <AppStack.Screen name="AddVehicle" component={AddVehicleScreen} options={{ title: 'Tambah kendaraan' }} />
      <AppStack.Screen name="Payment" component={PaymentScreen} options={{ title: 'Pembayaran' }} />
      <AppStack.Screen name="Services" component={ServicesScreen} options={{ headerShown: false }} />
      <AppStack.Screen name="ServiceDetail" component={ServiceDetailScreen} options={{ headerShown: false }} />
      <AppStack.Screen name="Tutorial" component={TutorialScreen} options={{ title: 'Tutorial perawatan' }} />
      <AppStack.Screen name="ChatAdmin" component={ChatAdminScreen} options={{ headerShown: false }} />
    </AppStack.Navigator>
  );
}

export default function App() {
  const [fontSiap] = useFonts(FONT_MAP);
  if (!fontSiap) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: C.bg }}>
        <ActivityIndicator color={C.blue} />
      </View>
    );
  }

  return (
    <SafeAreaProvider>
      {/* RN 0.88 (SDK 58) membuang backgroundColor: Android selalu edge-to-edge. */}
      <StatusBar barStyle="dark-content" />
      <AuthProvider>
        <NavigationContainer>
          <Routes />
        </NavigationContainer>
      </AuthProvider>
    </SafeAreaProvider>
  );
}
