import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../auth';
import { api } from '../lib/api';
import { bookingCode, fmtDate, fmtTime, todayWIB } from '../lib/format';
import type { BookingRingkas, Branch } from '../lib/types';
import { useMobileSupportChat, type SupportMessage } from '../lib/supportChat';
import { Alert, Button } from '../components/ui';
import { C, STATUS_BADGE } from '../theme';

const JAM_BUKA = 'Senin–Sabtu, 08.00 – 17.00 WIB';

/** Jawaban langsung (tanpa menunggu admin) untuk pertanyaan yang datanya sudah ada di sistem. */
async function jawabStatus(): Promise<string> {
  const rows = await api<BookingRingkas[]>('/api/v1/bookings');
  const aktif = rows.filter((b) => b.status !== 'selesai' && b.status !== 'dibatalkan');
  const dipakai = (aktif.length > 0 ? aktif : rows).slice(0, 3);
  if (dipakai.length === 0) return 'Kamu belum punya booking. Buat booking baru lewat menu Booking ya.';
  return (
    (aktif.length > 0 ? 'Booking kamu yang sedang berjalan:' : 'Booking terakhir kamu:') +
    '\n\n' +
    dipakai
      .map((b) => {
        const layanan = b.booking_services.map((x) => x.service.name).join(', ') || 'Servis';
        return [
          `${bookingCode(b.id)} — ${STATUS_BADGE[b.status] ?? b.status}`,
          `${layanan} · ${b.vehicle.plate_number}`,
          `${fmtDate(b.scheduled_at)}, ${fmtTime(b.scheduled_at)} WIB`,
          b.branch ? `di ${b.branch.name}` : null
        ]
          .filter(Boolean)
          .join('\n');
      })
      .join('\n\n')
  );
}

async function jawabLokasi(): Promise<string> {
  const branches = await api<Branch[]>('/api/v1/branches', { auth: false });
  if (branches.length === 0) return `Jam buka bengkel: ${JAM_BUKA}. Hubungi admin untuk alamat cabang terdekat.`;
  return (
    'Lokasi bengkel ServiceGo:\n\n' +
    branches.map((b) => `${b.name}\n${b.address}\nTelp ${b.phone}`).join('\n\n') +
    `\n\nJam buka: ${JAM_BUKA}`
  );
}

type QuickReply = {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  text: string;
  /** Ada = dijawab langsung di layar; kosong = dikirim ke admin. */
  jawab?: () => Promise<string>;
};

const QUICK_REPLIES: QuickReply[] = [
  { icon: 'receipt-outline', label: 'Cek Status', text: 'Cek status booking saya', jawab: jawabStatus },
  { icon: 'calendar-outline', label: 'Ubah Jadwal', text: 'Saya ingin ubah jadwal servis' },
  { icon: 'location-outline', label: 'Lokasi Bengkel', text: 'Info lokasi & jam buka bengkel', jawab: jawabLokasi }
];

/** "Hari ini" / "Kemarin" / tanggal — untuk pemisah tanggal di thread. */
function dayKey(iso: string): string {
  return new Date(iso).toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });
}
function dayLabel(iso: string): string {
  const key = dayKey(iso);
  const today = todayWIB();
  if (key === today) return 'Hari ini';
  const kemarin = new Date(`${today}T00:00:00+07:00`);
  kemarin.setDate(kemarin.getDate() - 1);
  if (key === kemarin.toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' })) return 'Kemarin';
  return fmtDate(iso, { day: 'numeric', month: 'long', year: 'numeric' });
}

type Row =
  | { kind: 'divider'; id: string; label: string }
  | { kind: 'msg'; id: string; msg: SupportMessage; showSender: boolean };

export default function ChatAdminScreen() {
  const { session } = useAuth();
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const userId = session?.user.id ?? null;
  const { messages, loading, error, sending, send, reload, unreadFromAdmin, markRead } = useMobileSupportChat(userId);
  const [text, setText] = useState('');
  /** Tanya-jawab mandiri (status/lokasi) — hanya tampil di layar, tidak dikirim ke admin. */
  const [lokal, setLokal] = useState<SupportMessage[]>([]);
  const [menjawab, setMenjawab] = useState(false);
  const listRef = useRef<FlatList<Row>>(null);

  useEffect(() => {
    if (unreadFromAdmin > 0) markRead();
  }, [unreadFromAdmin, markRead]);

  const rows = useMemo<Row[]>(() => {
    const out: Row[] = [];
    let lastDay = '';
    let lastSender = '';
    const semua = [...messages, ...lokal].sort((a, b) => a.created_at.localeCompare(b.created_at));
    for (const m of semua) {
      const key = dayKey(m.created_at);
      const newDay = key !== lastDay;
      if (newDay) {
        out.push({ kind: 'divider', id: `d-${key}`, label: dayLabel(m.created_at) });
        lastDay = key;
        lastSender = '';
      }
      out.push({
        kind: 'msg',
        id: m.id,
        msg: m,
        showSender: m.sender_type !== 'customer' && m.sender_type !== lastSender
      });
      lastSender = m.sender_type;
    }
    return out;
  }, [messages, lokal]);

  useEffect(() => {
    if (rows.length > 0) {
      setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 100);
    }
  }, [rows.length]);

  async function onSend(custom?: string) {
    const msg = (custom ?? text).trim();
    if (!msg || sending) return;
    if (!custom) setText('');
    const ok = await send(msg);
    if (!ok && !custom) setText(msg);
  }

  function tambahLokal(sender: 'customer' | 'bot', message: string) {
    setLokal((prev) => [
      ...prev,
      {
        id: `lokal-${Date.now()}-${prev.length}`,
        conversation_id: 'lokal',
        sender_type: sender,
        sender_id: null,
        message,
        is_read: true,
        created_at: new Date().toISOString()
      }
    ]);
  }

  async function onQuick(q: QuickReply) {
    if (!q.jawab) {
      onSend(q.text);
      return;
    }
    if (menjawab) return;
    setMenjawab(true);
    tambahLokal('customer', q.text);
    try {
      tambahLokal('bot', await q.jawab());
    } catch (e: any) {
      tambahLokal('bot', `Belum bisa mengambil datanya (${e?.message ?? 'gagal'}). Tanyakan langsung ke admin ya.`);
    } finally {
      setMenjawab(false);
    }
  }

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: C.bg }}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 92 : 82}
    >
      {/* Top app bar */}
      <View style={[s.header, { paddingTop: Math.max(8, insets.top) }]}>
        <View style={s.headerRow}>
          <Pressable
            onPress={() => navigation.goBack()}
            accessibilityLabel="Kembali"
            style={s.iconBtn}
            hitSlop={6}
          >
            <Ionicons name="arrow-back" size={22} color={C.ink} />
          </Pressable>

          <View style={s.csAvatar}>
            <Ionicons name="headset" size={20} color="#fff" />
            <View style={s.onlineDot} />
          </View>

          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={s.csName}>Chat Admin</Text>
            <View style={s.csMetaRow}>
              <Text style={s.csSub} numberOfLines={1}>
                Admin & CS ServiceGo
              </Text>
              <Text style={s.csDot}>•</Text>
              <Text style={s.csOnline}>Online</Text>
            </View>
          </View>
        </View>

        {/* Strip real-time */}
        <View style={s.strip}>
          <Ionicons name="flash" size={13} color={C.blue} />
          <Text style={s.stripText}>Terhubung langsung secara real-time dengan admin bengkel</Text>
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
          data={rows}
          keyExtractor={(r) => r.id}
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
                Tanyakan soal jadwal servis, konfirmasi booking, atau pembayaran. Pilih balasan cepat di bawah atau
                ketik pesanmu.
              </Text>
            </View>
          }
          renderItem={({ item }) => {
            if (item.kind === 'divider') {
              return (
                <View style={s.dividerRow}>
                  <Text style={s.dividerText}>{item.label}</Text>
                </View>
              );
            }
            const m = item.msg;
            const isCust = m.sender_type === 'customer';
            return (
              <View style={isCust ? s.groupRight : s.groupLeft}>
                {item.showSender ? (
                  <View style={s.senderRow}>
                    <View style={s.senderAvatar}>
                      <Text style={s.senderAvatarText}>SG</Text>
                    </View>
                    <Text style={s.senderLabel}>
                      {m.sender_type === 'bot' ? 'Asisten ServiceGo' : 'Admin ServiceGo'}
                    </Text>
                  </View>
                ) : null}

                <View style={[s.bubble, isCust ? s.bubbleCust : s.bubbleAdmin]}>
                  <Text style={[s.msgText, isCust ? { color: '#fff' } : { color: C.ink }]}>{m.message}</Text>
                  <View style={s.metaRow}>
                    <Text style={[s.msgTime, isCust ? { color: '#DBEAFE' } : { color: C.muted }]}>
                      {fmtTime(m.created_at)}
                    </Text>
                    {isCust ? <Ionicons name="checkmark-done" size={14} color="#DBEAFE" /> : null}
                  </View>
                </View>
              </View>
            );
          }}
        />
      )}

      {/* Composer + balasan cepat */}
      <View style={[s.footer, { paddingBottom: Math.max(12, insets.bottom + 8) }]}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={s.chipRow}
        >
          {QUICK_REPLIES.map((q) => (
            <Pressable key={q.label} onPress={() => onQuick(q)} style={[s.chip, menjawab && { opacity: 0.5 }]}>
              <Ionicons name={q.icon} size={14} color={C.blue} />
              <Text style={s.chipText}>{q.label}</Text>
            </Pressable>
          ))}
        </ScrollView>

        <View style={s.composer}>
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
            accessibilityLabel="Kirim pesan"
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
      </View>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  header: {
    backgroundColor: C.card,
    borderBottomWidth: 1,
    borderBottomColor: C.border
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 8,
    paddingVertical: 8
  },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center'
  },
  csAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: C.blue,
    alignItems: 'center',
    justifyContent: 'center'
  },
  onlineDot: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: 11,
    height: 11,
    borderRadius: 6,
    backgroundColor: '#16A34A',
    borderWidth: 2,
    borderColor: C.card
  },
  csName: { fontSize: 15, fontWeight: '700', color: C.ink },
  csMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  csSub: { fontSize: 12, color: C.sub, flexShrink: 1 },
  csDot: { fontSize: 12, color: C.border },
  csOnline: { fontSize: 11, fontWeight: '700', color: '#15803D' },

  strip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 5,
    backgroundColor: C.bg,
    borderTopWidth: 1,
    borderTopColor: C.border
  },
  stripText: { fontSize: 12, color: C.sub, textAlign: 'center', flexShrink: 1 },

  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 },
  list: { padding: 16, gap: 10, flexGrow: 1 },

  emptyBox: { alignItems: 'center', paddingVertical: 28, paddingHorizontal: 14, gap: 10 },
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

  dividerRow: { alignItems: 'center', paddingVertical: 4 },
  dividerText: {
    fontSize: 12,
    fontWeight: '600',
    color: C.sub,
    backgroundColor: '#E2E8F0',
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 999,
    overflow: 'hidden'
  },

  groupLeft: { alignItems: 'flex-start', gap: 6 },
  groupRight: { alignItems: 'flex-end', gap: 6 },
  senderRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 4 },
  senderAvatar: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: C.badgeBg,
    alignItems: 'center',
    justifyContent: 'center'
  },
  senderAvatarText: { fontSize: 10, fontWeight: '700', color: C.badgeInk },
  senderLabel: { fontSize: 12, fontWeight: '700', color: C.blue },

  bubble: {
    maxWidth: '84%',
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 9,
    gap: 2
  },
  bubbleCust: { backgroundColor: C.blue, borderTopRightRadius: 4 },
  bubbleAdmin: {
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.border,
    borderTopLeftRadius: 4
  },
  msgText: { fontSize: 15, lineHeight: 22 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-end' },
  msgTime: { fontSize: 11 },

  footer: {
    backgroundColor: C.card,
    borderTopWidth: 1,
    borderTopColor: C.border,
    paddingTop: 8,
    gap: 8
  },
  chipRow: { flexDirection: 'row', gap: 8, paddingHorizontal: 12 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: C.bg
  },
  chipText: { fontSize: 12, fontWeight: '700', color: C.blue },

  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
    paddingHorizontal: 12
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
