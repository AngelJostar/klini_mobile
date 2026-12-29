import React, { useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { availableWebView } from './availableWebView';
import { colors } from './ui';
import type { DemoDelivery } from '../domain/delivery';

type Route = Extract<DemoDelivery, { status: 'en-route' }>['route'];
const routes = {
  roma: { x: 64, y: 170, path: 'M64 170 H106 Q112 170 112 164 V116 Q112 110 118 110 H202 Q208 110 208 104 V86 Q208 80 214 80 H256' },
  condesa: { x: 64, y: 80, path: 'M64 80 V134 Q64 140 70 140 H154 Q160 140 160 146 V164 Q160 170 166 170 H250 Q256 170 256 164 V80' },
};

// A self-contained street diagram. Only the two sample routes can reach the renderer.
function mapDocument(route: Route) {
  const { x, y, path } = routes[route];
  return `<!doctype html><html lang="es"><head>
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<style>
html,body,svg{width:100%;height:100%;margin:0;display:block;overflow:hidden;background:#e9eeef}
text{font-family:system-ui,sans-serif;fill:#72868c;font-size:9px;font-weight:500}
.area{font-size:11px;letter-spacing:1.6px;fill:#819099;font-weight:600}
@media(prefers-reduced-motion:no-preference){.pulse{animation:pulse 2.8s ease-in-out infinite;transform-origin:center;transform-box:fill-box}}
@keyframes pulse{0%,100%{transform:scale(.9);opacity:.15}50%{transform:scale(1.12);opacity:.27}}
</style></head><body>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 340 270" preserveAspectRatio="xMidYMid slice" role="img" aria-label="Ruta de ejemplo del mensajero a casa">
<defs>
  <pattern id="blocks" x="16" y="20" width="96" height="60" patternUnits="userSpaceOnUse">
    <rect width="96" height="60" fill="#FCFDFC"/>
    <rect x="2" y="2" width="44" height="26" rx="3" fill="#E8EDEC"/>
    <rect x="50" y="2" width="44" height="26" rx="3" fill="#E6EBEC"/>
    <rect x="2" y="32" width="44" height="26" rx="3" fill="#E6ECEE"/>
    <rect x="50" y="32" width="44" height="26" rx="3" fill="#E9EDEE"/>
    <path d="M25 3V27M51 15H93M14 33V57M51 43H93" stroke="#F3F6F5" stroke-width="1.5"/>
  </pattern>
  <filter id="shadow" x="-60%" y="-60%" width="220%" height="240%">
    <feDropShadow dx="0" dy="2" stdDeviation="2.5" flood-color="#082441" flood-opacity=".23"/>
  </filter>
</defs>
<g transform="rotate(-12 170 135)">
  <rect x="-70" y="-70" width="480" height="420" fill="url(#blocks)"/>
  <g fill="#CBE5D9">
    <rect x="67" y="23" width="88" height="51" rx="7"/>
    <rect x="211" y="114" width="41" height="23" rx="3"/>
    <rect x="262" y="176" width="88" height="50" rx="6"/>
    <path d="M-12 116H56Q61 116 61 121V163Q61 167 56 167H-12Z"/>
  </g>
  <path d="M70 70L112 48L150 28M70 27L112 48L150 70M112 24V73M262 179L306 202L347 179M306 202V226"
    stroke="#EAF6EC" stroke-width="2" fill="none"/>
  <path d="M-50 80H400M-30 170H400M160 -60V350M256 -50V365M-40 240L390 240" stroke="white" stroke-width="8"/>
  <path d="M-30 240H400M160 -50V335" stroke="#DDE4E4" stroke-width="2"/>
  <path d="M-20 292Q65 212 170 211T375 128" fill="none" stroke="#fff" stroke-width="11"/>
  <path d="M-20 292Q65 212 170 211T375 128" fill="none" stroke="#D8E8DC" stroke-width="3"/>
  <g text-anchor="middle">
    <text class="area" x="214" y="32">ROMA NORTE</text>
    <text class="area" x="106" y="252">CONDESA</text>
    <text x="112" y="52" style="fill:#599884">Parque</text>
    <text x="208" y="213">Álvaro Obregón</text>
    <text transform="translate(306 110) rotate(-90)">Orizaba</text>
    <text x="113" y="83">${route === 'roma' ? 'Colima' : ''}</text>
    <text x="183" y="173">${route === 'condesa' ? '' : 'Durango'}</text>
  </g>
  <g stroke-linecap="round" stroke-linejoin="round" fill="none">
    <path d="${path}" stroke="white" stroke-width="9"/>
    <path id="route" d="${path}" stroke="#008E88" stroke-width="5"/>
  </g>
  <g id="destination" transform="translate(256 80) rotate(12)">
    <circle r="6" fill="#082441" stroke="white" stroke-width="2"/>
    <g filter="url(#shadow)">
      <path d="M0 -4L-5 -11A16 16 0 1 1 5 -11Z" fill="#082441"/>
      <path d="M-7 -26L0 -32L7 -26V-19H2V-24H-2V-19H-7Z" stroke="white" stroke-width="1.7" stroke-linejoin="round" fill="none"/>
    </g>
  </g>
  <g id="courier" transform="translate(${x} ${y}) rotate(12)">
    <circle class="pulse" r="29" fill="#00AAA5" opacity=".18"/>
    <circle r="19" fill="#008681" stroke="white" stroke-width="3" filter="url(#shadow)"/>
    <g fill="none" stroke="white" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">
      <circle cx="-7.5" cy="4" r="3.6"/><circle cx="7.5" cy="4" r="3.6"/>
      <path d="M-7.5 4L-3 -3H5L0 4H-7.5M0 4L-4 -6H-6M7.5 4L4 -7H8"/>
    </g>
  </g>
</g></svg></body></html>`;
}

const maps = { roma: { html: mapDocument('roma') }, condesa: { html: mapDocument('condesa') } };

export default function DeliveryMap({ route }: { route: Route }) {
  const [WebView] = useState(availableWebView);
  const [failed, setFailed] = useState(false);
  const label = 'Ruta de entrega simulada del mensajero a tu domicilio en Roma Norte';
  if (Platform.OS !== 'web' && (!WebView || failed)) {
    return <Text style={styles.fallback}>El mapa no está disponible en esta versión de Klini.</Text>;
  }
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label} testID="delivery-map" style={styles.map}>
      {Platform.OS === 'web'
        ? <iframe title={label} tabIndex={-1} sandbox="" srcDoc={maps[route].html} style={{ width: '100%', height: '100%', border: 0 }} />
        : WebView && <WebView source={maps[route]} originWhitelist={['*']} javaScriptEnabled={false}
            onError={() => setFailed(true)} geolocationEnabled={false} allowFileAccess={false} domStorageEnabled={false}
            scrollEnabled={false} showsVerticalScrollIndicator={false} style={styles.canvas} />}
    </View>
  );
}

const styles = StyleSheet.create({
  map: { width: '100%', aspectRatio: 340 / 270, borderRadius: 17, overflow: 'hidden', backgroundColor: '#E9EEEF' },
  canvas: { flex: 1, backgroundColor: 'transparent' },
  fallback: { color: colors.muted, paddingVertical: 12, fontSize: 14 },
});
