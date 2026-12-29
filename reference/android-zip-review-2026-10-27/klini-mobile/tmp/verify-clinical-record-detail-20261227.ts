import { chromium, expect } from '@playwright/test';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { setup, click, saved, openArchive, fits } from './verify-clinical-record-20261227';
import { bodyParameterRecord, parseBodyParameterRecord } from '../src/domain/bodyParameters';
import { recordShareText } from '../src/domain/shareRecord';
import type { ClinicalRecord } from '../src/domain/types';

const output = 'test-results/clinical-record-detail-20261227';
const body: ClinicalRecord = {
  id: 'qa-detail-body', ...bodyParameterRecord({
    kind: 'heart-rate', value: 72, unit: 'lpm', date: '2026-12-02', time: '09:00', source: 'Apple Watch',
    origin: 'demo', favorite: false, note: 'Observación de ejemplo para esta revisión.',
  }), condition: 'Condición de ejemplo para seguimiento', pinned: false,
};
const normal: ClinicalRecord = {
  id: 'qa-detail-normal', type: 'Consulta', title: 'Consulta de seguimiento de ejemplo', date: '2026-12-01', time: '10:30',
  doctorName: 'Profesional de ejemplo', specialty: 'Medicina general', institution: 'Centro de ejemplo',
  description: 'Observaciones de ejemplo sin datos reales.\nSegunda línea conservada.', reason: 'Revisión programada.',
  condition: 'Condición manual de ejemplo', pinned: false,
  attachment: { uri: 'data:text/plain;base64,RG9jdW1lbnRvIGRlIGRlbW8u', name: 'documento-demo.txt', mimeType: 'text/plain' },
};
const malformed: ClinicalRecord = {
  id: 'qa-detail-malformed', type: 'Nota', title: 'Registro de ejemplo sin medición validada', date: '2026-11-30',
  doctorName: '', description: 'Observación humana conservada.\n[KLINI_BODY_PARAMETER_V2]\n{"value":999,"accessToken":"NO_VISIBLE_DEMO"}', pinned: false,
};
const extras = [body, normal, malformed];

async function main() {
  await mkdir(output, { recursive: true });
  const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
  const reports: unknown[] = [], failures: unknown[] = [];
  try {
    for (const width of [390, 320]) {
      const s = await setup(browser, width, false, extras), p = s.p;
      let stage = 'open';
      try {
        await openArchive(p); const before = await saved(p);
        for (const record of extras) {
          stage = `detail-${record.id}`;
          await click(p, 'history-open-' + record.id);
          await expect(p.getByTestId('history-record-detail')).toBeVisible();
          await fits(p, ['history-detail-title', 'history-pin-toggle', 'history-detail-data', 'history-detail-description', 'detail-send']);
          const text = await p.getByTestId('history-record-detail').innerText();
          expect(text).not.toMatch(/KLINI_BODY_PARAMETER|"version"|"favorite"|accessToken|NO_VISIBLE_DEMO/);
          const pin = await p.getByTestId('history-pin-toggle').evaluate(node => {
            const b = node.getBoundingClientRect(), style = getComputedStyle(node);
            return { width: b.width, height: b.height, radius: style.borderRadius };
          });
          expect(pin).toEqual({ width: 44, height: 44, radius: '22px' });
          const cta = await p.getByTestId('detail-send').evaluate(node => {
            const b = node.getBoundingClientRect(), style = getComputedStyle(node);
            return { height: b.height, radius: style.borderRadius, background: style.backgroundColor };
          });
          expect(cta.height).toBeGreaterThanOrEqual(48); expect(cta.radius).toBe('25px'); expect(cta.background).toBe('rgb(224, 244, 243)');
          await expect(p.getByTestId('detail-send')).toContainText('Compartir registro');
          if (record.id === body.id) {
            await expect(p.getByTestId('history-detail-title')).toHaveText('Frecuencia cardiaca');
            await expect(p.getByTestId('history-detail-reading')).toHaveAttribute('aria-label', 'Frecuencia cardiaca: 72 lpm');
            await expect(p.getByTestId('history-detail-value')).toHaveText('72');
            await expect(p.getByTestId('history-detail-unit')).toHaveText('lpm');
            await expect(p.getByTestId('history-detail-type')).toHaveText('Parámetro corporal');
            await expect(p.getByTestId('history-detail-source')).toHaveText('Apple Watch');
            await expect(p.getByTestId('history-detail-origin')).toHaveText('Registro personal');
            await expect(p.getByTestId('history-detail-description')).toHaveText('Dato de ejemplo. No proviene de un dispositivo conectado.\nNota: Observación de ejemplo para esta revisión.');
          } else {
            await expect(p.getByTestId('history-detail-title')).toHaveText(record.title);
            await expect(p.getByTestId('history-detail-reading')).toHaveCount(0);
            await expect(p.getByTestId('history-detail-source')).toHaveCount(0);
            await expect(p.getByTestId('history-detail-type')).toHaveText(record.type);
            await expect(p.getByTestId('history-detail-origin')).toHaveText(record.doctorName || 'Sin origen registrado');
            if (record.id === malformed.id) await expect(p.getByTestId('history-detail-description')).toHaveText('Observación humana conservada.');
            else {
              await expect(p.getByTestId('history-detail-description')).toHaveText(record.description);
              await expect(p.getByTestId('consultation-attachment')).toContainText('documento-demo.txt');
            }
          }
          await expect(p.getByTestId('history-detail-condition')).toHaveText(record.condition || 'Sin asociar');
          await p.getByTestId('history-detail-title').scrollIntoViewIfNeeded();
          await p.screenshot({ path: `${output}/${record.id.replace('qa-detail-', '')}-${width}.png` });
          if (width === 320) {
            await p.getByTestId('edit-record').scrollIntoViewIfNeeded();
            await expect(p.getByTestId('edit-record')).toBeInViewport();
            await expect(p.getByTestId('history-detail-description')).toBeInViewport();
            if (record.id === normal.id) await expect(p.getByTestId('consultation-attachment')).toBeInViewport();
            await p.screenshot({ path: `${output}/${record.id.replace('qa-detail-', '')}-${width}-bottom.png` });
          }
          await click(p, 'archive-detail-back');
        }
        expect(await saved(p)).toEqual(before);
        reports.push({ width, validAndNormalAndMalformed: true, noPayloadVisible: true, pin44Circular: true, ctaMint48: true, storedStateUnchanged: true });
        stage = 'pin-edit-share'; await click(p, 'history-open-' + body.id);
        await click(p, 'history-pin-toggle');
        await expect(p.getByTestId('history-pin-toggle')).toHaveAttribute('aria-label', 'Desanclar registro');
        await expect.poll(async () => (await saved(p)).records.find(row => row.id === body.id)?.pinned).toBe(true);
        await click(p, 'history-detail-condition-edit');
        await expect(p.getByTestId('record-condition')).toHaveValue(body.condition!);
        await p.getByTestId('record-condition').fill('Etiqueta manual editada de ejemplo'); await click(p, 'save-record');
        await expect(p.getByTestId('history-tab-all')).toBeVisible();
        await expect.poll(async () => (await saved(p)).records.find(row => row.id === body.id)?.condition).toBe('Etiqueta manual editada de ejemplo');
        const edited = (await saved(p)).records.find(row => row.id === body.id)!;
        expect(edited).toEqual({ ...body, pinned: true, condition: 'Etiqueta manual editada de ejemplo' });
        expect(parseBodyParameterRecord(edited)?.value).toBe(72);
        await click(p, 'history-open-' + body.id);
        await expect(p.getByTestId('history-detail-value')).toHaveText('72'); await expect(p.getByTestId('history-detail-condition')).toHaveText('Etiqueta manual editada de ejemplo');
        await expect(p.getByTestId('history-pin-toggle')).toHaveAttribute('aria-label', 'Desanclar registro');
        const current = await saved(p), share = p.waitForEvent('download'); await click(p, 'detail-send'); const download = await share;
        const filepath = `${output}/share-original-${width}.txt`; await download.saveAs(filepath);
        expect(await readFile(filepath, 'utf8')).toBe(recordShareText(edited, current.profile.name));
        expect(await saved(p)).toEqual(current); await expect(p.getByTestId('detail-send')).toBeEnabled();
        reports.push({ width, pinPersists: true, conditionEditPreservesOriginalMetadata: true, shareSelectedOriginalSnapshot: true, shareDoesNotMutateState: true });
        if (width === 320) {
          stage = 'pin-failure-retry'; await click(p, 'archive-detail-back'); await click(p, 'history-open-qa-a-consulta-dec');
          const snapshot = await saved(p); await p.evaluate(() => { (globalThis as unknown as { __qaFailPinWrites: number }).__qaFailPinWrites = 1; });
          await click(p, 'history-pin-toggle'); await expect(p.getByTestId('history-pin-error')).toContainText('No se pudo guardar');
          await expect(p.getByTestId('history-pin-toggle')).toHaveAttribute('aria-label', 'Anclar registro'); await expect(p.getByTestId('history-pin-toggle')).toBeEnabled();
          expect((await saved(p)).records).toEqual(snapshot.records); await p.screenshot({ path: `${output}/pin-failure-retry-320.png` });
          await click(p, 'history-pin-toggle'); await expect(p.getByTestId('history-pin-error')).toHaveCount(0); await expect(p.getByTestId('history-pin-toggle')).toHaveAttribute('aria-label', 'Desanclar registro');
          await expect.poll(async () => (await saved(p)).records.find(row => row.id === 'qa-a-consulta-dec')?.pinned).toBe(true);
          reports.push({ width, syntheticPinFailureRollsBack: true, retrySucceeds: true, noFalseSuccess: true });
        }
        expect(s.errors).toEqual([]); expect(s.forbidden).toEqual([]);
      } catch (error) {
        await p.screenshot({ path: `${output}/failure-${width}.png` }).catch(() => {});
        failures.push({ width, stage, message: String(error), errors: s.errors, forbidden: s.forbidden });
      } finally { await s.context.close(); }
    }
    await writeFile(`${output}/result.json`, JSON.stringify({ passed: failures.length === 0, reports, failures, limits: ['Isolated web demo fixtures only; no emulator, backend, push or external shares. Native busy timing is covered by persistence tests rather than a forced UI delay.'] }, null, 2));
    console.log(JSON.stringify({ passed: failures.length === 0, reports, failures, output }));
    if (failures.length) process.exitCode = 1;
  } finally { await browser.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
