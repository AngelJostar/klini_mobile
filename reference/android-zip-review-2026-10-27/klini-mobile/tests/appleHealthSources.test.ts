import { test } from 'node:test';
import assert from 'node:assert/strict';
import { listHealthSources, resolveHealthSource } from '../src/services/appleHealthSources';
import { readAppleHealthSamples, type HealthReader } from '../src/services/appleHealthReader';
import { readHealthHistory, type HistoryReader } from '../src/services/appleHealthHistoryReader';
import { readTodaySteps, type StepsReader } from '../src/services/appleHealthSteps';
import { isAppleHealthPreferences } from '../src/domain/appleHealth';

const heart = 'HKQuantityTypeIdentifierHeartRate' as const;
const sleep = 'HKCategoryTypeIdentifierSleepAnalysis' as const;
const steps = 'HKQuantityTypeIdentifierStepCount' as const;
const chosen = { bundleIdentifier: 'test.watch', name: 'My Watch' };
const other = { bundleIdentifier: 'test.phone', name: 'My Watch' };
const proxy = { ...chosen, toJSON: () => chosen };
const now = new Date(2026, 10, 20, 15);
const sample = { uuid: 'reading', quantity: 62, value: 5, startDate: new Date(2026, 10, 20, 12), endDate: new Date(2026, 10, 20, 13), sourceRevision: { source: chosen } };

test('source catalog is plain metadata, deduplicated by bundle, and same display names remain distinct', async () => {
  const reader = { querySources: async () => [proxy, other, proxy, { bundleIdentifier: '', name: 'invalid' }] } as unknown as HealthReader;
  const catalog = await listHealthSources(reader, heart);
  assert.equal(catalog.length, 2);
  assert.deepEqual(catalog.find(source => source.bundleIdentifier === chosen.bundleIdentifier), chosen);
  assert.ok(catalog.every(source => !('toJSON' in source)));
  assert.equal(await resolveHealthSource(reader, heart, chosen), proxy);
  assert.equal(await resolveHealthSource(reader, heart, { ...chosen, bundleIdentifier: 'missing' }), null);
});

test('latest readings apply independent category sources using actual native handles, without requesting permission', async () => {
  const queried: string[] = [];
  const reader = {
    querySources: async (id: string) => id === heart ? [other, proxy] : [other],
    queryQuantitySamples: async (id: string, options: any) => {
      assert.equal(id, heart); assert.equal(options.limit, 1); assert.equal(options.ascending, false);
      assert.equal(options.filter.sources[0], proxy); queried.push(id); return [sample];
    },
    queryCategorySamples: async (id: string, options: any) => {
      assert.equal(id, sleep); assert.equal(options.filter.sources[0], other); queried.push(id); return [sample];
    },
    getMostRecentQuantitySample: async () => assert.fail('must not read all sources'),
    getMostRecentCategorySample: async () => assert.fail('must not read all sources'),
    requestAuthorization: async () => assert.fail('silent refresh must not ask for permission'),
  } as unknown as HealthReader;
  const result = await readAppleHealthSamples(reader, [heart, sleep], { [heart]: chosen, [sleep]: other });
  assert.equal(result[0].value, 62); assert.equal(result[1].stage, 'REM');
  assert.deepEqual(queried.sort(), [sleep, heart].sort());
});

test('missing selected source never silently reads or falls back to another source', async () => {
  const reader = {
    querySources: async () => [other],
    queryQuantitySamples: async () => assert.fail('unavailable source must not query samples'),
    queryCategorySamples: async () => assert.fail('unavailable source must not query samples'),
    queryStatisticsCollectionForQuantity: async () => assert.fail('unavailable source must not query statistics'),
    getMostRecentQuantitySample: async () => assert.fail('must not fall back'),
    getMostRecentCategorySample: async () => assert.fail('must not fall back'),
  } as unknown as HealthReader & HistoryReader;
  const readings = await readAppleHealthSamples(reader, [heart, sleep, steps], { [heart]: chosen, [sleep]: chosen, [steps]: chosen });
  assert.ok(readings.every(reading => reading.sourceUnavailable && reading.value === undefined && !reading.error));
  for (const id of [heart, sleep, steps]) assert.deepEqual(await readHealthHistory(reader, id, '2026-11-20', '2026-11-20', [], now, chosen), { readings: [], hasMore: false, sourceUnavailable: true });
});

test('history preserves bounded date and UUID filters along with selected native source', async () => {
  const reader = {
    querySources: async () => [other, proxy],
    queryQuantitySamples: async (_id: string, options: any) => {
      assert.equal(options.filter.sources[0], proxy); assert.equal(options.limit, 51);
      assert.deepEqual(options.filter.NOT, [{ uuids: ['previous'] }]);
      assert.equal(options.filter.date.strictStartDate, true); assert.equal(options.filter.date.endDate.getTime(), now.getTime());
      return [sample];
    },
  } as unknown as HistoryReader;
  const page = await readHealthHistory(reader, heart, '2026-11-20', '2026-11-20', ['previous'], now, chosen);
  assert.equal(page.readings[0].value, 62); assert.equal(page.hasMore, false);
});

test('steps use selected source predicate on cumulative daily statistics, retaining measured zero', async () => {
  const reader = {
    querySources: async () => [other, proxy],
    queryStatisticsCollectionForQuantity: async (id: string, options: unknown, anchor: Date, interval: unknown, query: any) => {
      assert.equal(id, steps); assert.deepEqual(options, ['cumulativeSum']); assert.deepEqual(interval, { day: 1 });
      assert.equal(query.filter.sources[0], proxy); assert.equal(query.filter.date.startDate.getTime(), anchor.getTime());
      const tomorrow = new Date(anchor); tomorrow.setDate(tomorrow.getDate() + 1);
      return [{ startDate: anchor, endDate: tomorrow, sumQuantity: { quantity: 0, unit: 'count' }, sources: [chosen] }];
    },
  } as unknown as StepsReader & HistoryReader;
  const reading = await readTodaySteps(reader, now, chosen);
  assert.equal(reading.value, 0); assert.equal(reading.source, chosen.name);
  assert.equal((await readHealthHistory(reader, steps, '2026-11-20', '2026-11-20', [], now, chosen)).readings[0].value, 0);
});

test('default queries stay compatible without source API; a failed resolver is a technical error, never fallback', async () => {
  const reader = { getMostRecentQuantitySample: async () => sample } as unknown as HealthReader;
  assert.equal((await readAppleHealthSamples(reader, [heart]))[0].value, 62);
  assert.equal((await readAppleHealthSamples(reader, [heart], { [heart]: chosen }))[0].error, true);
  const failed = { ...reader, querySources: async () => { throw new Error('native failure'); } };
  assert.equal((await readAppleHealthSamples(failed, [heart], { [heart]: chosen }))[0].error, true);
  await assert.rejects(listHealthSources({}, heart), /compilación/);
});

test('native source identity is resolved again after disappearance and return', async () => {
  let present = true;
  const reader = { querySources: async () => present ? [proxy] : [] } as unknown as HealthReader;
  assert.equal(await resolveHealthSource(reader, heart, chosen), proxy);
  present = false; assert.equal(await resolveHealthSource(reader, heart, chosen), null);
  present = true; assert.equal(await resolveHealthSource(reader, heart, chosen), proxy);
});

test('preferences retain old category-only records and validate optional plain source assignments', () => {
  const previous = { ownerId: 'owner', enabled: true, selected: [heart], requested: [heart] };
  assert.equal(isAppleHealthPreferences(previous), true);
  assert.equal(isAppleHealthPreferences({ ...previous, sources: {} }), true);
  assert.equal(isAppleHealthPreferences({ ...previous, sources: { [heart]: chosen, [sleep]: other } }), true);
  const malformed = [
    { unknownCategory: chosen }, { [heart]: null }, { [heart]: [] }, { [heart]: { name: 'Watch' } },
    { [heart]: { bundleIdentifier: 'test.watch' } }, { [heart]: { ...chosen, name: '' } },
    { [heart]: { ...chosen, name: ' ' } }, { [heart]: { ...chosen, bundleIdentifier: ' ' } },
    { [heart]: { ...chosen, bundleIdentifier: 'x'.repeat(513) } },
    { [heart]: { ...chosen, name: 'x'.repeat(257) } }, { [heart]: { ...chosen, value: 62 } },
    { [heart]: proxy }, [], null,
  ];
  for (const sources of malformed) assert.equal(isAppleHealthPreferences({ ...previous, sources }), false);
});
