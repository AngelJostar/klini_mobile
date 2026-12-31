import { requestRoute } from '@/features/doctor/request-route';

test('las solicitudes de UCI abren su hospital y servicio; las demás conservan su detalle', () => {
  for (const type of ['npt', 'nitric', 'biomed', 'lab']) {
    expect(requestRoute({ id: 9, type, source: 'pediatric_icu', hospital_id: 7 })).toBe(`/doctor/uci/7?service=${type}&order=9`);
  }
  expect(requestRoute({ id: 3, type: 'npt', source: null, hospital_id: null })).toBe('/doctor/mixtures/3');
  expect(requestRoute({ id: 4, type: 'chemo' })).toBe('/doctor/mixtures/4');
  expect(requestRoute({ id: 5, type: 'clinical_labs' })).toBeNull();
});
