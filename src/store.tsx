import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

export type ListId = 'open' | 'close';
export type Item = { id: string; text: string };
export type Checklist = { id: ListId; title: string; items: Item[] };
export type Shift = { id: string; start: number; end: number; notificationIds: string[] };
export type Settings = {
  address: string;
  latitude: number | null;
  longitude: number | null;
  radius: number;
  geofenceEnabled: boolean;
  remindBeforeMinutes: number;
  clockiUrl: string;
};
export type AppState = {
  lists: Record<ListId, Checklist>;
  // pro Liste: Datum (YYYY-MM-DD) und erledigte Punkte an diesem Tag
  checks: Record<ListId, { date: string; done: string[] }>;
  shifts: Shift[];
  settings: Settings;
  lastGeofenceNotice: Record<string, number>;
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
  },
  lastGeofenceNotice: {},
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
    };
  } catch {
    return defaultState();
  }
}

export async function saveState(s: AppState) {
  await AsyncStorage.setItem(KEY, JSON.stringify(s));
}

/** Erledigte Punkte für heute (alte Tage zählen nicht mehr). */
export function doneToday(s: AppState, id: ListId): string[] {
  const c = s.checks[id];
  if (!c || c.date !== today()) return [];
  const valid = new Set(s.lists[id].items.map((i) => i.id));
  return c.done.filter((d) => valid.has(d));
}

export function isComplete(s: AppState, id: ListId) {
  const n = s.lists[id].items.length;
  return n > 0 && doneToday(s, id).length >= n;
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
  return PREFIX + toB64(JSON.stringify({ id: list.id, items: list.items.map((i) => i.text) }));
}

export function parseCode(text: string): { id: ListId; items: string[] } | null {
  const m = text.match(/DBX1:([A-Za-z0-9+/=]+)/);
  if (!m) return null;
  try {
    const data = JSON.parse(fromB64(m[1]));
    if ((data.id === 'open' || data.id === 'close') && Array.isArray(data.items)) {
      return { id: data.id, items: data.items.filter((x: unknown) => typeof x === 'string' && x.trim()) };
    }
  } catch {}
  return null;
}
