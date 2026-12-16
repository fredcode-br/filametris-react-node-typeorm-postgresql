import type {
  ProductListQuery,
  productCategorySchema,
  productFileSchema,
  productImagesSchema,
  productSchema,
} from '@filametris/shared';
import { Brackets, IsNull } from 'typeorm';
import type { z } from 'zod';
import type { RequestContext } from '../../lib/context.js';
import { conflict, notFound, unprocessable } from '../../lib/errors.js';
import { likeTerm, paginate } from '../../lib/pagination.js';
import { getOwnedFile, serializeFile } from '../files/files.service.js';
import { ProjectCalculation } from '../projects/project-history.entity.js';
import { Project } from '../projects/project.entity.js';
import { ProductCategory } from './product-category.entity.js';
import { ProductComponent } from './product-component.entity.js';
import { ProductFile } from './product-file.entity.js';
import { ProductImage } from './product-image.entity.js';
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
  const repo = ctx.repo(ProductCategory);
  return repo.save(repo.create(input));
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
  }
  Object.assign(c, input);
  return repo.save(c);
}

export async function setCategoryArchived(ctx: RequestContext, id: string, archived: boolean) {
  const repo = ctx.repo(ProductCategory);
  const c = await repo.getById(id);
  c.archivedAt = archived ? new Date() : null;
  return repo.save(c);
}

// ─── Products ────────────────────────────────────────────────────────────────

const SORTABLE = {
  name: 'p.name',
  sku: 'p.sku',
  category: 'category.name',
  status: 'p.status',
  createdAt: 'p.createdAt',
  updatedAt: 'p.updatedAt',
};

export async function listProducts(ctx: RequestContext, q: ProductListQuery) {
  const qb = ctx
    .repo(Product)
    .qb('p')
    .leftJoinAndSelect('p.category', 'category')
    .leftJoinAndSelect('p.subcategory', 'subcategory');
  qb.andWhere(q.archived ? 'p.archivedAt IS NOT NULL' : 'p.archivedAt IS NULL');
  if (q.categoryId) qb.andWhere('p.categoryId = :categoryId', { categoryId: q.categoryId });
  if (q.subcategoryId)
    qb.andWhere('p.subcategoryId = :subcategoryId', { subcategoryId: q.subcategoryId });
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
    relations: { category: true, subcategory: true, mainImageFile: true },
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
  return ctx.transaction(async (tx) => {
    await validateProduct(tx, input);
    const { components, ...data } = input;
    const repo = tx.repo(Product);
    const saved = await repo.save(
      repo.create({ ...data, piecesPerUnit: data.isKit ? data.piecesPerUnit : data.piecesPerUnit }),
    );
    await replaceComponents(tx, saved.id, components);
    return getProduct(tx, saved.id);
  });
}

export async function updateProduct(
  ctx: RequestContext,
  id: string,
  input: Out<typeof productSchema>,
) {
  return ctx.transaction(async (tx) => {
    const repo = tx.repo(Product);
    const p = await repo.getById(id);
    await validateProduct(tx, input, id);
    const { components, ...data } = input;
    Object.assign(p, data);
    await repo.save(p);
    await replaceComponents(tx, id, components);
    return getProduct(tx, id);
  });
}

export async function duplicateProduct(ctx: RequestContext, id: string) {
  return ctx.transaction(async (tx) => {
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
    const copy = await repo.save(
      repo.create({ ...data, name: `${p.name} (cópia)`.slice(0, 120), sku: null }),
    );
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
      await imgRepo.saveMany(
        images.map((i) =>
          imgRepo.create({ productId: copy.id, fileId: i.fileId, position: i.position }),
        ),
      );
    }
    const fileRepo = tx.repo(ProductFile);
    if (files.length) {
      await fileRepo.saveMany(
        files.map((f) =>
          fileRepo.create({
            productId: copy.id,
            name: f.name,
            version: f.version,
            description: f.description,
            format: f.format,
            fileId: f.fileId,
            externalUrl: f.externalUrl,
          }),
        ),
      );
    }
    return getProduct(tx, copy.id);
  });
}

export async function setProductArchived(ctx: RequestContext, id: string, archived: boolean) {
  const repo = ctx.repo(Product);
  const p = await repo.getById(id);
  p.archivedAt = archived ? new Date() : null;
  await repo.save(p);
  return getProduct(ctx, id);
}

export async function deleteProduct(ctx: RequestContext, id: string) {
  await ctx.transaction(async (tx) => {
    const repo = tx.repo(Product);
    const p = await repo.getById(id);
    if (await tx.repo(Project).exists({ productId: id })) {
      throw conflict('Produto vinculado a projetos. Arquive-o para manter o histórico.');
    }
    await repo.remove(p);
  });
}

export async function setImages(
  ctx: RequestContext,
  id: string,
  input: Out<typeof productImagesSchema>,
) {
  return ctx.transaction(async (tx) => {
    const repo = tx.repo(Product);
    const p = await repo.getById(id);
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
    return getProduct(tx, id);
  });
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
  Object.assign(f, input);
  await repo.save(f);
  return getProduct(ctx, productId);
}

export async function removeFile(ctx: RequestContext, productId: string, fileId: string) {
  const repo = ctx.repo(ProductFile);
  const f = await repo.getById(fileId);
  if (f.productId !== productId) throw notFound();
  await repo.remove(f);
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
