// Hintergrund-Logik: Benachrichtigungen, Schicht-Erinnerungen und Geofence.
// Diese Datei wird in index.ts ganz am Anfang importiert, damit der Task
// auch dann definiert ist, wenn iOS/Android die App im Hintergrund weckt.
import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';
import { Platform } from 'react-native';
import { AppState, ListId, Settings, Shift, doneToday, isComplete, loadState, minToHHMM, saveState, shiftRoles, todaysShift } from './store';

export const GEOFENCE_TASK = 'duellbox-geofence';
const CHANNEL = 'erinnerungen';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export async function ensureNotificationPermission(): Promise<boolean> {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(CHANNEL, {
      name: 'Erinnerungen',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 200, 120, 200],
      lightColor: '#7122FA',
    });
  }
  const cur = await Notifications.getPermissionsAsync();
  if (cur.granted) return true;
  const req = await Notifications.requestPermissionsAsync();
  return req.granted;
}

async function notifyNow(title: string, body: string, list: ListId) {
  await Notifications.scheduleNotificationAsync({
    content: { title, body, data: { list }, sound: true },
    trigger: Platform.OS === 'android' ? { channelId: CHANNEL } as any : null,
  });
}

// ---------- Schichten ----------

const fmt = (t: number) =>
  new Date(t).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });

export async function scheduleShift(shift: Shift, settings: Settings): Promise<string[]> {
  const ok = await ensureNotificationPermission();
  if (!ok) return [];
  const roles = shiftRoles(settings, shift);
  const h = settings.hours?.[new Date(shift.start).getDay()];
  const ids: string[] = [];
  const now = Date.now();
  const before = shift.start - settings.remindBeforeMinutes * 60_000;
  if (before > now) {
    ids.push(
      await Notifications.scheduleNotificationAsync({
        content: roles.open
          ? {
              title: `Aufsperren um ${fmt(shift.start)} Uhr 🔓`,
              body: h ? `Öffnung um ${minToHHMM(h[0])} Uhr. Deine Aufsperr-Liste ist bereit.` : 'Deine Aufsperr-Liste ist bereit.',
              data: { list: 'open' },
              sound: true,
            }
          : { title: `Schicht um ${fmt(shift.start)} Uhr`, body: 'Gleich geht’s los. 💪', data: {}, sound: true },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: before, channelId: CHANNEL },
      }),
    );
  }
  const endSoon = shift.end - 15 * 60_000;
  if (roles.close && endSoon > now) {
    ids.push(
      await Notifications.scheduleNotificationAsync({
        content: { title: 'Gleich wird zugesperrt 🔒', body: 'Zeit für die Zusperr-Liste.', data: { list: 'close' }, sound: true },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: endSoon, channelId: CHANNEL },
      }),
    );
  }
  return ids;
}

/** Alle künftigen Schicht-Erinnerungen neu planen (z.B. nach geänderten Öffnungszeiten). */
export async function rescheduleAll(s: AppState): Promise<Shift[]> {
  const out: Shift[] = [];
  for (const sh of s.shifts) {
    if (sh.end < Date.now()) {
      out.push(sh);
      continue;
    }
    await cancelShift(sh);
    out.push({ ...sh, notificationIds: await scheduleShift(sh, s.settings) });
  }
  return out;
}

export async function cancelShift(shift: Shift) {
  await Promise.all(shift.notificationIds.map((id) => Notifications.cancelScheduledNotificationAsync(id).catch(() => {})));
}

// ---------- Geofence ----------

export type GeofenceResult = 'ok' | 'no-location' | 'no-foreground' | 'no-background' | 'no-notifications';

export async function startGeofence(s: AppState): Promise<GeofenceResult> {
  const { latitude, longitude, radius } = s.settings;
  if (latitude == null || longitude == null) return 'no-location';
  if (!(await ensureNotificationPermission())) return 'no-notifications';
  const fg = await Location.requestForegroundPermissionsAsync();
  if (!fg.granted) return 'no-foreground';
  const bg = await Location.requestBackgroundPermissionsAsync();
  if (!bg.granted) return 'no-background';
  if (await Location.hasStartedGeofencingAsync(GEOFENCE_TASK).catch(() => false)) {
    await Location.stopGeofencingAsync(GEOFENCE_TASK);
  }
  await Location.startGeofencingAsync(GEOFENCE_TASK, [
    { identifier: 'arbeitsort', latitude, longitude, radius, notifyOnEnter: true, notifyOnExit: true },
  ]);
  return 'ok';
}

export async function stopGeofence() {
  if (await Location.hasStartedGeofencingAsync(GEOFENCE_TASK).catch(() => false)) {
    await Location.stopGeofencingAsync(GEOFENCE_TASK);
  }
}

const COOLDOWN = 3 * 60 * 60_000; // gleiche Meldung höchstens alle 3 Stunden

TaskManager.defineTask<{ eventType: Location.LocationGeofencingEventType }>(GEOFENCE_TASK, async ({ data, error }) => {
  if (error || !data) return;
  const s = await loadState();
  if (!s.settings.geofenceEnabled) return;
  const enter = data.eventType === Location.LocationGeofencingEventType.Enter;
  const key = enter ? 'enter' : 'exit';
  const last = s.lastGeofenceNotice[key] ?? 0;
  if (Date.now() - last < COOLDOWN) return;

  // Sind Schichten bekannt, nur erinnern, wenn die heutige Schicht auf- bzw. zusperrt.
  const shift = todaysShift(s);
  const roles = shift ? shiftRoles(s.settings, shift) : null;
  const knowsShifts = s.shifts.length > 0;

  if (enter) {
    if (knowsShifts && !roles?.open) return;
    if (s.lists.open.items.length === 0 || isComplete(s, 'open')) return;
    await notifyNow('Willkommen in der Duellbox! 👋', 'Bereit fürs Aufsperren? Tipp hier für deine Liste.', 'open');
  } else {
    // Nur erinnern, wenn heute schon gearbeitet wurde (Aufsperren begonnen) und Zusperren offen ist.
    if (knowsShifts && !roles?.close) return;
    const worked = !!roles?.close || doneToday(s, 'open').length > 0 || doneToday(s, 'close').length > 0;
    if (!worked || s.lists.close.items.length === 0 || isComplete(s, 'close')) return;
    await notifyNow('Schon alles zugesperrt? 🔒', 'Deine Zusperr-Liste ist noch nicht fertig.', 'close');
  }
  await saveState({ ...s, lastGeofenceNotice: { ...s.lastGeofenceNotice, [key]: Date.now() } });
});
