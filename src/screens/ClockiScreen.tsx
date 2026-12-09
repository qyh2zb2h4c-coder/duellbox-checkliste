import React, { useRef, useState } from 'react';
import { Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import { useStore } from '../store';
import { colors, font, radius, space } from '../theme';

// Wird vor dem Laden von Clocki eingeschleust: protokolliert, welche Adressen Clocki
// für seine Daten aufruft. Zugangsdaten werden nie mitgeschickt:
// keine Request-Header, keine Request-Bodies (z.B. Login), sensible Felder werden geschwärzt.
const SPY = `
(function () {
  if (window.__dbxSpy) return; window.__dbxSpy = true;
  var SENS = /(token|passw|secret|auth|session|cookie|jwt|refresh|bearer|apikey|api_key|pin)/i;
  function clean(v, depth) {
    if (depth > 6) return '…';
    if (Array.isArray(v)) return v.slice(0, 8).map(function (x) { return clean(x, depth + 1); });
    if (v && typeof v === 'object') {
      var o = {};
      Object.keys(v).forEach(function (k) { o[k] = SENS.test(k) ? '***' : clean(v[k], depth + 1); });
      return o;
    }
    if (typeof v === 'string' && v.length > 40 && /^ey[A-Za-z0-9_-]+\\./.test(v)) return '***';
    return v;
  }
  function cleanUrl(u) {
    try { var x = new URL(u, location.href); x.searchParams.forEach(function (val, key) { if (SENS.test(key)) x.searchParams.set(key, '***'); }); return x.toString(); } catch (e) { return String(u); }
  }
  function send(method, url, status, text) {
    var body;
    try { body = clean(JSON.parse(text), 0); } catch (e) { body = '(kein JSON, ' + (text ? text.length : 0) + ' Zeichen)'; }
    if (/login|auth|token/i.test(url)) body = '(Login-Antwort ausgeblendet)';
    window.ReactNativeWebView.postMessage(JSON.stringify({ t: Date.now(), method: method, url: cleanUrl(url), status: status, body: body }));
  }
  var of = window.fetch;
  window.fetch = function (input, init) {
    var url = typeof input === 'string' ? input : (input && input.url) || '';
    var method = (init && init.method) || (input && input.method) || 'GET';
    return of.apply(this, arguments).then(function (res) {
      try { res.clone().text().then(function (t) { send(method, url, res.status, t); }); } catch (e) {}
      return res;
    });
  };
  var oo = XMLHttpRequest.prototype.open, os = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.open = function (m, u) { this.__m = m; this.__u = u; return oo.apply(this, arguments); };
  XMLHttpRequest.prototype.send = function () {
    var x = this;
    x.addEventListener('load', function () { try { send(x.__m, x.__u, x.status, typeof x.response === 'string' ? x.response : x.responseText); } catch (e) {} });
    return os.apply(this, arguments);
  };
})();
true;
`;

type Entry = { t: number; method: string; url: string; status: number; body: unknown };

export function ClockiScreen({ onBack }: { onBack: () => void }) {
  const { state } = useStore();
  const insets = useSafeAreaInsets();
  const log = useRef<Entry[]>([]);
  const [count, setCount] = useState(0);

  const share = async () => {
    const text = JSON.stringify(
      { hinweis: 'Clocki-Protokoll aus der Duellbox-App (ohne Zugangsdaten)', eintraege: log.current.slice(-60) },
      null,
      1,
    );
    await Share.share({ message: text });
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={[styles.header, { paddingTop: insets.top + space(2) }]}>
        <Pressable onPress={onBack} hitSlop={16} style={{ width: 32, height: 44, justifyContent: 'center' }}>
          <Text style={{ color: colors.text, fontSize: 28, fontWeight: '300' }}>‹</Text>
        </Pressable>
        <Text style={[font.title, { color: colors.text, flex: 1 }]}>Clocki</Text>
        <Pressable onPress={share} style={styles.share}>
          <Text style={[font.small, { color: colors.text, fontWeight: '900' }]}>Protokoll teilen ({count})</Text>
        </Pressable>
      </View>
      <Text style={[font.small, { color: colors.textDim, paddingHorizontal: space(5), paddingBottom: space(2) }]}>
        Einloggen, den Reiter „Schichten“ öffnen und eine Woche weiter blättern. Danach „Protokoll teilen“ antippen und an Claude schicken.
      </Text>
      <WebView
        source={{ uri: state.settings.clockiUrl }}
        injectedJavaScriptBeforeContentLoaded={SPY}
        onMessage={(e) => {
          try {
            log.current.push(JSON.parse(e.nativeEvent.data));
            setCount(log.current.length);
          } catch {}
        }}
        sharedCookiesEnabled
        style={{ flex: 1, backgroundColor: '#fff' }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: space(5), paddingBottom: space(2), gap: space(3) },
  share: { backgroundColor: colors.violet, borderRadius: radius.m, paddingHorizontal: space(3), paddingVertical: space(2) },
});
