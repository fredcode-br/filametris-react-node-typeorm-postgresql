import type {
  FilamentListQuery,
  filamentMaterialSchema,
  filamentPurchaseSchema,
  filamentSchema,
} from '@filametris/shared';
import { Brackets, IsNull } from 'typeorm';
import type { z } from 'zod';
import type { RequestContext } from '../../lib/context.js';
import { conflict, unprocessable } from '../../lib/errors.js';
import { likeTerm, paginate } from '../../lib/pagination.js';
import { filamentDerivedMap } from '../costing/costing.service.js';
import { ProjectPrint } from '../projects/project-lines.entity.js';
import { FilamentMaterial } from './filament-material.entity.js';
import { FilamentPurchase } from './filament-purchase.entity.js';
import { Filament } from './filament.entity.js';

type Out<S extends z.ZodType> = z.output<S>;

// ─── Materials ───────────────────────────────────────────────────────────────

export function listMaterials(ctx: RequestContext, includeArchived = false) {
  return ctx.repo(FilamentMaterial).find({
    where: includeArchived ? {} : { archivedAt: IsNull() },
    order: { name: 'ASC' },
  });
}

export async function createMaterial(
  ctx: RequestContext,
  input: Out<typeof filamentMaterialSchema>,
) {
  const repo = ctx.repo(FilamentMaterial);
  return repo.save(repo.create(input));
}

export async function updateMaterial(
  ctx: RequestContext,
  id: string,
  input: Out<typeof filamentMaterialSchema>,
) {
  const repo = ctx.repo(FilamentMaterial);
  const m = await repo.getById(id);
  Object.assign(m, input);
  return repo.save(m);
}

export async function setMaterialArchived(ctx: RequestContext, id: string, archived: boolean) {
  const repo = ctx.repo(FilamentMaterial);
  const m = await repo.getById(id);
  m.archivedAt = archived ? new Date() : null;
  return repo.save(m);
}

// ─── Filaments ───────────────────────────────────────────────────────────────

async function withDerived(ctx: RequestContext, items: Filament[]) {
  const derived = await filamentDerivedMap(ctx, items);
  return items.map((f) => ({ ...f, derived: derived.get(f.id)! }));
}

const SORTABLE = {
  name: 'f.name',
  material: 'material.name',
  spoolPrice: 'f.spoolPrice',
  colorName: 'f.colorName',
  manufacturer: 'f.manufacturer',
  createdAt: 'f.createdAt',
};

export async function listFilaments(ctx: RequestContext, q: FilamentListQuery) {
  const qb = ctx.repo(Filament).qb('f').leftJoinAndSelect('f.material', 'material');
  qb.andWhere(q.archived ? 'f.archivedAt IS NOT NULL' : 'f.archivedAt IS NULL');
  if (q.materialId) qb.andWhere('f.materialId = :materialId', { materialId: q.materialId });
  if (q.search) {
    qb.andWhere(
      new Brackets((w) =>
        w
          .where('f.name ILIKE :s', { s: likeTerm(q.search!) })
          .orWhere('f.manufacturer ILIKE :s')
          .orWhere('f.brand ILIKE :s')
          .orWhere('f.colorName ILIKE :s'),
      ),
    );
  }
  return paginate(qb, q, SORTABLE, { key: 'name' }, (items) => withDerived(ctx, items));
}

export async function getFilament(ctx: RequestContext, id: string) {
  const f = await ctx.repo(Filament).getById(id, { relations: { material: true } });
  const purchases = await ctx.repo(FilamentPurchase).find({
    where: { filamentId: id },
    order: { purchasedOn: 'DESC', createdAt: 'DESC' },
  });
  const [withD] = await withDerived(ctx, [f]);
  return { ...withD!, purchases };
}

async function validateMaterial(ctx: RequestContext, materialId: string, currentId?: string) {
  const m = await ctx
    .repo(FilamentMaterial)
    .getById(materialId, {}, 'Tipo de material não encontrado.');
  if (m.archivedAt && m.id !== currentId) throw unprocessable('O tipo de material está arquivado.');
}

export async function createFilament(ctx: RequestContext, input: Out<typeof filamentSchema>) {
  await validateMaterial(ctx, input.materialId);
  const repo = ctx.repo(Filament);
  const saved = await repo.save(repo.create(input));
  return getFilament(ctx, saved.id);
}

export async function updateFilament(
  ctx: RequestContext,
  id: string,
  input: Out<typeof filamentSchema>,
) {
  const repo = ctx.repo(Filament);
  const f = await repo.getById(id);
  await validateMaterial(ctx, input.materialId, f.materialId);
  Object.assign(f, input);
  await repo.save(f);
  return getFilament(ctx, id);
}

export async function duplicateFilament(ctx: RequestContext, id: string) {
  const repo = ctx.repo(Filament);
  const f = await repo.getById(id);
  const { id: _id, createdAt: _c, updatedAt: _u, archivedAt: _a, ...data } = f;
  const copy = await repo.save(repo.create({ ...data, name: `${f.name} (cópia)`.slice(0, 120) }));
  return getFilament(ctx, copy.id);
}

export async function setFilamentArchived(ctx: RequestContext, id: string, archived: boolean) {
  const repo = ctx.repo(Filament);
  const f = await repo.getById(id);
  f.archivedAt = archived ? new Date() : null;
  await repo.save(f);
  return getFilament(ctx, id);
}

export async function deleteFilament(ctx: RequestContext, id: string) {
  await ctx.transaction(async (tx) => {
    const repo = tx.repo(Filament);
    const f = await repo.getById(id);
    const used = await tx.repo(ProjectPrint).exists({ filamentId: id });
    const bought = await tx.repo(FilamentPurchase).exists({ filamentId: id });
    if (used || bought)
      throw conflict(
        'Filamento com compras ou usado em projetos. Arquive-o para manter o histórico.',
      );
    await repo.remove(f);
  });
}

// ─── Purchases ───────────────────────────────────────────────────────────────

export async function addPurchase(
  ctx: RequestContext,
  filamentId: string,
  input: Out<typeof filamentPurchaseSchema>,
) {
  await ctx.repo(Filament).getById(filamentId);
  const repo = ctx.repo(FilamentPurchase);
  await repo.save(repo.create({ ...input, spoolCount: Number(input.spoolCount), filamentId }));
  return getFilament(ctx, filamentId);
}

export async function cancelPurchase(ctx: RequestContext, filamentId: string, purchaseId: string) {
  const repo = ctx.repo(FilamentPurchase);
  const p = await repo.getById(purchaseId);
  if (p.filamentId !== filamentId) throw unprocessable('Compra não pertence a este filamento.');
  if (!p.cancelledAt) {
    p.cancelledAt = new Date();
    await repo.save(p);
  }
  return getFilament(ctx, filamentId);
}
