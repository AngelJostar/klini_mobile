import React, { useCallback, useEffect, useRef, useState } from 'react';
import { directoryMapHtml } from '../domain/directoryMapHtml';
import { DIRECTORY_MAP_ATTRIBUTION_URL, directoryMapNonce, directoryMapPayload, dispatchDirectoryMapEvent, type DirectoryMapCanvasProps } from './DirectoryMapCanvas.types';

export default function DirectoryMapCanvas(props: DirectoryMapCanvasProps) {
  const frame = useRef<HTMLIFrameElement>(null);
  const current = useRef(props);
  useEffect(() => { current.current = props; }, [props]);
  const [nonce] = useState(directoryMapNonce);
  const [html] = useState(() => directoryMapHtml(nonce, props.viewport));
  const payload = JSON.stringify(directoryMapPayload(nonce, props));
  const send = useCallback(() => frame.current?.contentWindow?.postMessage(JSON.parse(payload), '*'), [payload]);
  const sendRef = useRef(send);
  useEffect(() => { sendRef.current = send; }, [send]);
  useEffect(() => {
    const listener = (event: MessageEvent) => {
      if (event.source !== frame.current?.contentWindow) return;
      const value = event.data;
      const handled = dispatchDirectoryMapEvent(value, nonce, current.current, () => { window.open(DIRECTORY_MAP_ATTRIBUTION_URL, '_blank', 'noopener,noreferrer'); });
      if (handled && value.type === 'ready') sendRef.current();
    };
    window.addEventListener('message', listener);
    return () => window.removeEventListener('message', listener);
  }, [nonce]);
  useEffect(() => { sendRef.current(); }, [payload]);
  return <iframe
    ref={frame}
    data-testid="directory-map-frame"
    title={props.accessibilityLabel ?? 'Mapa de médicos'}
    srcDoc={html}
    sandbox="allow-scripts allow-same-origin"
    referrerPolicy="strict-origin-when-cross-origin"
    onLoad={() => sendRef.current()}
    onError={() => current.current.onError?.('No se pudieron cargar las calles del mapa.')}
    style={{ display: 'block', width: '100%', height: '100%', border: 0, background: '#eef1eb' }}
  />;
}
