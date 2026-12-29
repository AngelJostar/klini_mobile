import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import Module, { createRequire } from 'node:module';
import test, { beforeEach } from 'node:test';

const platform = { OS: 'android' };
const contents = new Map<string, Buffer>();
const limit = 2 * 1024 * 1024;
const provider = 'content://documents/123';
const photo = 'file:///cache/ImagePicker/ba73f7a1-ed13-4201-a5e2-ec1f0934abb2.jpg';
const pdf = 'file:///cache/DocumentPicker/ba73f7a1-ed13-4201-a5e2-ec1f0934abb2.pdf';
let granted = true;
let selected: Record<string, unknown> | null;
let failCopy = false;
const calls: string[] = [];

class LocalPath {
  uri: string;
  constructor(root: string | LocalPath, name?: string) {
    const uri = typeof root === 'string' ? root : root.uri;
    this.uri = name ? `${uri}/${name}` : uri;
  }
  create() {}
  get exists() { return contents.has(this.uri); }
  get size() { return contents.get(this.uri)?.length ?? 0; }
  delete() { contents.delete(this.uri); }
  async copy(target: LocalPath) {
    contents.set(target.uri, contents.get(this.uri)!);
    if (failCopy) throw new Error('native provider failure');
  }
  open() {
    return { readBytes: async (size: number) => contents.get(this.uri)!.subarray(0, size), close() {} };
  }
}

// Exercise the public service with isolated native modules, without touching any device files.
function loadService() {
  const require = createRequire(import.meta.url);
  const choose = (mode: string) => async () => {
    calls.push(mode);
    return selected ? { canceled: false, assets: [selected] } : { canceled: true, assets: null };
  };
  const modules = {
    'react-native': { Platform: platform },
    'expo-asset': { Asset: { fromModule: (localUri: string) => ({ downloadAsync: async () => ({ localUri }) }) } },
    'expo-file-system': {
      File: LocalPath, Directory: LocalPath, FileMode: { ReadOnly: 'r' },
      Paths: { document: 'file:///documents', cache: 'file:///cache' },
    },
    'expo-sharing': {},
    'expo-document-picker': { getDocumentAsync: choose('pdf') },
    'expo-image-picker': {
      requestCameraPermissionsAsync: async () => { calls.push('permission'); return { granted }; },
      launchCameraAsync: choose('camera'), launchImageLibraryAsync: choose('photo'), CameraType: { back: 'back' },
    },
  };
  const paths = Object.keys(modules).map(id => require.resolve(id));
  const previous = paths.map(path => require.cache[path]);
  try {
    Object.values(modules).forEach((exports, index) => {
      require.cache[paths[index]] = Object.assign(new Module(paths[index]), { loaded: true, exports });
    });
    return require('../src/services/files') as typeof import('../src/services/files');
  } finally {
    paths.forEach((path, index) => {
      if (previous[index]) require.cache[path] = previous[index];
      else delete require.cache[path];
    });
  }
}
const { pickClinicalAttachment, retainClinicalAttachment, discardClinicalAttachment, sampleClinicalAttachment, pickAttachment } = loadService();

beforeEach(() => {
  contents.clear();
  calls.length = 0;
  selected = null;
  granted = true;
  failCopy = false;
  platform.OS = 'android';
});

test('canceling a picker or denying camera access leaves no draft', async () => {
  for (const mode of ['photo', 'pdf', 'camera'] as const) assert.equal(await pickClinicalAttachment(mode), null);
  granted = false;
  await assert.rejects(pickClinicalAttachment('camera'), /acceso a la cámara/);
  assert.deepEqual(calls, ['photo', 'pdf', 'permission', 'camera', 'permission']);
  assert.equal(contents.size, 0);
});

test('only the original pending draft releases a private copy, never a provider or a retained file', async () => {
  contents.set(provider, Buffer.from('%PDF-1.4'));
  selected = { uri: provider, name: 'estudio.pdf' };
  const draft = await pickClinicalAttachment('pdf');
  assert.ok(draft);
  assert.match(draft.uri, /^file:\/\/\/documents\/attachments\//);
  assert.equal(draft.mimeType, 'application/pdf');
  discardClinicalAttachment({ ...draft });
  assert.ok(contents.has(draft.uri));
  discardClinicalAttachment(draft);
  discardClinicalAttachment(draft);
  assert.deepEqual([...contents.keys()], [provider]);
  const saved = await pickClinicalAttachment('pdf');
  assert.ok(saved);
  retainClinicalAttachment(saved);
  discardClinicalAttachment(saved);
  assert.ok(contents.has(saved.uri));
  const other = await pickAttachment();
  assert.ok(other);
  discardClinicalAttachment(other);
  assert.ok(contents.has(other.uri));
});

test('unknown sizes, partial copies and invalid PDFs leave only the Android original', async () => {
  selected = { uri: provider, name: 'prueba.pdf' };
  for (const [data, message] of [[Buffer.alloc(limit + 1), /2 MB/], [Buffer.alloc(0), /vacío/], [Buffer.from('texto'), /PDF válido/]] as const) {
    contents.set(provider, data);
    await assert.rejects(pickClinicalAttachment('pdf'), message);
    assert.deepEqual([...contents.keys()], [provider]);
  }
  failCopy = true;
  await assert.rejects(pickClinicalAttachment('pdf'), /No se pudo guardar/);
  assert.deepEqual([...contents.keys()], [provider]);
});

test('camera checks the actual compressed file and releases its cache copy', async () => {
  contents.set(photo, Buffer.alloc(limit));
  selected = { uri: photo, mimeType: 'image/jpeg', fileSize: limit + 50 };
  const draft = await pickClinicalAttachment('camera');
  assert.ok(draft);
  assert.deepEqual([...contents.keys()], [draft.uri]);
  discardClinicalAttachment(draft);
  assert.equal(contents.size, 0);
  platform.OS = 'ios';
  contents.set(pdf, Buffer.from('fake PDF'));
  selected = { uri: pdf, name: 'prueba.pdf' };
  await assert.rejects(pickClinicalAttachment('pdf'), /PDF válido/);
  assert.equal(contents.size, 0);
});

test('gallery preserves the selected file and rejects unsupported selections without requesting camera access', async () => {
  const uri = 'file:///pictures/documento.png';
  contents.set(uri, Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  selected = { uri, fileName: 'documento.png', mimeType: 'image/png' };
  const draft = await pickClinicalAttachment('photo');
  assert.ok(draft);
  assert.equal(draft.name, 'documento.png');
  assert.equal(draft.mimeType, 'image/png');
  discardClinicalAttachment(draft);
  selected = { uri, mimeType: 'video/mp4' };
  await assert.rejects(pickClinicalAttachment('photo'), /imagen compatible/);
  selected = { uri: 'https://example.invalid/file.jpg', mimeType: 'image/jpeg' };
  await assert.rejects(pickClinicalAttachment('photo'), /archivo local/);
  assert.deepEqual([...contents.keys()], [uri]);
  assert.deepEqual(calls, ['photo', 'photo', 'photo']);
});

test('the bundled sample and its bytes survive draft disposal', async () => {
  const require = createRequire(import.meta.url);
  const path = require.resolve('../assets/clinical-sample.pdf');
  const original = require.cache[path];
  const uri = 'file:///bundle/clinical-sample.pdf';
  contents.set(uri, readFileSync(path));
  require.cache[path] = Object.assign(new Module(path), { loaded: true, exports: uri });
  try {
    const draft = await sampleClinicalAttachment();
    assert.equal(draft.name, 'Perfil de lípidos.pdf');
    assert.equal(draft.mimeType, 'application/pdf');
    assert.deepEqual(contents.get(draft.uri), readFileSync(path));
    discardClinicalAttachment(draft);
    assert.deepEqual([...contents.keys()], [uri]);
  } finally {
    if (original) require.cache[path] = original;
    else delete require.cache[path];
  }
});

test('web keeps a data URL, revokes transient blob URLs and skips native camera permissions', async () => {
  platform.OS = 'web';
  const original = Object.getOwnPropertyDescriptor(globalThis, 'FileReader');
  class Reader {
    result = '';
    onload?: () => void;
    async readAsDataURL(blob: Blob) {
      this.result = `data:${blob.type};base64,${Buffer.from(await blob.arrayBuffer()).toString('base64')}`;
      this.onload?.();
    }
  }
  Object.defineProperty(globalThis, 'FileReader', { value: Reader, configurable: true });
  try {
    const file = new File(['%PDF-1.4'], 'archivo.pdf');
    const url = URL.createObjectURL(file);
    selected = { file, uri: url, name: file.name };
    const result = await pickClinicalAttachment('pdf');
    assert.equal(result?.uri, 'data:application/pdf;base64,JVBERi0xLjQ=');
    await assert.rejects(fetch(url));
    const oversized = new File([Buffer.alloc(limit + 1)], 'foto.png', { type: 'image/png' });
    const imageUrl = URL.createObjectURL(oversized);
    selected = { uri: imageUrl, file: oversized };
    await assert.rejects(pickClinicalAttachment('camera'), /2 MB/);
    await assert.rejects(fetch(imageUrl));
    assert.deepEqual(calls, ['pdf', 'camera']);
    assert.equal(contents.size, 0);
  } finally {
    if (original) Object.defineProperty(globalThis, 'FileReader', original);
    else Reflect.deleteProperty(globalThis, 'FileReader');
  }
});
