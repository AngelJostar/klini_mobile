import test from 'node:test';
import assert from 'node:assert/strict';
import { Script } from 'node:vm';
import { directoryMapHtml } from '../src/domain/directoryMapHtml';
import {
  directoryMapPayload, dispatchDirectoryMapEvent, validDirectoryMapViewport,
  type DirectoryMapCanvasProps, type DirectoryMapMarker, type DirectoryMapViewport,
} from '../src/components/DirectoryMapCanvas.types';

const nonce = 'kliniCanvasBoundary42';
const channel = 'klini-directory-map';
const viewport: DirectoryMapViewport = { latitude: 19.405, longitude: -99.168, zoom: 13 };
const marker: DirectoryMapMarker = { id: 'doctor-demo', name: 'Médico ficticio de prueba', initials: 'MP', avatarColor: '#DDF3EF', latitude: viewport.latitude, longitude: viewport.longitude };
const event = (type: string, values: Record<string, unknown> = {}) => ({ channel, nonce, type, ...values });

function harness() {
  const calls: { type: string; value?: unknown }[] = [];
  const props: DirectoryMapCanvasProps = {
    markers: [marker], viewport,
    onMarkerPress: id => calls.push({ type: 'marker', value: id }),
    onViewportChange: value => calls.push({ type: 'viewport', value }),
    onReady: () => calls.push({ type: 'ready' }),
    onError: value => calls.push({ type: 'error', value }),
    onEscape: () => calls.push({ type: 'escape' }),
  };
  const dispatch = (value: unknown, current = props) => dispatchDirectoryMapEvent(value, nonce, current, () => calls.push({ type: 'attribution' }));
  return { calls, props, dispatch };
}

class MarkerNode {
  attributes: Record<string, string> = {};
  style: Record<string, string> = {};
  children: MarkerNode[] = [];
  parentNode: MarkerNode | null = null;
  className = '';
  classList = { toggle: () => undefined };
  src = '';
  alt = '';
  private text = '';
  private handlers = new Map<string, (() => void)[]>();
  constructor(readonly tagName: string) {}
  get firstChild() { return this.children[0] ?? null; }
  get textContent() { return this.text; }
  set textContent(value: string) { this.replaceChildren(); this.text = value; }
  setAttribute(name: string, value: string) { this.attributes[name] = value; }
  append(...nodes: MarkerNode[]) { for (const node of nodes) { node.parentNode = this; this.children.push(node); } }
  replaceChildren(...nodes: MarkerNode[]) { for (const node of this.children) node.parentNode = null; this.children = []; this.append(...nodes); }
  addEventListener(type: string, handler: () => void) { this.handlers.set(type, [...(this.handlers.get(type) ?? []), handler]); }
  emit(type: string) { for (const handler of this.handlers.get(type) ?? []) handler(); }
}

/** Run the actual document renderer with small DOM/Leaflet adapters, without network or a browser. */
function markerRenderer() {
  const buttons: MarkerNode[] = [];
  const mapNode = new MarkerNode('div');
  const attribution = { addTo() { return this; }, addAttribution: () => undefined };
  const tiles = { addTo() { return this; }, on: () => undefined };
  const map = { setView() { return this; }, on: () => undefined, invalidateSize: () => undefined,
    getCenter: () => ({ lat: viewport.latitude, lng: viewport.longitude }), getZoom: () => viewport.zoom, removeLayer: () => undefined };
  const vmWindow: { parent: { postMessage: () => void }; addEventListener: () => void; KliniDirectoryMap?: { update: (value: unknown) => void } } = {
    parent: { postMessage: () => undefined }, addEventListener: () => undefined,
  };
  const html = directoryMapHtml(nonce, viewport);
  const scripts = [...html.matchAll(new RegExp(`<script nonce="${nonce}">([\\s\\S]*?)<\\/script>`, 'g'))];
  new Script(scripts[1][1]).runInNewContext({
    window: vmWindow, setTimeout, clearTimeout,
    document: { body: new MarkerNode('body'), addEventListener: () => undefined,
      createElement: (tag: string) => new MarkerNode(tag), createElementNS: (_namespace: string, tag: string) => new MarkerNode(tag),
      getElementById: () => mapNode, querySelector: () => new MarkerNode('a') },
    L: { map: () => map, control: { attribution: () => attribution }, tileLayer: () => tiles,
      divIcon: (options: { html: MarkerNode }) => options,
      marker: (_position: unknown, options: { icon: { html: MarkerNode } }) => ({
        addTo() { buttons.push(options.icon.html); return this; }, setLatLng: () => undefined, setZIndexOffset: () => undefined,
      }) },
  });
  assert.ok(vmWindow.KliniDirectoryMap, 'map renderer initialized');
  const api = vmWindow.KliniDirectoryMap;
  return { button: () => buttons[0], update: (entry: DirectoryMapMarker) => api.update(event('update', { markers: [entry], viewport })) };
}

test('map IPC rejects forged channels, nonces, shapes and unknown event types without callbacks', () => {
  const { calls, dispatch } = harness();
  for (const value of [null, undefined, false, 42, 'ready', [], {},
    event('marker', { channel: 'another-map', id: marker.id }),
    event('marker', { nonce: 'other-instance', id: marker.id }),
    event('ready', { nonce: '' }), event('open-patient-record'),
    event('escape', { nonce: 'other-instance' }),
  ]) assert.equal(dispatch(value), false);
  assert.deepEqual(calls, []);
});

test('map selection accepts only a marker still present in the current filtered results', () => {
  const { calls, props, dispatch } = harness();
  for (const id of ['', 'different-doctor', 42, null]) assert.equal(dispatch(event('marker', { id })), false);
  assert.equal(dispatch(event('marker', { id: marker.id })), true);
  assert.deepEqual(calls, [{ type: 'marker', value: marker.id }]);
  assert.equal(dispatch(event('marker', { id: marker.id }), { ...props, markers: [] }), false);
  assert.equal(calls.length, 1);
});

test('map viewport events require finite numbers within latitude, longitude and zoom bounds', () => {
  const { calls, dispatch } = harness();
  const invalid = [null, {}, [], { ...viewport, latitude: NaN }, { ...viewport, latitude: Infinity },
    { ...viewport, longitude: -Infinity }, { ...viewport, zoom: NaN }, { ...viewport, latitude: 85.001 },
    { ...viewport, latitude: -85.001 }, { ...viewport, longitude: 180.001 }, { ...viewport, longitude: -180.001 },
    { ...viewport, zoom: 2.999 }, { ...viewport, zoom: 18.001 }, { ...viewport, zoom: '13' },
  ];
  for (const value of invalid) {
    assert.equal(validDirectoryMapViewport(value), false);
    assert.equal(dispatch(event('viewport', { viewport: value })), false);
  }
  assert.equal(calls.length, 0);
  for (const value of [{ latitude: -85, longitude: -180, zoom: 3 }, { latitude: 85, longitude: 180, zoom: 18 }, viewport]) {
    assert.equal(validDirectoryMapViewport(value), true);
    assert.equal(dispatch(event('viewport', { viewport: value })), true);
  }
  assert.deepEqual(calls.map(call => call.type), ['viewport', 'viewport', 'viewport']);
});

test('map lifecycle and attribution events invoke only their intended callbacks and redact remote errors', () => {
  const { calls, dispatch } = harness();
  assert.equal(dispatch(event('ready')), true);
  assert.equal(dispatch(event('error', { message: 'private transport payload must not be displayed' })), true);
  assert.equal(dispatch(event('attribution', { url: 'https://untrusted.example/other' })), true);
  assert.equal(dispatch(event('escape')), true);
  assert.deepEqual(calls, [
    { type: 'ready' },
    { type: 'error', value: 'No se pudieron cargar las calles del mapa.' },
    { type: 'attribution' },
    { type: 'escape' },
  ]);
});

test('outbound map payload excludes callbacks and unrelated application data without mutating inputs', () => {
  const { props } = harness();
  Object.freeze(marker); Object.freeze(viewport); Object.freeze(props.markers);
  const input = { ...props, unrelatedPatientData: 'must-not-leave-the-parent', privateRuntimeToken: 'not-a-real-token' };
  const serialized = JSON.stringify(directoryMapPayload(nonce, input));
  const decoded = JSON.parse(serialized);
  assert.equal(serialized.includes(input.unrelatedPatientData), false);
  assert.equal(serialized.includes(input.privateRuntimeToken), false);
  assert.equal('onMarkerPress' in decoded, false);
  assert.equal('onViewportChange' in decoded, false);
  assert.deepEqual(decoded.markers, [marker]);
  assert.deepEqual(decoded.viewport, viewport);
  assert.equal(decoded.nonce, nonce);
  assert.equal(decoded.channel, channel);
  assert.equal(decoded.type, 'update');
});

test('hospital markers preserve their rendering kind and use the same filtered selection boundary', () => {
  const { props, calls, dispatch } = harness();
  const hospital: DirectoryMapMarker = { ...marker, id: 'hospital-demo', name: 'Hospital de prueba', kind: 'hospital' };
  const current = { ...props, markers: [hospital] };
  const decoded = JSON.parse(JSON.stringify(directoryMapPayload(nonce, current)));
  assert.equal(decoded.markers[0].kind, 'hospital');
  assert.equal(dispatch(event('marker', { id: marker.id }), current), false);
  assert.equal(dispatch(event('marker', { id: hospital.id }), current), true);
  assert.deepEqual(calls, [{ type: 'marker', value: hospital.id }]);
});

test('hospital renderer displays local raster logos and falls back to a building after a decode error', () => {
  const runtime = markerRenderer();
  const logo = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a7t8AAAAASUVORK5CYII=';
  const hospital: DirectoryMapMarker = { ...marker, kind: 'hospital', name: 'Hospital de prueba', caption: '<b>Hospital</b>', photoUri: logo };
  runtime.update(hospital);
  const button = runtime.button(), portrait = button.children[0], image = portrait.firstChild;
  assert.equal(image?.tagName, 'img');
  assert.equal(image?.src, logo);
  assert.equal(button.attributes['aria-label'], 'Ver Hospital de prueba');
  assert.equal(button.children[1].textContent, '<b>Hospital</b>');
  assert.equal(button.children[1].children.length, 0, 'caption stays text rather than markup');
  image?.emit('error');
  assert.equal(portrait.firstChild?.tagName, 'svg');
  assert.equal(portrait.firstChild?.attributes['aria-hidden'], 'true');
  assert.equal(runtime.button(), button, 'fallback keeps the existing marker and interactions');
});

test('hospital renderer rejects remote and SVG image sources and ignores stale image errors', () => {
  const runtime = markerRenderer();
  const hospital: DirectoryMapMarker = { ...marker, kind: 'hospital' };
  for (const photoUri of [undefined, 'https://untrusted.example/logo.png', 'data:image/svg+xml;base64,PHN2Zz4=', 'data:image/png;base64,not valid']) {
    runtime.update({ ...hospital, photoUri });
    assert.equal(runtime.button().children[0].firstChild?.tagName, 'svg');
  }
  runtime.update({ ...hospital, photoUri: 'data:image/png;base64,AAAA' });
  const portrait = runtime.button().children[0], oldImage = portrait.firstChild;
  runtime.update({ ...hospital, photoUri: 'data:image/png;base64,BBBB' });
  oldImage?.emit('error');
  assert.equal(portrait.firstChild?.tagName, 'img');
  assert.equal(portrait.firstChild?.src, 'data:image/png;base64,BBBB');
  runtime.update({ ...marker, initials: 'MP' });
  assert.equal(portrait.textContent, 'MP', 'doctor initials fallback is preserved');
});

test('public clinic captions and group sizes refresh on the same map marker', () => {
  const runtime = markerRenderer();
  runtime.update({ ...marker, kind: 'clinic', initials: '+', caption: 'Prohogar' });
  const button = runtime.button();
  assert.equal(button.children[0].textContent, '+');
  assert.equal(button.children[1].textContent, 'Prohogar');
  runtime.update({ ...marker, kind: 'cluster', initials: '4' });
  runtime.update({ ...marker, kind: 'cluster', initials: '3' });
  assert.equal(button.children[0].textContent, '3');
  assert.equal(button.children[1].textContent, '');
});

test('generated local map document rejects nonce injection and preserves executable script syntax', () => {
  assert.throws(() => directoryMapHtml('bad\"><script>alert(1)</script>', viewport), /inválido/);
  const html = directoryMapHtml(nonce, viewport);
  const blocks = [...html.matchAll(new RegExp(`<script nonce="${nonce}">([\\s\\S]*?)<\\/script>`, 'g'))];
  assert.equal(blocks.length, 2);
  for (const [, source] of blocks) assert.doesNotThrow(() => new Script(source));
});
