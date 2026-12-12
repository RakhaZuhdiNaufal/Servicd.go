import React, { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleProp,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  View,
  ViewStyle
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C } from '../theme';

export function KeyboardScreen({
  children,
  hasHeader = true,
  contentStyle,
  centerContent = false,
  refreshControl
}: {
  children: React.ReactNode;
  hasHeader?: boolean;
  contentStyle?: ViewStyle;
  centerContent?: boolean;
  refreshControl?: React.ReactElement<any>;
}) {
  const insets = useSafeAreaInsets();
  const topPad = hasHeader ? 16 : Math.max(20, insets.top + 14);
  const bottomPad = Math.max(32, insets.bottom + 24);
  const sidePad = Math.max(20, insets.left + 16, insets.right + 16);

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: C.bg }}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={hasHeader ? (Platform.OS === 'ios' ? 92 : 80) : 0}
    >
      <ScrollView
        style={{ flex: 1, backgroundColor: C.bg }}
        contentContainerStyle={[
          {
            flexGrow: 1,
            paddingTop: topPad,
            paddingBottom: bottomPad,
            paddingHorizontal: sidePad,
            gap: 16
          },
          centerContent && { justifyContent: 'center' },
          contentStyle
        ]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        automaticallyAdjustKeyboardInsets
        showsVerticalScrollIndicator={false}
        refreshControl={refreshControl}
      >
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

export function Button({
  label,
  onPress,
  loading,
  disabled,
  variant = 'primary',
  style
}: {
  label: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  variant?: 'primary' | 'outline' | 'ghost' | 'danger';
  style?: ViewStyle;
}) {
  const mati = disabled || loading;
  return (
    <Pressable
      onPress={onPress}
      disabled={mati}
      style={({ pressed }) => [
        s.btn,
        variant === 'primary' && s.btnPrimary,
        variant === 'outline' && s.btnOutline,
        variant === 'ghost' && s.btnGhost,
        variant === 'danger' && s.btnDanger,
        mati && { opacity: 0.6 },
        pressed && !mati && { opacity: 0.85 },
        style
      ]}
    >
      {loading && <ActivityIndicator size="small" color={variant === 'primary' || variant === 'danger' ? '#fff' : C.ink} />}
      <Text
        style={[
          s.btnText,
          (variant === 'primary' || variant === 'danger') && { color: '#fff' },
          variant === 'ghost' && { color: C.blue }
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export function Field({
  label,
  labelSide,
  hint,
  error,
  passwordToggle = false,
  ...props
}: TextInputProps & {
  label: string;
  /** Teks kecil di kanan label, misal "Opsional". */
  labelSide?: string;
  hint?: string;
  error?: string;
  passwordToggle?: boolean;
}) {
  const [showPw, setShowPw] = useState(false);

  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
        <Text style={s.label}>{label}</Text>
        {labelSide ? <Text style={s.hint}>{labelSide}</Text> : null}
      </View>
      <View style={[s.inputWrap, error ? { borderColor: C.danger } : null]}>
        <TextInput
          key={passwordToggle ? (showPw ? 'pw-open' : 'pw-hidden') : undefined}
          placeholderTextColor={C.muted}
          {...props}
          multiline={passwordToggle ? false : props.multiline}
          autoCorrect={passwordToggle ? false : props.autoCorrect}
          spellCheck={passwordToggle ? false : props.spellCheck}
          secureTextEntry={passwordToggle ? !showPw : props.secureTextEntry}
          style={[s.inputInner, props.style]}
        />
        {passwordToggle ? (
          <Pressable
            onPress={() => setShowPw((v) => !v)}
            hitSlop={12}
            style={s.eyeBtn}
            accessibilityLabel={showPw ? 'Sembunyikan password' : 'Lihat password'}
          >
            <Ionicons name={showPw ? 'eye-off-outline' : 'eye-outline'} size={20} color={C.sub} />
          </Pressable>
        ) : null}
      </View>
      {error ? <Text style={s.errText}>{error}</Text> : hint ? <Text style={s.hint}>{hint}</Text> : null}
    </View>
  );
}

export function Alert({ message }: { message: string }) {
  return (
    <View style={s.alert}>
      <Text style={s.alertText}>{message}</Text>
    </View>
  );
}

export function Card({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[s.card, style]}>{children}</View>;
}

export function Loading({ text = 'Memuat…' }: { text?: string }) {
  return (
    <View style={s.center}>
      <ActivityIndicator color={C.blue} />
      <Text style={s.muted}>{text}</Text>
    </View>
  );
}

export function ErrorBox({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <Card style={{ alignItems: 'center', gap: 12 }}>
      <Text style={s.title}>Gagal memuat</Text>
      <Text style={[s.muted, { textAlign: 'center' }]}>{message}</Text>
      {onRetry && <Button label="Coba lagi" variant="outline" onPress={onRetry} />}
    </Card>
  );
}

export function Empty({ title, text, action }: { title: string; text: string; action?: React.ReactNode }) {
  return (
    <Card style={{ alignItems: 'center', gap: 10, paddingVertical: 32 }}>
      <Text style={s.title}>{title}</Text>
      <Text style={[s.muted, { textAlign: 'center' }]}>{text}</Text>
      {action}
    </Card>
  );
}

/** Kotak yang bisa dipilih — dipakai untuk kendaraan, layanan, cabang, dan jam slot. */
export function Choice({
  title,
  subtitle,
  right,
  selected,
  disabled,
  onPress
}: {
  title: string;
  subtitle?: string;
  right?: string;
  selected?: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={[s.choice, selected && s.choiceOn, disabled && { opacity: 0.45 }]}
    >
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[s.choiceTitle, selected && { color: C.badgeInk }]}>{title}</Text>
        {subtitle ? <Text style={s.choiceSub}>{subtitle}</Text> : null}
      </View>
      {right ? <Text style={[s.choiceRight, selected && { color: C.badgeInk }]}>{right}</Text> : null}
    </Pressable>
  );
}

const s = StyleSheet.create({
  btn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 50,
    borderRadius: 14,
    paddingHorizontal: 18
  },
  btnPrimary: { backgroundColor: C.blue },
  btnDanger: { backgroundColor: C.danger },
  btnOutline: { borderWidth: 1, borderColor: '#CBD5E1', backgroundColor: C.card },
  btnGhost: { backgroundColor: 'transparent', minHeight: 40 },
  btnText: { fontSize: 16, fontWeight: '700', color: C.ink, flexShrink: 1, textAlign: 'center' },

  label: { fontSize: 14, fontWeight: '600', color: C.ink },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 50,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 14,
    backgroundColor: C.card,
    paddingHorizontal: 14,
    gap: 8
  },
  inputInner: {
    flex: 1,
    minWidth: 0,
    paddingVertical: 12,
    fontSize: 16,
    color: C.ink
  },
  eyeBtn: {
    paddingLeft: 4,
    paddingVertical: 6,
    justifyContent: 'center',
    alignItems: 'center'
  },
  hint: { fontSize: 12, color: C.sub },
  errText: { fontSize: 13, color: C.danger },

  alert: { borderWidth: 1, borderColor: '#FECACA', backgroundColor: C.dangerBg, borderRadius: 12, padding: 12 },
  alertText: { color: '#991B1B', fontSize: 14, lineHeight: 20 },

  card: { borderRadius: 20, borderWidth: 1, borderColor: C.border, backgroundColor: C.card, padding: 20 },
  center: { paddingVertical: 48, alignItems: 'center', gap: 10 },
  title: { fontSize: 17, fontWeight: '700', color: C.ink },
  muted: { fontSize: 14, color: C.sub, lineHeight: 20 },

  choice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1.5,
    borderColor: C.border,
    backgroundColor: C.card,
    borderRadius: 14,
    padding: 14
  },
  choiceOn: { borderColor: C.blue, backgroundColor: C.badgeBg },
  choiceTitle: { fontSize: 15, fontWeight: '700', color: C.ink },
  choiceSub: { fontSize: 13, color: C.sub, marginTop: 2 },
  choiceRight: { fontSize: 14, fontWeight: '700', color: C.ink }
});
