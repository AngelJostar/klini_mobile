import assert from 'node:assert/strict';
import test from 'node:test';
import { getPublicFacilities } from '../src/domain/publicFacilities';
import { DEFAULT_PUBLIC_STATE, filterPublicFacilities, fitFacilities, publicMapGroups } from '../src/domain/publicNetwork';
import { validDirectoryMapViewport } from '../src/components/DirectoryMapCanvas.types';

const units = getPublicFacilities();
const phone = { width: 320, height: 318 };

test('the public directory filters by type, state, text, postal code and CLUES', () => {
  const search = (term: string) => filterPublicFacilities(units, 'clinic', DEFAULT_PUBLIC_STATE, term);
  const item = search('prohogar 02600')[0];
  assert.equal(item.id, 'DFIMB000043');
  assert.deepEqual(search(' dfimb000043 '), [item]);
  assert.ok(search('MéXIco AZCAPOTZALCO').includes(item));
  assert.ok(search('mexico azcapotzalco').includes(item));
  assert.deepEqual(search('sin-coincidencias'), []);
  assert.deepEqual(filterPublicFacilities(units, 'hospital', '', item.id), []);
  assert.deepEqual(filterPublicFacilities(units, 'clinic', 'Oaxaca', item.id), []);
  assert.deepEqual(filterPublicFacilities(units, 'clinic', '', item.id), [item]);
});

test('all results fit the initial viewport, without truncating at the Leaflet bridge limit', () => {
  const states = new Set(['', ...units.map(item => item.state)]);
  for (const state of states) {
    for (const kind of ['hospital', 'clinic'] as const) {
      const matches = filterPublicFacilities(units, kind, state, '');
      for (const size of [phone, { width: 1366, height: 900 }]) {
        const viewport = fitFacilities(matches, size);
        assert.ok(validDirectoryMapViewport(viewport));
        const groups = publicMapGroups(matches, viewport, size);
        assert.ok(groups.length <= 100);
        assert.equal(new Set(groups.map(group => group.marker.id)).size, groups.length);
        const ids = groups.flatMap(group => group.items.map(item => item.id));
        assert.deepEqual(new Set(ids), new Set(matches.map(item => item.id)));
        assert.equal(ids.length, matches.length);
      }
    }
  }
});

test('identical positions can be inspected individually and dragging away clears the viewport', () => {
  const one = units[0];
  const another = { ...one, id: 'other' };
  const pair = [one, another];
  const center = fitFacilities(pair, phone);
  assert.ok(validDirectoryMapViewport(center));
  const groups = publicMapGroups(pair, center, phone);
  assert.equal(groups.length, 1);
  assert.equal(groups[0].marker.kind, 'cluster');
  assert.equal(groups[0].marker.initials, '2');
  const focused = publicMapGroups(pair, center, phone, another.id);
  assert.equal(focused[0].marker.id, another.id);
  assert.equal(focused[0].marker.selected, true);
  assert.deepEqual(focused[0].items, [another]);
  assert.deepEqual(publicMapGroups(pair, { ...center, latitude: center.latitude + 1 }, phone), []);
  assert.ok(validDirectoryMapViewport(fitFacilities([], phone)));
});

test('selecting one location fits its coordinates and passes only map information to the bridge', () => {
  const [hospital] = filterPublicFacilities(units, 'hospital', DEFAULT_PUBLIC_STATE, 'DFIMB000026');
  const viewport = fitFacilities([hospital], phone);
  assert.equal(viewport.longitude, hospital.longitude);
  assert.ok(Math.abs(viewport.latitude - hospital.latitude) < .000001);
  const [entry] = publicMapGroups([hospital], viewport, phone);
  assert.equal(entry.marker.kind, 'hospital');
  assert.equal(entry.marker.caption, 'Azcapotzalco');
  assert.equal(entry.marker.name, hospital.name);
  assert.equal('address' in entry.marker, false);
  assert.equal('postalCode' in entry.marker, false);
});
