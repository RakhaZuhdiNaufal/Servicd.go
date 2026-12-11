import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  ANALYZING_MESSAGES,
  DIAGNOSTIC_NODES,
  DIAGNOSTIC_TOTAL_STEPS,
  ROOT_DIAGNOSTIC_NODE_ID,
  type DiagnosticOption,
  type DiagnosticPathEntry
} from '../lib/diagnostic';
import { C } from '../theme';

type Props = {
  path: DiagnosticPathEntry[];
  completed: boolean;
  skipped: boolean;
  isAnalyzing: boolean;
  onSelectOption: (nodeId: string, optionId: string, stepIndex: number) => void;
  onStepBack: () => void;
  onFinishTree: () => void;
  onReset: () => void;
  onSkip: () => void;
  summaryText: string | null;
  matchedCount: number;
};

export function DiagnosticQuiz({
  path,
  completed,
  skipped,
  isAnalyzing,
  onSelectOption,
  onStepBack,
  onFinishTree,
  onReset,
  onSkip,
  summaryText,
  matchedCount
}: Props) {
  const [analyzePhase, setAnalyzePhase] = useState(0);
  const done = completed || skipped;

  useEffect(() => {
    if (!isAnalyzing) {
      setAnalyzePhase(0);
      return;
    }
    const t1 = setTimeout(() => setAnalyzePhase(1), 500);
    const t2 = setTimeout(() => setAnalyzePhase(2), 1000);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [isAnalyzing]);

  let currentNodeId: string = ROOT_DIAGNOSTIC_NODE_ID;
  for (const entry of path) {
    const node = DIAGNOSTIC_NODES[entry.nodeId];
    const opt = node?.options.find((o) => o.id === entry.optionId);
    if (opt?.nextNodeId && DIAGNOSTIC_NODES[opt.nextNodeId]) {
      currentNodeId = opt.nextNodeId;
    }
  }

  const currentStepIndex = Math.min(path.length, DIAGNOSTIC_TOTAL_STEPS - 1);
  const lastEntry = path[path.length - 1];
  const lastOpt = lastEntry
    ? DIAGNOSTIC_NODES[lastEntry.nodeId]?.options.find((o) => o.id === lastEntry.optionId)
    : undefined;
  const atTerminalAnswered = !!lastOpt && lastOpt.nextNodeId === null;

  const activeNode =
    atTerminalAnswered && lastEntry
      ? DIAGNOSTIC_NODES[lastEntry.nodeId]
      : DIAGNOSTIC_NODES[currentNodeId] ?? DIAGNOSTIC_NODES[ROOT_DIAGNOSTIC_NODE_ID];

  function handleOptionPress(opt: DiagnosticOption) {
    if (isAnalyzing) return;
    const stepIdx = atTerminalAnswered ? path.length - 1 : path.length;
    onSelectOption(activeNode.id, opt.id, stepIdx);
    if (opt.nextNodeId === null) {
      onFinishTree();
    }
  }

  if (isAnalyzing) {
    return (
      <View style={s.analyzingCard}>
        <View style={s.analyzingIconWrap}>
          <ActivityIndicator size="small" color={C.accent} />
        </View>
        <Text style={s.analyzingTitle}>Menganalisis Kondisi Kendaraan</Text>
        <Text style={s.analyzingSub}>{ANALYZING_MESSAGES[analyzePhase]}</Text>
        <View style={s.analyzeTrack}>
          <View
            style={[
              s.analyzeFill,
              { width: analyzePhase === 0 ? '35%' : analyzePhase === 1 ? '72%' : '100%' }
            ]}
          />
        </View>
      </View>
    );
  }

  if (done) {
    return (
      <View style={s.doneBox}>
        <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
          <View style={s.doneIcon}>
            <Ionicons name={skipped ? 'clipboard-outline' : 'sparkles'} size={16} color="#fff" />
          </View>
          <View style={{ flex: 1, gap: 3 }}>
            <Text style={s.doneTitle}>
              {skipped
                ? 'Mode pilih manual aktif — semua layanan ditampilkan'
                : `Analisa selesai: ${matchedCount} layanan paling sesuai ditemukan`}
            </Text>
            {!skipped && summaryText ? (
              <Text style={s.doneSub}>Jalur diagnosa: {summaryText}</Text>
            ) : null}
          </View>
        </View>

        <View style={s.doneActions}>
          <View style={s.readyChip}>
            <Ionicons name="checkmark-circle" size={14} color="#047857" />
            <Text style={s.readyText}>Siap pilih layanan</Text>
          </View>
          <Pressable onPress={onReset} style={s.resetBtn} hitSlop={6}>
            <Ionicons name="refresh" size={14} color={C.ink} />
            <Text style={s.resetText}>Ubah jawaban</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <View style={{ gap: 14 }}>
      {/* Progress bar 5 langkah */}
      <View style={{ gap: 6 }}>
        <View style={s.progressMeta}>
          <Text style={s.progressLabel}>
            Pertanyaan {currentStepIndex + 1} dari {DIAGNOSTIC_TOTAL_STEPS}
          </Text>
          <Text style={s.progressLabel}>
            {Math.round((path.length / DIAGNOSTIC_TOTAL_STEPS) * 100)}% terisi
          </Text>
        </View>
        <View style={s.barsRow}>
          {Array.from({ length: DIAGNOSTIC_TOTAL_STEPS }, (_, idx) => {
            const answered = idx < path.length;
            const current = idx === currentStepIndex;
            return (
              <View
                key={idx}
                style={[
                  s.barSegment,
                  current ? { backgroundColor: C.accent } : answered ? { backgroundColor: C.blue } : null
                ]}
              />
            );
          })}
        </View>
      </View>

      {/* Pertanyaan aktif + 4 pilihan */}
      <View style={{ gap: 4 }}>
        <Text style={s.question}>{activeNode.question}</Text>
        <Text style={s.subtitle}>{activeNode.subtitle}</Text>
      </View>

      <View style={{ gap: 8 }}>
        {activeNode.options.map((opt) => {
          const selected = path.some((p) => p.nodeId === activeNode.id && p.optionId === opt.id);
          return (
            <Pressable
              key={opt.id}
              onPress={() => handleOptionPress(opt)}
              style={({ pressed }) => [
                s.optionCard,
                selected && s.optionCardSelected,
                pressed && { opacity: 0.85 }
              ]}
            >
              <Text style={[s.optionLabel, selected && { color: C.badgeInk }]}>{opt.label}</Text>
              <Text style={s.optionHint}>{opt.hint}</Text>
            </Pressable>
          );
        })}
      </View>

      {/* Footer navigasi kuis */}
      <View style={s.quizFoot}>
        <Pressable
          onPress={onStepBack}
          disabled={path.length === 0}
          style={[s.backBtn, path.length === 0 && { opacity: 0.4 }]}
          hitSlop={6}
        >
          <Ionicons name="arrow-back" size={15} color={C.ink} />
          <Text style={s.backText}>Sebelumnya</Text>
        </Pressable>

        <Pressable onPress={onSkip} hitSlop={8}>
          <Text style={s.skipText}>Lewati, pilih manual</Text>
        </Pressable>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  analyzingCard: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: '#FFF7ED',
    paddingVertical: 28,
    paddingHorizontal: 18
  },
  analyzingIconWrap: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#FFEDD5',
    alignItems: 'center',
    justifyContent: 'center'
  },
  analyzingTitle: { fontSize: 15, fontWeight: '800', color: C.ink, textAlign: 'center' },
  analyzingSub: { fontSize: 13, color: C.sub, textAlign: 'center', lineHeight: 19 },
  analyzeTrack: { width: '75%', height: 6, borderRadius: 3, backgroundColor: '#E2E8F0', overflow: 'hidden' },
  analyzeFill: { height: '100%', borderRadius: 3, backgroundColor: C.accent },

  doneBox: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#A7F3D0',
    backgroundColor: '#ECFDF5',
    padding: 14,
    gap: 12
  },
  doneIcon: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#059669',
    alignItems: 'center',
    justifyContent: 'center'
  },
  doneTitle: { fontSize: 14, fontWeight: '700', color: C.ink, lineHeight: 20 },
  doneSub: { fontSize: 12, color: C.sub, lineHeight: 17 },
  doneActions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 },
  readyChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 999,
    backgroundColor: '#fff',
    paddingHorizontal: 10,
    paddingVertical: 5
  },
  readyText: { fontSize: 12, fontWeight: '700', color: '#047857' },
  resetBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#fff',
    paddingHorizontal: 10,
    paddingVertical: 6
  },
  resetText: { fontSize: 12, fontWeight: '700', color: C.ink },

  progressMeta: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  progressLabel: { fontSize: 12, fontWeight: '600', color: C.sub },
  barsRow: { flexDirection: 'row', gap: 6 },
  barSegment: { flex: 1, height: 6, borderRadius: 3, backgroundColor: '#E2E8F0' },

  question: { fontSize: 16, fontWeight: '800', color: C.ink, lineHeight: 22 },
  subtitle: { fontSize: 13, color: C.sub, lineHeight: 18 },

  optionCard: {
    borderWidth: 1.5,
    borderColor: C.border,
    borderRadius: 12,
    backgroundColor: C.card,
    padding: 13,
    gap: 4
  },
  optionCardSelected: {
    borderColor: C.blue,
    backgroundColor: C.badgeBg
  },
  optionLabel: { fontSize: 14, fontWeight: '700', color: C.ink, lineHeight: 19 },
  optionHint: { fontSize: 12, color: C.sub, lineHeight: 17 },

  quizFoot: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: C.border,
    paddingTop: 10
  },
  backBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingVertical: 6, paddingHorizontal: 4 },
  backText: { fontSize: 13, fontWeight: '700', color: C.ink },
  skipText: { fontSize: 13, fontWeight: '700', color: C.blue }
});
