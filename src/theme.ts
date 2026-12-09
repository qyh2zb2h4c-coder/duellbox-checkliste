// Farben im Duellbox-Stil (aus dem Webauftritt duellbox.com übernommen).
export const colors = {
  bg: '#000000',
  surface: '#121212',
  surfaceHi: '#1F1F1F',
  border: '#2E2E2E',
  text: '#FFFFFF',
  textDim: '#9B9B9B',
  violet: '#7122FA', // Duellbox Primärfarbe
  pink: '#FF1493', // Duellbox Sekundärfarbe
  accent: '#7122FA',
  accentText: '#FFFFFF',
  success: '#2EE59D',
  danger: '#FF3B5C',
  open: '#7122FA',
  close: '#FF1493',
};

export const gradient = [colors.violet, colors.pink] as const;

export const radius = { s: 10, m: 16, l: 24, xl: 32 };
export const space = (n: number) => n * 4;

// Überschriften wie auf der Webseite: breit, fett, Großbuchstaben (Eurostile-Anmutung).
export const font = {
  display: { fontSize: 32, fontWeight: '900' as const, letterSpacing: 1.5, textTransform: 'uppercase' as const },
  title: { fontSize: 20, fontWeight: '800' as const, letterSpacing: 0.6, textTransform: 'uppercase' as const },
  body: { fontSize: 17, fontWeight: '600' as const },
  small: { fontSize: 13, fontWeight: '600' as const, letterSpacing: 0.3 },
  label: { fontSize: 12, fontWeight: '800' as const, letterSpacing: 2.4, textTransform: 'uppercase' as const },
};
