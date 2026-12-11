/**
 * ServiceGo — aplikasi pelanggan (Expo / React Native).
 *
 * Alur: masuk/daftar → riwayat booking → buat booking → detail → bayar QRIS.
 * Semua data lewat API web (apps/web, /api/v1/**) dengan access_token Supabase sebagai Bearer.
 *
 * Sebelum jalan: salin .env.example jadi .env lalu isi EXPO_PUBLIC_API_BASE dengan IP LAN
 * komputer yang menjalankan `next dev` (HP tidak bisa pakai localhost).
 */

import React from 'react';
import { ActivityIndicator, StatusBar, View } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AuthProvider, useAuth } from './src/auth';
import { C } from './src/theme';
import type { AppStackParams, AuthStackParams } from './src/navigation';

import LoginScreen from './src/screens/LoginScreen';
import RegisterScreen from './src/screens/RegisterScreen';
import BookingListScreen from './src/screens/BookingListScreen';
import BookingDetailScreen from './src/screens/BookingDetailScreen';
import NewBookingScreen from './src/screens/NewBookingScreen';
import AddVehicleScreen from './src/screens/AddVehicleScreen';
import PaymentScreen from './src/screens/PaymentScreen';

const AuthStack = createNativeStackNavigator<AuthStackParams>();
const AppStack = createNativeStackNavigator<AppStackParams>();

const headerStyle = {
  headerStyle: { backgroundColor: C.bg },
  headerTitleStyle: { color: C.ink, fontWeight: '700' as const },
  headerTintColor: C.blue,
  headerShadowVisible: false
};

function Routes() {
  const { session, memuat } = useAuth();

  if (memuat) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: C.bg }}>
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
      <AppStack.Screen name="Bookings" component={BookingListScreen} options={{ headerShown: false }} />
      <AppStack.Screen name="BookingDetail" component={BookingDetailScreen} options={{ title: 'Detail booking' }} />
      <AppStack.Screen name="NewBooking" component={NewBookingScreen} options={{ title: 'Booking baru' }} />
      <AppStack.Screen name="AddVehicle" component={AddVehicleScreen} options={{ title: 'Tambah kendaraan' }} />
      <AppStack.Screen name="Payment" component={PaymentScreen} options={{ title: 'Pembayaran QRIS' }} />
    </AppStack.Navigator>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <StatusBar barStyle="dark-content" backgroundColor={C.bg} />
      <AuthProvider>
        <NavigationContainer>
          <Routes />
        </NavigationContainer>
      </AuthProvider>
    </SafeAreaProvider>
  );
}
