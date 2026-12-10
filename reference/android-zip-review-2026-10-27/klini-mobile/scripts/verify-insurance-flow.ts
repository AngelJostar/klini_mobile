import { chromium, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { PDFDocument } from 'pdf-lib';
import type { AppState } from '../src/domain/types';

async function main() {
  const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  page.on('dialog', dialog => void dialog.accept());
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  const settleLayout = () => page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));

  async function verifyDemoMemberCard(id: 'insurance-summary-card' | 'insurance-credential-card') {
    const card = page.getByTestId(id);
    await expect(card).toBeInViewport({ ratio: 1 });
    await expect(page.getByTestId(`${id}-plan`)).toHaveText('Gastos médicos mayores');
    await expect(page.getByTestId(`${id}-holder`)).toHaveText('SOFÍA MARTÍNEZ');
    await expect(page.getByTestId(`${id}-number`)).toHaveText('Póliza ••••6001');
    await expect(page.getByTestId(`${id}-insurer-name`)).toHaveText('AXA · Ejemplo');
    for (const suffix of ['klini-logo', 'insurer-logo-axa']) {
      const image = page.getByTestId(`${id}-${suffix}`).locator('img');
      await expect.poll(() => image.evaluate(element => (element as HTMLImageElement).complete && (element as HTMLImageElement).naturalWidth > 0)).toBe(true);
    }
    await settleLayout();
  }

  async function verifyUnifiedHome() {
    await expect(page.getByRole('heading', { name: 'Mi seguro', exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Tus seguros', exact: true })).toHaveCount(0);
    await expect(page.getByTestId('insurance-view-my')).toHaveCount(0);
    await expect(page.getByTestId('insurance-view-selected')).toHaveCount(0);
    await expect(page.getByText('¿Qué deseas hacer?', { exact: true })).toHaveCount(0);
    await expect(page.getByTestId('insurance-select-policy-demo')).toHaveRole('button');
    await expect(page.getByTestId('insurance-add-policy')).toBeVisible();
    await expect(page.getByTestId('insurance-new')).toBeVisible();
  }

  async function verifyRenewalFlow() {
    await page.getByTestId('insurance-detail-back').click();
    await page.getByTestId('insurance-close').click();
    await page.waitForURL(url => url.pathname === '/');
    const fixture = await page.evaluate(() => {
      const key = '@klini/app-state:v1';
      const state = JSON.parse(localStorage.getItem(key)!) as AppState;
      const base = state.policies[0];
      const now = new Date();
      const days = Object.fromEntries([-365, -30, -1, 2, 7, 8, 15, 45, 372].map(offset => [offset, new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset, 12).toLocaleDateString('sv-SE')])) as Record<number, string>;
      const cases = [
        { id: 'policy-renew-seven', insurer: 'Seguro de prueba próximo a vencer', startDate: days[-30], endDate: days[7], due: true },
        { id: 'policy-renew-fifteen', insurer: 'Seguro familiar con nombre largo de demostración', startDate: days[-30], endDate: days[15], due: true },
        { id: 'policy-renew-far', insurer: 'Seguro de prueba con vigencia amplia', startDate: days[-30], endDate: days[45], due: false },
        { id: 'policy-renew-expired', insurer: 'Seguro de prueba vencido', startDate: days[-365], endDate: days[-1], due: false },
        { id: 'policy-renew-future', insurer: 'Seguro de prueba por comenzar', startDate: days[2], endDate: days[15], due: false },
      ];
      state.policies.push(...cases.map((item, index) => ({ ...base, id: item.id, insurer: item.insurer, number: `RENEW-QA-${index + 1}`, holder: 'Paciente de prueba con nombre y apellidos largos', startDate: item.startDate, endDate: item.endDate })));
      localStorage.setItem(key, JSON.stringify(state));
      return { cases, before: state.policies, renewedStart: days[8], renewedEnd: days[372] };
    });
    const storedPolicies = () => page.evaluate(() => (JSON.parse(localStorage.getItem('@klini/app-state:v1')!) as AppState).policies);
    await page.reload();
    await page.getByTestId('menu-insurance').click();
    for (const width of [390, 320]) {
      await page.setViewportSize({ width, height: width === 320 ? 640 : 844 });
      await verifyUnifiedHome();
      await verifyPolicyExpiryBadges();
      for (const item of fixture.cases) {
        await expect(page.getByTestId(`insurance-renew-${item.id}`)).toHaveCount(item.due ? 1 : 0);
      }
      await page.getByTestId('insurance-renew-policy-renew-seven').scrollIntoViewIfNeeded();
      await page.waitForTimeout(250);
      await page.screenshot({ path: `test-results/insurance-renewal-home-${width}.png` });
      await page.getByTestId('insurance-select-policy-renew-fifteen').scrollIntoViewIfNeeded();
      await page.waitForTimeout(250);
      await expect(page.getByTestId('insurance-expiry-policy-renew-fifteen')).toBeInViewport();
      await page.screenshot({ path: `test-results/insurance-renewal-long-name-${width}.png` });
      await page.getByTestId('insurance-select-policy-renew-future').click();
      await expect(page.getByRole('heading', { name: 'Mi seguro', exact: true })).toBeInViewport();
      await expect(page.getByTestId('insurance-summary-card')).toBeInViewport({ ratio: 1 });
      await page.screenshot({ path: `test-results/insurance-summary-scroll-reset-${width}.png` });
      await page.getByTestId('insurance-detail-back').click();
      await verifyUnifiedHome();
      await expect(page.getByRole('heading', { name: 'Mi seguro', exact: true })).toBeInViewport();
      await expect(page.getByTestId('insurance-select-policy-demo')).toBeInViewport({ ratio: 1 });
      if (width === 320) for (const [id, status, expiryLabel] of [
        ['policy-renew-expired', 'Vencida', 'Venció el:'],
        ['policy-renew-future', 'Por comenzar', 'Termina el:'],
      ]) {
        await page.getByTestId(`insurance-select-${id}`).click();
        const member = page.getByTestId('insurance-summary-card');
        await expect(member).toBeInViewport({ ratio: 1 });
        await expect(member.getByText(status, { exact: true })).toBeVisible();
        await expect(page.getByTestId('insurance-summary-expiry').getByText(expiryLabel, { exact: true })).toBeVisible();
        await expect(page.getByTestId('insurance-summary-card-holder')).toHaveText('PACIENTE DE PRUEBA CON NOMBRE Y APELLIDOS LARGOS');
        await expect(page.getByTestId('insurance-summary-card-insurer-name')).toHaveText(fixture.cases.find(item => item.id === id)!.insurer);
        await expect(page.getByTestId('insurance-summary-card-insurer-logo-axa')).toHaveCount(0);
        await page.screenshot({ path: `test-results/insurance-member-card-${status === 'Vencida' ? 'expired' : 'future'}-320.png` });
        await page.getByTestId('insurance-detail-back').click();
      }
    }
    await page.getByTestId('insurance-renew-policy-renew-seven').click();
    await expect(page.getByRole('heading', { name: 'Renovar póliza', exact: true })).toBeVisible();
    await expect(page.getByTestId('insurance-summary-card')).toHaveCount(0);
    await expect(page.getByTestId('insurance-end-date')).toHaveValue(fixture.cases[0].endDate);
    await expect(page.getByTestId('insurance-insurer')).toHaveValue(fixture.cases[0].insurer);
    expect(await storedPolicies()).toEqual(fixture.before);
    await page.getByTestId('insurance-end-date').fill(fixture.renewedEnd);
    await page.getByRole('button', { name: 'Volver', exact: true }).click();
    await verifyUnifiedHome();
    expect(await storedPolicies()).toEqual(fixture.before);

    await page.getByTestId('insurance-renew-policy-renew-seven').click();
    await expect(page.getByTestId('insurance-end-date')).toHaveValue(fixture.cases[0].endDate);
    await page.getByTestId('insurance-save-policy').click();
    await expect(page.getByRole('heading', { name: 'Renovar póliza', exact: true })).toBeVisible();
    expect(await storedPolicies()).toEqual(fixture.before);
    await page.getByTestId('insurance-start-date').fill(fixture.renewedStart);
    await page.getByTestId('insurance-end-date').fill(fixture.renewedEnd);
    await page.getByTestId('insurance-save-policy').click();
    await expect(page.getByTestId('insurance-summary-card')).toContainText(/Paciente de prueba/i);
    await expect.poll(async () => (await storedPolicies()).find(item => item.id === 'policy-renew-seven')?.endDate).toBe(fixture.renewedEnd);
    const renewed = await storedPolicies();
    expect(renewed).toHaveLength(fixture.before.length);
    expect(renewed.find(item => item.id === 'policy-renew-seven')?.startDate).toBe(fixture.renewedStart);
    expect(renewed.filter(item => item.id !== 'policy-renew-seven')).toEqual(fixture.before.filter(item => item.id !== 'policy-renew-seven'));
    await page.getByTestId('insurance-detail-back').click();
    await verifyUnifiedHome();
    await expect(page.getByTestId('insurance-select-policy-renew-seven')).toHaveCount(1);
    await expect(page.getByTestId('insurance-renew-policy-renew-seven')).toHaveCount(0);
    await expect(page.getByTestId('insurance-renew-policy-renew-fifteen')).toHaveCount(1);
    await verifyPolicyExpiryBadges();
    await page.getByTestId('insurance-select-policy-renew-seven').scrollIntoViewIfNeeded();
    await page.waitForTimeout(250);
    await page.screenshot({ path: 'test-results/insurance-renewal-saved-320.png' });
  }

  async function verifyPolicyExpiryBadges() {
    const policies = await page.evaluate(() => {
      const state = JSON.parse(localStorage.getItem('@klini/app-state:v1')!) as AppState;
      const now = new Date();
      const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
      return state.policies.map(policy => {
        const [year, month, day] = policy.endDate.split('-').map(Number);
        const monthName = new Date(year, month - 1, day, 12).toLocaleDateString('es-MX', { month: 'short' }).slice(0, 3);
        const status = policy.startDate > today ? 'Por comenzar' : policy.endDate < today ? 'Vencida' : 'Vigente';
        return {
          id: policy.id,
          status,
          label: status === 'Vigente' ? 'Vigente hasta:' : status === 'Vencida' ? 'Venció el:' : 'Termina el:',
          date: `${day} ${monthName[0].toUpperCase()}${monthName.slice(1)} ${year}`,
        };
      });
    });
    for (const policy of policies) {
      const row = page.getByTestId(`insurance-select-${policy.id}`);
      const badge = page.getByTestId(`insurance-expiry-${policy.id}`);
      await expect(row).toHaveRole('button');
      await expect(row).toHaveAccessibleName(new RegExp(`${policy.status}, ${policy.label} ${policy.date}`));
      await expect(row.getByRole('button')).toHaveCount(0);
      const label = badge.getByText(policy.label, { exact: true });
      const date = badge.getByText(policy.date, { exact: true });
      await expect(label).toBeVisible();
      await expect(date).toBeVisible();
      const bounds = await page.evaluate(({ row, badge, label, date }) => ({
        row: row!.getBoundingClientRect().toJSON(),
        badge: badge!.getBoundingClientRect().toJSON(),
        label: label!.getBoundingClientRect().toJSON(),
        date: date!.getBoundingClientRect().toJSON(),
      }), { row: await row.elementHandle(), badge: await badge.elementHandle(), label: await label.elementHandle(), date: await date.elementHandle() });
      expect(bounds.badge.x + bounds.badge.width).toBeLessThanOrEqual(bounds.row.x + bounds.row.width);
      expect(bounds.badge.width).toBeLessThanOrEqual(110);
      expect(bounds.date.y).toBeGreaterThanOrEqual(bounds.label.y + bounds.label.height - 1);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
  }

  async function verifyCoverageExpansion(width: number) {
    const popup = page.getByTestId('insurance-popup');
    await expect(popup).toHaveAccessibleName('Coberturas');
    await expect(page.getByTestId('insurance-coverage-policy')).toHaveCount(0);
    const coverageBounds = (await popup.boundingBox())!;
    for (const [kind, title] of [['hospitalization', 'Hospitalización'], ['emergencies', 'Urgencias'], ['consultations', 'Consultas médicas']] as const) {
      await page.getByTestId(`insurance-coverage-${kind}`).click();
      await expect(popup).toHaveAccessibleName(title);
      await expect(page.getByTestId('insurance-service-detail')).toContainText('aseguradora');
      await expect(page.getByTestId('insurance-coverage-policy')).toHaveCount(0);
      await settleLayout();
      const detailBounds = (await popup.boundingBox())!;
      for (const edge of ['x', 'y', 'width'] as const) {
        expect(Math.abs(detailBounds[edge] - coverageBounds[edge]), `${title} preserves the Coberturas ${edge}, allowing native layout rounding`).toBeLessThanOrEqual(1);
      }
      expect(detailBounds.height, `${title} grows downwards`).toBeGreaterThan(coverageBounds.height + 20);
      expect(Math.abs(detailBounds.y + detailBounds.height - (page.viewportSize()!.height - 12)), `${title} ends at the bottom safe margin`).toBeLessThan(1);
      const scroll = page.getByTestId('insurance-popup-scroll');
      await expect.poll(() => scroll.evaluate(element => element.scrollTop)).toBe(0);
      const scrollSize = await scroll.evaluate(element => ({ content: element.scrollHeight, viewport: element.clientHeight }));
      expect(scrollSize.content).toBeGreaterThan(scrollSize.viewport + 100);
      const headerClose = await page.getByTestId('insurance-popup-close').boundingBox();
      const footer = await popup.getByText('Datos de ejemplo', { exact: true }).boundingBox();
      await expect(page.getByTestId('insurance-popup-back')).toBeInViewport();
      await scroll.evaluate(element => { element.scrollTop = element.scrollHeight; });
      await settleLayout();
      await expect.poll(() => scroll.evaluate(element => element.scrollTop)).toBeGreaterThan(100);
      const bottom = await scroll.evaluate(element => ({ top: element.scrollTop, content: element.scrollHeight, viewport: element.clientHeight }));
      expect(bottom.top + bottom.viewport).toBeGreaterThanOrEqual(bottom.content - 1);
      await expect(page.getByTestId('insurance-service-detail')).toContainText('Fin de condiciones ficticias');
      expect(await page.getByTestId('insurance-popup-close').boundingBox()).toEqual(headerClose);
      expect(await popup.getByText('Datos de ejemplo', { exact: true }).boundingBox()).toEqual(footer);
      await page.screenshot({ path: `test-results/insurance-${kind}-conditions-${width}.png` });
      await page.getByTestId('insurance-popup-back').click();
      await expect(popup).toHaveAccessibleName('Coberturas');
      await settleLayout();
      expect(await popup.boundingBox()).toEqual(coverageBounds);
      await expect.poll(() => page.getByTestId('insurance-popup-scroll').evaluate(element => element.scrollTop)).toBe(0);
    }
  }

  async function verifyNetworkLayout(width: number) {
    const network = page.getByTestId('insurance-network-popup');
    await expect(network).toBeVisible();
    await expect.poll(() => network.getByTestId('directory-popup').evaluate(element => Math.abs(new DOMMatrixReadOnly(getComputedStyle(element).transform).m42))).toBeLessThanOrEqual(.5);
    await expect(network.getByRole('heading', { name: 'Red médica.', exact: true })).toBeVisible();
    await expect(page.getByTestId('insurance-network-doctors')).toHaveAttribute('aria-selected', 'true');
    const frameBounds = (await network.getByTestId('directory-popup').boundingBox())!;
    await expect(page.locator('[data-testid^="insurance-network-item-"]')).toHaveCount(14);
    const portraitSources = new Map<string, string>();
    for (const id of ['doctor-elena', 'doctor-ana', 'doctor-daniel', 'doctor-lucia', 'doctor-mateo', 'doctor-vale']) {
      const row = page.getByTestId(`insurance-network-item-${id}`);
      const portrait = row.locator('img');
      await expect(portrait).toHaveCount(id === 'doctor-vale' ? 0 : 1);
      if (id !== 'doctor-vale') {
        await expect(portrait).toHaveAttribute('src', new RegExp(`${id}[^/]*\\.png`));
        await expect.poll(() => portrait.evaluate(element => (element as HTMLImageElement).complete && (element as HTMLImageElement).naturalWidth > 0)).toBe(true);
        portraitSources.set(id, (await portrait.getAttribute('src'))!);
      }
    }
    const closeBounds = await network.getByTestId('directory-close').boundingBox();
    await page.getByTestId('insurance-network-item-doctor-network-qa-8').scrollIntoViewIfNeeded();
    await expect(page.getByTestId('insurance-network-item-doctor-network-qa-8')).toBeInViewport();
    expect(await network.getByTestId('directory-close').boundingBox()).toEqual(closeBounds);
    await page.screenshot({ path: `test-results/insurance-network-doctors-${width}.png` });
    await page.getByTestId('insurance-network-search').fill('rios');
    await expect(page.locator('[data-testid^="insurance-network-item-"]')).toHaveCount(1);
    await page.getByTestId('insurance-network-item-doctor-elena').click();
    const detail = page.getByTestId('insurance-network-detail');
    await expect(detail).toContainText('Medicina general');
    await expect(detail.locator('img')).toHaveAttribute('src', portraitSources.get('doctor-elena')!);
    await network.getByTestId('directory-detail-back').click();
    await expect(page.getByTestId('insurance-network-search')).toHaveValue('rios');
    await page.getByTestId('insurance-network-search').fill('sin-resultados-ficticios');
    await expect(page.locator('[data-testid^="insurance-network-item-"]')).toHaveCount(0);
    await page.getByTestId('insurance-network-search').fill('');
    await page.getByTestId('insurance-network-item-doctor-vale').click();
    await expect(detail.locator('img')).toHaveCount(0);
    await network.getByTestId('directory-detail-back').click();

    await page.getByTestId('insurance-network-hospitals').click();
    await expect(page.getByTestId('insurance-network-search')).toHaveValue('');
    const hospitals = [
      { id: 'hospital-angeles-pedregal', name: 'Hospital Ángeles Pedregal', logo: 'angeles' },
      { id: 'hospital-medica-sur', name: 'Médica Sur', logo: 'medica-sur' },
      { id: 'hospital-abc-observatorio', name: 'Centro Médico ABC · Observatorio', logo: 'abc' },
      { id: 'hospital-espanol', name: 'Hospital Español', logo: 'espanol' },
    ];
    const hospitalSources = new Map<string, string>();
    await expect(page.locator('[data-testid^="insurance-network-item-"]')).toHaveCount(hospitals.length);
    for (const hospital of hospitals) {
      const row = page.getByTestId(`insurance-network-item-${hospital.id}`);
      await expect(row).toContainText(hospital.name);
      await expect(row.getByRole('img', { name: `Logotipo de ${hospital.name}`, exact: true })).toHaveCount(1);
      const logo = row.locator('img');
      await expect(logo).toHaveCount(1);
      await expect(logo).toHaveAttribute('src', new RegExp(`${hospital.logo}[^/]*\\.png`));
      await expect.poll(() => logo.evaluate(element => (element as HTMLImageElement).complete && (element as HTMLImageElement).naturalWidth > 0)).toBe(true);
      hospitalSources.set(hospital.id, (await logo.getAttribute('src'))!);
    }
    await settleLayout();
    expect(await network.getByTestId('directory-popup').boundingBox()).toEqual(frameBounds);
    await page.screenshot({ path: `test-results/insurance-network-hospitals-${width}.png` });
    await page.getByTestId('insurance-network-search').fill('medica');
    await expect(page.locator('[data-testid^="insurance-network-item-"]')).toHaveCount(1);
    await page.getByTestId('insurance-network-item-hospital-medica-sur').click();
    await expect(detail).toContainText('Puente de Piedra');
    await expect(detail.locator('img')).toHaveCount(1);
    await expect(detail.locator('img')).toHaveAttribute('src', hospitalSources.get('hospital-medica-sur')!);
    await expect.poll(() => detail.locator('img').evaluate(element => (element as HTMLImageElement).complete && (element as HTMLImageElement).naturalWidth > 0)).toBe(true);
    await page.screenshot({ path: `test-results/insurance-network-hospital-detail-${width}.png` });
    await network.getByTestId('directory-detail-back').click();
    await expect(page.getByTestId('insurance-network-search')).toHaveValue('medica');
    await page.getByTestId('insurance-network-search').fill('sin-resultados-ficticios');
    await expect(page.locator('[data-testid^="insurance-network-item-"]')).toHaveCount(0);
    await page.getByTestId('insurance-network-doctors').click();
    await expect(page.getByTestId('insurance-network-search')).toHaveValue('');
    await expect(page.locator('[data-testid^="insurance-network-item-"]')).toHaveCount(14);
    await page.getByTestId('insurance-network-hospitals').click();
    await expect(page.getByTestId('insurance-network-search')).toHaveValue('sin-resultados-ficticios');
    await page.getByTestId('insurance-network-search').fill('');
    await expect(page.locator('[data-testid^="insurance-network-item-"]')).toHaveCount(hospitals.length);
  }

  try {
    await page.goto(process.env.KLINI_INSURANCE_URL || 'http://127.0.0.1:8096');
    await page.getByTestId('menu-insurance').waitFor();
    await page.evaluate(() => {
      const key = '@klini/app-state:v1';
      const fixture = JSON.parse(localStorage.getItem(key)!) as AppState;
      const longConditions = Array.from({ length: 24 }, (_, index) => `Condición ficticia ${index + 1}: información de demostración sobre límites y requisitos que deben confirmarse con la aseguradora. No representa una cobertura real.`).join('\n\n');
      fixture.policies.find(policy => policy.id === 'policy-demo')!.coverage += `\n\n${longConditions}\n\nFin de condiciones ficticias para comprobar el desplazamiento.`;
      const sampleDoctor = fixture.doctors[0];
      fixture.doctors.push(...Array.from({ length: 8 }, (_, index) => ({ ...sampleDoctor, id: `doctor-network-qa-${index + 1}`, name: `Profesional ficticio de red ${index + 1}` })));
      localStorage.setItem(key, JSON.stringify(fixture));
    });
    await page.reload();
    await page.getByTestId('menu-insurance').click();
    await verifyUnifiedHome();
    await page.getByTestId('insurance-add-policy').click();
    await page.getByTestId('insurance-insurer').fill('Alta cancelada de ejemplo');
    await page.getByRole('button', { name: 'Volver', exact: true }).click();
    await verifyUnifiedHome();
    await expect(page.locator('[data-testid^="insurance-select-"]')).toHaveCount(1);
    await page.getByTestId('insurance-new').click();
    await expect(page.getByRole('heading', { name: 'Elige un plan', exact: true })).toBeVisible();
    await page.getByTestId('insurance-detail-back').click();
    await verifyUnifiedHome();
    await page.waitForTimeout(400);
    await page.screenshot({ path: 'test-results/insurance-home.png' });
    await verifyPolicyExpiryBadges();
    await page.screenshot({ path: 'test-results/insurance-policies.png' });
    await page.getByTestId('insurance-select-policy-demo').click();
    await expect(page.getByTestId('insurance-summary-card')).toContainText(/Sofía Martínez/i);
    await verifyDemoMemberCard('insurance-summary-card');
    await page.screenshot({ path: 'test-results/insurance-summary.png' });
    await page.getByTestId('insurance-manage').click();
    await expect(page.getByRole('button', { name: 'Editar póliza', exact: true })).toBeVisible();
    await page.getByTestId('insurance-close').click();
    await expect(page.getByTestId('insurance-summary-card')).toContainText(/Sofía Martínez/i);
    await page.getByTestId('insurance-manage').click();
    await expect(page.getByRole('button', { name: 'Editar póliza', exact: true })).toBeVisible();
    await page.getByTestId('insurance-detail-back').click();
    await expect(page.getByTestId('insurance-summary-card')).toContainText(/Sofía Martínez/i);
    const panel = await page.getByTestId('insurance-panel').boundingBox();

    await page.getByTestId('insurance-service-credential').click();
    await expect(page.getByTestId('insurance-credential-card-plan')).toHaveText('Gastos médicos mayores');
    await verifyDemoMemberCard('insurance-credential-card');
    await page.screenshot({ path: 'test-results/insurance-credential.png' });
    const credentialDownload = page.waitForEvent('download');
    await page.getByTestId('insurance-download-credential').click();
    const credential = await credentialDownload;
    expect(credential.suggestedFilename()).toMatch(/credencial.*\.pdf$/);
    const bytes = await readFile((await credential.path())!);
    expect((await PDFDocument.load(bytes)).getPageCount()).toBeGreaterThan(0);
    await page.getByTestId('insurance-popup-close').click();
    await settleLayout();
    const returnedPanel = (await page.getByTestId('insurance-panel').boundingBox())!;
    for (const edge of ['x', 'y', 'width', 'height'] as const) {
      expect(Math.abs(returnedPanel[edge] - panel![edge]), `Credential returns to the same summary ${edge}, allowing native layout rounding`).toBeLessThanOrEqual(1);
    }

    await page.getByTestId('insurance-service-coverage').click();
    await page.screenshot({ path: 'test-results/insurance-coverage.png' });
    await verifyCoverageExpansion(390);
    await page.getByTestId('insurance-popup-close').click();
    await page.getByTestId('insurance-service-documents').click();
    await expect(page.getByTestId('insurance-popup')).toHaveAccessibleName('Documentos');
    for (const kind of ['policy', 'conditions', 'receipts']) {
      const pendingDownload = page.waitForEvent('download');
      await page.getByTestId(`insurance-download-${kind}`).click();
      const download = await pendingDownload;
      expect(download.suggestedFilename()).toMatch(/\.pdf$/);
      expect((await PDFDocument.load(await readFile((await download.path())!))).getPageCount()).toBeGreaterThan(0);
    }
    await page.screenshot({ path: 'test-results/insurance-documents.png' });
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('insurance-popup')).toHaveCount(0);

    await page.getByTestId('insurance-service-network').click();
    await page.screenshot({ path: 'test-results/insurance-network.png' });
    await verifyNetworkLayout(390);
    await page.getByTestId('insurance-network-doctors').click();
    await page.getByTestId('insurance-network-search').fill('rios');
    await page.getByTestId('insurance-network-item-doctor-elena').click();
    await expect(page.getByTestId('insurance-network-detail')).toContainText('Medicina general');
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('insurance-network-popup')).toHaveCount(0);

    await page.getByTestId('insurance-detail-back').click();
    await page.getByTestId('insurance-add-policy').click();
    await page.getByTestId('insurance-insurer').fill('Plan familiar de ejemplo');
    await page.getByTestId('insurance-number').fill('FAM-0024');
    await page.getByTestId('insurance-save-policy').click();
    await expect(page.getByTestId('insurance-summary-card')).toContainText('0024');
    await page.getByTestId('insurance-detail-back').click();
    const policies = page.locator('[data-testid^="insurance-select-"]');
    await expect(policies).toHaveCount(2);
    await expect(page.getByRole('radio')).toHaveCount(0);
    await expect(page.getByTestId('insurance-view-selected')).toHaveCount(0);
    const familyButtonId = (await policies.filter({ hasText: 'Plan familiar de ejemplo' }).getAttribute('data-testid'))!;
    await page.getByTestId(familyButtonId).click();
    await expect(page.getByTestId('insurance-summary-card')).toContainText('0024');
    await page.getByTestId('insurance-detail-back').click();
    await verifyUnifiedHome();
    await page.getByTestId('insurance-select-policy-demo').click();
    await expect(page.getByText('GMM Corporativo Plus', { exact: true })).toBeVisible();
    await page.setViewportSize({ width: 320, height: 640 });
    await verifyDemoMemberCard('insurance-summary-card');
    for (const kind of ['credential', 'coverage', 'network', 'documents']) {
      await page.getByTestId(`insurance-service-${kind}`).click();
      await expect(page.getByTestId(kind === 'network' ? 'directory-close' : 'insurance-popup-close')).toBeInViewport();
      expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
      if (kind === 'credential') await verifyDemoMemberCard('insurance-credential-card');
      await page.screenshot({ path: `test-results/insurance-${kind}-320.png` });
      if (kind === 'coverage') await verifyCoverageExpansion(320);
      if (kind === 'network') await verifyNetworkLayout(320);
      await page.getByTestId(kind === 'network' ? 'directory-close' : 'insurance-popup-close').click();
    }
    await page.getByTestId('insurance-detail-back').click();
    await verifyUnifiedHome();
    await expect(page.getByTestId('insurance-view-selected')).toHaveCount(0);
    await expect(page.getByTestId(familyButtonId)).toBeInViewport();
    await page.getByTestId(familyButtonId).click();
    await expect(page.getByTestId('insurance-summary-card')).toContainText('0024');
    await page.getByTestId('insurance-detail-back').click();
    await verifyPolicyExpiryBadges();
    await page.screenshot({ path: 'test-results/insurance-policies-320.png' });
    await page.getByTestId('insurance-close').click();
    await page.waitForURL(url => url.pathname === '/');
    await page.reload();
    await page.getByTestId('menu-insurance').click();
    await verifyUnifiedHome();
    await expect(page.locator('[data-testid^="insurance-select-"]')).toHaveCount(2);
    await expect(page.getByTestId('insurance-view-selected')).toHaveCount(0);
    await page.getByTestId('insurance-select-policy-demo').click();
    await expect(page.getByText('GMM Corporativo Plus', { exact: true })).toBeVisible();
    await page.getByTestId('insurance-detail-back').click();
    await page.getByTestId(familyButtonId).click();
    await expect(page.getByTestId('insurance-summary-card')).toContainText('0024');
    await verifyRenewalFlow();
    expect(errors).toEqual([]);
    console.log('PASS unified insurance home, add/cancel/contract/manage navigation, real expiry dates and renewal eligibility/cancel/same-ID save, anchored coverage and unified network at 390/320px, circular doctor portraits/hospital logos, independent category searches, PDFs and persistence');
  } finally { await browser.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
