import type { UnitRef } from '@filametris/calc-engine';
import type { unitSchema } from '@filametris/shared';
import { IsNull } from 'typeorm';
import type { z } from 'zod';
import type { RequestContext } from '../../lib/context.js';
import { conflict, notFound } from '../../lib/errors.js';
import { Unit } from './unit.entity.js';

/** Engine reference of a unit: system units by code, custom units by id. */
export function unitRef(unit: Unit): UnitRef {
  return {
    key: unit.organizationId ? unit.id : unit.code,
    dimension: unit.dimension,
    factorToBase: unit.factorToBase,
  };
}

const repo = (ctx: RequestContext) => ctx.manager.getRepository(Unit);

export function listUnits(ctx: RequestContext, includeArchived = false) {
  return repo(ctx).find({
    where: [
      { organizationId: IsNull() },
      includeArchived
        ? { organizationId: ctx.organizationId }
        : { organizationId: ctx.organizationId, archivedAt: IsNull() },
    ],
    order: { organizationId: { direction: 'ASC', nulls: 'FIRST' }, dimension: 'ASC', name: 'ASC' },
  });
}

/** System unit or one of the organization's units. */
export async function getUnit(ctx: RequestContext, id: string): Promise<Unit> {
  const unit = await repo(ctx).findOne({
    where: [
      { id, organizationId: IsNull() },
      { id, organizationId: ctx.organizationId },
    ],
  });
  if (!unit) throw notFound('Unidade de medida não encontrada.');
  return unit;
}

export async function getUnitsMap(ctx: RequestContext, ids: string[]): Promise<Map<string, Unit>> {
  const unique = [...new Set(ids)];
  const map = new Map<string, Unit>();
  for (const id of unique) map.set(id, await getUnit(ctx, id));
  return map;
}

export async function createUnit(ctx: RequestContext, input: z.output<typeof unitSchema>) {
  const exists = await repo(ctx).exists({ where: { code: input.code, organizationId: IsNull() } });
  if (exists) throw conflict('Já existe uma unidade do sistema com esta sigla.');
  return repo(ctx).save(repo(ctx).create({ ...input, organizationId: ctx.organizationId }));
}

export async function updateUnit(
  ctx: RequestContext,
  id: string,
  input: z.output<typeof unitSchema>,
) {
  const unit = await repo(ctx).findOne({ where: { id, organizationId: ctx.organizationId } });
  if (!unit) throw notFound('Unidades do sistema não podem ser alteradas.');
  unit.code = input.code;
  unit.name = input.name;
  // Dimension and factor are fixed after creation to keep historical quantities consistent.
  return repo(ctx).save(unit);
}

export async function setUnitArchived(ctx: RequestContext, id: string, archived: boolean) {
  const unit = await repo(ctx).findOne({ where: { id, organizationId: ctx.organizationId } });
  if (!unit) throw notFound('Unidades do sistema não podem ser arquivadas.');
  unit.archivedAt = archived ? new Date() : null;
  return repo(ctx).save(unit);
}
