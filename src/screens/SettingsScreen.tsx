import * as Clipboard from 'expo-clipboard';
import { File, Paths } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import React, { useState } from 'react';
import { Alert, Image, Linking, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { GeofenceResult, rescheduleAll, startGeofence, stopGeofence } from '../background';
import { Button, SectionLabel } from '../components/ui';
import { minToHHMM, newId, parseCode, setItems, useStore } from '../store';
import { colors, font, radius, space } from '../theme';

const MESSAGES: Record<Exclude<GeofenceResult, 'ok'>, string> = {
  'no-location': 'Bitte zuerst den Arbeitsort festlegen.',
  'no-foreground': 'Ohne Standortzugriff geht es nicht. Bitte in den Einstellungen erlauben.',
  'no-background': 'Bitte den Standortzugriff auf „Immer“ stellen, sonst klappt die Erinnerung im Hintergrund nicht.',
  'no-notifications': 'Bitte Mitteilungen für die App erlauben.',
};

export function SettingsScreen({ onBack }: { onBack: () => void }) {
  const { state, update } = useStore();
  const insets = useSafeAreaInsets();
  const st = state.settings;
  const [address, setAddress] = useState(st.address);
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState('');

  const setSettings = (patch: Partial<typeof st>) => update((s) => ({ ...s, settings: { ...s.settings, ...patch } }));

  // Einstellungen ändern, die Erinnerungen betreffen, und danach neu planen
  const setAndReschedule = async (patch: Partial<typeof st>) => {
    const next = { ...state, settings: { ...st, ...patch } };
    const shifts = await rescheduleAll(next);
    update((s) => ({ ...s, settings: { ...s.settings, ...patch }, shifts }));
  };

  const DAYS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
  const DAY_IDX = [1, 2, 3, 4, 5, 6, 0];
  const changeHours = (day: number, which: 0 | 1 | 'toggle', delta = 0) => {
    const hours = [...st.hours];
    const cur = hours[day];
    if (which === 'toggle') hours[day] = cur ? null : [900, 1380];
    else if (cur) {
      const v: [number, number] = [...cur] as [number, number];
      v[which] = Math.max(0, Math.min(1440, v[which] + delta));
      hours[day] = v;
    }
    setAndReschedule({ hours });
  };

  const restartIfOn = async (lat: number, lon: number) => {
    if (!st.geofenceEnabled) return;
    await startGeofence({ ...state, settings: { ...st, latitude: lat, longitude: lon } });
  };

  const findAddress = async () => {
    setBusy(true);
    try {
      const fg = await Location.requestForegroundPermissionsAsync();
      if (!fg.granted) throw new Error('Standortzugriff fehlt');
      const res = await Location.geocodeAsync(address);
      if (!res.length) throw new Error('Adresse nicht gefunden');
      setSettings({ address, latitude: res[0].latitude, longitude: res[0].longitude });
      await restartIfOn(res[0].latitude, res[0].longitude);
      Alert.alert('Arbeitsort gespeichert', address);
    } catch (e: any) {
      Alert.alert('Hat nicht geklappt', e?.message ?? String(e));
    } finally {
      setBusy(false);
    }
  };

  const useHere = async () => {
    setBusy(true);
    try {
      const fg = await Location.requestForegroundPermissionsAsync();
      if (!fg.granted) throw new Error('Standortzugriff fehlt');
      const p = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      setSettings({ latitude: p.coords.latitude, longitude: p.coords.longitude, address: 'Aktueller Standort' });
      setAddress('Aktueller Standort');
      await restartIfOn(p.coords.latitude, p.coords.longitude);
      Alert.alert('Arbeitsort gespeichert', 'Dein aktueller Standort ist jetzt der Arbeitsort.');
    } catch (e: any) {
      Alert.alert('Hat nicht geklappt', e?.message ?? String(e));
    } finally {
      setBusy(false);
    }
  };

  const toggleGeofence = async (on: boolean) => {
    if (!on) {
      await stopGeofence();
      setSettings({ geofenceEnabled: false });
      return;
    }
    const r = await startGeofence(state);
    if (r === 'ok') setSettings({ geofenceEnabled: true });
    else
      Alert.alert('Standort-Erinnerung', MESSAGES[r], [
        { text: 'OK' },
        ...(r === 'no-location' ? [] : [{ text: 'Einstellungen', onPress: () => Linking.openSettings() }]),
      ]);
  };

  const importCode = async (text: string) => {
    const data = parseCode(text);
    if (!data) {
      Alert.alert('Kein gültiger Code', 'Kopiere die komplette Nachricht mit „DBX1:“ und versuch es nochmal.');
      return;
    }
    const title = state.lists[data.id].title;
    Alert.alert(`Liste „${title}“ übernehmen?`, `${data.items.length} Punkte. Deine bisherige Liste wird ersetzt.`, [
      { text: 'Abbrechen', style: 'cancel' },
      {
        text: 'Übernehmen',
        onPress: () => {
          update((s) => setItems(s, data.id, data.items.map((it) => ({ ...it, id: newId() }))));
          setCode('');
          Alert.alert('Fertig', `Die Liste „${title}“ ist jetzt da.`);
        },
      },
    ]);
  };

  // Bild aus der Galerie wählen und in den App-Speicher kopieren (bleibt nur auf diesem Handy).
  const pickMascot = async (key: 'mascotIdle' | 'mascotTalk') => {
    try {
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 1,
        // Original-PNG behalten, sonst geht der transparente Hintergrund verloren
        preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Current,
      });
      if (res.canceled || !res.assets?.[0]) return;
      const src = new File(res.assets[0].uri);
      const ext = (res.assets[0].fileName ?? res.assets[0].uri).split('.').pop()?.toLowerCase() || 'png';
      const dest = new File(Paths.document, `${key}-${Date.now()}.${ext}`);
      src.copy(dest);
      const old = st[key];
      if (old) {
        try {
          new File(old).delete();
        } catch {}
      }
      setSettings({ [key]: dest.uri } as any);
    } catch (e: any) {
      Alert.alert('Hat nicht geklappt', e?.message ?? String(e));
    }
  };

  const clearMascot = () => {
    for (const k of ['mascotIdle', 'mascotTalk'] as const) {
      const u = st[k];
      if (u) {
        try {
          new File(u).delete();
        } catch {}
      }
    }
    setSettings({ mascotIdle: null, mascotTalk: null });
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={[styles.header, { paddingTop: insets.top + space(2) }]}>
        <Pressable onPress={onBack} hitSlop={16} style={{ width: 32, height: 44, justifyContent: 'center' }}>
          <Text style={{ color: colors.text, fontSize: 28, fontWeight: '300' }}>‹</Text>
        </Pressable>
        <Text style={[font.display, { color: colors.text, fontSize: 30 }]}>Einstellungen</Text>
      </View>
      <ScrollView contentContainerStyle={{ paddingHorizontal: space(5), paddingBottom: insets.bottom + 80 }} keyboardShouldPersistTaps="handled">
        <SectionLabel>Arbeitsort</SectionLabel>
        <View style={styles.card}>
          <TextInput value={address} onChangeText={setAddress} style={[font.body, styles.input]} placeholder="Adresse" placeholderTextColor={colors.textDim} />
          <Text style={[font.small, { color: st.latitude != null ? colors.success : colors.textDim, marginTop: space(2) }]}>
            {st.latitude != null ? `✓ Gespeichert (${st.latitude.toFixed(4)}, ${st.longitude?.toFixed(4)})` : 'Noch nicht festgelegt'}
          </Text>
          <View style={{ flexDirection: 'row', gap: space(2), marginTop: space(3) }}>
            <Button title={busy ? '…' : 'Adresse suchen'} onPress={findAddress} style={{ flex: 1 }} />
            <Button title="Ich bin hier" variant="ghost" onPress={useHere} style={{ flex: 1 }} />
          </View>
        </View>

        <SectionLabel>Erinnerungen</SectionLabel>
        <View style={styles.card}>
          <View style={styles.rowBetween}>
            <View style={{ flex: 1, paddingRight: space(3) }}>
              <Text style={[font.body, { color: colors.text }]}>Standort-Erinnerung</Text>
              <Text style={[font.small, { color: colors.textDim }]}>Meldung beim Ankommen (Aufsperren) und beim Gehen (Zusperren)</Text>
            </View>
            <Switch value={st.geofenceEnabled} onValueChange={toggleGeofence} trackColor={{ true: colors.accent, false: colors.border }} thumbColor="#fff" />
          </View>
          <View style={[styles.rowBetween, { marginTop: space(4) }]}>
            <Text style={[font.body, { color: colors.text, flex: 1 }]}>Vor Schichtbeginn erinnern</Text>
            {[15, 30, 60].map((m) => (
              <Pressable key={m} onPress={() => setAndReschedule({ remindBeforeMinutes: m })} style={[styles.pill, st.remindBeforeMinutes === m && { backgroundColor: colors.accent }]}>
                <Text style={{ color: st.remindBeforeMinutes === m ? colors.accentText : colors.text, fontWeight: '800' }}>{m}′</Text>
              </Pressable>
            ))}
          </View>
          <View style={[styles.rowBetween, { marginTop: space(4) }]}>
            <Text style={[font.body, { color: colors.text, flex: 1 }]}>Radius um den Arbeitsort</Text>
            {[100, 150, 300].map((m) => (
              <Pressable
                key={m}
                onPress={async () => {
                  setSettings({ radius: m });
                  if (st.geofenceEnabled) await startGeofence({ ...state, settings: { ...st, radius: m } });
                }}
                style={[styles.pill, st.radius === m && { backgroundColor: colors.accent }]}
              >
                <Text style={{ color: st.radius === m ? colors.accentText : colors.text, fontWeight: '800' }}>{m} m</Text>
              </Pressable>
            ))}
          </View>
        </View>

        <SectionLabel>Öffnungszeiten</SectionLabel>
        <View style={styles.card}>
          <Text style={[font.small, { color: colors.textDim, marginBottom: space(3) }]}>
            Beginnt deine Schicht vor der Öffnung, sperrst du auf. Endet sie zur Schließzeit, sperrst du zu. Danach richten sich die Erinnerungen.
          </Text>
          {DAY_IDX.map((d, i) => {
            const h = st.hours[d];
            return (
              <View key={d} style={[styles.rowBetween, { paddingVertical: space(2) }]}>
                <Pressable onPress={() => changeHours(d, 'toggle')} style={[styles.pill, { width: 52, alignItems: 'center' }, h && { backgroundColor: colors.violet }]}>
                  <Text style={{ color: colors.text, fontWeight: '900' }}>{DAYS[i]}</Text>
                </Pressable>
                {h ? (
                  <>
                    <Step label="−" onPress={() => changeHours(d, 0, -30)} />
                    <Text style={[font.body, { color: colors.text, width: 52, textAlign: 'center' }]}>{minToHHMM(h[0])}</Text>
                    <Step label="+" onPress={() => changeHours(d, 0, 30)} />
                    <Text style={{ color: colors.textDim }}>–</Text>
                    <Step label="−" onPress={() => changeHours(d, 1, -30)} />
                    <Text style={[font.body, { color: colors.text, width: 52, textAlign: 'center' }]}>{minToHHMM(h[1])}</Text>
                    <Step label="+" onPress={() => changeHours(d, 1, 30)} />
                  </>
                ) : (
                  <Text style={[font.body, { color: colors.textDim, flex: 1 }]}>geschlossen</Text>
                )}
              </View>
            );
          })}
        </View>

        <SectionLabel>Liste von Kollegen importieren</SectionLabel>
        <View style={styles.card}>
          <TextInput
            value={code}
            onChangeText={setCode}
            placeholder="Nachricht mit DBX1:… hier einfügen"
            placeholderTextColor={colors.textDim}
            style={[font.small, styles.input, { minHeight: 70 }]}
            multiline
          />
          <View style={{ flexDirection: 'row', gap: space(2), marginTop: space(3) }}>
            <Button title="Aus Zwischenablage" variant="ghost" onPress={async () => importCode(await Clipboard.getStringAsync())} style={{ flex: 1 }} />
            <Button title="Importieren" onPress={() => importCode(code)} style={{ flex: 1 }} />
          </View>
        </View>

        <SectionLabel>Comic-Figur</SectionLabel>
        <View style={styles.card}>
          <Text style={[font.small, { color: colors.textDim, marginBottom: space(3) }]}>
            Erscheint unten rechts auf der Startseite. Antippen, dann gibt es den Spruch. Die Bilder bleiben nur auf diesem Handy.
          </Text>
          <View style={{ flexDirection: 'row', gap: space(3) }}>
            {(['mascotIdle', 'mascotTalk'] as const).map((k) => (
              <Pressable key={k} onPress={() => pickMascot(k)} style={styles.slot}>
                {st[k] ? (
                  <Image source={{ uri: st[k]! }} style={{ width: '100%', height: '100%' }} resizeMode="contain" />
                ) : (
                  <Text style={{ color: colors.textDim, fontSize: 28 }}>＋</Text>
                )}
                <Text style={[font.small, styles.slotLabel]}>{k === 'mascotIdle' ? 'Normal' : 'Zeigefinger'}</Text>
              </Pressable>
            ))}
          </View>
          <TextInput
            value={st.mascotText}
            onChangeText={(t) => setSettings({ mascotText: t })}
            style={[font.small, styles.input, { marginTop: space(3) }]}
            multiline
            placeholder="Spruch"
            placeholderTextColor={colors.textDim}
          />
          {(st.mascotIdle || st.mascotTalk) && <Button title="Figur entfernen" variant="danger" onPress={clearMascot} style={{ marginTop: space(3) }} />}
        </View>

        <SectionLabel>Clocki</SectionLabel>
        <View style={styles.card}>
          <TextInput value={st.clockiUrl} onChangeText={(t) => setSettings({ clockiUrl: t })} autoCapitalize="none" keyboardType="url" style={[font.small, styles.input]} />
        </View>

        <Text style={[font.small, { color: colors.textDim, marginTop: space(8), textAlign: 'center' }]}>Duellbox Checkliste · Version 1.3</Text>
      </ScrollView>
    </View>
  );
}

function Step({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} hitSlop={6} style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: colors.surfaceHi, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: colors.text, fontWeight: '900' }}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: space(5), paddingBottom: space(2), gap: space(3) },
  card: { backgroundColor: colors.surface, borderRadius: radius.l, padding: space(4) },
  input: { color: colors.text, backgroundColor: colors.surfaceHi, borderRadius: radius.s, paddingHorizontal: space(3), paddingVertical: space(3) },
  rowBetween: { flexDirection: 'row', alignItems: 'center', gap: space(2) },
  slot: { flex: 1, aspectRatio: 1, borderRadius: radius.m, backgroundColor: colors.surfaceHi, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', borderWidth: 1.5, borderColor: colors.border, borderStyle: 'dashed' },
  slotLabel: { position: 'absolute', bottom: 6, color: colors.text, backgroundColor: 'rgba(0,0,0,0.6)', paddingHorizontal: 8, borderRadius: 8, overflow: 'hidden' },
  pill: { paddingHorizontal: space(3), paddingVertical: space(2), borderRadius: 999, backgroundColor: colors.surfaceHi },
});
