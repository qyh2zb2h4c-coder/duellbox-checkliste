import * as Haptics from 'expo-haptics';
import * as ImagePicker from 'expo-image-picker';
import { LinearGradient } from 'expo-linear-gradient';
import * as Sharing from 'expo-sharing';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, Share, StyleSheet, Text, TextInput, View } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  FadeOut,
  LinearTransition,
  SlideInRight,
  ZoomIn,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CheckCircle, Confetti, PressableScale, ProgressRing } from '../components/ui';
import { Item, ListId, doneToday, exportCode, markDone, newId, progressOf, resetList, setItems, setStress, stressToday, toggleItem, useStore } from '../store';
import { colors, font, gradient, radius, space } from '../theme';

export function ChecklistScreen({ listId, onBack }: { listId: ListId; onBack: () => void }) {
  const { state, update } = useStore();
  const insets = useSafeAreaInsets();
  const list = state.lists[listId];
  const done = doneToday(state, listId);
  const color = listId === 'open' ? colors.open : colors.close;
  const [editing, setEditing] = useState(list.items.length === 0);
  const [confetti, setConfetti] = useState(0);
  const stress = stressToday(state);
  const prog = progressOf(state, listId);
  const total = list.items.length;
  const progress = prog.total ? prog.done / prog.total : 0;
  const complete = prog.total > 0 && prog.done >= prog.total;
  const prioCount = list.items.filter((i) => i.prio && !i.optional).length;
  const wasComplete = useRef(complete);

  useEffect(() => {
    if (complete && !wasComplete.current) {
      setConfetti(Date.now());
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }
    wasComplete.current = complete;
  }, [complete]);

  // Reihenfolge: offene Pflichtpunkte, (im Stress) offene optionale, dann erledigte.
  const ordered = useMemo(() => {
    const main = list.items.filter((i) => !i.optional);
    const isReq = (i: Item) => !stress || !!i.prio;
    const open = main.filter((i) => !done.includes(i.id));
    const fin = main.filter((i) => done.includes(i.id));
    return [...open.filter(isReq), ...open.filter((i) => !isReq(i)), ...fin];
  }, [list.items, done.join(','), stress]);
  // "Bei Bedarf"-Punkte stehen in einem eigenen Bereich unten
  const extras = useMemo(() => list.items.filter((i) => i.optional), [list.items]);

  const photoAndShare = async (item: Item) => {
    try {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Kamera', 'Bitte erlaube den Kamerazugriff in den Einstellungen.');
        return;
      }
      const res = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.7 });
      if (res.canceled || !res.assets?.[0]) return;
      if (!(await Sharing.isAvailableAsync())) {
        Alert.alert('Teilen nicht möglich', 'Auf diesem Gerät ist Teilen nicht verfügbar.');
        return;
      }
      await Sharing.shareAsync(res.assets[0].uri, { mimeType: 'image/jpeg', dialogTitle: item.text, UTI: 'public.jpeg' });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      update((s) => markDone(s, listId, item.id));
    } catch (e: any) {
      Alert.alert('Hat nicht geklappt', e?.message ?? String(e));
    }
  };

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
            {prog.done}/{prog.total}
          </Text>
        </ProgressRing>
      </View>

      <View style={styles.toolbar}>
        <Chip label={editing ? 'Fertig' : 'Bearbeiten'} active={editing} onPress={() => setEditing((e) => !e)} />
        {!editing && total > 0 && <Chip label="Zurücksetzen" onPress={() => update((s) => resetList(s, listId))} />}
        {total > 0 && <Chip label="Teilen" onPress={share} />}
        {!editing && total > 0 && (
          <Chip
            label={stress ? '🔥 Stress an' : '🔥 Stressiger Tag'}
            active={stress}
            activeColor={colors.pink}
            onPress={() => {
              if (!stress && prioCount === 0) {
                Alert.alert('Noch keine Prio-Punkte', 'Markiere unter „Bearbeiten“ mit dem Blitz, was auch an stressigen Tagen erledigt werden muss.');
                return;
              }
              Haptics.notificationAsync(stress ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Warning);
              update((s) => setStress(s, !stress));
            }}
          />
        )}
      </View>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={{ padding: space(5), paddingBottom: insets.bottom + 120 }} keyboardShouldPersistTaps="handled">
          {complete && !editing && (
            <Animated.View entering={ZoomIn.duration(240)} exiting={FadeOut} style={[styles.doneBanner, { borderColor: color }]}>
              <Text style={{ fontSize: 34 }}>🏆</Text>
              <View style={{ flex: 1 }}>
                <Text style={[font.title, { color: colors.text }]}>Alles erledigt!</Text>
                <Text style={[font.small, { color: colors.textDim }]}>Starke Leistung. Die Liste setzt sich morgen automatisch zurück.</Text>
              </View>
            </Animated.View>
          )}

          {stress && !editing && total > 0 && (
            <Animated.View entering={FadeInDown.duration(240)} exiting={FadeOut} style={styles.stressBanner}>
              <Text style={{ fontSize: 24 }}>🔥</Text>
              <Text style={[font.small, { color: colors.text, flex: 1 }]}>
                Stressiger Tag: Nur die {prioCount} Prio-Punkte sind Pflicht. Der Rest ist heute optional.
              </Text>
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
              <Animated.View key={item.id} layout={LinearTransition.duration(240)} entering={SlideInRight.delay(idx * 35).duration(320).easing(Easing.out(Easing.cubic))}>
                <Row
                  item={item}
                  checked={done.includes(item.id)}
                  optional={stress && !item.prio}
                  color={color}
                  onToggle={() => {
                    const willCheck = !done.includes(item.id);
                    if (willCheck && item.photo) {
                      photoAndShare(item);
                      return;
                    }
                    Haptics.impactAsync(willCheck ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light);
                    update((s) => toggleItem(s, listId, item.id));
                  }}
                  onLongPress={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                    update((s) => toggleItem(s, listId, item.id));
                  }}
                />
              </Animated.View>
            ))
          )}
          {!editing && extras.length > 0 && (
            <Animated.View layout={LinearTransition.duration(240)}>
              <Text style={[font.label, { color: colors.textDim, marginTop: space(6), marginBottom: space(2) }]}>Bei Bedarf</Text>
              {extras.map((item) => (
                <Animated.View key={item.id} layout={LinearTransition.duration(240)}>
                  <Row
                    item={item}
                    checked={done.includes(item.id)}
                    optional={false}
                    color={colors.textDim}
                    onToggle={() => {
                      const willCheck = !done.includes(item.id);
                      if (willCheck && item.photo) {
                        photoAndShare(item);
                        return;
                      }
                      Haptics.impactAsync(willCheck ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light);
                      update((s) => toggleItem(s, listId, item.id));
                    }}
                    onLongPress={() => update((s) => toggleItem(s, listId, item.id))}
                  />
                </Animated.View>
              ))}
            </Animated.View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
      <Confetti trigger={confetti} />
    </View>
  );
}

function Row({
  item,
  checked,
  optional,
  color,
  onToggle,
  onLongPress,
}: {
  item: Item;
  checked: boolean;
  optional: boolean;
  color: string;
  onToggle: () => void;
  onLongPress: () => void;
}) {
  const strike = useSharedValue(checked ? 1 : 0);
  const flash = useSharedValue(0);
  const sweep = useSharedValue(0);
  const [rowW, setRowW] = useState(0);
  const [w, setW] = useState(0);
  useEffect(() => {
    strike.value = withTiming(checked ? 1 : 0, { duration: checked ? 320 : 200 });
    if (checked) {
      flash.value = withSequence(withTiming(1, { duration: 80 }), withTiming(0, { duration: 600 }));
      // Lichtstreifen in Duellbox-Farben rauscht einmal über die Zeile
      sweep.value = 0;
      sweep.value = withTiming(1, { duration: 520, easing: Easing.out(Easing.cubic) });
    }
  }, [checked]);
  const line = useAnimatedStyle(() => ({ width: w * strike.value }));
  const txt = useAnimatedStyle(() => ({ opacity: 1 - strike.value * 0.55 }));
  const glow = useAnimatedStyle(() => ({ opacity: flash.value * 0.3 }));
  const sweepSt = useAnimatedStyle(() => ({
    opacity: sweep.value > 0 && sweep.value < 1 ? 1 - sweep.value * 0.6 : 0,
    transform: [{ translateX: -rowW * 0.6 + sweep.value * rowW * 1.6 }, { skewX: '-20deg' }],
  }));

  return (
    <PressableScale
      onPress={onToggle}
      onLongPress={item.photo ? onLongPress : undefined}
      haptic={false}
      onLayout={(e) => setRowW(e.nativeEvent.layout.width)}
      style={[styles.row, checked && { borderColor: colors.border, backgroundColor: colors.bg }, optional && !checked && { opacity: 0.45 }]}
    >
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: color, borderRadius: radius.m }, glow]} />
      <Animated.View pointerEvents="none" style={[{ position: 'absolute', top: 0, bottom: 0, left: 0, width: rowW * 0.5 }, sweepSt]}>
        <LinearGradient colors={['transparent', gradient[0], gradient[1], 'transparent']} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={StyleSheet.absoluteFill} />
      </Animated.View>
      <CheckCircle checked={checked} color={color} />
      <View style={{ flex: 1, marginLeft: space(4), justifyContent: 'center' }}>
        <Animated.Text onLayout={(e) => setW(e.nativeEvent.layout.width)} style={[font.body, { color: colors.text, alignSelf: 'flex-start' }, txt]}>
          {item.text}
        </Animated.Text>
        <Animated.View pointerEvents="none" style={[{ position: 'absolute', height: 2.5, backgroundColor: color, borderRadius: 2, top: '50%' }, line]} />
        {(item.prio || item.photo || optional) && (
          <View style={{ flexDirection: 'row', gap: 6, marginTop: 6 }}>
            {item.prio && <Badge label="⚡ Prio" color={colors.pink} />}
            {item.photo && <Badge label={checked ? '📷 Gesendet' : '📷 Foto senden'} color={colors.violet} />}
            {optional && !checked && <Badge label="Optional heute" color={colors.border} />}
          </View>
        )}
      </View>
    </PressableScale>
  );
}

function Badge({ label, color }: { label: string; color: string }) {
  return (
    <View style={{ backgroundColor: color, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 }}>
      <Text style={{ color: colors.text, fontSize: 11, fontWeight: '900', letterSpacing: 0.5 }}>{label}</Text>
    </View>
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
        <Animated.View key={it.id} layout={LinearTransition.duration(240)} entering={FadeInDown.duration(240)} exiting={FadeOut} style={styles.editRow}>
          <Text style={[font.small, { color, width: 22 }]}>{i + 1}</Text>
          <TextInput
            value={it.text}
            onChangeText={(t) => onChange(items.map((x) => (x.id === it.id ? { ...x, text: t } : x)))}
            style={[font.body, styles.input, { flexBasis: '80%' }]}
            placeholderTextColor={colors.textDim}
            multiline
          />
          <View style={{ flexBasis: '100%', height: 0 }} />
          <SmallBtn label="⚡" active={!!it.prio} activeColor={colors.pink} onPress={() => onChange(items.map((x) => (x.id === it.id ? { ...x, prio: !x.prio, optional: x.prio ? x.optional : false } : x)))} />
          <SmallBtn label="?" active={!!it.optional} activeColor={colors.textDim} onPress={() => onChange(items.map((x) => (x.id === it.id ? { ...x, optional: !x.optional, prio: x.optional ? x.prio : false } : x)))} />
          <SmallBtn label="📷" active={!!it.photo} activeColor={colors.violet} onPress={() => onChange(items.map((x) => (x.id === it.id ? { ...x, photo: !x.photo } : x)))} />
          <SmallBtn label="↑" onPress={() => move(i, -1)} />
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
        ⚡ = Prio, muss auch an stressigen Tagen erledigt werden.{'\n'}? = Bei Bedarf, z.B. Müllsäcke wechseln. Zählt nicht zum Fortschritt.{'\n'}📷 = Foto-Punkt: öffnet beim Abhaken die Kamera, danach kannst du das Bild z.B. in die WhatsApp-Gruppe schicken.{'\n'}↑ = nach oben schieben.{'\n\n'}Mit „Teilen“ schickst du die Liste an Kollegen. Sie fügen den Code in ihrer App unter Einstellungen ein.
      </Text>
    </View>
  );
}

function SmallBtn({ label, onPress, danger, active, activeColor }: { label: string; onPress: () => void; danger?: boolean; active?: boolean; activeColor?: string }) {
  return (
    <PressableScale onPress={onPress} style={[styles.small, danger && { borderColor: colors.danger }, active && { backgroundColor: activeColor, borderColor: activeColor }]}>
      <Text style={{ color: danger ? colors.danger : colors.text, fontWeight: '800' }}>{label}</Text>
    </PressableScale>
  );
}

function Chip({ label, onPress, active, activeColor = colors.accent }: { label: string; onPress: () => void; active?: boolean; activeColor?: string }) {
  return (
    <PressableScale onPress={onPress} style={[styles.chip, active && { backgroundColor: activeColor, borderColor: activeColor }]}>
      <Text style={[font.small, { color: active ? colors.accentText : colors.text, fontWeight: '800' }]}>{label}</Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: space(5), paddingBottom: space(3), gap: space(3) },
  back: { width: 32, height: 44, justifyContent: 'center' },
  toolbar: { flexDirection: 'row', flexWrap: 'wrap', gap: space(2), paddingHorizontal: space(5), paddingBottom: space(2) },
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
  stressBanner: { flexDirection: 'row', alignItems: 'center', gap: space(3), padding: space(4), borderRadius: radius.m, borderWidth: 1.5, borderColor: colors.pink, backgroundColor: 'rgba(255,20,147,0.12)', marginBottom: space(4) },
  editRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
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
  small: { width: 32, height: 32, borderRadius: 10, borderWidth: 1.5, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
});
