import { areUnitsCompatible } from '@filametris/calc-engine';
import type {
  SupplyListQuery,
  supplyCategorySchema,
  supplyPurchaseSchema,
  supplySchema,
} from '@filametris/shared';
import { Brackets, IsNull } from 'typeorm';
import type { z } from 'zod';
import type { RequestContext } from '../../lib/context.js';
import { conflict, unprocessable } from '../../lib/errors.js';
import { likeTerm, paginate } from '../../lib/pagination.js';
import { supplyDerivedMap } from '../costing/costing.service.js';
import { PackagingItem } from '../packagings/packaging-item.entity.js';
import { ProjectSupply } from '../projects/project-lines.entity.js';
import { getUnit, unitRef } from '../units/units.service.js';
import { SupplyCategory } from './supply-category.entity.js';
import { SupplyPurchase } from './supply-purchase.entity.js';
import { Supply } from './supply.entity.js';

type Out<S extends z.ZodType> = z.output<S>;

// ─── Categories ──────────────────────────────────────────────────────────────

export function listCategories(ctx: RequestContext, includeArchived = false) {
  return ctx
    .repo(SupplyCategory)
    .find({ where: includeArchived ? {} : { archivedAt: IsNull() }, order: { name: 'ASC' } });
}

export async function createCategory(ctx: RequestContext, input: Out<typeof supplyCategorySchema>) {
  const repo = ctx.repo(SupplyCategory);
  return repo.save(repo.create(input));
}

export async function updateCategory(
  ctx: RequestContext,
  id: string,
  input: Out<typeof supplyCategorySchema>,
) {
  const repo = ctx.repo(SupplyCategory);
  const c = await repo.getById(id);
  c.name = input.name;
  return repo.save(c);
}

export async function setCategoryArchived(ctx: RequestContext, id: string, archived: boolean) {
  const repo = ctx.repo(SupplyCategory);
  const c = await repo.getById(id);
  c.archivedAt = archived ? new Date() : null;
  return repo.save(c);
}

// ─── Supplies ────────────────────────────────────────────────────────────────

async function withDerived(ctx: RequestContext, items: Supply[]) {
  const derived = await supplyDerivedMap(ctx, items);
  return items.map((s) => ({ ...s, derived: derived.get(s.id)! }));
}

const SORTABLE = {
  name: 's.name',
  category: 'category.name',
  createdAt: 's.createdAt',
  supplierName: 's.supplierName',
};

export async function listSupplies(ctx: RequestContext, q: SupplyListQuery) {
  const qb = ctx
    .repo(Supply)
    .qb('s')
    .leftJoinAndSelect('s.unit', 'unit')
    .leftJoinAndSelect('s.category', 'category');
  qb.andWhere(q.archived ? 's.archivedAt IS NOT NULL' : 's.archivedAt IS NULL');
  if (q.categoryId) qb.andWhere('s.categoryId = :categoryId', { categoryId: q.categoryId });
  if (q.search) {
    qb.andWhere(
      new Brackets((w) =>
        w
          .where('s.name ILIKE :s', { s: likeTerm(q.search!) })
          .orWhere('s.description ILIKE :s')
          .orWhere('s.supplierName ILIKE :s'),
      ),
    );
  }
  return paginate(qb, q, SORTABLE, { key: 'name' }, (items) => withDerived(ctx, items));
}

export async function getSupply(ctx: RequestContext, id: string) {
  const s = await ctx.repo(Supply).getById(id, { relations: { unit: true, category: true } });
  const purchases = await ctx.repo(SupplyPurchase).find({
    where: { supplyId: id },
    relations: { unit: true },
    order: { purchasedOn: 'DESC', createdAt: 'DESC' },
  });
  const [out] = await withDerived(ctx, [s]);
  return { ...out!, purchases };
}

async function validateRefs(
  ctx: RequestContext,
  input: { categoryId: string | null; unitId: string },
) {
  if (input.categoryId)
    await ctx.repo(SupplyCategory).getById(input.categoryId, {}, 'Categoria não encontrada.');
  return getUnit(ctx, input.unitId);
}

async function assertPurchaseUnit(ctx: RequestContext, supply: Supply, unitId: string) {
  const unit = await getUnit(ctx, unitId);
  const supplyUnit = await getUnit(ctx, supply.unitId);
  if (!areUnitsCompatible(unitRef(unit), unitRef(supplyUnit))) {
    throw unprocessable(
      `A unidade da compra precisa ser compatível com a unidade do insumo (${supplyUnit.code}).`,
    );
  }
}

export async function createSupply(ctx: RequestContext, input: Out<typeof supplySchema>) {
  return ctx.transaction(async (tx) => {
    await validateRefs(tx, input);
    const { initialPurchase, ...data } = input;
    const repo = tx.repo(Supply);
    const saved = await repo.save(repo.create(data));
    if (initialPurchase) {
      const purchases = tx.repo(SupplyPurchase);
      await purchases.save(
        purchases.create({ ...initialPurchase, unitId: input.unitId, supplyId: saved.id }),
      );
    }
    return getSupply(tx, saved.id);
  });
}

export async function updateSupply(
  ctx: RequestContext,
  id: string,
  input: Out<typeof supplySchema>,
) {
  return ctx.transaction(async (tx) => {
    const repo = tx.repo(Supply);
    const s = await repo.getById(id, { relations: { unit: true } });
    const newUnit = await validateRefs(tx, input);
    if (newUnit.id !== s.unitId && !areUnitsCompatible(unitRef(newUnit), unitRef(s.unit))) {
      const used =
        (await tx.repo(SupplyPurchase).exists({ supplyId: id })) ||
        (await tx.repo(PackagingItem).exists({ supplyId: id })) ||
        (await tx.repo(ProjectSupply).exists({ supplyId: id }));
      if (used)
        throw unprocessable(
          'A unidade só pode mudar para outra compatível, pois o insumo já tem uso registrado.',
        );
    }
    const { initialPurchase: _ignored, ...data } = input;
    Object.assign(s, data);
    delete (s as Partial<Supply>).unit;
    await repo.save(s);
    return getSupply(tx, id);
  });
}

export async function duplicateSupply(ctx: RequestContext, id: string) {
  const repo = ctx.repo(Supply);
  const s = await repo.getById(id);
  const { id: _id, createdAt: _c, updatedAt: _u, archivedAt: _a, ...data } = s;
  const copy = await repo.save(repo.create({ ...data, name: `${s.name} (cópia)`.slice(0, 120) }));
  return getSupply(ctx, copy.id);
}

export async function setSupplyArchived(ctx: RequestContext, id: string, archived: boolean) {
  const repo = ctx.repo(Supply);
  const s = await repo.getById(id);
  s.archivedAt = archived ? new Date() : null;
  await repo.save(s);
  return getSupply(ctx, id);
}

export async function deleteSupply(ctx: RequestContext, id: string) {
  const repo = ctx.repo(Supply);
  const s = await repo.getById(id);
  const used =
    (await ctx.repo(SupplyPurchase).exists({ supplyId: id })) ||
    (await ctx.repo(PackagingItem).exists({ supplyId: id })) ||
    (await ctx.repo(ProjectSupply).exists({ supplyId: id }));
  if (used)
    throw conflict(
      'Insumo com compras, embalagens ou projetos vinculados. Arquive-o para manter o histórico.',
    );
  await repo.remove(s);
}

export async function addPurchase(
  ctx: RequestContext,
  supplyId: string,
  input: Out<typeof supplyPurchaseSchema>,
) {
  const s = await ctx.repo(Supply).getById(supplyId);
  await assertPurchaseUnit(ctx, s, input.unitId);
  const repo = ctx.repo(SupplyPurchase);
  await repo.save(repo.create({ ...input, supplyId }));
  return getSupply(ctx, supplyId);
}

export async function cancelPurchase(ctx: RequestContext, supplyId: string, purchaseId: string) {
  const repo = ctx.repo(SupplyPurchase);
  const p = await repo.getById(purchaseId);
  if (p.supplyId !== supplyId) throw unprocessable('Compra não pertence a este insumo.');
  if (!p.cancelledAt) {
    p.cancelledAt = new Date();
    await repo.save(p);
  }
  return getSupply(ctx, supplyId);
}
