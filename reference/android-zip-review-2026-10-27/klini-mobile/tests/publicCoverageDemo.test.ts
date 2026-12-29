import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addPublicCoverageDemo, createPublicCoverage, createPublicCoverageDemo,
  isPublicInstitutionId, publicInstitutionName, type PublicInstitutionId,
} from '../src/domain/publicCoverageDemo';

test('only the fictional owner receives the public-coverage example and uses her current name', () => {
  const seeded = createPublicCoverageDemo({ id: 'patient-sofia', name: ' Sofía Martínez ' });
  assert.deepEqual(seeded, [{ id: 'demo-public-coverage-imss-bienestar', institutionId: 'imss-bienestar', holder: 'Sofía Martínez' }]);
  assert.deepEqual(createPublicCoverageDemo({ id: 'demo-mateo', name: 'Mateo Salinas' }), []);
  assert.deepEqual(createPublicCoverageDemo({ id: 'another-profile', name: 'Sofía Martínez' }), []);
  assert.deepEqual(createPublicCoverageDemo({ id: 'patient-sofia', name: '' }), []);
});

test('public-coverage examples and additions do not share or mutate collections across profiles', () => {
  const first = createPublicCoverageDemo({ id: 'patient-sofia', name: 'Sofía Martínez' });
  const second = createPublicCoverageDemo({ id: 'patient-sofia', name: 'Sofía Martínez' });
  const before = structuredClone(first);
  const added = addPublicCoverageDemo(first, createPublicCoverage('imss', 'Sofía Martínez'));
  assert.notEqual(first, second);
  assert.notEqual(first[0], second[0]);
  assert.equal(added.length, 2);
  assert.deepEqual(first, before);
  assert.equal(second.length, 1);
});

test('repeated saves cannot add duplicate institutions or overwrite the original holder', () => {
  const original = createPublicCoverageDemo({ id: 'patient-sofia', name: 'Sofía Martínez' });
  const again = addPublicCoverageDemo(original, createPublicCoverage('imss-bienestar', 'Otro titular'));
  assert.equal(again, original);
  assert.equal(again.length, 1);
  assert.equal(again[0].holder, 'Sofía Martínez');
  const added = addPublicCoverageDemo(original, createPublicCoverage('issste', 'Sofía Martínez'));
  assert.equal(addPublicCoverageDemo(added, createPublicCoverage('issste', 'Sofía Martínez')), added);
});

test('coverage construction accepts only named institutions and a bounded nonempty holder', () => {
  assert.equal(publicInstitutionName('imss-bienestar'), 'IMSS Bienestar');
  assert.equal(publicInstitutionName('imss'), 'IMSS');
  assert.equal(isPublicInstitutionId('issste'), true);
  assert.equal(isPublicInstitutionId('private-policy'), false);
  assert.throws(() => createPublicCoverage('private-policy' as PublicInstitutionId, 'Sofía Martínez'));
  assert.throws(() => createPublicCoverage('imss', '   '));
  assert.throws(() => createPublicCoverage('imss', 'A'.repeat(256)));
});
