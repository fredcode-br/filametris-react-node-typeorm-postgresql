import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { app, productRefs, registerUser, type TestUser } from './helpers.js';

const root = () => process.env.STORAGE_LOCAL_DIR!;
// 1×1 transparent PNG
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
);
const STL = Buffer.from('solid x\nendsolid x\n');

async function upload(u: TestUser, purpose: string, name: string, data: Buffer) {
  const res = await request(app)
    .post(`/api/v1/files?purpose=${purpose}`)
    .set('Authorization', `Bearer ${u.token}`)
    .attach('file', data, name)
    .expect(201);
  return res.body.id as string;
}

const exists = (...parts: string[]) => existsSync(path.join(root(), ...parts));

describe('file folders', () => {
  it('keeps product files in Empresa/Produtos/<SKU - Nome> with Imagens and Projetos', async () => {
    const u = await registerUser('Pastas');
    const org = 'Pastas 3D';
    const color = (await u.api.get('/product-colors')).body.data.find(
      (c: { code: string }) => c.code === 'COL',
    );
    const cat = await u.api
      .post('/product-categories', { name: 'Informática', code: 'INF' })
      .expect(201);
    const p = await u.api
      .post('/products', { name: 'Suporte', categoryId: cat.body.id, colorId: color.id })
      .expect(201);
    const folder = ['Produtos', 'INF0001COL - Suporte'];

    const img = await upload(u, 'product_image', 'Imagem1.png', PNG);
    expect(exists(org, '_Envios')).toBe(true);
    await u.api
      .put(`/products/${p.body.id}/images`, { mainImageFileId: img, imageFileIds: [img] })
      .expect(200);
    expect(exists(org, ...folder, 'Imagens', 'Imagem1.png')).toBe(true);

    const base = await upload(u, 'product_file', 'arquivobase.stl', STL);
    await u.api
      .post(`/products/${p.body.id}/files`, { name: 'Base', format: 'stl', fileId: base })
      .expect(201);
    const proj = await upload(u, 'product_file', 'projeto1.3mf', STL);
    const withFiles = await u.api
      .post(`/products/${p.body.id}/files`, { name: 'Placa', format: '3mf', fileId: proj })
      .expect(201);
    expect(exists(org, ...folder, 'arquivobase.stl')).toBe(true);
    expect(exists(org, ...folder, 'Projetos', 'projeto1.3mf')).toBe(true);
    expect(withFiles.body.folder).toBe(`${org}/Produtos/INF0001COL - Suporte`);
    expect(exists(org, '_Envios')).toBe(false); // empty folders are removed

    // Downloads still work after moving.
    const url = (await u.api.get(`/files/${base}/url`).expect(200)).body.url as string;
    const raw = await request(app)
      .get(new URL(url).pathname + new URL(url).search)
      .buffer(true)
      .parse((res, cb) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => cb(null, Buffer.concat(chunks)));
      })
      .expect(200);
    expect((raw.body as Buffer).toString()).toContain('solid x');

    // Renaming the product renames the folder.
    await u.api
      .put(`/products/${p.body.id}`, {
        name: 'Suporte notebook',
        categoryId: cat.body.id,
        colorId: color.id,
      })
      .expect(200);
    const renamed = ['Produtos', 'INF0001COL - Suporte notebook'];
    expect(exists(org, ...renamed, 'Projetos', 'projeto1.3mf')).toBe(true);
    expect(exists(org, ...folder)).toBe(false);

    // Duplicates get their own copies.
    await u.api.post(`/products/${p.body.id}/duplicate`).expect(201);
    expect(
      exists(org, 'Produtos', 'INF0002COL - Suporte notebook (cópia)', 'arquivobase.stl'),
    ).toBe(true);
    expect(exists(org, ...renamed, 'arquivobase.stl')).toBe(true);

    // Removed files go to Lixeira, never deleted.
    const fileRow = withFiles.body.files.find((f: { name: string }) => f.name === 'Placa');
    await u.api.delete(`/products/${p.body.id}/files/${fileRow.id}`).expect(200);
    expect(exists(org, 'Lixeira', 'projeto1.3mf')).toBe(true);
    expect(exists(org, ...renamed, 'Projetos')).toBe(false);
  });

  it('files expense receipts by month', async () => {
    const u = await registerUser('Recibo');
    const cat = (await u.api.get('/expense-categories')).body.data[0];
    const receipt = await upload(u, 'receipt', 'nota.png', PNG);
    await u.api
      .post('/expenses', {
        description: 'Conta de luz',
        categoryId: cat.id,
        amount: '100',
        expenseDate: '2026-11-05',
        receiptFileId: receipt,
      })
      .expect(201);
    expect(exists('Recibo 3D', 'Despesas', '2026-11', '2026-11-05 Conta de luz.png')).toBe(true);
  });

  it('moves files saved with the old layout on startup (idempotent)', async () => {
    const { dataSource } = await import('../src/database/data-source.js');
    const { RequestContext } = await import('../src/lib/context.js');
    const { organizeAllFiles } = await import('../src/modules/files/file-folders.js');
    const u = await registerUser('Antigo');
    const p = await u.api
      .post('/products', { name: 'Vaso', ...(await productRefs(u, 'VAS')) })
      .expect(201);
    // A file stored before folders existed: <orgId>/product_file/<uuid>.stl
    const key = `${u.organizationId}/product_file/0b9f1c56-4f5e-4c1a-9a4e-0d9a3f6b2c11.stl`;
    await mkdir(path.dirname(path.join(root(), key)), { recursive: true });
    await writeFile(path.join(root(), key), STL);
    const [file] = await dataSource.query(
      `INSERT INTO stored_files (organization_id, storage_key, original_name, mime_type, size_bytes, checksum, purpose)
       VALUES ($1, $2, 'vaso.stl', 'model/stl', 20, 'x', 'product_file') RETURNING id`,
      [u.organizationId, key],
    );
    await dataSource.query(
      `INSERT INTO product_files (organization_id, product_id, name, format, kind, file_id)
       VALUES ($1, $2, 'Vaso', 'stl', 'base', $3)`,
      [u.organizationId, p.body.id, file.id],
    );
    const ctx = (organizationId: string) =>
      new RequestContext(
        {
          userId: '00000000-0000-0000-0000-000000000000',
          organizationId,
          role: 'system',
          timezone: 'UTC',
        },
        dataSource.manager,
      );
    await organizeAllFiles(ctx);
    await organizeAllFiles(ctx);
    expect(exists('Antigo 3D', 'Produtos', 'VAS0001COL - Vaso', 'vaso.stl')).toBe(true);
    expect(exists(u.organizationId)).toBe(false);
  });

  it('keeps accents in uploaded file names', async () => {
    const u = await registerUser('Acento');
    const id = await upload(u, 'product_image', 'Organizadores em Três Cores.png', PNG);
    const res = await u.api.get(`/files/${id}/url`).expect(200);
    expect(res.body.file.originalName).toBe('Organizadores em Três Cores.png');
  });
});

describe('project print files', () => {
  it('stores project files in the product Projetos folder, or in Projetos/<projeto>', async () => {
    const u = await registerUser('ArqProj');
    const org = 'ArqProj 3D';
    const refs = await productRefs(u, 'VAS');
    const product = await u.api.post('/products', { name: 'Vaso', ...refs }).expect(201);
    const base = { commercialUnits: 1, physicalPieces: 1, projectDate: '2026-12-10' };
    const loose = await u.api.post('/projects', { name: 'Teste de suporte', ...base }).expect(201);
    const pid = loose.body.project.id as string;

    const stl = await upload(u, 'product_file', 'suporte.stl', STL);
    const list = await u.api
      .post(`/projects/${pid}/files`, { name: 'Suporte', format: 'stl', fileId: stl })
      .expect(201);
    expect(list.body.data).toHaveLength(1);
    expect(list.body.data[0].file.originalName).toBe('suporte.stl');
    expect(exists(org, 'Projetos', 'Teste de suporte', 'suporte.stl')).toBe(true);
    await u.api
      .post(`/projects/${pid}/files`, { name: 'Link', format: '3mf', externalUrl: 'https://x.y/z' })
      .expect(201);
    await u.api.post(`/projects/${pid}/files`, { name: 'Nada', format: 'stl' }).expect(422);

    // Linking the project to a product moves its files to the product's Projetos folder.
    await u.api
      .put(`/projects/${pid}`, { name: 'Teste de suporte', ...base, productId: product.body.id })
      .expect(200);
    expect(exists(org, 'Produtos', 'VAS0001COL - Vaso', 'Projetos', 'suporte.stl')).toBe(true);
    expect(exists(org, 'Projetos')).toBe(false);
    // And they follow the product folder when the product is renamed.
    await u.api.put(`/products/${product.body.id}`, { name: 'Vaso alto', ...refs }).expect(200);
    expect(exists(org, 'Produtos', 'VAS0001COL - Vaso alto', 'Projetos', 'suporte.stl')).toBe(true);

    // Removing a file, or deleting the project, moves the file to Lixeira.
    const files = (await u.api.get(`/projects/${pid}/files`).expect(200)).body.data;
    expect(files).toHaveLength(2);
    const after = await u.api.delete(`/projects/${pid}/files/${files[0].id}`).expect(200);
    expect(after.body.data).toHaveLength(1);
    expect(exists(org, 'Lixeira', 'suporte.stl')).toBe(true);
    const g = await upload(u, 'product_file', 'placa.gcode', STL);
    await u.api
      .post(`/projects/${pid}/files`, { name: 'Placa', format: 'gcode', fileId: g })
      .expect(201);
    await u.api.delete(`/projects/${pid}`).expect(204);
    expect(exists(org, 'Lixeira', 'placa.gcode')).toBe(true);

    // Other organizations cannot see them.
    const other = await registerUser('Outra');
    await other.api.get(`/projects/${pid}/files`).expect(404);
  });
});

describe('image thumbnails', () => {
  it('serves a small cached copy and keeps image links stable', async () => {
    const sharp = (await import('sharp')).default;
    const big = await sharp({
      create: { width: 2000, height: 1500, channels: 3, background: '#3a7' },
    })
      .jpeg()
      .toBuffer();
    const u = await registerUser('Mini');
    const img = await upload(u, 'product_image', 'foto.jpg', big);
    const stl = await upload(u, 'product_file', 'a.stl', STL);

    const a = await u.api.get(`/files/urls?ids=${img},${stl}&size=thumb`).expect(200);
    const b = await u.api.get(`/files/urls?ids=${img}&size=thumb`).expect(200);
    expect(Object.keys(a.body.data)).toHaveLength(2);
    expect(a.body.data[img]).toBe(b.body.data[img]); // same link → browser cache works
    const fetchRaw = (url: string) =>
      request(app)
        .get(new URL(url).pathname + new URL(url).search)
        .buffer(true)
        .parse((res, cb) => {
          const chunks: Buffer[] = [];
          res.on('data', (c: Buffer) => chunks.push(c));
          res.on('end', () => cb(null, Buffer.concat(chunks)));
        })
        .expect(200);
    const thumb = await fetchRaw(a.body.data[img]);
    expect(thumb.headers['content-type']).toBe('image/webp');
    expect(thumb.headers['cache-control']).toContain('max-age=86400');
    const meta = await sharp(thumb.body as Buffer).metadata();
    expect(Math.max(meta.width!, meta.height!)).toBe(480);
    expect((thumb.body as Buffer).length).toBeLessThan(big.length);

    const full = await fetchRaw((await u.api.get(`/files/${img}/url`).expect(200)).body.url);
    expect(full.headers['content-type']).toBe('image/jpeg');
    expect((full.body as Buffer).length).toBe(big.length);
    // Files of other organizations are left out.
    const other = await registerUser('MiniOutra');
    const none = await other.api.get(`/files/urls?ids=${img}`).expect(200);
    expect(none.body.data).toEqual({});
  });
});
