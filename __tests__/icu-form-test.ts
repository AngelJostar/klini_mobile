import { captureUnit, componentStage, emptyPatient, fromCapture, initialNpt, isoDate, newPatientProblem, nptPayload, patientFromCapture, toCapture } from '@/features/doctor/icu-form';
import type { IcuPatient, NptCatalog } from '@/services/doctor/icu-api';

const patient: IcuPatient = { id: 4, full_name: 'Paciente de prueba', platform_number: 'UCI-QA', birth_date: '2020-01-01', sex: 'female' };
const catalog: NptCatalog = {
  hospital: { id: 7, name: 'Hospital QA' }, doctor: { name: 'Médico QA', professional_license: 'QA' },
  version: 'qa-v1', modes: { INF: 'Pediátrico', ADULT: 'Adulto' },
  items: [
    { key: 'aa', name: 'Aminoácidos', group: 'Macronutrientes', capture_units: { INF: ['g/Kg', 'ml'], ADULT: ['g/día', 'ml'] } },
    { key: 'sal', name: 'Cloruro de sodio 0.9%', group: 'Electrolitos', capture_units: { INF: ['ml'], ADULT: ['ml'] } },
  ],
};

test('la captura conserva la unidad vigente y envía el ID del paciente, sin datos de identidad ni de destino', () => {
  const draft = initialNpt(patient);
  draft.weight = '8,5';
  draft.delivery_at = '2027-01-08 16:30';
  draft.components = { aa: { quantity: '1,25', unit: 'g/Kg' }, oculto: { quantity: '1', unit: 'ml' } };
  const payload = nptPayload(draft, catalog, patient.id);
  expect(payload).toMatchObject({ patient_id: 4, delivery_at: '2027-01-08T16:30', npt_mode: 'INF', weight: '8.5', catalog_version: 'qa-v1' });
  expect(payload.products).toEqual([{ key: 'aa', quantity: '1.25', unit: 'g/Kg' }]);
  expect(payload).not.toHaveProperty('birth_date');
  expect(payload).not.toHaveProperty('hospital');
  expect(payload).not.toHaveProperty('doctor_name');
  expect(nptPayload({ ...draft, mode: 'ADULT' }, catalog, patient.id).products).toEqual([]);
});

test('las unidades y los grupos vienen del catálogo sin interpretar mL como g por kg', () => {
  expect(captureUnit(catalog.items[0], 'INF')).toBe('g/Kg');
  expect(captureUnit(catalog.items[0], 'ADULT', 'g/Kg')).toBe('g/día');
  expect(captureUnit(catalog.items[0], 'ADULT', 'ml')).toBe('ml');
  expect(componentStage(catalog.items[0])).toBe(2);
  expect(componentStage(catalog.items[1])).toBe(5);
});

test('un paciente nuevo se valida antes de registrarse y el borrador parcial se recupera igual', () => {
  const today = new Date(2026, 11, 29);
  const patient = { ...emptyPatient, first_name: 'Ana', last_name: 'Prueba', birth_date: '14/08/2020' };
  expect(newPatientProblem(patient, today)).toBe('');
  expect(isoDate(patient.birth_date)).toBe('2020-08-14');
  expect(isoDate('31/02/2020')).toBe('');
  expect(newPatientProblem({ ...patient, birth_date: '14/08/1986' }, today)).toContain('menores de 18');
  expect(newPatientProblem({ ...patient, last_name: '' }, today)).toContain('apellidos');
  expect(newPatientProblem({ ...emptyPatient, id: 4 }, today)).toBe('');
  const draft = { ...initialNpt({ id: 0, full_name: '', platform_number: null, birth_date: '', sex: null }), weight: '8', components: { aa: { quantity: '1', unit: 'g/Kg' } } };
  const saved = toCapture(draft, patient, 2);
  expect(saved.step).toBe(2);
  expect(fromCapture(saved)).toEqual(draft);
  const emptied = { ...saved, fields: { bed: null as unknown as string }, patient: { ...patient, last_name: null as unknown as string },
    components: { aa: { quantity: null as unknown as string, unit: 'ml' } } };
  expect(fromCapture(emptied).bed).toBe('');
  expect(fromCapture(emptied).components.aa.quantity).toBe('');
  expect(patientFromCapture(emptied).last_name).toBe('');
});
