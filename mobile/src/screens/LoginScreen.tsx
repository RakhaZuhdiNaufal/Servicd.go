import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Dimensions,
  Easing,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  View
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../auth';
import { supabase } from '../lib/supabase';
import { Alert } from '../components/ui';
import { C, P } from '../theme';
import type { AuthStackParams } from '../navigation';

type Props = NativeStackScreenProps<AuthStackParams, 'Login'>;
type AuthMode = 'welcome' | 'login' | 'register';

const { height: SCREEN_H } = Dimensions.get('window');
const SHEET_OFFSET = Math.max(480, Math.round(SCREEN_H * 0.72));

function validateRegister(f: { full_name: string; phone: string; email: string; password: string }) {
  const e: Record<string, string> = {};
  if (f.full_name.trim().length < 2) e.full_name = 'Nama minimal 2 karakter';
  if (f.phone.trim().length < 8) e.phone = 'No. HP minimal 8 digit';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim())) e.email = 'Format email belum benar';
  if (f.password.length < 6) e.password = 'Password minimal 6 karakter';
  return e;
}

/** Input berbentuk pill dengan ikon di kiri dan tombol mata opsional di kanan. */
function PillInput({
  icon,
  error,
  passwordToggle = false,
  ...props
}: TextInputProps & {
  icon: keyof typeof Ionicons.glyphMap;
  error?: string;
  passwordToggle?: boolean;
}) {
  const [showPw, setShowPw] = useState(false);

  return (
    <View style={{ gap: 4 }}>
      <View style={[s.pillWrap, error ? s.pillError : null]}>
        <Ionicons name={icon} size={18} color={P.onSurfaceVariant} />
        <TextInput
          key={passwordToggle ? (showPw ? 'pw-open' : 'pw-hidden') : undefined}
          placeholderTextColor={C.muted}
          {...props}
          multiline={passwordToggle ? false : props.multiline}
          autoCorrect={passwordToggle ? false : props.autoCorrect}
          spellCheck={passwordToggle ? false : props.spellCheck}
          secureTextEntry={passwordToggle ? !showPw : props.secureTextEntry}
          style={s.pillInput}
        />
        {passwordToggle ? (
          <Pressable
            onPress={() => setShowPw((v) => !v)}
            hitSlop={12}
            style={s.eyeBtn}
            accessibilityLabel={showPw ? 'Sembunyikan password' : 'Lihat password'}
          >
            <Ionicons name={showPw ? 'eye-off-outline' : 'eye-outline'} size={19} color={P.onSurfaceVariant} />
          </Pressable>
        ) : null}
      </View>
      {error ? <Text style={s.errText}>{error}</Text> : null}
    </View>
  );
}

export default function LoginScreen({ route }: Props) {
  const { masuk, masukOAuth, daftar } = useAuth();
  const insets = useSafeAreaInsets();
  const safeTop = Math.max(18, insets.top + 10);
  const safeBottom = Math.max(24, insets.bottom + 16);

  const initialMode: AuthMode =
    route.params?.initialMode ?? (route.params?.email ? 'login' : 'welcome');
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [isTransitioning, setIsTransitioning] = useState(false);

  // State Login
  const [email, setEmail] = useState(route.params?.email ?? '');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [suksesMsg, setSuksesMsg] = useState<string | null>(route.params?.pesan ?? null);
  const [loginLoading, setLoginLoading] = useState(false);
  const [resetLoading, setResetLoading] = useState(false);
  const [oauthLoading, setOauthLoading] = useState<'google' | 'apple' | null>(null);

  // State Register
  const [regForm, setRegForm] = useState({ full_name: '', phone: '', email: '', password: '' });
  const [regErrors, setRegErrors] = useState<Record<string, string>>({});
  const [regFormError, setRegFormError] = useState<string | null>(null);
  const [regLoading, setRegLoading] = useState(false);

  // Animasi sheet & motion grafis atas
  const sheetY = useRef(new Animated.Value(0)).current;
  const headerFade = useRef(new Animated.Value(1)).current;
  const spinSlow = useRef(new Animated.Value(0)).current;
  const spinReverse = useRef(new Animated.Value(0)).current;
  const floatBob = useRef(new Animated.Value(0)).current;
  const pauseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const gear1 = Animated.loop(
      Animated.timing(spinSlow, {
        toValue: 1,
        duration: 14000,
        easing: Easing.linear,
        useNativeDriver: true
      })
    );
    const gear2 = Animated.loop(
      Animated.timing(spinReverse, {
        toValue: 1,
        duration: 10000,
        easing: Easing.linear,
        useNativeDriver: true
      })
    );
    const bob = Animated.loop(
      Animated.sequence([
        Animated.timing(floatBob, {
          toValue: 1,
          duration: 2200,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true
        }),
        Animated.timing(floatBob, {
          toValue: 0,
          duration: 2200,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true
        })
      ])
    );
    gear1.start();
    gear2.start();
    bob.start();

    return () => {
      gear1.stop();
      gear2.stop();
      bob.stop();
      if (pauseTimerRef.current) clearTimeout(pauseTimerRef.current);
    };
  }, [spinSlow, spinReverse, floatBob]);

  const spin1Deg = spinSlow.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  const spin2Deg = spinReverse.interpolate({ inputRange: [0, 1], outputRange: ['360deg', '0deg'] });
  const bobY = floatBob.interpolate({ inputRange: [0, 1], outputRange: [-7, 7] });

  function animateToMode(target: AuthMode, withOneSecondPause: boolean) {
    if (isTransitioning || mode === target) return;
    Keyboard.dismiss();
    setIsTransitioning(true);
    setLoginError(null);
    setRegFormError(null);
    if (pauseTimerRef.current) {
      clearTimeout(pauseTimerRef.current);
      pauseTimerRef.current = null;
    }

    Animated.parallel([
      Animated.timing(sheetY, {
        toValue: SHEET_OFFSET,
        duration: 280,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true
      }),
      Animated.timing(headerFade, {
        toValue: 0.35,
        duration: 220,
        useNativeDriver: true
      })
    ]).start(() => {
      const delayMs = withOneSecondPause ? 1000 : 120;
      pauseTimerRef.current = setTimeout(() => {
        setMode(target);
        Animated.parallel([
          Animated.timing(sheetY, {
            toValue: 0,
            duration: 360,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true
          }),
          Animated.timing(headerFade, {
            toValue: 1,
            duration: 280,
            useNativeDriver: true
          })
        ]).start(() => {
          setIsTransitioning(false);
        });
      }, delayMs);
    });
  }

  async function onLoginSubmit() {
    setLoginError(null);
    setSuksesMsg(null);
    if (!email.trim() || !password) {
      setLoginError('Email dan password wajib diisi.');
      return;
    }
    setLoginLoading(true);
    try {
      await masuk(email, password);
    } catch (e: any) {
      setLoginError(e.message);
    } finally {
      setLoginLoading(false);
    }
  }

  async function onForgotPassword() {
    setLoginError(null);
    setSuksesMsg(null);
    const trimmed = email.trim();
    if (!trimmed) {
      setLoginError('Masukkan alamat email dulu agar tautan reset password bisa dikirim.');
      return;
    }
    setResetLoading(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(trimmed);
      if (error) throw error;
      setSuksesMsg(`Tautan reset password telah dikirim ke ${trimmed}.`);
    } catch (e: any) {
      setLoginError(e.message || 'Gagal mengirim email reset password.');
    } finally {
      setResetLoading(false);
    }
  }

  async function onOAuthSubmit(provider: 'google' | 'apple') {
    setLoginError(null);
    setRegFormError(null);
    setSuksesMsg(null);
    setOauthLoading(provider);
    try {
      await masukOAuth(provider);
    } catch (e: any) {
      const msg = e?.message || `Gagal masuk dengan ${provider === 'google' ? 'Google' : 'Apple'}.`;
      if (mode === 'register') setRegFormError(msg);
      else setLoginError(msg);
    } finally {
      setOauthLoading(null);
    }
  }

  async function onRegisterSubmit() {
    setRegFormError(null);
    const errs = validateRegister(regForm);
    setRegErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setRegLoading(true);
    try {
      const pesan = await daftar(regForm);
      setEmail(regForm.email.trim());
      setSuksesMsg(pesan);
      setRegForm({ full_name: '', phone: '', email: '', password: '' });
      setRegErrors({});
      animateToMode('login', true);
    } catch (err: any) {
      setRegFormError(err.message);
    } finally {
      setRegLoading(false);
    }
  }

  const setReg = (k: keyof typeof regForm) => (v: string) =>
    setRegForm((f) => ({ ...f, [k]: v }));

  return (
    <View style={s.root}>
      <StatusBar barStyle="light-content" />

      {/* Latar Sapphire + Ornamen Motion */}
      <View style={s.bgOrbTopRight} />
      <View style={s.bgOrbMidLeft} />

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <View style={{ flex: 1, justifyContent: 'space-between' }}>
          {/* AREA ATAS (Motion Welcome atau Header Login/Register) */}
          <Animated.View
            style={[
              mode === 'welcome'
                ? [s.welcomeHero, { paddingTop: safeTop }]
                : [s.authHero, { paddingTop: safeTop }],
              { opacity: headerFade }
            ]}
          >
            {mode === 'welcome' ? (
              <Image
                source={require('../../assets/welcome-workshop.png')}
                style={s.mechanicHeroImg}
                resizeMode="contain"
              />
            ) : (
              <View style={s.authHeroInner}>
                <View style={s.authHeroCopy}>
                  <Pressable
                    onPress={() => animateToMode('welcome', false)}
                    style={s.backIconBtn}
                    hitSlop={10}
                    accessibilityLabel="Kembali"
                  >
                    <Ionicons name="chevron-back" size={20} color="#fff" />
                  </Pressable>
                  <Text style={s.heroTitle}>
                    {mode === 'login'
                      ? 'Masuk untuk pantau\nservis dan jadwal\nkendaraanmu.'
                      : 'Buat akun dan kelola\nservis kendaraanmu\ndengan mudah.'}
                  </Text>
                </View>

                {/* Ornamen gear + mockup HP mengintip seperti referensi */}
                <View style={s.authHeroDeco}>
                  <Animated.View style={[s.authGearBig, { transform: [{ rotate: spin1Deg }] }]}>
                    <Ionicons name="settings" size={56} color="rgba(255,255,255,0.22)" />
                  </Animated.View>
                  <Animated.View style={[s.authGearSmall, { transform: [{ rotate: spin2Deg }] }]}>
                    <Ionicons name="settings-outline" size={34} color="rgba(255,255,255,0.22)" />
                  </Animated.View>
                  <Animated.View style={[s.miniPhone, { transform: [{ translateY: bobY }] }]}>
                    <View style={s.miniNotch} />
                    <View style={s.miniHeaderBar} />
                    <View style={s.miniRowCard}>
                      <View style={s.miniDot} />
                      <View style={{ flex: 1, gap: 4 }}>
                        <View style={s.miniLine1} />
                        <View style={s.miniLine2} />
                      </View>
                    </View>
                    <View style={s.miniBtn} />
                  </Animated.View>
                </View>
              </View>
            )}
          </Animated.View>

          {/* BOTTOM WHITE SHEET DENGAN ANIMASI NAIK-TURUN */}
          <Animated.View
            style={[
              s.sheet,
              mode === 'welcome' ? s.sheetWelcome : s.sheetAuth,
              { transform: [{ translateY: sheetY }] }
            ]}
          >
            <ScrollView
              contentContainerStyle={[s.sheetScroll, { paddingBottom: safeBottom }]}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              {mode === 'welcome' ? (
                <View style={s.welcomeContent}>
                  <Image
                    source={require('../../assets/splash-icon.png')}
                    style={s.welcomeLogo}
                    resizeMode="contain"
                  />
                  <Text style={s.welcomeHeading}>Servis Kendaraan{'\n'}Lebih Teratur & Transparan</Text>
                  <Text style={s.welcomeDesc}>
                    Cek kondisi mobil, pilih jadwal servis, pantau pengerjaan bengkel, dan bayar langsung dari HP kamu.
                  </Text>
                  <Pressable
                    onPress={() => animateToMode('login', false)}
                    disabled={isTransitioning}
                    style={({ pressed }) => [s.primaryPillBtn, pressed && { opacity: 0.88 }]}
                  >
                    <Text style={s.primaryPillText}>Get Started</Text>
                    <Ionicons name="arrow-forward" size={18} color="#fff" />
                  </Pressable>
                </View>
              ) : mode === 'login' ? (
                <View style={s.formWrap}>
                  <View style={s.formHead}>
                    <Text style={s.formTitle}>Masuk</Text>
                    <View style={s.switchRow}>
                      <Text style={s.switchPrompt}>Belum punya akun?</Text>
                      <Pressable
                        onPress={() => animateToMode('register', true)}
                        disabled={isTransitioning}
                        hitSlop={8}
                      >
                        <Text style={s.switchLink}>Daftar</Text>
                      </Pressable>
                    </View>
                  </View>

                  {suksesMsg ? (
                    <View style={s.okBox}>
                      <Text style={s.okText}>{suksesMsg}</Text>
                    </View>
                  ) : null}
                  {loginError ? <Alert message={loginError} /> : null}

                  <PillInput
                    icon="mail-outline"
                    value={email}
                    onChangeText={setEmail}
                    placeholder="Masukkan alamat email"
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoComplete="email"
                  />

                  <PillInput
                    icon="lock-closed-outline"
                    value={password}
                    onChangeText={setPassword}
                    placeholder="Masukkan password"
                    passwordToggle
                    autoCapitalize="none"
                  />

                  <View style={s.optionsRow}>
                    <Pressable
                      onPress={() => setRememberMe((v) => !v)}
                      style={s.rememberBtn}
                      hitSlop={8}
                    >
                      <View style={[s.checkbox, rememberMe && s.checkboxOn]}>
                        {rememberMe ? <Ionicons name="checkmark" size={12} color="#fff" /> : null}
                      </View>
                      <Text style={s.rememberText}>Ingat saya</Text>
                    </Pressable>

                    <Pressable onPress={onForgotPassword} disabled={resetLoading} hitSlop={8}>
                      <Text style={s.forgotText}>
                        {resetLoading ? 'Mengirim…' : 'Lupa password?'}
                      </Text>
                    </Pressable>
                  </View>

                  <Pressable
                    onPress={onLoginSubmit}
                    disabled={loginLoading || !!oauthLoading || isTransitioning}
                    style={({ pressed }) => [
                      s.primaryPillBtn,
                      (loginLoading || !!oauthLoading || isTransitioning) && { opacity: 0.65 },
                      pressed && { opacity: 0.88 }
                    ]}
                  >
                    {loginLoading ? <ActivityIndicator size="small" color="#fff" /> : null}
                    <Text style={s.primaryPillText}>
                      {loginLoading ? 'Sedang masuk…' : 'Masuk'}
                    </Text>
                  </Pressable>

                  <SocialAuthButtons
                    loading={oauthLoading}
                    disabled={loginLoading || isTransitioning}
                    onPress={onOAuthSubmit}
                  />
                </View>
              ) : (
                <View style={s.formWrap}>
                  <View style={s.formHead}>
                    <Text style={s.formTitle}>Daftar</Text>
                    <View style={s.switchRow}>
                      <Text style={s.switchPrompt}>Sudah punya akun?</Text>
                      <Pressable
                        onPress={() => animateToMode('login', true)}
                        disabled={isTransitioning}
                        hitSlop={8}
                      >
                        <Text style={s.switchLink}>Masuk</Text>
                      </Pressable>
                    </View>
                  </View>

                  {regFormError ? <Alert message={regFormError} /> : null}

                  <PillInput
                    icon="person-outline"
                    value={regForm.full_name}
                    onChangeText={setReg('full_name')}
                    placeholder="Nama lengkap"
                    error={regErrors.full_name}
                  />

                  <PillInput
                    icon="call-outline"
                    value={regForm.phone}
                    onChangeText={setReg('phone')}
                    placeholder="No. HP (WhatsApp)"
                    keyboardType="phone-pad"
                    error={regErrors.phone}
                  />

                  <PillInput
                    icon="mail-outline"
                    value={regForm.email}
                    onChangeText={setReg('email')}
                    placeholder="Masukkan alamat email"
                    keyboardType="email-address"
                    autoCapitalize="none"
                    error={regErrors.email}
                  />

                  <PillInput
                    icon="lock-closed-outline"
                    value={regForm.password}
                    onChangeText={setReg('password')}
                    placeholder="Password (minimal 6 karakter)"
                    passwordToggle
                    autoCapitalize="none"
                    error={regErrors.password}
                  />

                  <View style={s.optionsRow}>
                    <Pressable
                      onPress={() => setRememberMe((v) => !v)}
                      style={s.rememberBtn}
                      hitSlop={8}
                    >
                      <View style={[s.checkbox, rememberMe && s.checkboxOn]}>
                        {rememberMe ? <Ionicons name="checkmark" size={12} color="#fff" /> : null}
                      </View>
                      <Text style={s.rememberText}>Ingat saya</Text>
                    </Pressable>

                    <Pressable onPress={() => animateToMode('login', true)} hitSlop={8}>
                      <Text style={s.forgotText}>Sudah terdaftar?</Text>
                    </Pressable>
                  </View>

                  <Pressable
                    onPress={onRegisterSubmit}
                    disabled={regLoading || !!oauthLoading || isTransitioning}
                    style={({ pressed }) => [
                      s.primaryPillBtn,
                      (regLoading || !!oauthLoading || isTransitioning) && { opacity: 0.65 },
                      pressed && { opacity: 0.88 }
                    ]}
                  >
                    {regLoading ? <ActivityIndicator size="small" color="#fff" /> : null}
                    <Text style={s.primaryPillText}>
                      {regLoading ? 'Mendaftar…' : 'Daftar'}
                    </Text>
                  </Pressable>

                  <SocialAuthButtons
                    loading={oauthLoading}
                    disabled={regLoading || isTransitioning}
                    onPress={onOAuthSubmit}
                  />
                </View>
              )}
            </ScrollView>
          </Animated.View>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

const s = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: P.primary
  },
  bgOrbTopRight: {
    position: 'absolute',
    top: -60,
    right: -50,
    width: 220,
    height: 220,
    borderRadius: 110,
    backgroundColor: P.primaryContainer,
    opacity: 0.55
  },
  bgOrbMidLeft: {
    position: 'absolute',
    top: 120,
    left: -70,
    width: 180,
    height: 180,
    borderRadius: 90,
    backgroundColor: 'rgba(255,255,255,0.08)'
  },

  welcomeHero: {
    flex: 1,
    width: '100%',
    paddingHorizontal: 12,
    paddingBottom: 6,
    alignItems: 'center',
    justifyContent: 'center'
  },
  mechanicHeroImg: {
    width: '100%',
    height: '100%'
  },

  authHero: {
    paddingHorizontal: 22,
    paddingBottom: 0,
    minHeight: 175,
    justifyContent: 'flex-end'
  },
  authHeroInner: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 10
  },
  authHeroCopy: { flex: 1, gap: 10, paddingBottom: 20 },
  backIconBtn: {
    alignSelf: 'flex-start',
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center'
  },
  heroTitle: { fontSize: 21, fontWeight: '800', color: '#fff', lineHeight: 27, letterSpacing: -0.3 },

  authHeroDeco: { width: 122, height: 124, alignItems: 'flex-end', justifyContent: 'flex-end' },
  authGearBig: { position: 'absolute', left: -8, bottom: 26 },
  authGearSmall: { position: 'absolute', left: 32, top: 8 },
  miniPhone: {
    width: 90,
    height: 98,
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    backgroundColor: '#fff',
    borderWidth: 3.5,
    borderColor: '#0F172A',
    borderBottomWidth: 0,
    padding: 8,
    gap: 6
  },
  miniNotch: { alignSelf: 'center', width: 28, height: 4, borderRadius: 2, backgroundColor: '#0F172A' },
  miniHeaderBar: { height: 6, borderRadius: 3, backgroundColor: P.primary90, width: '55%', marginTop: 2 },
  miniRowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: P.surface,
    borderRadius: 8,
    padding: 5
  },
  miniDot: { width: 12, height: 12, borderRadius: 6, backgroundColor: P.secondaryContainer },
  miniLine1: { height: 5, borderRadius: 3, backgroundColor: P.primary, width: '90%' },
  miniLine2: { height: 4, borderRadius: 2, backgroundColor: P.outlineVariant, width: '65%' },
  miniBtn: { height: 12, borderRadius: 6, backgroundColor: P.primary, width: '100%', marginTop: 'auto' },

  sheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    shadowColor: '#0F172A',
    shadowOpacity: 0.14,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: -4 },
    elevation: 10
  },
  sheetWelcome: { flexGrow: 0 },
  sheetAuth: { flex: 1, maxHeight: '78%' },
  sheetScroll: { paddingHorizontal: 24, paddingTop: 24 },

  welcomeContent: { alignItems: 'center', gap: 14 },
  welcomeLogo: { width: 170, height: 54 },
  welcomeHeading: {
    fontSize: 23,
    fontWeight: '800',
    color: P.onSurface,
    textAlign: 'center',
    lineHeight: 29,
    letterSpacing: -0.4
  },
  welcomeDesc: {
    fontSize: 13.5,
    color: P.onSurfaceVariant,
    textAlign: 'center',
    lineHeight: 20,
    paddingHorizontal: 6
  },

  formWrap: { gap: 14 },
  formHead: { alignItems: 'center', gap: 4, marginBottom: 4 },
  formTitle: { fontSize: 26, fontWeight: '800', color: P.onSurface, letterSpacing: -0.4 },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  switchPrompt: { fontSize: 13, color: P.onSurfaceVariant },
  switchLink: { fontSize: 13, fontWeight: '700', color: P.primary },

  pillWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 50,
    borderRadius: 25,
    backgroundColor: P.surfaceLow,
    borderWidth: 1,
    borderColor: P.outlineVariant,
    paddingHorizontal: 16
  },
  pillError: { borderColor: C.danger, backgroundColor: '#FEF2F2' },
  pillInput: { flex: 1, minWidth: 0, paddingVertical: 12, fontSize: 14.5, color: P.onSurface },
  eyeBtn: { paddingLeft: 4, paddingVertical: 6 },
  errText: { fontSize: 12, color: C.danger, paddingLeft: 12 },

  optionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 4
  },
  rememberBtn: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  checkbox: {
    width: 17,
    height: 17,
    borderRadius: 5,
    borderWidth: 1.5,
    borderColor: P.onSurfaceVariant,
    alignItems: 'center',
    justifyContent: 'center'
  },
  checkboxOn: { backgroundColor: P.primary, borderColor: P.primary },
  rememberText: { fontSize: 12.5, color: P.onSurfaceVariant, fontWeight: '500' },
  forgotText: { fontSize: 12.5, color: P.primary, fontWeight: '700' },

  primaryPillBtn: {
    width: '100%',
    minHeight: 52,
    borderRadius: 26,
    backgroundColor: P.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 4
  },
  primaryPillText: { fontSize: 15.5, fontWeight: '800', color: '#fff' },

  okBox: {
    borderWidth: 1,
    borderColor: '#BBF7D0',
    backgroundColor: '#F0FDF4',
    borderRadius: 14,
    padding: 12
  },
  okText: { color: '#166534', fontSize: 13, lineHeight: 19 },

  socialBlock: { gap: 12, marginTop: 2 },
  socialDividerRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  socialLine: { flex: 1, height: 1, backgroundColor: P.outlineVariant },
  socialDividerText: { fontSize: 12, color: P.onSurfaceVariant, fontWeight: '500' },
  socialRow: { flexDirection: 'row', gap: 10 },
  appleBtn: {
    flex: 1,
    minHeight: 48,
    borderRadius: 24,
    backgroundColor: '#0F172A',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 12
  },
  appleText: { fontSize: 14, fontWeight: '700', color: '#fff' },
  googleBtn: {
    flex: 1,
    minHeight: 48,
    borderRadius: 24,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: P.outlineVariant,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 12
  },
  googleText: { fontSize: 14, fontWeight: '700', color: P.onSurface }
});

function SocialAuthButtons({
  loading,
  disabled,
  onPress
}: {
  loading: 'google' | 'apple' | null;
  disabled: boolean;
  onPress: (provider: 'google' | 'apple') => void;
}) {
  return (
    <View style={s.socialBlock}>
      <View style={s.socialDividerRow}>
        <View style={s.socialLine} />
        <Text style={s.socialDividerText}>Atau lanjutkan dengan</Text>
        <View style={s.socialLine} />
      </View>

      <View style={s.socialRow}>
        <Pressable
          onPress={() => onPress('apple')}
          disabled={disabled || !!loading}
          style={({ pressed }) => [
            s.appleBtn,
            (disabled || !!loading) && { opacity: 0.6 },
            pressed && { opacity: 0.85 }
          ]}
        >
          {loading === 'apple' ? (
            <ActivityIndicator size="small" color="#fff" />
          ) : (
            <Ionicons name="logo-apple" size={18} color="#fff" />
          )}
          <Text style={s.appleText}>Apple</Text>
        </Pressable>

        <Pressable
          onPress={() => onPress('google')}
          disabled={disabled || !!loading}
          style={({ pressed }) => [
            s.googleBtn,
            (disabled || !!loading) && { opacity: 0.6 },
            pressed && { opacity: 0.85 }
          ]}
        >
          {loading === 'google' ? (
            <ActivityIndicator size="small" color={P.onSurface} />
          ) : (
            <Image
              source={require('../../assets/google-g.png')}
              style={{ width: 18, height: 18 }}
              resizeMode="contain"
            />
          )}
          <Text style={s.googleText}>Google</Text>
        </Pressable>
      </View>
    </View>
  );
}
