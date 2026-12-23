/**
 * Keeps uploaded files in a folder tree people can browse (STORAGE_LOCAL_DIR, usually a folder
 * on the user's computer):
 *
 *   <Empresa>/Produtos/<SKU - Nome do produto>/arquivo-base.stl
 *   <Empresa>/Produtos/<SKU - Nome do produto>/Imagens/foto.png
 *   <Empresa>/Produtos/<SKU - Nome do produto>/Projetos/placa.3mf   (also files of its projects)
 *   <Empresa>/Projetos/<Nome do projeto>/placa.3mf                  project without product
 *   <Empresa>/Despesas/<AAAA-MM>/<AAAA-MM-DD> <descrição>.pdf
 *   <Empresa>/Lixeira/<arquivo>              files no longer used by any record
 *
 * Uploads land in <Empresa>/_Envios until a record uses them. Every function is idempotent:
 * a file already in the right folder is left alone.
 */
import path from 'node:path';
import { In, IsNull, Not } from 'typeorm';
import { dataSource } from '../../database/data-source.js';
import { type RequestContext } from '../../lib/context.js';
import { logger } from '../../lib/logger.js';
import { Expense } from '../expenses/expense.entity.js';
import { Organization } from '../organizations/organization.entity.js';
import { ProductFile } from '../products/product-file.entity.js';
import { ProductImage } from '../products/product-image.entity.js';
import { Product } from '../products/product.entity.js';
import { ProjectFile } from '../projects/project-file.entity.js';
import { Project } from '../projects/project.entity.js';
import { StoredFile } from './stored-file.entity.js';
import { storage } from './storage.js';

// eslint-disable-next-line no-control-regex -- control characters are invalid in file names
const INVALID_CHARS = /[<>:"/\\|?*\u0000-\u001f]/g;
const RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;

/** A folder or file name that is valid on Windows, macOS and Linux. */
export function safeName(name: string, max = 80, fallback = 'Sem nome'): string {
  let out = name.replace(INVALID_CHARS, ' ').replace(/\s+/g, ' ').trim();
  out = out.slice(0, max).replace(/[. ]+$/, '');
  if (!out) out = fallback;
  if (RESERVED.test(out.split('.')[0]!)) out = `_${out}`;
  return out;
}

function safeFileName(name: string, max = 100): string {
  const ext = path
    .extname(name)
    .toLowerCase()
    .replace(/[^a-z0-9.]/g, '')
    .slice(0, 10);
  const base = safeName(path.basename(name, path.extname(name)), max - ext.length, 'arquivo');
  return `${base}${ext}`;
}

export async function organizationFolder(ctx: RequestContext): Promise<string> {
  const orgs = await ctx.manager.getRepository(Organization).find({ order: { createdAt: 'ASC' } });
  const self = orgs.find((o) => o.id === ctx.organizationId)!;
  const name = safeName(self.name, 50, 'Empresa');
  const first = orgs.find(
    (o) => safeName(o.name, 50, 'Empresa').toLowerCase() === name.toLowerCase(),
  );
  return first && first.id !== self.id ? `${name} (${self.id.slice(0, 8)})` : name;
}

/** "<SKU> - <name>", or just the name; a short id is added if another product has the same. */
export async function productFolder(ctx: RequestContext, product: Product): Promise<string> {
  const label = (p: Pick<Product, 'sku' | 'name'>) =>
    safeName(p.sku ? `${p.sku} - ${p.name}` : p.name, 80, 'Produto');
  const name = label(product);
  const others = await ctx.repo(Product).find({
    where: { id: Not(product.id) },
    select: { id: true, sku: true, name: true, createdAt: true },
  });
  const older = others.some(
    (o) => label(o).toLowerCase() === name.toLowerCase() && o.createdAt < product.createdAt,
  );
  return older ? `${name} (${product.id.slice(0, 8)})` : name;
}

/** Moves `file` into `dir` keeping (or setting) its file name; avoids name clashes. */
async function relocate(ctx: RequestContext, file: StoredFile, dir: string, fileName: string) {
  const ext = path.extname(fileName);
  const base = fileName.slice(0, fileName.length - ext.length);
  const current = path.posix.basename(file.storageKey);
  const sameName =
    current === fileName ||
    (current.startsWith(`${base} (`) &&
      current.endsWith(`)${ext}`) &&
      /^\d+$/.test(current.slice(base.length + 2, current.length - ext.length - 1)));
  if (path.posix.dirname(file.storageKey) === dir && sameName) return;
  const repo = ctx.manager.getRepository(StoredFile);
  let key = '';
  for (let n = 1; n < 1000; n++) {
    key = `${dir}/${n === 1 ? fileName : `${base} (${n})${ext}`}`;
    const taken =
      (await repo.exists({ where: { storageKey: key } })) || (await storage().exists(key));
    if (!taken) break;
  }
  const from = file.storageKey;
  await storage().move(from, key);
  try {
    await repo.update({ id: file.id }, { storageKey: key });
    file.storageKey = key;
  } catch (err) {
    await storage().move(key, from);
    throw err;
  }
}

async function safely(what: string, fn: () => Promise<void>) {
  try {
    await fn();
  } catch (err) {
    // The file stays where it is and can still be downloaded; the next sync retries.
    logger.warn({ err }, `Não foi possível organizar ${what}.`);
  }
}

/** Puts the product's images and print files in its folder. */
export async function syncProductFiles(ctx: RequestContext, productId: string) {
  const product = await ctx.repo(Product).findById(productId);
  if (!product) return;
  const root = `${await organizationFolder(ctx)}/Produtos/${await productFolder(ctx, product)}`;
  const images = await ctx
    .repo(ProductImage)
    .find({ where: { productId }, relations: { file: true } });
  const files = await ctx
    .repo(ProductFile)
    .find({ where: { productId, fileId: Not(IsNull()) }, relations: { file: true } });
  const imageFiles = images.map((i) => i.file);
  if (product.mainImageFileId && !imageFiles.some((f) => f.id === product.mainImageFileId)) {
    const main = await ctx.manager
      .getRepository(StoredFile)
      .findOneBy({ id: product.mainImageFileId });
    if (main) imageFiles.unshift(main);
  }
  for (const f of imageFiles)
    await safely(f.originalName, () =>
      relocate(ctx, f, `${root}/Imagens`, safeFileName(f.originalName)),
    );
  for (const pf of files) {
    const f = pf.file!;
    const dir = pf.kind === 'project' ? `${root}/Projetos` : root;
    await safely(f.originalName, () => relocate(ctx, f, dir, safeFileName(f.originalName)));
  }
  // Print files attached to the product's projects also go to Projetos.
  const projectFiles = await ctx
    .repo(ProjectFile)
    .qb('pf')
    .innerJoin(Project, 'p', 'p.id = pf.projectId')
    .leftJoinAndSelect('pf.file', 'file')
    .andWhere('p.productId = :productId', { productId })
    .andWhere('pf.fileId IS NOT NULL')
    .getMany();
  for (const pf of projectFiles) {
    const f = pf.file!;
    await safely(f.originalName, () =>
      relocate(ctx, f, `${root}/Projetos`, safeFileName(f.originalName)),
    );
  }
}

/** "<Nome do projeto>"; a short id is added if an older project has the same name. */
async function projectFolder(ctx: RequestContext, project: Project): Promise<string> {
  const name = safeName(project.name, 80, 'Projeto');
  const older = await ctx.repo(Project).find({
    where: { id: Not(project.id) },
    select: { id: true, name: true, createdAt: true },
  });
  const clash = older.some(
    (o) =>
      safeName(o.name, 80, 'Projeto').toLowerCase() === name.toLowerCase() &&
      o.createdAt < project.createdAt,
  );
  return clash ? `${name} (${project.id.slice(0, 8)})` : name;
}

/** Project print files: in the product folder (Projetos) or <Empresa>/Projetos/<Nome>. */
export async function syncProjectFiles(ctx: RequestContext, projectId: string) {
  const project = await ctx.repo(Project).findById(projectId);
  if (!project) return;
  if (project.productId) return syncProductFiles(ctx, project.productId);
  const files = await ctx
    .repo(ProjectFile)
    .find({ where: { projectId, fileId: Not(IsNull()) }, relations: { file: true } });
  if (!files.length) return;
  const dir = `${await organizationFolder(ctx)}/Projetos/${await projectFolder(ctx, project)}`;
  for (const pf of files) {
    const f = pf.file!;
    await safely(f.originalName, () => relocate(ctx, f, dir, safeFileName(f.originalName)));
  }
}

/** Receipt of an expense: Despesas/<AAAA-MM>/<AAAA-MM-DD> <descrição>.<ext> */
export async function syncExpenseReceipt(ctx: RequestContext, expenseId: string) {
  const e = await ctx.repo(Expense).findOne({ where: { id: expenseId }, withDeleted: true });
  if (!e?.receiptFileId) return;
  const f = await ctx.manager.getRepository(StoredFile).findOneBy({ id: e.receiptFileId });
  if (!f) return;
  const dir = `${await organizationFolder(ctx)}/Despesas/${e.expenseDate.slice(0, 7)}`;
  const name = safeFileName(`${e.expenseDate} ${e.description}${path.extname(f.originalName)}`);
  await safely(f.originalName, () => relocate(ctx, f, dir, name));
}

/** Files no record uses any more go to <Empresa>/Lixeira (never deleted automatically). */
export async function moveUnusedToTrash(ctx: RequestContext, fileIds: (string | null)[]) {
  const ids = [...new Set(fileIds.filter((v): v is string => !!v))];
  if (!ids.length) return;
  const m = ctx.manager;
  const used = new Set<string>();
  for (const r of await m.getRepository(ProductImage).find({ where: { fileId: In(ids) } }))
    used.add(r.fileId);
  for (const r of await m.getRepository(ProductFile).find({ where: { fileId: In(ids) } }))
    used.add(r.fileId!);
  for (const r of await m.getRepository(ProjectFile).find({ where: { fileId: In(ids) } }))
    used.add(r.fileId!);
  for (const r of await m.getRepository(Product).find({ where: { mainImageFileId: In(ids) } }))
    used.add(r.mainImageFileId!);
  for (const r of await m
    .getRepository(Expense)
    .find({ where: { receiptFileId: In(ids) }, withDeleted: true }))
    used.add(r.receiptFileId!);
  const trash = `${await organizationFolder(ctx)}/Lixeira`;
  const files = await m.getRepository(StoredFile).find({
    where: { id: In(ids.filter((id) => !used.has(id))), organizationId: ctx.organizationId },
  });
  for (const f of files)
    await safely(f.originalName, () => relocate(ctx, f, trash, safeFileName(f.originalName)));
}

/** Where a new upload is stored until a record uses it. */
export async function uploadFolder(ctx: RequestContext): Promise<string> {
  return `${await organizationFolder(ctx)}/_Envios`;
}

/** Organizes every organization's files (run at startup; safe to repeat). */
export async function organizeAllFiles(makeCtx: (organizationId: string) => RequestContext) {
  const orgs = await dataSource.getRepository(Organization).find({ select: { id: true } });
  let products = 0;
  let receipts = 0;
  for (const org of orgs) {
    const ctx = makeCtx(org.id);
    const withFiles = await dataSource.query(
      `SELECT DISTINCT p.id FROM products p
       LEFT JOIN product_images i ON i.product_id = p.id
       LEFT JOIN product_files f ON f.product_id = p.id AND f.file_id IS NOT NULL
       LEFT JOIN projects pr ON pr.product_id = p.id
       LEFT JOIN project_files pf ON pf.project_id = pr.id AND pf.file_id IS NOT NULL
       WHERE p.organization_id = $1
         AND (p.main_image_file_id IS NOT NULL OR i.id IS NOT NULL OR f.id IS NOT NULL
              OR pf.id IS NOT NULL)`,
      [org.id],
    );
    for (const row of withFiles as { id: string }[]) {
      await syncProductFiles(ctx, row.id);
      products++;
    }
    const loose = await dataSource.query(
      `SELECT DISTINCT pr.id FROM projects pr
       JOIN project_files pf ON pf.project_id = pr.id AND pf.file_id IS NOT NULL
       WHERE pr.organization_id = $1 AND pr.product_id IS NULL`,
      [org.id],
    );
    for (const row of loose as { id: string }[]) await syncProjectFiles(ctx, row.id);
    const expenses = await ctx
      .repo(Expense)
      .find({ where: { receiptFileId: Not(IsNull()) }, select: { id: true }, withDeleted: true });
    for (const e of expenses) {
      await syncExpenseReceipt(ctx, e.id);
      receipts++;
    }
  }
  return { products, receipts };
}
