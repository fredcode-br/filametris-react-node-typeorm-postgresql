import {
  formatSku,
  type ProductListQuery,
  type productCategorySchema,
  type productColorSchema,
  type productFileSchema,
  type productImagesSchema,
  type productSchema,
} from '@filametris/shared';
import { Brackets, IsNull, Not } from 'typeorm';
import type { z } from 'zod';
import type { RequestContext } from '../../lib/context.js';
import { conflict, notFound, unprocessable } from '../../lib/errors.js';
import { likeTerm, paginate } from '../../lib/pagination.js';
import {
  moveUnusedToTrash,
  organizationFolder,
  productFolder,
  syncProductFiles,
} from '../files/file-folders.js';
import { cloneStoredFile, getOwnedFile, serializeFile } from '../files/files.service.js';
import { ProjectCalculation } from '../projects/project-history.entity.js';
import { Project } from '../projects/project.entity.js';
import { notifyStockChanged } from '../stock/stock-events.js';
import { changeStock, setStock } from '../stock/stock.service.js';
import { ProductCategory } from './product-category.entity.js';
import { ProductColor } from './product-color.entity.js';
import { ProductComponent } from './product-component.entity.js';
import { ProductFile } from './product-file.entity.js';
import { ProductImage } from './product-image.entity.js';
import { RetiredSku } from './retired-sku.entity.js';
import { Product } from './product.entity.js';

type Out<S extends z.ZodType> = z.output<S>;

// ─── Categories ──────────────────────────────────────────────────────────────

export async function listCategories(ctx: RequestContext, includeArchived = false) {
  const all = await ctx.repo(ProductCategory).find({
    where: includeArchived ? {} : { archivedAt: IsNull() },
    order: { name: 'ASC' },
  });
  return all
    .filter((c) => !c.parentId)
    .map((c) => ({ ...c, subcategories: all.filter((s) => s.parentId === c.id) }));
}

async function validateParent(ctx: RequestContext, parentId: string | null, selfId?: string) {
  if (!parentId) return;
  if (parentId === selfId)
    throw unprocessable('Uma categoria não pode ser subcategoria dela mesma.');
  const parent = await ctx
    .repo(ProductCategory)
    .getById(parentId, {}, 'Categoria principal não encontrada.');
  if (parent.parentId) throw unprocessable('Subcategorias não podem ter subcategorias.');
}

export async function createCategory(
  ctx: RequestContext,
  input: Out<typeof productCategorySchema>,
) {
  await validateParent(ctx, input.parentId);
  await assertCodeFree(ctx, ProductCategory, input.code, 'categoria');
  const repo = ctx.repo(ProductCategory);
  return repo.save(repo.create(input));
}

/** Codes are unique per organization, archived records included, so a SKU prefix never repeats. */
async function assertCodeFree(
  ctx: RequestContext,
  entity: typeof ProductCategory | typeof ProductColor,
  code: string | null,
  label: string,
  selfId?: string,
) {
  if (!code) return;
  const other = await ctx.repo<ProductCategory | ProductColor>(entity).findOne({
    where: { code, ...(selfId ? { id: Not(selfId) } : {}) },
  });
  if (other) {
    const message = `O código ${code} já é usado pela ${label} "${other.name}".`;
    throw conflict(message, [{ path: 'code', message }]);
  }
}

export async function updateCategory(
  ctx: RequestContext,
  id: string,
  input: Out<typeof productCategorySchema>,
) {
  const repo = ctx.repo(ProductCategory);
  const c = await repo.getById(id);
  if (input.parentId !== c.parentId) {
    await validateParent(ctx, input.parentId, id);
    if (input.parentId && (await repo.exists({ parentId: id }))) {
      throw unprocessable('Esta categoria tem subcategorias e não pode virar subcategoria.');
    }
    if (input.parentId && (await ctx.repo(Product).exists({ categoryId: id }))) {
      throw unprocessable('Esta categoria tem produtos e não pode virar subcategoria.');
    }
  }
  await assertCodeFree(ctx, ProductCategory, input.code, 'categoria', id);
  Object.assign(c, input);
  return repo.save(c);
}

export async function setCategoryArchived(ctx: RequestContext, id: string, archived: boolean) {
  const repo = ctx.repo(ProductCategory);
  const c = await repo.getById(id);
  c.archivedAt = archived ? new Date() : null;
  return repo.save(c);
}

// ─── Colors ──────────────────────────────────────────────────────────────────

export async function listColors(ctx: RequestContext, includeArchived = false) {
  return ctx.repo(ProductColor).find({
    where: includeArchived ? {} : { archivedAt: IsNull() },
    order: { name: 'ASC' },
  });
}

export async function createColor(ctx: RequestContext, input: Out<typeof productColorSchema>) {
  await assertCodeFree(ctx, ProductColor, input.code, 'cor');
  const repo = ctx.repo(ProductColor);
  return repo.save(repo.create(input));
}

export async function updateColor(
  ctx: RequestContext,
  id: string,
  input: Out<typeof productColorSchema>,
) {
  const repo = ctx.repo(ProductColor);
  const c = await repo.getById(id);
  await assertCodeFree(ctx, ProductColor, input.code, 'cor', id);
  Object.assign(c, input);
  return repo.save(c);
}

export async function setColorArchived(ctx: RequestContext, id: string, archived: boolean) {
  const repo = ctx.repo(ProductColor);
  const c = await repo.getById(id);
  c.archivedAt = archived ? new Date() : null;
  return repo.save(c);
}

// ─── SKU ─────────────────────────────────────────────────────────────────────

/** Category code + number + color code, as produced by formatSku. */
const SKU_PATTERN = /^([A-Z]{3})(\d{4,})([A-Z]{3})$/;

/** Makes sure the sequence never hands out `atLeast` again. */
async function bumpSkuSequence(ctx: RequestContext, categoryId: string, atLeast: number) {
  await ctx.manager.query(
    `UPDATE "product_categories" SET "sku_sequence" = GREATEST("sku_sequence", $3)
     WHERE "id" = $1 AND "organization_id" = $2`,
    [categoryId, ctx.organizationId, atLeast],
  );
}

/** Takes the next number of the category's sequence (row lock: safe with concurrent saves). */
async function nextSkuNumber(ctx: RequestContext, categoryId: string): Promise<number> {
  const rows: { sku_sequence: number }[] = await ctx.manager.query(
    `UPDATE "product_categories" SET "sku_sequence" = "sku_sequence" + 1
     WHERE "id" = $1 AND "organization_id" = $2 RETURNING "sku_sequence"`,
    [categoryId, ctx.organizationId],
  );
  // TypeORM returns [rows, count] for UPDATE ... RETURNING on PostgreSQL.
  const list = (Array.isArray(rows[0]) ? rows[0] : rows) as { sku_sequence: number }[];
  return Number(list[0]!.sku_sequence);
}

/** A SKU is free when no product (archived included) uses it and it was never retired. */
async function isSkuTaken(ctx: RequestContext, sku: string, productId?: string) {
  if (await ctx.repo(Product).exists({ sku, ...(productId ? { id: Not(productId) } : {}) }))
    return true;
  const retired = await ctx.repo(RetiredSku).findOne({ where: { sku } });
  // A product may take back a SKU it used itself (e.g. color changed and then changed back).
  return !!retired && (!productId || retired.productId !== productId);
}

/** Keeps a SKU that is no longer used so it is never handed out again. */
async function retireSku(
  ctx: RequestContext,
  sku: string | null,
  product: { id: string | null; name: string },
  reason: 'deleted' | 'replaced',
) {
  if (!sku) return;
  const repo = ctx.repo(RetiredSku);
  const existing = await repo.findOne({ where: { sku } });
  if (existing) {
    existing.productId = product.id;
    existing.productName = product.name.slice(0, 120);
    existing.reason = reason;
    await repo.save(existing);
    return;
  }
  await repo.save(
    repo.create({ sku, productId: product.id, productName: product.name.slice(0, 120), reason }),
  );
}

/**
 * Automatic SKU (see formatSku). Every product has category and color, so every product has a
 * SKU, and a SKU is never repeated: products (archived included) and retired SKUs are checked.
 * - New product (or duplicate): next number of the category.
 * - Existing SKU is kept while category and color stay the same, and also when category or color
 *   is chosen for the first time (SKUs typed before automatic SKUs existed are preserved).
 * - Only the color changes: same number, new suffix. The category changes: next number there.
 *   The replaced SKU is retired.
 */
async function applySku(
  ctx: RequestContext,
  product: Product,
  previous: { categoryId: string | null; colorId: string | null; sku: string | null } | null,
) {
  if (!product.categoryId || !product.colorId)
    throw unprocessable('Selecione a categoria e a cor: elas formam o SKU.');
  const category = await ctx.repo(ProductCategory).getById(product.categoryId);
  const color = await ctx.repo(ProductColor).getById(product.colorId, {}, 'Cor não encontrada.');
  if (!category.code)
    throw unprocessable(`Defina o código de 3 letras da categoria "${category.name}".`);
  const typed = (previous?.sku ?? '').match(SKU_PATTERN);

  if (previous?.sku) {
    const categoryChanged = !!previous.categoryId && previous.categoryId !== product.categoryId;
    const colorChanged = !!previous.colorId && previous.colorId !== product.colorId;
    if (!categoryChanged && !colorChanged) {
      product.sku = previous.sku;
      if (product.skuNumber === null && typed?.[1] === category.code && typed[3] === color.code) {
        product.skuNumber = Number(typed[2]);
        await bumpSkuSequence(ctx, category.id, product.skuNumber);
      }
      return;
    }
  }

  let number: number;
  if (previous?.sku && previous.categoryId === product.categoryId) {
    // Only the color changed: keep the number when we know it.
    const known = product.skuNumber ?? (typed?.[1] === category.code ? Number(typed[2]) : null);
    number = known ?? (await nextSkuNumber(ctx, category.id));
    if (known !== null) await bumpSkuSequence(ctx, category.id, known);
  } else {
    number = await nextSkuNumber(ctx, category.id);
  }
  for (let i = 0; i < 1000; i++) {
    const sku = formatSku(category.code, number, color.code);
    if (!(await isSkuTaken(ctx, sku, product.id))) {
      if (previous?.sku && previous.sku !== sku)
        await retireSku(ctx, previous.sku, { id: product.id, name: product.name }, 'replaced');
      // Taking back a SKU this product used before.
      if (product.id)
        await ctx.manager
          .getRepository(RetiredSku)
          .delete({ sku, productId: product.id, organizationId: ctx.organizationId });
      product.sku = sku;
      product.skuNumber = number;
      return;
    }
    number = await nextSkuNumber(ctx, category.id);
  }
  throw conflict('Não foi possível gerar um SKU livre para esta categoria.');
}

// ─── Products ────────────────────────────────────────────────────────────────

const SORTABLE = {
  name: 'p.name',
  sku: 'p.sku',
  category: 'category.name',
  status: 'p.status',
  stockQuantity: 'p.stockQuantity',
  createdAt: 'p.createdAt',
  updatedAt: 'p.updatedAt',
};

export async function listProducts(ctx: RequestContext, q: ProductListQuery) {
  const qb = ctx
    .repo(Product)
    .qb('p')
    .leftJoinAndSelect('p.category', 'category')
    .leftJoinAndSelect('p.subcategory', 'subcategory')
    .leftJoinAndSelect('p.color', 'color');
  qb.andWhere(q.archived ? 'p.archivedAt IS NOT NULL' : 'p.archivedAt IS NULL');
  if (q.categoryId) qb.andWhere('p.categoryId = :categoryId', { categoryId: q.categoryId });
  if (q.subcategoryId)
    qb.andWhere('p.subcategoryId = :subcategoryId', { subcategoryId: q.subcategoryId });
  if (q.colorId) qb.andWhere('p.colorId = :colorId', { colorId: q.colorId });
  if (q.withoutSku) qb.andWhere('p.sku IS NULL');
  if (q.lowStock) qb.andWhere('p.minStock > 0 AND p.stockQuantity < p.minStock');
  if (q.isKit !== undefined) qb.andWhere('p.isKit = :isKit', { isKit: q.isKit });
  if (q.status) qb.andWhere('p.status = :status', { status: q.status });
  if (q.search) {
    qb.andWhere(
      new Brackets((w) =>
        w
          .where('p.name ILIKE :s', { s: likeTerm(q.search!) })
          .orWhere('p.sku ILIKE :s')
          .orWhere('p.description ILIKE :s'),
      ),
    );
  }
  return paginate(qb, q, SORTABLE, { key: 'name' });
}

export async function getProduct(ctx: RequestContext, id: string) {
  const p = await ctx.repo(Product).getById(id, {
    relations: { category: true, subcategory: true, color: true, mainImageFile: true },
  });
  // Sequential: also called inside transactions, whose single connection cannot run queries in parallel.
  const images = await ctx
    .repo(ProductImage)
    .find({ where: { productId: id }, relations: { file: true }, order: { position: 'ASC' } });
  const components = await ctx.repo(ProductComponent).find({
    where: { productId: id },
    relations: { componentProduct: true },
    order: { position: 'ASC' },
  });
  const files = await ctx
    .repo(ProductFile)
    .find({ where: { productId: id }, relations: { file: true }, order: { createdAt: 'DESC' } });
  const projectCount = await ctx.repo(Project).count({ productId: id });
  /** Folder (relative to the files folder) where this product's files are kept. */
  const folder = `${await organizationFolder(ctx)}/Produtos/${await productFolder(ctx, p)}`;
  return {
    ...p,
    mainImageFile: p.mainImageFile ? serializeFile(p.mainImageFile) : null,
    images: images.map((i) => ({ id: i.id, position: i.position, file: serializeFile(i.file) })),
    components: components.map((c) => ({
      id: c.id,
      name: c.name,
      quantity: c.quantity,
      notes: c.notes,
      componentProductId: c.componentProductId,
      componentProduct: c.componentProduct
        ? { id: c.componentProduct.id, name: c.componentProduct.name }
        : null,
    })),
    files: files.map((f) => ({ ...f, file: f.file ? serializeFile(f.file) : null })),
    projectCount,
    folder,
  };
}

async function validateProduct(
  ctx: RequestContext,
  input: Out<typeof productSchema>,
  selfId?: string,
) {
  const cats = ctx.repo(ProductCategory);
  if (input.subcategoryId && !input.categoryId)
    throw unprocessable('Selecione a categoria da subcategoria.');
  if (input.categoryId) {
    const c = await cats.getById(input.categoryId, {}, 'Categoria não encontrada.');
    if (c.parentId) throw unprocessable('Selecione uma categoria principal.');
  }
  if (input.subcategoryId) {
    const s = await cats.getById(input.subcategoryId, {}, 'Subcategoria não encontrada.');
    if (s.parentId !== input.categoryId)
      throw unprocessable('A subcategoria não pertence à categoria selecionada.');
  }
  if (input.colorId) await ctx.repo(ProductColor).getById(input.colorId, {}, 'Cor não encontrada.');
  if (!input.isKit && input.piecesPerUnit < 1) throw unprocessable('Peças por unidade inválido.');
  const componentIds = input.components
    .map((c) => c.componentProductId)
    .filter((v): v is string => !!v);
  if (selfId && componentIds.includes(selfId))
    throw unprocessable('Um kit não pode conter ele mesmo.');
  await ctx.repo(Product).assertAllExist(componentIds, 'Produto componente não encontrado.');
}

async function replaceComponents(
  ctx: RequestContext,
  productId: string,
  components: Out<typeof productSchema>['components'],
) {
  await ctx.manager
    .getRepository(ProductComponent)
    .delete({ productId, organizationId: ctx.organizationId });
  const repo = ctx.repo(ProductComponent);
  if (components.length)
    await repo.saveMany(
      components.map((c, position) => repo.create({ ...c, productId, position })),
    );
}

export async function createProduct(ctx: RequestContext, input: Out<typeof productSchema>) {
  const created = await ctx.transaction(async (tx) => {
    await validateProduct(tx, input);
    const { components, stockQuantity, ...data } = input;
    const repo = tx.repo(Product);
    const product = repo.create({ ...data, skuNumber: null });
    await applySku(tx, product, null);
    const saved = await repo.save(product);
    await replaceComponents(tx, saved.id, components);
    if (stockQuantity) await changeStock(tx, saved.id, stockQuantity, { type: 'initial' });
    return getProduct(tx, saved.id);
  });
  return created;
}

export async function updateProduct(
  ctx: RequestContext,
  id: string,
  input: Out<typeof productSchema>,
) {
  await ctx.transaction(async (tx) => {
    const repo = tx.repo(Product);
    const p = await repo.getById(id);
    await validateProduct(tx, input, id);
    const { components, stockQuantity, minStock, ...data } = input;
    const previous = { categoryId: p.categoryId, colorId: p.colorId, sku: p.sku };
    Object.assign(p, data);
    if (minStock !== undefined) p.minStock = minStock;
    await applySku(tx, p, previous);
    await repo.save(p);
    await replaceComponents(tx, id, components);
    if (stockQuantity !== undefined)
      await setStock(tx, id, stockQuantity, { type: 'adjustment', notes: 'Edição do cadastro' });
  });
  if (input.stockQuantity !== undefined) notifyStockChanged(ctx.organizationId);
  // Name or SKU may have changed: rename the product folder (after commit).
  await syncProductFiles(ctx, id);
  return getProduct(ctx, id);
}

export async function duplicateProduct(ctx: RequestContext, id: string) {
  const copyId = await ctx.transaction(async (tx) => {
    const repo = tx.repo(Product);
    const p = await repo.getById(id);
    const components = await tx
      .repo(ProductComponent)
      .find({ where: { productId: id }, order: { position: 'ASC' } });
    const images = await tx
      .repo(ProductImage)
      .find({ where: { productId: id }, order: { position: 'ASC' } });
    const files = await tx.repo(ProductFile).find({ where: { productId: id } });
    const {
      id: _id,
      createdAt: _c,
      updatedAt: _u,
      archivedAt: _a,
      images: _i,
      components: _co,
      files: _f,
      ...data
    } = p;
    const draft = repo.create({
      ...data,
      name: `${p.name} (cópia)`.slice(0, 120),
      sku: null,
      skuNumber: null,
      stockQuantity: 0,
      // Each product owns its files (they live in its folder), so files are copied.
      mainImageFileId: p.mainImageFileId ? (await cloneStoredFile(tx, p.mainImageFileId)).id : null,
    });
    await applySku(tx, draft, null);
    const copy = await repo.save(draft);
    await replaceComponents(
      tx,
      copy.id,
      components.map((c) => ({
        name: c.name,
        quantity: c.quantity,
        componentProductId: c.componentProductId,
        notes: c.notes,
      })),
    );
    const imgRepo = tx.repo(ProductImage);
    if (images.length) {
      const copies = [];
      for (const i of images) {
        const fileId =
          i.fileId === p.mainImageFileId && copy.mainImageFileId
            ? copy.mainImageFileId
            : (await cloneStoredFile(tx, i.fileId)).id;
        copies.push(imgRepo.create({ productId: copy.id, fileId, position: i.position }));
      }
      await imgRepo.saveMany(copies);
    }
    const fileRepo = tx.repo(ProductFile);
    if (files.length) {
      const copies = [];
      for (const f of files) {
        copies.push(
          fileRepo.create({
            productId: copy.id,
            name: f.name,
            version: f.version,
            description: f.description,
            format: f.format,
            kind: f.kind,
            fileId: f.fileId ? (await cloneStoredFile(tx, f.fileId)).id : null,
            externalUrl: f.externalUrl,
          }),
        );
      }
      await fileRepo.saveMany(copies);
    }
    return copy.id;
  });
  await syncProductFiles(ctx, copyId);
  return getProduct(ctx, copyId);
}

export async function setProductArchived(ctx: RequestContext, id: string, archived: boolean) {
  const repo = ctx.repo(Product);
  const p = await repo.getById(id);
  p.archivedAt = archived ? new Date() : null;
  await repo.save(p);
  return getProduct(ctx, id);
}

export async function deleteProduct(ctx: RequestContext, id: string) {
  const fileIds: (string | null)[] = [];
  await ctx.transaction(async (tx) => {
    const repo = tx.repo(Product);
    const p = await repo.getById(id);
    fileIds.push(
      p.mainImageFileId,
      ...(await tx.repo(ProductImage).find({ where: { productId: id } })).map((i) => i.fileId),
      ...(await tx.repo(ProductFile).find({ where: { productId: id } })).map((f) => f.fileId),
    );
    if (await tx.repo(Project).exists({ productId: id })) {
      throw conflict('Produto vinculado a projetos. Arquive-o para manter o histórico.');
    }
    await retireSku(tx, p.sku, { id: null, name: p.name }, 'deleted');
    await tx.manager
      .getRepository(RetiredSku)
      .update({ productId: id, organizationId: tx.organizationId }, { productId: null });
    await repo.remove(p);
  });
  await moveUnusedToTrash(ctx, fileIds);
}

export async function setImages(
  ctx: RequestContext,
  id: string,
  input: Out<typeof productImagesSchema>,
) {
  const before: (string | null)[] = [];
  await ctx.transaction(async (tx) => {
    const repo = tx.repo(Product);
    const p = await repo.getById(id);
    before.push(
      p.mainImageFileId,
      ...(await tx.repo(ProductImage).find({ where: { productId: id } })).map((i) => i.fileId),
    );
    const ids = [...new Set(input.imageFileIds)];
    for (const fid of [...ids, ...(input.mainImageFileId ? [input.mainImageFileId] : [])]) {
      await getOwnedFile(tx, fid, 'product_image');
    }
    p.mainImageFileId = input.mainImageFileId;
    await repo.save(p);
    await tx.manager
      .getRepository(ProductImage)
      .delete({ productId: id, organizationId: tx.organizationId });
    const imgRepo = tx.repo(ProductImage);
    if (ids.length)
      await imgRepo.saveMany(
        ids.map((fileId, position) => imgRepo.create({ productId: id, fileId, position })),
      );
  });
  await syncProductFiles(ctx, id);
  await moveUnusedToTrash(ctx, before);
  return getProduct(ctx, id);
}

// ─── Print files ─────────────────────────────────────────────────────────────

export async function addFile(
  ctx: RequestContext,
  productId: string,
  input: Out<typeof productFileSchema>,
) {
  await ctx.repo(Product).getById(productId);
  if (input.fileId) await getOwnedFile(ctx, input.fileId, 'product_file');
  const repo = ctx.repo(ProductFile);
  await repo.save(repo.create({ ...input, productId }));
  await syncProductFiles(ctx, productId);
  return getProduct(ctx, productId);
}

export async function updateFile(
  ctx: RequestContext,
  productId: string,
  fileId: string,
  input: Out<typeof productFileSchema>,
) {
  const repo = ctx.repo(ProductFile);
  const f = await repo.getById(fileId);
  if (f.productId !== productId) throw notFound();
  if (input.fileId) await getOwnedFile(ctx, input.fileId, 'product_file');
  const previousFileId = f.fileId;
  Object.assign(f, input);
  await repo.save(f);
  await syncProductFiles(ctx, productId);
  await moveUnusedToTrash(ctx, [previousFileId]);
  return getProduct(ctx, productId);
}

export async function removeFile(ctx: RequestContext, productId: string, fileId: string) {
  const repo = ctx.repo(ProductFile);
  const f = await repo.getById(fileId);
  if (f.productId !== productId) throw notFound();
  const storedId = f.fileId;
  await repo.remove(f);
  await moveUnusedToTrash(ctx, [storedId]);
  return getProduct(ctx, productId);
}

// ─── Linked projects and history ─────────────────────────────────────────────

export async function linkedProjects(ctx: RequestContext, productId: string) {
  await ctx.repo(Product).getById(productId);
  return ctx.repo(Project).find({
    where: { productId },
    order: { projectDate: 'DESC', createdAt: 'DESC' },
    take: 200,
  });
}

/** Cost and suggested price history, from the server calculations of the product's projects. */
export async function productHistory(ctx: RequestContext, productId: string) {
  await ctx.repo(Product).getById(productId);
  const rows = await ctx.manager
    .getRepository(ProjectCalculation)
    .createQueryBuilder('c')
    .innerJoin('c.project', 'p')
    .where('c.organizationId = :org AND p.productId = :productId', {
      org: ctx.organizationId,
      productId,
    })
    .select([
      'c.id AS "calculationId"',
      'c.createdAt AS "calculatedAt"',
      'p.id AS "projectId"',
      'p.name AS "projectName"',
      'p.status AS "projectStatus"',
      'c.unitCost AS "unitCost"',
      'c.pieceCost AS "pieceCost"',
      'c.totalCost AS "totalCost"',
      'c.primaryPrice AS "suggestedPrice"',
      'c.primaryProfit AS "estimatedProfit"',
    ])
    .orderBy('c.createdAt', 'ASC')
    .limit(500)
    .getRawMany();
  return { data: rows };
}
