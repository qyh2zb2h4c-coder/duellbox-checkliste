import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Logo } from '../components/Logo';
import { Mascot } from '../components/Mascot';
import { PressableScale, ProgressRing, SectionLabel } from '../components/ui';
import { ListId, isComplete, progressOf, shiftRoles, stressToday, useStore } from '../store';
import { colors, font, gradient, radius, space } from '../theme';

export type Route = { name: 'home' } | { name: 'list'; id: ListId } | { name: 'shifts' } | { name: 'settings' } | { name: 'clocki' };

const dayFmt = (t: number) => {
  const d = new Date(t);
  const now = new Date();
  const tomorrow = new Date();
  tomorrow.setDate(now.getDate() + 1);
  if (d.toDateString() === now.toDateString()) return 'Heute';
  if (d.toDateString() === tomorrow.toDateString()) return 'Morgen';
  return d.toLocaleDateString('de-DE', { weekday: 'long', day: '2-digit', month: '2-digit' });
};
const timeFmt = (t: number) => new Date(t).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });

function greeting() {
  const h = new Date().getHours();
  if (h < 11) return 'Guten Morgen';
  if (h < 17) return 'Servus';
  return 'Guten Abend';
}

export function HomeScreen({ go }: { go: (r: Route) => void }) {
  const { state } = useStore();
  const insets = useSafeAreaInsets();
  const now = Date.now();
  const current = state.shifts.find((s) => s.start <= now && s.end >= now);
  const next = state.shifts.filter((s) => s.start > now).sort((a, b) => a.start - b.start)[0];
  const shift = current ?? next;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingTop: insets.top + space(4), paddingHorizontal: space(5), paddingBottom: insets.bottom + (state.settings.mascotIdle ? 160 : space(10)) }}>
      <Animated.View entering={FadeInDown.duration(240)} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Logo height={30} />
        <PressableScale onPress={() => go({ name: 'settings' })} style={styles.iconBtn}>
          <Text style={{ color: colors.text, fontSize: 20 }}>⚙︎</Text>
        </PressableScale>
      </Animated.View>

      <Animated.Text entering={FadeInDown.delay(60).duration(240)} style={[font.display, { color: colors.text, marginTop: space(8) }]}>
        {greeting()}!
      </Animated.Text>
      <Animated.Text entering={FadeInDown.delay(100).duration(240)} style={[font.body, { color: colors.textDim, marginTop: space(1) }]}>
        Duellbox Nürnberg · {new Date().toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' })}
      </Animated.Text>

      <Animated.View entering={FadeInDown.delay(140).duration(240)}>
        <PressableScale onPress={() => go({ name: 'shifts' })} style={{ marginTop: space(6) }}>
          <LinearGradient colors={gradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.shiftCard}>
            {current && <LiveDot />}
            <Text style={[font.label, { color: colors.accentText, opacity: 0.85 }]}>{current ? 'Schicht läuft' : 'Nächste Schicht'}</Text>
            {shift ? (
              <>
                <Text style={[font.display, { color: colors.accentText, fontSize: 30, marginTop: space(1) }]}>{dayFmt(shift.start)}</Text>
                <Text style={[font.title, { color: colors.accentText }]}>
                  {timeFmt(shift.start)} – {timeFmt(shift.end)} Uhr
                </Text>
                <RoleBadges roles={shiftRoles(state.settings, shift)} />
              </>
            ) : (
              <Text style={[font.title, { color: colors.accentText, marginTop: space(1) }]}>Tippe hier, um Schichten einzutragen</Text>
            )}
            <Text style={[font.small, { color: colors.accentText, opacity: 0.8, marginTop: space(2) }]}>
              {state.clockiSync.status === 'ok'
                ? `⏱️ Aus Clocki · ${new Date(state.clockiSync.at).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} Uhr`
                : state.clockiSync.status === 'nologin'
                  ? '⏱️ Für automatische Schichten einmal in Clocki einloggen'
                  : state.clockiSync.status === 'error'
                    ? '⏱️ Clocki gerade nicht erreichbar'
                    : '⏱️ Clocki wird abgeglichen …'}
            </Text>
          </LinearGradient>
        </PressableScale>
      </Animated.View>

      <SectionLabel>Checklisten</SectionLabel>
      <View style={{ flexDirection: 'row', gap: space(3) }}>
        {(['open', 'close'] as ListId[]).map((id, i) => (
          <Animated.View key={id} style={{ flex: 1 }} entering={FadeInDown.delay(200 + i * 70).duration(240)}>
            <ListCard id={id} onPress={() => go({ name: 'list', id })} />
          </Animated.View>
        ))}
      </View>

      <SectionLabel>Zeiterfassung</SectionLabel>
      <Animated.View entering={FadeInDown.delay(340).duration(240)}>
        <PressableScale onPress={() => go({ name: 'clocki' })} style={styles.clocki}>
          <View style={styles.clockiIcon}>
            <Text style={{ fontSize: 22 }}>⏱️</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[font.title, { color: colors.text, fontSize: 19 }]}>Clocki öffnen</Text>
            <Text style={[font.small, { color: colors.textDim }]}>Einstempeln und Schichten ansehen</Text>
          </View>
          <Text style={{ color: colors.textDim, fontSize: 24 }}>›</Text>
        </PressableScale>
      </Animated.View>

      {!state.settings.geofenceEnabled && (
        <Animated.View entering={FadeInDown.delay(400).duration(240)}>
          <PressableScale onPress={() => go({ name: 'settings' })} style={[styles.clocki, { marginTop: space(3), borderStyle: 'dashed', borderColor: colors.border }]}>
            <View style={styles.clockiIcon}>
              <Text style={{ fontSize: 22 }}>📍</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[font.body, { color: colors.text }]}>Standort-Erinnerung einschalten</Text>
              <Text style={[font.small, { color: colors.textDim }]}>Meldet sich, wenn du in der Duellbox ankommst</Text>
            </View>
          </PressableScale>
        </Animated.View>
      )}
    </ScrollView>
    <Mascot />
    </View>
  );

  function ListCard({ id, onPress }: { id: ListId; onPress: () => void }) {
    const list = state.lists[id];
    const { done, total } = progressOf(state, id);
    const color = id === 'open' ? colors.open : colors.close;
    const complete = isComplete(state, id);
    return (
      <PressableScale onPress={onPress} style={[styles.listCard, complete && { borderColor: colors.success }]}>
        <ProgressRing progress={total ? done / total : 0} color={complete ? colors.success : color} size={58} stroke={6}>
          <Text style={{ fontSize: 22 }}>{complete ? '✓' : id === 'open' ? '🔓' : '🔒'}</Text>
        </ProgressRing>
        <Text style={[font.title, { color: colors.text, marginTop: space(4) }]}>{list.title}</Text>
        <Text style={[font.small, { color: complete ? colors.success : colors.textDim, marginTop: 2 }]}>
          {list.items.length === 0 ? 'Liste anlegen' : complete ? 'Erledigt' : `${done} von ${total}${stressToday(state) ? ' Prio' : ''}`}
        </Text>
      </PressableScale>
    );
  }
}

function RoleBadges({ roles }: { roles: { open: boolean; close: boolean } }) {
  const items = [roles.open && '🔓 Du sperrst auf', roles.close && '🔒 Du sperrst zu'].filter(Boolean) as string[];
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: space(3) }}>
      {(items.length ? items : ['Kein Auf- oder Zusperren']).map((t) => (
        <View key={t} style={{ backgroundColor: 'rgba(0,0,0,0.28)', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 }}>
          <Text style={{ color: '#fff', fontWeight: '900', fontSize: 12, letterSpacing: 0.4 }}>{t}</Text>
        </View>
      ))}
    </View>
  );
}

function LiveDot() {
  const o = useSharedValue(1);
  useEffect(() => {
    o.value = withRepeat(withSequence(withTiming(0.25, { duration: 700 }), withTiming(1, { duration: 700 })), -1);
  }, []);
  const st = useAnimatedStyle(() => ({ opacity: o.value }));
  return <Animated.View style={[{ position: 'absolute', top: 18, right: 18, width: 12, height: 12, borderRadius: 6, backgroundColor: '#FFFFFF' }, st]} />;
}

const styles = StyleSheet.create({
  iconBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  shiftCard: { borderRadius: radius.xl, padding: space(6), minHeight: 130, justifyContent: 'center' },
  listCard: { backgroundColor: colors.surface, borderRadius: radius.l, padding: space(5), borderWidth: 1.5, borderColor: colors.surfaceHi },
  clocki: { flexDirection: 'row', alignItems: 'center', gap: space(4), backgroundColor: colors.surface, borderRadius: radius.l, padding: space(4), borderWidth: 1.5, borderColor: colors.surfaceHi },
  clockiIcon: { width: 48, height: 48, borderRadius: 14, backgroundColor: colors.surfaceHi, alignItems: 'center', justifyContent: 'center' },
});
