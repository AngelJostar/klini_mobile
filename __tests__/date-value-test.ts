import { monthCells, parseDateValue, writeDateValue } from '@/components/ui/date-value';

test('las fechas elegidas conservan el formato que espera cada formulario', () => {
  const date = new Date(2026, 11, 31, 9, 5);
  for (const format of ['iso', 'dmy', 'datetime'] as const) {
    const written = writeDateValue(date, format);
    expect(writeDateValue(parseDateValue(written, format)!, format)).toBe(written);
  }
  expect(writeDateValue(date, 'datetime')).toBe('2026-12-31 09:05');
  expect(writeDateValue(date, 'dmy')).toBe('31/12/2026');
  expect(parseDateValue('31/02/2026', 'dmy')).toBeNull();
  expect(parseDateValue('', 'iso')).toBeNull();
  // diciembre de 2026 empieza en martes
  expect(monthCells(2026, 11).slice(0, 3)).toEqual([0, 1, 2]);
});
