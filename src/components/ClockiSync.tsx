import React, { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { WebView } from 'react-native-webview';
import { cancelShift, scheduleShift } from '../background';
import { Shift, newId, useStore } from '../store';

// Läuft unsichtbar im Hintergrund der App. Lädt Clocki mit der gespeicherten Anmeldung
// (die bleibt in der Clocki-Seite auf dem Handy) und liest nur die eigenen veröffentlichten Schichten.
// Zugangsdaten verlassen das Handy nie und werden von der App nicht gespeichert.
const SYNC = `
(function () {
  if (window.__dbxSync) return; window.__dbxSync = true;
  var st = { base: null, key: null, auth: null, emp: null, done: false };
  function post(o) { window.ReactNativeWebView.postMessage(JSON.stringify(o)); }
  function hdr(h, name) {
    if (!h) return null;
    if (typeof h.get === 'function') return h.get(name);
    for (var k in h) if (k.toLowerCase() === name) return h[k];
    return null;
  }
  function ymd(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function tryFetch() {
    if (st.done || !st.base || !st.key || !st.auth || !st.emp) return;
    st.done = true;
    var from = new Date(); var to = new Date(); to.setDate(to.getDate() + 35);
    var url = st.base + '/rest/v1/shift_plans?select=id,shift_date,start_time,end_time,status&employee_id=eq.' + st.emp +
      '&status=eq.published&shift_date=gte.' + ymd(from) + '&shift_date=lte.' + ymd(to) + '&order=shift_date.asc,start_time.asc';
    of(url, { headers: { apikey: st.key, Authorization: st.auth, Accept: 'application/json' } })
      .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); })
      .then(function (x) { post(x.ok && Array.isArray(x.j) ? { type: 'shifts', rows: x.j } : { type: 'error', msg: 'HTTP-Fehler' }); })
      .catch(function (e) { post({ type: 'error', msg: String(e) }); });
  }
  var of = window.fetch;
  window.fetch = function (input, init) {
    try {
      var url = typeof input === 'string' ? input : (input && input.url) || '';
      var h = (init && init.headers) || (input && input.headers);
      var m = url.match(/^(https:\\/\\/[a-z0-9]+\\.supabase\\.co)\\/rest\\/v1\\//);
      if (m) {
        st.base = m[1];
        st.key = st.key || hdr(h, 'apikey');
        var a = hdr(h, 'authorization');
        if (a && a !== 'Bearer ' + st.key) st.auth = a;
        var e = url.match(/employee_id=eq\\.([0-9a-f-]{36})/);
        if (e && /shift_plans|stamps/.test(url)) st.emp = e[1];
        setTimeout(tryFetch, 0);
      }
    } catch (err) {}
    return of.apply(this, arguments);
  };
  setTimeout(function () { if (!st.done) post({ type: 'nologin' }); }, 25000);
})();
true;
`;

const toTime = (date: string, hms: string) => {
  const [y, mo, d] = date.split('-').map(Number);
  const [h, mi] = hms.split(':').map(Number);
  return new Date(y, mo - 1, d, h, mi).getTime();
};

/** Unsichtbarer Abgleich. `nonce` ändern, um neu zu synchronisieren. */
export function ClockiSync({ nonce }: { nonce: number }) {
  const { state, update } = useStore();
  const [active, setActive] = useState(true);
  const latest = useRef(state);
  latest.current = state;

  useEffect(() => {
    setActive(true);
  }, [nonce]);

  const onMessage = async (raw: string) => {
    let msg: any;
    try {
      msg = JSON.parse(raw);
    } catch {
      return;
    }
    if (msg.type === 'shifts') {
      const rows: { id: string; shift_date: string; start_time: string; end_time: string }[] = msg.rows;
      const s = latest.current;
      const now = Date.now();
      const incoming = new Map(rows.map((r) => [r.id, r]));
      const keep: Shift[] = [];
      // bisherige Clocki-Schichten: entfernte/geänderte löschen
      for (const sh of s.shifts) {
        if (!sh.clockiId) {
          keep.push(sh);
          continue;
        }
        const r = incoming.get(sh.clockiId);
        if (r && sh.start === toTime(r.shift_date, r.start_time)) {
          keep.push(sh);
          incoming.delete(sh.clockiId);
        } else if (sh.end > now) {
          await cancelShift(sh);
        }
      }
      for (const r of incoming.values()) {
        const start = toTime(r.shift_date, r.start_time);
        let end = toTime(r.shift_date, r.end_time);
        if (end <= start) end += 86_400_000;
        if (end < now) continue;
        // manuelle Schicht zur gleichen Zeit ersetzen
        const dup = keep.findIndex((x) => !x.clockiId && Math.abs(x.start - start) < 60_000);
        if (dup >= 0) {
          await cancelShift(keep[dup]);
          keep.splice(dup, 1);
        }
        const sh: Shift = { id: newId(), start, end, notificationIds: [], clockiId: r.id };
        sh.notificationIds = await scheduleShift(sh, s.settings.remindBeforeMinutes);
        keep.push(sh);
      }
      update((st) => ({ ...st, shifts: keep, clockiSync: { at: Date.now(), status: 'ok', count: rows.length } }));
      setActive(false);
    } else if (msg.type === 'nologin' || msg.type === 'error') {
      update((st) => ({ ...st, clockiSync: { ...st.clockiSync, at: Date.now(), status: msg.type } }));
      setActive(false);
    }
  };

  if (!active) return null;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', width: 1, height: 1, opacity: 0, left: -10, top: -10 }}>
      <WebView
        key={nonce}
        source={{ uri: state.settings.clockiUrl }}
        injectedJavaScriptBeforeContentLoaded={SYNC}
        onMessage={(e) => onMessage(e.nativeEvent.data)}
        sharedCookiesEnabled
      />
    </View>
  );
}
