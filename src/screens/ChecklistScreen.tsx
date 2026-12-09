import * as Haptics from 'expo-haptics';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, Share, StyleSheet, Text, TextInput, View } from 'react-native';
import Animated, {
  FadeIn,
  FadeInDown,
  FadeOut,
  LinearTransition,
  ZoomIn,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CheckCircle, Confetti, PressableScale, ProgressRing } from '../components/ui';
import { Item, ListId, doneToday, exportCode, newId, resetList, setItems, toggleItem, useStore } from '../store';
import { colors, font, radius, space } from '../theme';

export function ChecklistScreen({ listId, onBack }: { listId: ListId; onBack: () => void }) {
  const { state, update } = useStore();
  const insets = useSafeAreaInsets();
  const list = state.lists[listId];
  const done = doneToday(state, listId);
  const color = listId === 'open' ? colors.open : colors.close;
  const [editing, setEditing] = useState(list.items.length === 0);
  const [confetti, setConfetti] = useState(0);
  const total = list.items.length;
  const progress = total ? done.length / total : 0;
  const complete = total > 0 && done.length >= total;
  const wasComplete = useRef(complete);

  useEffect(() => {
    if (complete && !wasComplete.current) {
      setConfetti(Date.now());
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }
    wasComplete.current = complete;
  }, [complete]);

  const ordered = useMemo(() => {
    const open = list.items.filter((i) => !done.includes(i.id));
    const fin = list.items.filter((i) => done.includes(i.id));
    return [...open, ...fin];
  }, [list.items, done.join(',')]);

  const share = async () => {
    if (!total) return;
    const lines = list.items.map((i, n) => `${n + 1}. ${i.text}`).join('\n');
    await Share.share({
      message: `Duellbox Checkliste „${list.title}“\n\n${lines}\n\nZum Übernehmen in der App unter Einstellungen > Liste importieren einfügen:\n${exportCode(list)}`,
    });
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={[styles.header, { paddingTop: insets.top + space(2) }]}>
        <Pressable onPress={onBack} hitSlop={16} style={styles.back}>
          <Text style={{ color: colors.text, fontSize: 28, fontWeight: '300' }}>‹</Text>
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={[font.label, { color }]}>{listId === 'open' ? 'Schichtbeginn' : 'Schichtende'}</Text>
          <Text style={[font.display, { color: colors.text, fontSize: 30 }]}>{list.title}</Text>
        </View>
        <ProgressRing progress={progress} color={color} size={62}>
          <Text style={{ color: colors.text, fontWeight: '900', fontSize: 15 }}>
            {done.length}/{total}
          </Text>
        </ProgressRing>
      </View>

      <View style={styles.toolbar}>
        <Chip label={editing ? 'Fertig' : 'Bearbeiten'} active={editing} onPress={() => setEditing((e) => !e)} />
        {!editing && total > 0 && <Chip label="Zurücksetzen" onPress={() => update((s) => resetList(s, listId))} />}
        {total > 0 && <Chip label="Teilen" onPress={share} />}
      </View>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={{ padding: space(5), paddingBottom: insets.bottom + 120 }} keyboardShouldPersistTaps="handled">
          {complete && !editing && (
            <Animated.View entering={ZoomIn.springify().damping(12)} exiting={FadeOut} style={[styles.doneBanner, { borderColor: color }]}>
              <Text style={{ fontSize: 34 }}>🏆</Text>
              <View style={{ flex: 1 }}>
                <Text style={[font.title, { color: colors.text }]}>Alles erledigt!</Text>
                <Text style={[font.small, { color: colors.textDim }]}>Starke Leistung. Die Liste setzt sich morgen automatisch zurück.</Text>
              </View>
            </Animated.View>
          )}

          {editing ? (
            <EditList items={list.items} color={color} onChange={(items) => update((s) => setItems(s, listId, items))} />
          ) : total === 0 ? (
            <Animated.View entering={FadeIn} style={{ alignItems: 'center', marginTop: space(16) }}>
              <Text style={{ fontSize: 48 }}>📝</Text>
              <Text style={[font.title, { color: colors.text, marginTop: space(3) }]}>Noch keine Punkte</Text>
            </Animated.View>
          ) : (
            ordered.map((item, idx) => (
              <Animated.View key={item.id} layout={LinearTransition.springify().damping(16)} entering={FadeInDown.delay(idx * 40).springify()}>
                <Row
                  text={item.text}
                  checked={done.includes(item.id)}
                  color={color}
                  onToggle={() => {
                    const willCheck = !done.includes(item.id);
                    Haptics.impactAsync(willCheck ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light);
                    update((s) => toggleItem(s, listId, item.id));
                  }}
                />
              </Animated.View>
            ))
          )}
        </ScrollView>
      </KeyboardAvoidingView>
      <Confetti trigger={confetti} />
    </View>
  );
}

function Row({ text, checked, color, onToggle }: { text: string; checked: boolean; color: string; onToggle: () => void }) {
  const strike = useSharedValue(checked ? 1 : 0);
  const flash = useSharedValue(0);
  const [w, setW] = useState(0);
  useEffect(() => {
    strike.value = withTiming(checked ? 1 : 0, { duration: checked ? 320 : 200 });
    if (checked) flash.value = withSequence(withTiming(1, { duration: 90 }), withTiming(0, { duration: 500 }));
  }, [checked]);
  const line = useAnimatedStyle(() => ({ width: w * strike.value }));
  const txt = useAnimatedStyle(() => ({ opacity: 1 - strike.value * 0.55 }));
  const glow = useAnimatedStyle(() => ({ opacity: flash.value * 0.22 }));

  return (
    <PressableScale onPress={onToggle} haptic={false} style={[styles.row, checked && { borderColor: colors.border, backgroundColor: colors.bg }]}>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: color, borderRadius: radius.m }, glow]} />
      <CheckCircle checked={checked} color={color} />
      <View style={{ flex: 1, marginLeft: space(4), justifyContent: 'center' }}>
        <Animated.Text onLayout={(e) => setW(e.nativeEvent.layout.width)} style={[font.body, { color: colors.text, alignSelf: 'flex-start' }, txt]}>
          {text}
        </Animated.Text>
        <Animated.View pointerEvents="none" style={[{ position: 'absolute', height: 2.5, backgroundColor: color, borderRadius: 2, top: '50%' }, line]} />
      </View>
    </PressableScale>
  );
}

function EditList({ items, color, onChange }: { items: Item[]; color: string; onChange: (items: Item[]) => void }) {
  const [draft, setDraft] = useState('');
  const add = () => {
    const t = draft.trim();
    if (!t) return;
    onChange([...items, { id: newId(), text: t }]);
    setDraft('');
  };
  const move = (i: number, d: number) => {
    const j = i + d;
    if (j < 0 || j >= items.length) return;
    const next = [...items];
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  };
  return (
    <View>
      {items.map((it, i) => (
        <Animated.View key={it.id} layout={LinearTransition.springify().damping(16)} entering={FadeInDown.springify()} exiting={FadeOut} style={styles.editRow}>
          <Text style={[font.small, { color, width: 22 }]}>{i + 1}</Text>
          <TextInput
            value={it.text}
            onChangeText={(t) => onChange(items.map((x) => (x.id === it.id ? { ...x, text: t } : x)))}
            style={[font.body, styles.input]}
            placeholderTextColor={colors.textDim}
            multiline
          />
          <SmallBtn label="↑" onPress={() => move(i, -1)} />
          <SmallBtn label="↓" onPress={() => move(i, 1)} />
          <SmallBtn
            label="✕"
            danger
            onPress={() =>
              Alert.alert('Punkt löschen?', it.text, [
                { text: 'Abbrechen', style: 'cancel' },
                { text: 'Löschen', style: 'destructive', onPress: () => onChange(items.filter((x) => x.id !== it.id)) },
              ])
            }
          />
        </Animated.View>
      ))}
      <View style={[styles.editRow, { borderStyle: 'dashed', borderColor: color }]}>
        <Text style={{ color, fontSize: 22, width: 22, fontWeight: '800' }}>+</Text>
        <TextInput
          value={draft}
          onChangeText={setDraft}
          placeholder="Neuen Punkt hinzufügen …"
          placeholderTextColor={colors.textDim}
          style={[font.body, styles.input]}
          onSubmitEditing={add}
          returnKeyType="done"
          blurOnSubmit={false}
        />
        {draft.trim() ? <SmallBtn label="OK" onPress={add} /> : null}
      </View>
      <Text style={[font.small, { color: colors.textDim, marginTop: space(3) }]}>
        Tipp: Mit „Teilen“ schickst du die Liste an Kollegen. Sie fügen den Code in ihrer App unter Einstellungen ein.
      </Text>
    </View>
  );
}

function SmallBtn({ label, onPress, danger }: { label: string; onPress: () => void; danger?: boolean }) {
  return (
    <PressableScale onPress={onPress} style={[styles.small, danger && { borderColor: colors.danger }]}>
      <Text style={{ color: danger ? colors.danger : colors.text, fontWeight: '800' }}>{label}</Text>
    </PressableScale>
  );
}

function Chip({ label, onPress, active }: { label: string; onPress: () => void; active?: boolean }) {
  return (
    <PressableScale onPress={onPress} style={[styles.chip, active && { backgroundColor: colors.accent, borderColor: colors.accent }]}>
      <Text style={[font.small, { color: active ? colors.accentText : colors.text, fontWeight: '800' }]}>{label}</Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: space(5), paddingBottom: space(3), gap: space(3) },
  back: { width: 32, height: 44, justifyContent: 'center' },
  toolbar: { flexDirection: 'row', gap: space(2), paddingHorizontal: space(5), paddingBottom: space(2) },
  chip: { paddingVertical: space(2), paddingHorizontal: space(4), borderRadius: 999, borderWidth: 1.5, borderColor: colors.border },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radius.m,
    padding: space(4),
    marginBottom: space(3),
    borderWidth: 1.5,
    borderColor: colors.surfaceHi,
    overflow: 'hidden',
  },
  doneBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(4),
    padding: space(4),
    borderRadius: radius.l,
    borderWidth: 2,
    backgroundColor: colors.surface,
    marginBottom: space(5),
  },
  editRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(2),
    backgroundColor: colors.surface,
    borderRadius: radius.m,
    paddingHorizontal: space(3),
    paddingVertical: space(2),
    marginBottom: space(2),
    borderWidth: 1.5,
    borderColor: colors.surfaceHi,
  },
  input: { flex: 1, color: colors.text, paddingVertical: space(2) },
  small: { width: 34, height: 34, borderRadius: 10, borderWidth: 1.5, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
});
