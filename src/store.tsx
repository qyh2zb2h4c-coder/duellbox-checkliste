import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

export type ListId = 'open' | 'close';
// prio: muss auch im Stress-Modus erledigt werden. photo: Punkt öffnet Kamera und teilt das Foto (z.B. WhatsApp-Gruppe).
// optional: "bei Bedarf", zählt nie zum Pflichtteil
export type Item = { id: string; text: string; prio?: boolean; photo?: boolean; optional?: boolean };
export type Checklist = { id: ListId; title: string; items: Item[] };
export type Shift = { id: string; start: number; end: number; notificationIds: string[]; clockiId?: string };
export type Settings = {
  address: string;
  latitude: number | null;
  longitude: number | null;
  radius: number;
  geofenceEnabled: boolean;
  remindBeforeMinutes: number;
  clockiUrl: string;
  // Comic-Figur: lokale Bilder vom Handy (nicht im Repo)
  mascotIdle: string | null;
  mascotTalk: string | null;
  mascotText: string;
  // Öffnungszeiten je Wochentag (0 = Sonntag), Minuten ab Mitternacht, null = geschlossen
  hours: ([number, number] | null)[];
};
export type AppState = {
  lists: Record<ListId, Checklist>;
  // pro Liste: Datum (YYYY-MM-DD) und erledigte Punkte an diesem Tag
  checks: Record<ListId, { date: string; done: string[] }>;
  shifts: Shift[];
  settings: Settings;
  lastGeofenceNotice: Record<string, number>;
  // Stress-Modus gilt nur für den jeweiligen Tag
  stress: { date: string; on: boolean };
  clockiSync: { at: number; status: 'ok' | 'nologin' | 'error' | null; count: number };
};

const KEY = 'duellbox-checkliste/v1';

export const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export const newId = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

export const defaultState = (): AppState => ({
  lists: {
    open: { id: 'open', title: 'Aufsperren', items: [] },
    close: { id: 'close', title: 'Zusperren', items: [] },
  },
  checks: { open: { date: today(), done: [] }, close: { date: today(), done: [] } },
  shifts: [],
  settings: {
    address: 'Sigmundstraße 110, 90431 Nürnberg',
    latitude: null,
    longitude: null,
    radius: 150,
    geofenceEnabled: false,
    remindBeforeMinutes: 30,
    clockiUrl: 'https://clocki.warnatsystems.com',
    mascotIdle: null,
    mascotTalk: null,
    mascotText: 'Wenn Kunden kommen aufstehen und nicht im Sitzen arbeiten!',
    // Duellbox Nürnberg: Mi–Fr 15–23 Uhr, Sa–So 10–23 Uhr
    hours: [[600, 1380], null, null, [900, 1380], [900, 1380], [900, 1380], [600, 1380]],
  },
  lastGeofenceNotice: {},
  stress: { date: '', on: false },
  clockiSync: { at: 0, status: null, count: 0 },
});

export async function loadState(): Promise<AppState> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return defaultState();
    const parsed = JSON.parse(raw) as Partial<AppState>;
    const base = defaultState();
    return {
      ...base,
      ...parsed,
      lists: { ...base.lists, ...(parsed.lists ?? {}) },
      checks: { ...base.checks, ...(parsed.checks ?? {}) },
      settings: { ...base.settings, ...(parsed.settings ?? {}) },
      lastGeofenceNotice: parsed.lastGeofenceNotice ?? {},
      stress: parsed.stress ?? base.stress,
      clockiSync: parsed.clockiSync ?? base.clockiSync,
    };
  } catch {
    return defaultState();
  }
}

export async function saveState(s: AppState) {
  await AsyncStorage.setItem(KEY, JSON.stringify(s));
}

/** Ist die Schicht eine Aufsperr- und/oder Zusperr-Schicht? (nach Öffnungszeiten) */
export function shiftRoles(settings: Settings, shift: { start: number; end: number }) {
  const d = new Date(shift.start);
  const h = settings.hours?.[d.getDay()];
  if (!h) return { open: false, close: false };
  const midnight = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const startMin = (shift.start - midnight) / 60_000;
  const endMin = (shift.end - midnight) / 60_000;
  return { open: startMin < h[0], close: endMin >= h[1] };
}

/** Heutige Schicht (laufend oder heute beginnend). */
export function todaysShift(s: AppState): Shift | undefined {
  const now = Date.now();
  const t = today();
  return (
    s.shifts.find((x) => x.start <= now && x.end >= now) ??
    s.shifts.find((x) => {
      const d = new Date(x.start);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` === t;
    })
  );
}

export const minToHHMM = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

/** Erledigte Punkte für heute (alte Tage zählen nicht mehr). */
export function doneToday(s: AppState, id: ListId): string[] {
  const c = s.checks[id];
  if (!c || c.date !== today()) return [];
  const valid = new Set(s.lists[id].items.map((i) => i.id));
  return c.done.filter((d) => valid.has(d));
}

export function stressToday(s: AppState) {
  return s.stress.on && s.stress.date === today();
}

/** Punkte, die heute erledigt werden müssen (im Stress-Modus nur Prios). */
export function requiredItems(s: AppState, id: ListId): Item[] {
  const items = s.lists[id].items.filter((i) => !i.optional);
  return stressToday(s) ? items.filter((i) => i.prio) : items;
}

export function isComplete(s: AppState, id: ListId) {
  const req = requiredItems(s, id);
  const done = new Set(doneToday(s, id));
  return req.length > 0 && req.every((i) => done.has(i.id));
}

export function progressOf(s: AppState, id: ListId) {
  const req = requiredItems(s, id);
  const done = new Set(doneToday(s, id));
  const n = req.filter((i) => done.has(i.id)).length;
  return { done: n, total: req.length };
}

export function setStress(s: AppState, on: boolean): AppState {
  return { ...s, stress: { date: today(), on } };
}

export function markDone(s: AppState, list: ListId, itemId: string): AppState {
  const done = doneToday(s, list);
  if (done.includes(itemId)) return s;
  return { ...s, checks: { ...s.checks, [list]: { date: today(), done: [...done, itemId] } } };
}

type Ctx = {
  state: AppState;
  ready: boolean;
  update: (fn: (s: AppState) => AppState) => void;
};

const StoreCtx = createContext<Ctx | null>(null);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AppState>(defaultState);
  const [ready, setReady] = useState(false);
  const latest = useRef(state);

  useEffect(() => {
    loadState().then((s) => {
      latest.current = s;
      setState(s);
      setReady(true);
    });
  }, []);

  const update = useCallback((fn: (s: AppState) => AppState) => {
    const next = fn(latest.current);
    latest.current = next;
    setState(next);
    saveState(next);
  }, []);

  const value = useMemo(() => ({ state, ready, update }), [state, ready, update]);
  return <StoreCtx.Provider value={value}>{children}</StoreCtx.Provider>;
}

export function useStore() {
  const c = useContext(StoreCtx);
  if (!c) throw new Error('StoreProvider fehlt');
  return c;
}

// ---------- Aktionen ----------

export function toggleItem(s: AppState, list: ListId, itemId: string): AppState {
  const done = doneToday(s, list);
  const next = done.includes(itemId) ? done.filter((d) => d !== itemId) : [...done, itemId];
  return { ...s, checks: { ...s.checks, [list]: { date: today(), done: next } } };
}

export function resetList(s: AppState, list: ListId): AppState {
  return { ...s, checks: { ...s.checks, [list]: { date: today(), done: [] } } };
}

export function setItems(s: AppState, list: ListId, items: Item[]): AppState {
  return { ...s, lists: { ...s.lists, [list]: { ...s.lists[list], items } } };
}

// ---------- Teilen mit Kollegen ----------

const PREFIX = 'DBX1:';

function toB64(str: string) {
  return globalThis.btoa(unescape(encodeURIComponent(str)));
}
function fromB64(b64: string) {
  return decodeURIComponent(escape(globalThis.atob(b64)));
}

export function exportCode(list: Checklist): string {
  return PREFIX + toB64(JSON.stringify({ id: list.id, items: list.items.map((i) => ({ t: i.text, p: i.prio ? 1 : 0, f: i.photo ? 1 : 0, o: i.optional ? 1 : 0 })) }));
}

export function parseCode(text: string): { id: ListId; items: Omit<Item, 'id'>[] } | null {
  const m = text.match(/DBX1:([A-Za-z0-9+/=]+)/);
  if (!m) return null;
  try {
    const data = JSON.parse(fromB64(m[1]));
    if ((data.id === 'open' || data.id === 'close') && Array.isArray(data.items)) {
      const items = data.items
        .map((x: any) => (typeof x === 'string' ? { text: x } : { text: String(x?.t ?? ''), prio: !!x?.p, photo: !!x?.f, optional: !!x?.o }))
        .filter((x: Omit<Item, 'id'>) => x.text.trim());
      return { id: data.id, items };
    }
  } catch {}
  return null;
}
