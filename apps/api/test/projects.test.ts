import { describe, expect, it } from 'vitest';
import { type TestUser, createFilament, createPrinter, registerUser, unitId } from './helpers.js';

async function setup(user: TestUser) {
  // Deterministic parameters: tariff 1, labor 30/h, failure 0, margin 30, tax 6, no rounding.
  const settings = (await user.api.get('/settings')).body;
  await user.api
    .put('/settings', {
      energyCostPerKwh: '1',
      laborCostPerHour: '30',
      failureRatePct: '0',
      baseMarginPct: '30',
      salesTaxPct: '6',
      additionalCostPerUnit: '0',
      roundingMode: 'none',
      defaultDirectProfileId: settings.defaultDirectProfileId,
      defaultMarketplaceProfileId: null,
    })
    .expect(200);
  const filament = await createFilament(user); // R$ 0,09/g
  const printer = await createPrinter(user, { powerKwhPerHour: '0.15', powerWatts: null }); // 0.5 dep + 0.2 maint
  const marketplace = await user.api
    .post('/pricing-profiles', {
      name: 'Marketplace X',
      kind: 'marketplace',
      feePct: '14',
      fixedFee: '6',
      fixedFeeScope: 'unit',
      sellerShippingCost: '0',
      shippingScope: 'order',
      otherFixedCosts: '0',
      otherFixedCostsScope: 'unit',
    })
    .expect(201);
  return {
    filament,
    printer,
    marketplace: marketplace.body,
    directId: settings.defaultDirectProfileId as string,
  };
}

const baseProject = (filamentId: string, printerId: string) => ({
  name: 'Suporte de headset',
  commercialUnits: 3,
  physicalPieces: 3,
  projectDate: '2026-12-10',
  prints: [{ printerId, filamentId, gramsPerCycle: '150', minutesPerCycle: '240', cycles: '3' }],
  labor: [{ kind: 'finishing', minutes: '10', scope: 'unit' }],
});

describe('projects', () => {
  it('calculates on save and becomes "calculated"', async () => {
    const u = await registerUser('Proj');
    const { filament, printer, marketplace } = await setup(u);
    const res = await u.api.post('/projects', baseProject(filament.id, printer.id)).expect(201);
    expect(res.body.calculationError).toBeNull();
    const p = res.body.project;
    expect(p.status).toBe('calculated');
    const costs = p.lastCalculation.results.cost.costs;
    // Spec example: 450 g, 12 h. Filament 40.5, energy 1.8, dep 6, maint 2.4, labor 30 min × 30/h = 15.
    expect(p.lastCalculation.results.cost.totals.filamentGrams).toBe('450');
    expect(costs.printSubtotal).toBe('50.7');
    expect(costs.labor).toBe('15');
    expect(costs.total).toBe('65.7');
    expect(costs.perUnit).toBe('21.9');
    const pricing = p.lastCalculation.results.pricing as {
      id: string;
      ok: boolean;
      result: { unitPrice: string };
    }[];
    // Direct: 21.9 / (1 − 0.30 − 0.06) = 34.21875
    expect(pricing.find((x) => x.id !== marketplace.id)?.result.unitPrice).toBe('34.21875');
    // Marketplace: (21.9 + 6) / (1 − 0.30 − 0.06 − 0.14) = 55.8
    expect(pricing.find((x) => x.id === marketplace.id)?.result.unitPrice).toBe('55.8');
    expect(p.lastCalculation.primaryPrice).toBe('102.66');
  });

  it('keeps incomplete projects as draft and reports why', async () => {
    const u = await registerUser('Proj2');
    const { printer } = await setup(u);
    const res = await u.api
      .post('/projects', {
        ...baseProject('00000000-0000-4000-8000-000000000000', printer.id),
        prints: [],
        labor: [],
      })
      .expect(201);
    expect(res.body.project.status).toBe('draft');
  });

  it('preserves finalized versions when prices change and creates a new version on recalculation', async () => {
    const u = await registerUser('Proj3');
    const { filament, printer } = await setup(u);
    const created = (
      await u.api.post('/projects', baseProject(filament.id, printer.id)).expect(201)
    ).body.project;
    const finalized = await u.api.post(`/projects/${created.id}/finalize`).expect(200);
    expect(finalized.body.status).toBe('finalized');
    expect(finalized.body.versions).toHaveLength(1);

    // R$ 80/kg → R$ 100/kg must not change version 1.
    await u.api
      .put(`/filaments/${filament.id}`, {
        name: filament.name,
        materialId: filament.materialId,
        diameterMm: '1.75',
        spoolPrice: '100',
        netWeightKg: '1',
      })
      .expect(200);
    const v1 = await u.api.get(`/projects/${created.id}/versions/1`).expect(200);
    expect(v1.body.snapshot.refs.filaments[filament.id].pricePerGram).toBe('0.09');
    expect(v1.body.snapshot.evaluation.cost.costs.filament).toBe('40.5');

    // Editing a finalized project is blocked.
    await u.api.put(`/projects/${created.id}`, baseProject(filament.id, printer.id)).expect(409);

    const recalculated = await u.api.post(`/projects/${created.id}/recalculate`).expect(200);
    expect(recalculated.body.versions).toHaveLength(2);
    const v2 = await u.api.get(`/projects/${created.id}/versions/2`).expect(200);
    expect(v2.body.reason).toBe('recalculate');
    expect(v2.body.snapshot.evaluation.cost.costs.filament).toBe('45');
    const v1Again = await u.api.get(`/projects/${created.id}/versions/1`).expect(200);
    expect(v1Again.body.snapshot.evaluation.cost.costs.filament).toBe('40.5');

    // Projects with versions cannot be deleted; they can be reopened and cancelled.
    await u.api.delete(`/projects/${created.id}`).expect(409);
    const reopened = await u.api.post(`/projects/${created.id}/reopen`).expect(200);
    expect(reopened.body.status).toBe('calculated');
    await u.api.post(`/projects/${created.id}/cancel`).expect(200);
  });

  it('handles kits with per-piece supplies and per-unit packaging', async () => {
    const u = await registerUser('Kit');
    const { filament, printer } = await setup(u);
    const un = await unitId(u, 'un');
    const magnet = (
      await u.api.post('/supplies', { name: 'Ímã', unitId: un, manualUnitCost: '0.5' }).expect(201)
    ).body;
    const box = (
      await u.api
        .post('/supplies', { name: 'Caixa', unitId: un, manualUnitCost: '1.9' })
        .expect(201)
    ).body;
    const pack = (
      await u.api
        .post('/packagings', {
          name: 'Caixa kit',
          items: [{ supplyId: box.id, quantity: '1', unitId: un }],
        })
        .expect(201)
    ).body;
    const res = await u.api
      .post('/projects', {
        name: 'Kit 10×4',
        commercialUnits: 10,
        physicalPieces: 40,
        projectDate: '2026-12-10',
        prints: [
          {
            printerId: printer.id,
            filamentId: filament.id,
            gramsPerCycle: '100',
            minutesPerCycle: '60',
            cycles: '4',
          },
        ],
        supplies: [{ supplyId: magnet.id, quantity: '1', unitId: un, scope: 'piece' }],
        packagings: [{ packagingId: pack.id, quantity: '1', scope: 'unit' }],
      })
      .expect(201);
    const lines = res.body.project.lastCalculation.results.cost.lines;
    expect(lines.supplies[0].batchQuantity).toBe('40');
    expect(lines.packagings[0].batchQuantity).toBe('10');
    expect(res.body.project.lastCalculation.results.cost.costs.supplies).toBe('20');
    expect(res.body.project.lastCalculation.results.cost.costs.packaging).toBe('19');
  });

  it('simulates a manual price, duplicates and supports manual print values (quick calculator)', async () => {
    const u = await registerUser('Sim');
    const { filament, printer, marketplace } = await setup(u);
    const p = (await u.api.post('/projects', baseProject(filament.id, printer.id)).expect(201)).body
      .project;
    const sim = await u.api
      .post(`/projects/${p.id}/simulate`, { profileId: marketplace.id, unitPrice: '30' })
      .expect(200);
    expect(sim.body.isLoss).toBe(true);
    const dup = await u.api.post(`/projects/${p.id}/duplicate`).expect(201);
    expect(dup.body.project.name).toContain('(cópia)');
    expect(dup.body.project.versions).toHaveLength(0);

    const quick = await u.api
      .post('/projects', {
        name: 'Da calculadora',
        commercialUnits: 1,
        physicalPieces: 1,
        projectDate: '2026-12-10',
        origin: 'quick_calculator',
        prints: [
          {
            gramsPerCycle: '100',
            minutesPerCycle: '60',
            cycles: '1',
            pricePerGramOverride: '0.1',
            powerKwhPerHourOverride: '0.2',
            depreciationPerHourOverride: '1',
            maintenancePerHourOverride: '0.5',
          },
        ],
      })
      .expect(201);
    // 10 + 0.2 (energy, tariff 1) + 1 + 0.5
    expect(quick.body.project.lastCalculation.results.cost.costs.total).toBe('11.7');

    const preview = await u.api
      .post('/projects/preview', baseProject(filament.id, printer.id))
      .expect(200);
    expect(preview.body.evaluation.cost.costs.total).toBe('65.7');
    const refs = await u.api.get('/projects/reference-data').expect(200);
    expect(refs.body.filaments[filament.id].pricePerGram).toBe('0.09');
  });

  it('blocks invalid margins with a clear message in the profile comparison', async () => {
    const u = await registerUser('Den');
    const { filament, printer, marketplace } = await setup(u);
    const res = await u.api
      .post('/projects', { ...baseProject(filament.id, printer.id), marginPct: '85' })
      .expect(201);
    const pricing = res.body.project.lastCalculation.results.pricing as {
      id: string;
      ok: boolean;
      error?: { message: string };
    }[];
    const mk = pricing.find((x) => x.id === marketplace.id)!;
    expect(mk.ok).toBe(false);
    expect(mk.error?.message).toMatch(/menor que 100%/);
  });

  it('feeds the dashboard with estimates separate from expenses', async () => {
    const u = await registerUser('Dash');
    const { filament, printer } = await setup(u);
    await u.api.post('/projects', baseProject(filament.id, printer.id)).expect(201);
    const dash = await u.api.get('/dashboard?from=2026-12-01&to=2026-12-31').expect(200);
    expect(dash.body.estimates.projectsCounted).toBe(1);
    expect(dash.body.estimates.averageCost).toBe('65.7');
    expect(dash.body.charts.filamentConsumption[0].grams).toBe('450');
    expect(dash.body.charts.monthlyExpenses).toHaveLength(12);
    expect(dash.body.expenses.total).toBe('0');
  });
});
