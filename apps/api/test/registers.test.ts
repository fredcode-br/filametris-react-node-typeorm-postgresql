import { describe, expect, it } from 'vitest';
import { createFilament, createPrinter, registerUser, unitId } from './helpers.js';

describe('filaments', () => {
  it('derives price per kg/g and spool length, and uses the weighted average of purchases', async () => {
    const u = await registerUser('Fil');
    const f = await createFilament(u);
    expect(f.derived.pricePerKg).toBe('90');
    expect(f.derived.pricePerGram).toBe('0.09');
    expect(Number(f.derived.lengthM).toFixed(2)).toBe('335.28'); // PLA default density 1.24
    expect(f.derived.priceSource).toBe('spool');

    await u.api
      .post(`/filaments/${f.id}/purchases`, {
        purchasedOn: '2026-11-01',
        spoolCount: '2',
        totalNetWeightKg: '2',
        totalAmount: '160',
        shippingAmount: '20',
      })
      .expect(201);
    const withAvg = await u.api
      .post(`/filaments/${f.id}/purchases`, {
        purchasedOn: '2026-12-01',
        spoolCount: '1',
        totalNetWeightKg: '1',
        totalAmount: '100',
      })
      .expect(201);
    expect(Number(withAvg.body.derived.pricePerKg).toFixed(4)).toBe('93.3333');
    expect(withAvg.body.derived.priceSource).toBe('average');

    const purchaseId = withAvg.body.purchases[0].id;
    const cancelled = await u.api
      .post(`/filaments/${f.id}/purchases/${purchaseId}/cancel`)
      .expect(200);
    expect(cancelled.body.derived.pricePerKg).toBe('90');

    const manual = await u.api
      .put(`/filaments/${f.id}`, {
        name: f.name,
        materialId: f.materialId,
        diameterMm: '1.75',
        spoolPrice: '90',
        netWeightKg: '1',
        manualPricePerKg: '80',
        manualLengthM: '330',
      })
      .expect(200);
    expect(manual.body.derived.priceSource).toBe('manual');
    expect(manual.body.derived.lengthM).toBe('330.00');
  });

  it('validates temperatures and blocks deleting a filament with history', async () => {
    const u = await registerUser('Fil2');
    const f = await createFilament(u);
    await u.api
      .post('/filaments', {
        name: 'x',
        materialId: f.materialId,
        diameterMm: '1.75',
        spoolPrice: '1',
        netWeightKg: '0',
      })
      .expect(422);
    await u.api
      .post('/filaments', {
        name: 'x',
        materialId: f.materialId,
        diameterMm: '1.75',
        spoolPrice: '1',
        netWeightKg: '1',
        nozzleTempMin: '230',
        nozzleTempMax: '200',
      })
      .expect(422);
    await u.api
      .post(`/filaments/${f.id}/purchases`, {
        purchasedOn: '2026-11-01',
        spoolCount: '1',
        totalNetWeightKg: '1',
        totalAmount: '90',
      })
      .expect(201);
    await u.api.delete(`/filaments/${f.id}`).expect(409);
    await u.api.post(`/filaments/${f.id}/archive`).expect(200);
    const list = await u.api.get('/filaments').expect(200);
    expect(list.body.data).toHaveLength(0);
    const archived = await u.api.get('/filaments?archived=true').expect(200);
    expect(archived.body.data).toHaveLength(1);
  });
});

describe('printers', () => {
  it('converts watts and derives hourly costs with the energy tariff from settings', async () => {
    const u = await registerUser('Imp');
    const p = await createPrinter(u);
    expect(p.powerKwhPerHour).toBe('0.150000');
    expect(p.derived.depreciationPerHour).toBe('0.5');
    expect(p.derived.maintenancePerHour).toBe('0.2');
    expect(p.derived.energyPerHour).toBe('0.1425'); // default tariff 0.95
    expect(p.derived.operationalCostPerHour).toBe('0.8425');
    await u.api
      .post('/printers', {
        name: 'x',
        acquisitionValue: '1000',
        residualValue: '2000',
        lifespanHours: '10',
        powerWatts: '100',
      })
      .expect(422);
  });
});

describe('supplies and packagings', () => {
  it('converts compatible purchase units and reproduces the packaging example (R$ 1,90)', async () => {
    const u = await registerUser('Ins');
    const un = await unitId(u, 'un');
    const m = await unitId(u, 'm');
    const cm = await unitId(u, 'cm');
    const g = await unitId(u, 'g');
    const mk = async (
      name: string,
      unit: string,
      quantity: string,
      total: string,
      purchaseUnit = unit,
    ) => {
      const res = await u.api.post('/supplies', { name, unitId: unit }).expect(201);
      await u.api
        .post(`/supplies/${res.body.id}/purchases`, {
          purchasedOn: '2026-12-01',
          quantity,
          unitId: purchaseUnit,
          totalAmount: total,
        })
        .expect(201);
      return (await u.api.get(`/supplies/${res.body.id}`)).body;
    };
    const box = await mk('Caixa', un, '10', '12');
    const bubble = await mk('Plástico bolha', m, '10', '15');
    const label = await mk('Etiqueta', un, '100', '10');
    const tape = await mk('Fita', m, '5000', '15', cm); // 50 m for R$ 15 → 0.30/m
    expect(tape.derived.unitCost).toBe('0.3');
    // Incompatible purchase unit.
    await u.api
      .post(`/supplies/${box.id}/purchases`, {
        purchasedOn: '2026-12-01',
        quantity: '1',
        unitId: g,
        totalAmount: '1',
      })
      .expect(422);

    const pack = await u.api
      .post('/packagings', {
        name: 'Embalagem padrão pequena',
        items: [
          { supplyId: box.id, quantity: '1', unitId: un },
          { supplyId: bubble.id, quantity: '0.30', unitId: m },
          { supplyId: label.id, quantity: '1', unitId: un },
          { supplyId: tape.id, quantity: '50', unitId: cm },
        ],
      })
      .expect(201);
    expect(Number(pack.body.derived.totalCost).toFixed(2)).toBe('1.90');

    // Updating a supply price updates the packaging reference cost.
    await u.api
      .put(`/supplies/${box.id}`, { name: 'Caixa', unitId: un, manualUnitCost: '2' })
      .expect(200);
    const after = await u.api.get(`/packagings/${pack.body.id}`).expect(200);
    expect(Number(after.body.derived.totalCost).toFixed(2)).toBe('2.70');

    const copy = await u.api.post(`/packagings/${pack.body.id}/duplicate`).expect(201);
    expect(copy.body.derived.items).toHaveLength(4);
    await u.api
      .post('/packagings', {
        name: 'Ruim',
        items: [{ supplyId: box.id, quantity: '1', unitId: g }],
      })
      .expect(422);
  });
});

describe('products', () => {
  it('creates kits with components, enforces unique SKU and duplicates', async () => {
    const u = await registerUser('Prod');
    const piece = await u.api.post('/products', { name: 'Peça', sku: 'PC-01' }).expect(201);
    const kit = await u.api
      .post('/products', {
        name: 'Kit 4 peças',
        sku: 'KIT-01',
        isKit: true,
        piecesPerUnit: 4,
        components: [{ name: 'Peça', quantity: '4', componentProductId: piece.body.id }],
      })
      .expect(201);
    expect(kit.body.components).toHaveLength(1);
    await u.api.post('/products', { name: 'Outro', sku: 'KIT-01' }).expect(409);
    await u.api
      .post('/products', { name: 'Não kit', components: [{ name: 'x', quantity: '1' }] })
      .expect(422);
    const dup = await u.api.post(`/products/${kit.body.id}/duplicate`).expect(201);
    expect(dup.body.sku).toBeNull();
    expect(dup.body.components).toHaveLength(1);
    const list = await u.api.get('/products?isKit=true').expect(200);
    expect(list.body.meta.total).toBe(2);
  });

  it('generates the SKU from category code, sequence and color code', async () => {
    const u = await registerUser('Sku');
    const colors = (await u.api.get('/product-colors')).body.data as {
      id: string;
      code: string;
    }[];
    const col = colors.find((c) => c.code === 'COL')!;
    const pre = colors.find((c) => c.code === 'PRE')!;
    expect(colors.length).toBeGreaterThanOrEqual(16);

    await u.api.post('/product-categories', { name: 'Informática' }).expect(422);
    const inf = await u.api
      .post('/product-categories', { name: 'Informática', code: 'inf' })
      .expect(201);
    expect(inf.body.code).toBe('INF');
    const dup = await u.api
      .post('/product-categories', { name: 'Infantil', code: 'INF' })
      .expect(409);
    expect(dup.body.error.details[0].path).toBe('code');
    const dec = await u.api
      .post('/product-categories', { name: 'Decoração', code: 'DEC' })
      .expect(201);

    const base = { categoryId: inf.body.id, colorId: col.id };
    const first = await u.api
      .post('/products', { name: 'Suporte notebook', sku: 'IGNORED', ...base })
      .expect(201);
    expect(first.body.sku).toBe('INF0001COL');
    expect(first.body.color.code).toBe('COL');
    const second = await u.api.post('/products', { name: 'Suporte celular', ...base }).expect(201);
    expect(second.body.sku).toBe('INF0002COL');

    // Only the color changes: same number, new suffix.
    const recolored = await u.api
      .put(`/products/${first.body.id}`, { name: 'Suporte notebook', ...base, colorId: pre.id })
      .expect(200);
    expect(recolored.body.sku).toBe('INF0001PRE');
    // Saving again without changes keeps the SKU.
    const again = await u.api
      .put(`/products/${first.body.id}`, { name: 'Suporte notebook 2', ...base, colorId: pre.id })
      .expect(200);
    expect(again.body.sku).toBe('INF0001PRE');
    // Another category: next number there.
    const moved = await u.api
      .put(`/products/${second.body.id}`, {
        name: 'Suporte celular',
        categoryId: dec.body.id,
        colorId: col.id,
      })
      .expect(200);
    expect(moved.body.sku).toBe('DEC0001COL');
    // Duplicates get a new number; a manual SKU that collides is skipped.
    await u.api.post('/products', { name: 'Manual', sku: 'INF0003PRE' }).expect(201);
    const copy = await u.api.post(`/products/${first.body.id}/duplicate`).expect(201);
    expect(copy.body.sku).toBe('INF0004PRE');
    const filtered = await u.api.get(`/products?colorId=${col.id}`).expect(200);
    expect(filtered.body.meta.total).toBe(1);
    // Without color the SKU is typed by hand.
    const manual = await u.api
      .post('/products', { name: 'Sem cor', categoryId: inf.body.id, sku: 'X-1' })
      .expect(201);
    expect(manual.body.sku).toBe('X-1');
    // Subcategories have no code.
    const sub = await u.api
      .post('/product-categories', { name: 'Mouses', parentId: inf.body.id, code: 'MOU' })
      .expect(201);
    expect(sub.body.code).toBeNull();
  });

  it('adopts SKUs already typed in the automatic format', async () => {
    const { dataSource } = await import('../src/database/data-source.js');
    const { AdoptExistingSkus1798000000000 } =
      await import('../src/database/migrations/1798000000000-AdoptExistingSkus.js');
    const u = await registerUser('Adota');
    const colors = (await u.api.get('/product-colors')).body.data as { id: string; code: string }[];
    const col = colors.find((c) => c.code === 'COL')!;
    // Category got TEC from its name, but the products were typed as INF….
    const cat = await u.api
      .post('/product-categories', { name: 'Tecnologia', code: 'TEC' })
      .expect(201);
    const a = await u.api
      .post('/products', { name: 'A', sku: 'INF0001COL', categoryId: cat.body.id })
      .expect(201);
    await u.api
      .post('/products', { name: 'B', sku: 'INF0007PRE', categoryId: cat.body.id })
      .expect(201);
    const qr = dataSource.createQueryRunner();
    try {
      await new AdoptExistingSkus1798000000000().up(qr);
    } finally {
      await qr.release();
    }
    const cats = (await u.api.get('/product-categories')).body.data as {
      id: string;
      code: string;
      skuSequence: number;
    }[];
    const updated = cats.find((c) => c.id === cat.body.id)!;
    expect(updated.code).toBe('INF');
    expect(updated.skuSequence).toBe(7);
    const got = await u.api.get(`/products/${a.body.id}`).expect(200);
    expect(got.body.sku).toBe('INF0001COL');
    expect(got.body.color.code).toBe('COL');
    expect(got.body.skuNumber).toBe(1);
    // Saving keeps it; a new product continues the sequence.
    const saved = await u.api
      .put(`/products/${a.body.id}`, { name: 'A2', categoryId: cat.body.id, colorId: col.id })
      .expect(200);
    expect(saved.body.sku).toBe('INF0001COL');
    const next = await u.api
      .post('/products', { name: 'C', categoryId: cat.body.id, colorId: col.id })
      .expect(201);
    expect(next.body.sku).toBe('INF0008COL');
    // A typed SKU without a known color is adopted when the color is chosen.
    const typed = await u.api
      .post('/products', { name: 'D', sku: 'INF0020XYZ', categoryId: cat.body.id })
      .expect(201);
    const chosen = await u.api
      .put(`/products/${typed.body.id}`, { name: 'D', categoryId: cat.body.id, colorId: col.id })
      .expect(200);
    expect(chosen.body.sku).toBe('INF0020COL');
    // Also when the category is chosen later.
    const loose = await u.api.post('/products', { name: 'E', sku: 'INF0030COL' }).expect(201);
    const placed = await u.api
      .put(`/products/${loose.body.id}`, { name: 'E', categoryId: cat.body.id, colorId: col.id })
      .expect(200);
    expect(placed.body.sku).toBe('INF0030COL');
  });

  it('attaches print files by link', async () => {
    const u = await registerUser('Prod2');
    const p = await u.api.post('/products', { name: 'Vaso' }).expect(201);
    await u.api.post(`/products/${p.body.id}/files`, { name: 'Vaso', format: 'stl' }).expect(422);
    const res = await u.api
      .post(`/products/${p.body.id}/files`, {
        name: 'Vaso',
        format: 'stl',
        version: 'v2',
        externalUrl: 'https://example.com/vaso.stl',
      })
      .expect(201);
    expect(res.body.files).toHaveLength(1);
  });
});

describe('expenses', () => {
  it('derives overdue status, filters, totals, payment and deletion rules', async () => {
    const u = await registerUser('Desp');
    const cat = (await u.api.get('/expense-categories')).body.data.find(
      (c: { name: string }) => c.name === 'Energia elétrica',
    );
    const overdue = await u.api
      .post('/expenses', {
        description: 'Conta antiga',
        categoryId: cat.id,
        amount: '120.50',
        expenseDate: '2020-01-01',
        dueDate: '2020-01-10',
      })
      .expect(201);
    expect(overdue.body.displayStatus).toBe('overdue');
    await u.api
      .post('/expenses', {
        description: 'Paga',
        categoryId: cat.id,
        amount: '50',
        expenseDate: '2020-01-02',
        status: 'paid',
      })
      .expect(422);
    const paid = await u.api
      .post('/expenses', {
        description: 'Paga',
        categoryId: cat.id,
        amount: '50',
        expenseDate: '2020-01-02',
        status: 'paid',
        paidAt: '2020-01-02',
      })
      .expect(201);
    const list = await u.api.get('/expenses?status=overdue').expect(200);
    expect(list.body.data).toHaveLength(1);
    expect(list.body.summary.overdue).toBe('120.50');
    const all = await u.api.get('/expenses?from=2020-01-01&to=2020-01-31').expect(200);
    expect(all.body.summary.total).toBe('170.50');
    expect(all.body.summary.paid).toBe('50.00');

    await u.api.delete(`/expenses/${paid.body.id}`).expect(409);
    const payed = await u.api
      .post(`/expenses/${overdue.body.id}/pay`, { paidAt: '2026-12-01', paymentMethod: 'pix' })
      .expect(200);
    expect(payed.body.displayStatus).toBe('paid');
    const cancelled = await u.api.post(`/expenses/${paid.body.id}/cancel`).expect(200);
    expect(cancelled.body.displayStatus).toBe('cancelled');

    const csv = await u.api.get('/expenses/export.csv').expect(200);
    expect(csv.headers['content-type']).toContain('text/csv');
    expect(csv.text).toContain('Conta antiga');
    expect(csv.text).toContain('120,50');
  });

  it('generates recurring occurrences once and only changes future ones', async () => {
    const u = await registerUser('Rec');
    const cat = (await u.api.get('/expense-categories')).body.data[0];
    const rec = await u.api
      .post('/expense-recurrences', {
        description: 'Aluguel',
        categoryId: cat.id,
        amount: '1000',
        frequency: 'monthly',
        startDate: '2026-10-31',
      })
      .expect(201);
    const first = await u.api.get(`/expenses?recurrenceId=${rec.body.id}&pageSize=100`).expect(200);
    const dates = (first.body.data as { expenseDate: string }[]).map((e) => e.expenseDate).sort();
    expect(dates[0]).toBe('2026-10-31');
    expect(dates[1]).toBe('2026-11-30'); // clamped to month length
    // Listing again does not duplicate.
    const again = await u.api.get(`/expenses?recurrenceId=${rec.body.id}&pageSize=100`).expect(200);
    expect(again.body.meta.total).toBe(first.body.meta.total);

    await u.api
      .put(`/expense-recurrences/${rec.body.id}`, {
        description: 'Aluguel',
        categoryId: cat.id,
        amount: '1100',
        frequency: 'monthly',
        startDate: '2026-10-31',
      })
      .expect(200);
    const changed = await u.api
      .get(`/expenses?recurrenceId=${rec.body.id}&pageSize=100&sort=expenseDate`)
      .expect(200);
    const byDate = changed.body.data as { expenseDate: string; amount: string }[];
    expect(byDate.find((e) => e.expenseDate === '2026-10-31')?.amount).toBe('1000.00');
    expect(byDate.filter((e) => e.amount === '1100.00').length).toBeGreaterThan(0);
  });
});
