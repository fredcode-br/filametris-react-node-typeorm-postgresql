import { describe, expect, it } from 'vitest';
import { type TestUser, createPrinter, productRefs, registerUser } from './helpers.js';

export async function createProduct(u: TestUser, overrides: object = {}) {
  const refs = await productRefs(u);
  return (await u.api.post('/products', { name: 'Vaso', ...refs, ...overrides }).expect(201)).body;
}

const createProject = async (u: TestUser, productId: string | null) =>
  (
    await u.api
      .post('/projects', {
        name: 'Vaso lote',
        productId,
        commercialUnits: 2,
        physicalPieces: 4,
        projectDate: '2026-12-20',
      })
      .expect(201)
  ).body.project;

const stockOf = async (u: TestUser, id: string) =>
  (await u.api.get(`/products/${id}`).expect(200)).body.stockQuantity as number;

describe('product stock', () => {
  it('starts, changes only when sent, and keeps a history', async () => {
    const u = await registerUser('Estoque');
    const p = await createProduct(u, { stockQuantity: 5, minStock: 3 });
    expect(p).toMatchObject({ stockQuantity: 5, minStock: 3 });
    const base = { name: 'Vaso novo', categoryId: p.categoryId, colorId: p.colorId };
    // Editing other fields keeps stock and minimum.
    const edited = await u.api.put(`/products/${p.id}`, base).expect(200);
    expect(edited.body).toMatchObject({ name: 'Vaso novo', stockQuantity: 5, minStock: 3 });
    await u.api.put(`/products/${p.id}`, { ...base, stockQuantity: 8 }).expect(200);
    await u.api.post(`/products/${p.id}/stock-movements`, { mode: 'out', quantity: 6 }).expect(201);
    await u.api.post(`/products/${p.id}/stock-movements`, { mode: 'out', quantity: 3 }).expect(422);
    await u.api.post(`/products/${p.id}/stock-movements`, { mode: 'in', quantity: 0 }).expect(422);
    expect(await stockOf(u, p.id)).toBe(2);
    const low = await u.api.get('/products?lowStock=true').expect(200);
    expect(low.body.data.map((x: { id: string }) => x.id)).toEqual([p.id]);
    const moves = (await u.api.get(`/products/${p.id}/stock-movements`).expect(200)).body.data;
    expect(
      moves.map((m: { quantity: number; balanceAfter: number }) => [m.quantity, m.balanceAfter]),
    ).toEqual([
      [-6, 2],
      [3, 8],
      [5, 5],
    ]);
    // Copies start empty.
    const copy = await u.api.post(`/products/${p.id}/duplicate`).expect(201);
    expect(copy.body).toMatchObject({ stockQuantity: 0, minStock: 3 });
  });

  it('does not lose simultaneous changes', async () => {
    const u = await registerUser('Simultaneo');
    const p = await createProduct(u);
    await Promise.all(
      Array.from({ length: 10 }, () =>
        u.api.post(`/products/${p.id}/stock-movements`, { mode: 'in', quantity: 1 }).expect(201),
      ),
    );
    expect(await stockOf(u, p.id)).toBe(10);
  });
});

describe('print jobs', () => {
  it('goes from printing to done and adds the units to the stock once', async () => {
    const u = await registerUser('Impressao');
    const printer = await createPrinter(u);
    const product = await createProduct(u, { piecesPerUnit: 2, stockQuantity: 1 });
    const project = await createProject(u, product.id);
    const input = { projectId: project.id, printerId: printer.id, status: 'printing' };
    const job = (await u.api.post('/print-jobs', input).expect(201)).body;
    expect(job).toMatchObject({ status: 'printing', finishedAt: null, producedPieces: null });
    await u.api.post(`/print-jobs/${job.id}/stock`).expect(409);
    await u.api.put(`/print-jobs/${job.id}`, { ...input, status: 'done' }).expect(422);
    const done = await u.api
      .put(`/print-jobs/${job.id}`, { ...input, status: 'done', producedPieces: 7 })
      .expect(200);
    expect(done.body.finishedAt).not.toBeNull();
    const pending = await u.api.get('/print-jobs?pendingStock=true').expect(200);
    expect(pending.body.data).toHaveLength(1);

    // Double click: only one is accepted.
    const results = await Promise.all([
      u.api.post(`/print-jobs/${job.id}/stock`),
      u.api.post(`/print-jobs/${job.id}/stock`),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(await stockOf(u, product.id)).toBe(4); // 1 + 7 pieces ÷ 2

    // Posted prints are locked until reversed.
    await u.api.put(`/print-jobs/${job.id}`, { ...input, status: 'failed' }).expect(409);
    await u.api.delete(`/print-jobs/${job.id}`).expect(409);
    await u.api.delete(`/projects/${project.id}`).expect(409);
    await u.api.delete(`/print-jobs/${job.id}/stock`).expect(200);
    expect(await stockOf(u, product.id)).toBe(1);
    await u.api.delete(`/print-jobs/${job.id}/stock`).expect(409);
    await u.api.post(`/print-jobs/${job.id}/stock`, { units: 8 }).expect(422);
    await u.api.post(`/print-jobs/${job.id}/stock`, { units: 2 }).expect(200);
    expect(await stockOf(u, product.id)).toBe(3);
  });

  it('needs a product to go to the stock and filters by local date', async () => {
    const u = await registerUser('SemProduto');
    const project = await createProject(u, null);
    const job = (
      await u.api
        .post('/print-jobs', {
          projectId: project.id,
          status: 'done',
          producedPieces: 1,
          startedAt: '2026-12-20T23:30:00-03:00',
        })
        .expect(201)
    ).body;
    await u.api.post(`/print-jobs/${job.id}/stock`).expect(422);
    const day = await u.api.get('/print-jobs?from=2026-12-20&to=2026-12-20').expect(200);
    expect(day.body.data).toHaveLength(1);
    await u.api.delete(`/print-jobs/${job.id}`).expect(204);
  });

  it('is isolated between organizations', async () => {
    const a = await registerUser('PrintA');
    const b = await registerUser('PrintB');
    const product = await createProduct(a);
    const project = await createProject(a, product.id);
    const input = { projectId: project.id, status: 'done', producedPieces: 4 };
    await b.api.post('/print-jobs', input).expect(404);
    const job = (await a.api.post('/print-jobs', input).expect(201)).body;
    await b.api.get(`/print-jobs/${job.id}`).expect(404);
    await b.api.post(`/print-jobs/${job.id}/stock`).expect(404);
    await b.api
      .post(`/products/${product.id}/stock-movements`, { mode: 'in', quantity: 1 })
      .expect(404);
    await b.api.get(`/products/${product.id}/stock-movements`).expect(404);
  });
});
