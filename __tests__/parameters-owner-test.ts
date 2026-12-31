import { listBodyParameters } from '@/features/body-parameters/domain/bodyParameters';
import { validateAppState } from '@/features/body-parameters/domain/reducer';
import { createEmptyState } from '@/features/body-parameters/domain/seed';

test('el espacio de una persona real empieza vacío, sin datos de ejemplo', () => {
  const state = createEmptyState('klini-user-7', 'Paciente');
  expect(validateAppState(JSON.parse(JSON.stringify(state)))).toBe(true);
  expect(listBodyParameters(state.profile.id, state.records)).toEqual([]);
});
