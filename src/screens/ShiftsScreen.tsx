import * as Haptics from 'expo-haptics';
import React, { useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown, FadeOut, LinearTransition } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { cancelShift, scheduleShift } from '../background';
import { Button, PressableScale, SectionLabel } from '../components/ui';
import { Shift, newId, shiftRoles, useStore } from '../store';
import { colors, font, radius, space } from '../theme';

const timeFmt = (t: number) => new Date(t).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
const dateFmt = (t: number) => new Date(t).toLocaleDateString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit' });

export function ShiftsScreen({ onBack }: { onBack: () => void }) {
  const { state, update } = useStore();
  const insets = useSafeAreaInsets();
  const days = useMemo(() => {
    const out: Date[] = [];
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    for (let i = 0; i < 21; i++) {
      const x = new Date(d);
      x.setDate(d.getDate() + i);
      out.push(x);
    }
    return out;
  }, []);
  const [day, setDay] = useState(0);
  const [start, setStart] = useState(17 * 60);
  const [end, setEnd] = useState(23 * 60);

  const upcoming = state.shifts.filter((s) => s.end > Date.now()).sort((a, b) => a.start - b.start);

  const add = async () => {
    const base = days[day].getTime();
    const s = base + start * 60_000;
    let e = base + end * 60_000;
    if (e <= s) e += 24 * 60 * 60_000; // über Mitternacht
    const shift: Shift = { id: newId(), start: s, end: e, notificationIds: [] };
    shift.notificationIds = await scheduleShift(shift, state.settings);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    update((st) => ({ ...st, shifts: [...st.shifts.filter((x) => x.end > Date.now() - 86_400_000), shift] }));
  };

  const remove = (s: Shift) =>
    Alert.alert('Schicht löschen?', `${dateFmt(s.start)}, ${timeFmt(s.start)} – ${timeFmt(s.end)}`, [
      { text: 'Abbrechen', style: 'cancel' },
      {
        text: 'Löschen',
        style: 'destructive',
        onPress: async () => {
          await cancelShift(s);
          update((st) => ({ ...st, shifts: st.shifts.filter((x) => x.id !== s.id) }));
        },
      },
    ]);

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={[styles.header, { paddingTop: insets.top + space(2) }]}>
        <Pressable onPress={onBack} hitSlop={16} style={{ width: 32, height: 44, justifyContent: 'center' }}>
          <Text style={{ color: colors.text, fontSize: 28, fontWeight: '300' }}>‹</Text>
        </Pressable>
        <Text style={[font.display, { color: colors.text, fontSize: 30 }]}>Schichten</Text>
      </View>
      <ScrollView contentContainerStyle={{ paddingHorizontal: space(5), paddingBottom: insets.bottom + 80 }}>
        <SectionLabel>Neue Schicht</SectionLabel>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -space(5) }} contentContainerStyle={{ paddingHorizontal: space(5), gap: space(2) }}>
          {days.map((d, i) => {
            const active = i === day;
            return (
              <PressableScale key={i} onPress={() => setDay(i)} style={[styles.day, active && { backgroundColor: colors.accent, borderColor: colors.accent }]}>
                <Text style={[font.label, { color: active ? colors.accentText : colors.textDim, fontSize: 11 }]}>
                  {i === 0 ? 'Heute' : d.toLocaleDateString('de-DE', { weekday: 'short' })}
                </Text>
                <Text style={{ color: active ? colors.accentText : colors.text, fontSize: 22, fontWeight: '900' }}>{d.getDate()}</Text>
              </PressableScale>
            );
          })}
        </ScrollView>
        <View style={{ flexDirection: 'row', gap: space(3), marginTop: space(4) }}>
          <TimeStepper label="Beginn" value={start} onChange={setStart} />
          <TimeStepper label="Ende" value={end} onChange={setEnd} />
        </View>
        <Button title="Schicht speichern" onPress={add} style={{ marginTop: space(4) }} />
        <Text style={[font.small, { color: colors.textDim, marginTop: space(2) }]}>
          Du bekommst {state.settings.remindBeforeMinutes} Minuten vor Beginn eine Erinnerung und 15 Minuten vor Ende eine fürs Zusperren.
        </Text>

        <SectionLabel>Geplant</SectionLabel>
        {upcoming.length === 0 && <Text style={[font.body, { color: colors.textDim }]}>Noch keine Schichten eingetragen.</Text>}
        {upcoming.map((s) => (
          <Animated.View key={s.id} layout={LinearTransition.duration(240)} entering={FadeInDown.duration(240)} exiting={FadeOut}>
            <PressableScale onPress={() => !s.clockiId && remove(s)} style={[styles.shift, s.clockiId && { borderWidth: 1.5, borderColor: colors.violet }]}>
              <View style={styles.shiftDate}>
                <Text style={[font.label, { color: colors.pink, fontSize: 11 }]}>{new Date(s.start).toLocaleDateString('de-DE', { weekday: 'short' })}</Text>
                <Text style={{ color: colors.text, fontSize: 22, fontWeight: '900' }}>{new Date(s.start).getDate()}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[font.title, { color: colors.text, fontSize: 19 }]}>
                  {timeFmt(s.start)} – {timeFmt(s.end)}
                </Text>
                <Text style={[font.small, { color: colors.textDim }]}>
                  {dateFmt(s.start)} · {s.clockiId ? 'aus Clocki' : 'Tippen zum Löschen'}
                  {(() => {
                    const r = shiftRoles(state.settings, s);
                    return (r.open ? ' · 🔓 Aufsperren' : '') + (r.close ? ' · 🔒 Zusperren' : '');
                  })()}
                </Text>
              </View>
            </PressableScale>
          </Animated.View>
        ))}
      </ScrollView>
    </View>
  );
}

function TimeStepper({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  const step = (d: number) => {
    Haptics.selectionAsync();
    onChange((value + d + 1440) % 1440);
  };
  const h = String(Math.floor(value / 60)).padStart(2, '0');
  const m = String(value % 60).padStart(2, '0');
  return (
    <View style={styles.stepper}>
      <Text style={[font.label, { color: colors.textDim }]}>{label}</Text>
      <Text style={{ color: colors.text, fontSize: 34, fontWeight: '900', marginVertical: space(2), fontVariant: ['tabular-nums'] }}>
        {h}:{m}
      </Text>
      <View style={{ flexDirection: 'row', gap: space(2) }}>
        <StepBtn label="−1h" onPress={() => step(-60)} />
        <StepBtn label="−15" onPress={() => step(-15)} />
        <StepBtn label="+15" onPress={() => step(15)} />
        <StepBtn label="+1h" onPress={() => step(60)} />
      </View>
    </View>
  );
}

function StepBtn({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <PressableScale haptic={false} onPress={onPress} style={styles.stepBtn}>
      <Text style={{ color: colors.text, fontWeight: '800', fontSize: 12 }}>{label}</Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: space(5), paddingBottom: space(2), gap: space(3) },
  day: { width: 58, paddingVertical: space(3), borderRadius: radius.m, borderWidth: 1.5, borderColor: colors.border, alignItems: 'center', backgroundColor: colors.surface },
  stepper: { flex: 1, backgroundColor: colors.surface, borderRadius: radius.l, padding: space(4), alignItems: 'center' },
  stepBtn: { flex: 1, paddingVertical: space(2), borderRadius: 10, backgroundColor: colors.surfaceHi, alignItems: 'center' },
  shift: { flexDirection: 'row', alignItems: 'center', gap: space(4), backgroundColor: colors.surface, borderRadius: radius.l, padding: space(4), marginBottom: space(3) },
  shiftDate: { width: 52, height: 52, borderRadius: 14, backgroundColor: colors.surfaceHi, alignItems: 'center', justifyContent: 'center' },
});
