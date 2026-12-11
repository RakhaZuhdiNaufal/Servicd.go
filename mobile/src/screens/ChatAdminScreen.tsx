import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../auth';
import { fmtTime } from '../lib/format';
import { useMobileSupportChat, type SupportMessage } from '../lib/supportChat';
import { Alert, Button } from '../components/ui';
import { C } from '../theme';

const QUICK_TOPICS = [
  'Halo admin, saya mau tanya status booking saya',
  'Saya butuh bantuan terkait pembayaran',
  'Jadwal servis masih bisa diubah?'
];

export default function ChatAdminScreen() {
  const { session } = useAuth();
  const insets = useSafeAreaInsets();
  const userId = session?.user.id ?? null;
  const { messages, loading, error, sending, send, reload, unreadFromAdmin, markRead } = useMobileSupportChat(userId);
  const [text, setText] = useState('');
  const listRef = useRef<FlatList<SupportMessage>>(null);

  useEffect(() => {
    if (unreadFromAdmin > 0) {
      markRead();
    }
  }, [unreadFromAdmin, markRead]);

  useEffect(() => {
    if (messages.length > 0) {
      setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 100);
    }
  }, [messages.length]);

  async function onSend(custom?: string) {
    const msg = (custom ?? text).trim();
    if (!msg || sending) return;
    if (!custom) setText('');
    const ok = await send(msg);
    if (!ok && !custom) setText(msg);
  }

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: C.bg }}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 92 : 82}
    >
      {/* Info banner */}
      <View style={s.topBanner}>
        <View style={s.csAvatar}>
          <Ionicons name="headset" size={18} color="#fff" />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={s.csName}>Admin & CS ServiceGo</Text>
          <Text style={s.csSub}>Terhubung langsung secara real-time dengan admin bengkel</Text>
        </View>
      </View>

      {error ? (
        <View style={{ paddingHorizontal: 16, paddingTop: 10 }}>
          <Alert message={error} />
          <View style={{ marginTop: 8 }}>
            <Button label="Muat ulang chat" variant="outline" onPress={reload} />
          </View>
        </View>
      ) : null}

      {loading && messages.length === 0 ? (
        <View style={s.center}>
          <ActivityIndicator color={C.blue} />
          <Text style={s.emptySub}>Memuat percakapan…</Text>
        </View>
      ) : (
        <FlatList
          ref={listRef}
          data={messages}
          keyExtractor={(m) => m.id}
          contentContainerStyle={s.list}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={
            <View style={s.emptyBox}>
              <View style={s.emptyIcon}>
                <Ionicons name="chatbubbles-outline" size={28} color={C.blue} />
              </View>
              <Text style={s.emptyTitle}>Mulai chat dengan Admin</Text>
              <Text style={s.emptySub}>
                Tanyakan soal jadwal servis, konfirmasi booking, atau pembayaran. Pilih topik cepat di bawah atau ketik pesanmu.
              </Text>
              <View style={{ gap: 8, width: '100%', marginTop: 6 }}>
                {QUICK_TOPICS.map((q) => (
                  <Pressable key={q} onPress={() => onSend(q)} style={s.quickChip}>
                    <Text style={s.quickText}>{q}</Text>
                    <Ionicons name="send" size={13} color={C.blue} />
                  </Pressable>
                ))}
              </View>
            </View>
          }
          renderItem={({ item }) => {
            const isCust = item.sender_type === 'customer';
            return (
              <View style={[s.msgRow, isCust ? s.msgRowRight : s.msgRowLeft]}>
                <View style={[s.bubble, isCust ? s.bubbleCust : s.bubbleAdmin]}>
                  {!isCust ? (
                    <Text style={s.senderLabel}>
                      {item.sender_type === 'bot' ? 'Asisten ServiceGo' : 'Admin ServiceGo'}
                    </Text>
                  ) : null}
                  <Text style={[s.msgText, isCust ? { color: '#fff' } : { color: C.ink }]}>{item.message}</Text>
                  <Text style={[s.msgTime, isCust ? { color: '#DBEAFE' } : { color: C.muted }]}>
                    {fmtTime(item.created_at)}
                  </Text>
                </View>
              </View>
            );
          }}
        />
      )}

      {/* Composer */}
      <View
        style={[
          s.composer,
          { paddingBottom: Math.max(12, insets.bottom + 8), paddingHorizontal: Math.max(14, insets.left + 10) }
        ]}
      >
        <TextInput
          value={text}
          onChangeText={setText}
          placeholder="Tulis pesan untuk admin…"
          placeholderTextColor={C.muted}
          multiline
          maxLength={2000}
          style={s.input}
        />
        <Pressable
          onPress={() => onSend()}
          disabled={!text.trim() || sending}
          style={({ pressed }) => [
            s.sendBtn,
            (!text.trim() || sending) && { opacity: 0.45 },
            pressed && { opacity: 0.85 }
          ]}
        >
          {sending ? (
            <ActivityIndicator size="small" color="#fff" />
          ) : (
            <Ionicons name="send" size={18} color="#fff" />
          )}
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  topBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: C.card,
    borderBottomWidth: 1,
    borderBottomColor: C.border,
    paddingHorizontal: 16,
    paddingVertical: 12
  },
  csAvatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: C.blue,
    alignItems: 'center',
    justifyContent: 'center'
  },
  csName: { fontSize: 15, fontWeight: '700', color: C.ink },
  csSub: { fontSize: 12, color: C.sub, flexShrink: 1 },

  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 },
  list: { padding: 16, gap: 10, flexGrow: 1 },

  emptyBox: {
    alignItems: 'center',
    paddingVertical: 28,
    paddingHorizontal: 14,
    gap: 10
  },
  emptyIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: C.badgeBg,
    alignItems: 'center',
    justifyContent: 'center'
  },
  emptyTitle: { fontSize: 17, fontWeight: '800', color: C.ink },
  emptySub: { fontSize: 13, color: C.sub, textAlign: 'center', lineHeight: 19 },
  quickChip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: C.card,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11
  },
  quickText: { flex: 1, fontSize: 13, fontWeight: '600', color: C.ink },

  msgRow: { flexDirection: 'row' },
  msgRowRight: { justifyContent: 'flex-end' },
  msgRowLeft: { justifyContent: 'flex-start' },
  bubble: {
    maxWidth: '82%',
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 4
  },
  bubbleCust: { backgroundColor: C.blue, borderBottomRightRadius: 4 },
  bubbleAdmin: {
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.border,
    borderBottomLeftRadius: 4
  },
  senderLabel: { fontSize: 11, fontWeight: '700', color: C.blue },
  msgText: { fontSize: 14, lineHeight: 20 },
  msgTime: { fontSize: 11, alignSelf: 'flex-end' },

  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 10,
    backgroundColor: C.card,
    borderTopWidth: 1,
    borderTopColor: C.border,
    paddingTop: 10
  },
  input: {
    flex: 1,
    minHeight: 44,
    maxHeight: 110,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 22,
    backgroundColor: C.bg,
    paddingHorizontal: 16,
    paddingVertical: 10,
    fontSize: 15,
    color: C.ink
  },
  sendBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: C.blue,
    alignItems: 'center',
    justifyContent: 'center'
  }
});
