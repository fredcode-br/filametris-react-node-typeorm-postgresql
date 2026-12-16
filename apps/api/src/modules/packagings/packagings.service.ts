import { areUnitsCompatible } from '@filametris/calc-engine';
import type { ListQuery, packagingSchema } from '@filametris/shared';
import { Brackets, In } from 'typeorm';
import type { z } from 'zod';
import type { RequestContext } from '../../lib/context.js';
import { conflict, unprocessable } from '../../lib/errors.js';
import { likeTerm, paginate } from '../../lib/pagination.js';
import { packagingDerivedMap } from '../costing/costing.service.js';
import { ProjectPackaging } from '../projects/project-lines.entity.js';
import { Supply } from '../supplies/supply.entity.js';
import { getUnit, unitRef } from '../units/units.service.js';
import { PackagingItem } from './packaging-item.entity.js';
import { Packaging } from './packaging.entity.js';

type Out<S extends z.ZodType> = z.output<S>;

async function withDerived(ctx: RequestContext, items: Packaging[]) {
  const derived = await packagingDerivedMap(ctx, items);
  return items.map((p) => ({ ...p, derived: derived.get(p.id)! }));
}

export async function listPackagings(ctx: RequestContext, q: ListQuery) {
  const qb = ctx.repo(Packaging).qb('p');
  qb.andWhere(q.archived ? 'p.archivedAt IS NOT NULL' : 'p.archivedAt IS NULL');
  if (q.search) {
    qb.andWhere(
      new Brackets((w) =>
        w.where('p.name ILIKE :s', { s: likeTerm(q.search!) }).orWhere('p.description ILIKE :s'),
      ),
    );
  }
  return paginate(qb, q, { name: 'p.name', createdAt: 'p.createdAt' }, { key: 'name' }, (items) =>
    withDerived(ctx, items),
  );
}

export async function getPackaging(ctx: RequestContext, id: string) {
  const p = await ctx.repo(Packaging).getById(id);
  const [out] = await withDerived(ctx, [p]);
  return out!;
}

async function validateItems(ctx: RequestContext, items: Out<typeof packagingSchema>['items']) {
  if (items.length === 0) return;
  const supplies = await ctx
    .repo(Supply)
    .find({ where: { id: In(items.map((i) => i.supplyId)) }, relations: { unit: true } });
  for (const item of items) {
    const supply = supplies.find((s) => s.id === item.supplyId);
    if (!supply) throw unprocessable('Insumo não encontrado.');
    const unit = await getUnit(ctx, item.unitId);
    if (!areUnitsCompatible(unitRef(unit), unitRef(supply.unit))) {
      throw unprocessable(
        `Unidade incompatível para "${supply.name}" (use ${supply.unit.code} ou equivalente).`,
      );
    }
  }
}

async function replaceItems(
  ctx: RequestContext,
  packagingId: string,
  items: Out<typeof packagingSchema>['items'],
) {
  await ctx.manager
    .getRepository(PackagingItem)
    .delete({ packagingId, organizationId: ctx.organizationId });
  const repo = ctx.repo(PackagingItem);
  if (items.length) {
    await repo.saveMany(items.map((i, position) => repo.create({ ...i, packagingId, position })));
  }
}

export async function createPackaging(ctx: RequestContext, input: Out<typeof packagingSchema>) {
  return ctx.transaction(async (tx) => {
    await validateItems(tx, input.items);
    const { items, ...data } = input;
    const repo = tx.repo(Packaging);
    const saved = await repo.save(repo.create(data));
    await replaceItems(tx, saved.id, items);
    return getPackaging(tx, saved.id);
  });
}

export async function updatePackaging(
  ctx: RequestContext,
  id: string,
  input: Out<typeof packagingSchema>,
) {
  return ctx.transaction(async (tx) => {
    const repo = tx.repo(Packaging);
    const p = await repo.getById(id);
    await validateItems(tx, input.items);
    const { items, ...data } = input;
    Object.assign(p, data);
    await repo.save(p);
    await replaceItems(tx, id, items);
    return getPackaging(tx, id);
  });
}

export async function duplicatePackaging(ctx: RequestContext, id: string) {
  return ctx.transaction(async (tx) => {
    const repo = tx.repo(Packaging);
    const p = await repo.getById(id);
    const items = await tx
      .repo(PackagingItem)
      .find({ where: { packagingId: id }, order: { position: 'ASC' } });
    const { id: _id, createdAt: _c, updatedAt: _u, archivedAt: _a, items: _i, ...data } = p;
    const copy = await repo.save(repo.create({ ...data, name: `${p.name} (cópia)`.slice(0, 120) }));
    await replaceItems(
      tx,
      copy.id,
      items.map((i) => ({ supplyId: i.supplyId, quantity: i.quantity, unitId: i.unitId })),
    );
    return getPackaging(tx, copy.id);
  });
}

export async function setPackagingArchived(ctx: RequestContext, id: string, archived: boolean) {
  const repo = ctx.repo(Packaging);
  const p = await repo.getById(id);
  p.archivedAt = archived ? new Date() : null;
  await repo.save(p);
  return getPackaging(ctx, id);
}

export async function deletePackaging(ctx: RequestContext, id: string) {
  await ctx.transaction(async (tx) => {
    const repo = tx.repo(Packaging);
    const p = await repo.getById(id);
    if (await tx.repo(ProjectPackaging).exists({ packagingId: id })) {
      throw conflict('Embalagem usada em projetos. Arquive-a para manter o histórico.');
    }
    await repo.remove(p);
  });
}
