import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Linking, StyleSheet, Text, UIManager, View } from 'react-native';
import type { WebView as WebViewType } from 'react-native-webview';
import { directoryMapHtml } from '../domain/directoryMapHtml';
import { DIRECTORY_MAP_ATTRIBUTION_URL, directoryMapNonce, directoryMapPayload, dispatchDirectoryMapEvent, type DirectoryMapCanvasProps } from './DirectoryMapCanvas.types';
import { colors, Icon } from './ui';

function availableWebView(): typeof WebViewType | null {
  try {
    if (!UIManager.getViewManagerConfig('RNCWebView')) return null;
    // Older installed native binaries do not contain this optional view manager.
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- Resolve only after the installed native view manager is available.
    return (require('react-native-webview') as typeof import('react-native-webview')).WebView;
  } catch { return null; }
}

export default function DirectoryMapCanvas(props: DirectoryMapCanvasProps) {
  const [WebView] = useState(availableWebView);
  const current = useRef(props);
  useEffect(() => { current.current = props; }, [props]);
  const view = useRef<React.ComponentRef<typeof WebViewType>>(null);
  const ready = useRef(false);
  const [nonce] = useState(directoryMapNonce);
  const [source] = useState(() => ({ html: directoryMapHtml(nonce, props.viewport), baseUrl: 'https://klini.us/' }));
  const payload = JSON.stringify(directoryMapPayload(nonce, props)).replace(/</g, '\\u003c');
  const send = useCallback(() => view.current?.injectJavaScript(`window.KliniDirectoryMap&&window.KliniDirectoryMap.update(${payload});true;`), [payload]);
  const sendRef = useRef(send);
  useEffect(() => { sendRef.current = send; }, [send]);
  useEffect(() => {
    if (!WebView) current.current.onError?.('El mapa necesita una versión actualizada de Klini.');
  }, [WebView]);
  useEffect(() => { if (ready.current) sendRef.current(); }, [payload]);
  if (!WebView) return <View testID="directory-map-unavailable" style={s.unavailable}><Icon name="map-outline" color={colors.tealDark} size={30} /><Text style={s.description}>El mapa necesita una versión actualizada de Klini.</Text></View>;
  return <WebView
    ref={view}
    testID="directory-map-frame"
    accessibilityLabel={props.accessibilityLabel}
    source={source}
    originWhitelist={['*']}
    applicationNameForUserAgent="KliniMobile/1.0 (+https://klini.us)"
    javaScriptEnabled
    javaScriptCanOpenWindowsAutomatically={false}
    setSupportMultipleWindows={false}
    domStorageEnabled={false}
    sharedCookiesEnabled={false}
    thirdPartyCookiesEnabled={false}
    allowFileAccess={false}
    allowFileAccessFromFileURLs={false}
    allowUniversalAccessFromFileURLs={false}
    mixedContentMode="never"
    geolocationEnabled={false}
    cacheEnabled
    cacheMode="LOAD_DEFAULT"
    scrollEnabled={false}
    bounces={false}
    overScrollMode="never"
    showsHorizontalScrollIndicator={false}
    showsVerticalScrollIndicator={false}
    automaticallyAdjustContentInsets={false}
    onShouldStartLoadWithRequest={request => request.url === 'about:blank' || request.url === 'about:srcdoc' || request.url === source.baseUrl}
    onMessage={event => {
      if (event.nativeEvent.data.length > 10000) return;
      try {
        const value = JSON.parse(event.nativeEvent.data);
        const handled = dispatchDirectoryMapEvent(value, nonce, current.current, () => { void Linking.openURL(DIRECTORY_MAP_ATTRIBUTION_URL).catch(() => current.current.onError?.('No se pudo abrir la atribución del mapa.')); });
        if (handled && value.type === 'ready' && !ready.current) { ready.current = true; sendRef.current(); }
      } catch { /* Ignore messages outside the validated map protocol. */ }
    }}
    onLoadEnd={() => sendRef.current()}
    onError={() => current.current.onError?.('No se pudieron cargar las calles del mapa.')}
    onContentProcessDidTerminate={() => current.current.onError?.('No se pudieron cargar las calles del mapa.')}
    onRenderProcessGone={() => current.current.onError?.('No se pudieron cargar las calles del mapa.')}
    style={s.canvas}
    containerStyle={s.canvas}
  />;
}

const s = StyleSheet.create({
  canvas: { flex: 1, backgroundColor: '#eef1eb' },
  unavailable: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 25, backgroundColor: '#f0f6f4' },
  description: { color: colors.muted, fontSize: 13, lineHeight: 20, textAlign: 'center' },
});
