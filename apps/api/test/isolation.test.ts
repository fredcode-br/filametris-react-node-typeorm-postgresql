import { describe, expect, it } from 'vitest';
import { createFilament, createPrinter, registerUser } from './helpers.js';

describe('data isolation between organizations', () => {
  it('hides records of other organizations (404) and keeps lists separate', async () => {
    const a = await registerUser('Empresa A');
    const b = await registerUser('Empresa B');
    const filament = await createFilament(a);
    const printer = await createPrinter(a);
    const categories = await a.api.get('/expense-categories').expect(200);
    const expense = await a.api
      .post('/expenses', {
        description: 'Energia',
        categoryId: categories.body.data[0].id,
        amount: '100',
        expenseDate: '2026-12-01',
      })
      .expect(201);

    await b.api.get(`/filaments/${filament.id}`).expect(404);
    await b.api.get(`/printers/${printer.id}`).expect(404);
    await b.api.get(`/expenses/${expense.body.id}`).expect(404);
    await b.api
      .put(`/printers/${printer.id}`, {
        name: 'Hack',
        acquisitionValue: '1',
        lifespanHours: '1',
        powerWatts: '1',
      })
      .expect(404);
    await b.api.delete(`/expenses/${expense.body.id}`).expect(404);
    await b.api.post(`/filaments/${filament.id}/archive`).expect(404);

    const listB = await b.api.get('/filaments').expect(200);
    expect(listB.body.data).toHaveLength(0);
    const listA = await a.api.get('/filaments').expect(200);
    expect(listA.body.data).toHaveLength(1);
  });

  it('does not allow referencing another organization records', async () => {
    const a = await registerUser('Empresa C');
    const b = await registerUser('Empresa D');
    const printerA = await createPrinter(a);
    const filamentB = await createFilament(b);
    // Project in B pointing to A's printer.
    await b.api
      .post('/projects', {
        name: 'Invasão',
        commercialUnits: 1,
        physicalPieces: 1,
        projectDate: '2026-12-10',
        prints: [
          {
            printerId: printerA.id,
            filamentId: filamentB.id,
            gramsPerCycle: '10',
            minutesPerCycle: '10',
            cycles: '1',
          },
        ],
      })
      .expect(404);
    // Expense in B with A's category.
    const catA = (await a.api.get('/expense-categories')).body.data[0].id;
    await b.api
      .post('/expenses', {
        description: 'x',
        categoryId: catA,
        amount: '1',
        expenseDate: '2026-12-01',
      })
      .expect(404);
    // Filament in B with A's material.
    const matA = (await a.api.get('/filament-materials')).body.data[0].id;
    await b.api
      .post('/filaments', {
        name: 'x',
        materialId: matA,
        diameterMm: '1.75',
        spoolPrice: '1',
        netWeightKg: '1',
      })
      .expect(404);
  });

  it('dashboard and settings only reflect the own organization', async () => {
    const a = await registerUser('Empresa E');
    const b = await registerUser('Empresa F');
    await createPrinter(a);
    const dash = await b.api.get('/dashboard?from=2026-01-01&to=2026-12-31').expect(200);
    expect(dash.body.counts.printers).toBe(0);
    const sa = await a.api.get('/settings').expect(200);
    const sb = await b.api.get('/settings').expect(200);
    expect(sa.body.id).not.toBe(sb.body.id);
  });
});
