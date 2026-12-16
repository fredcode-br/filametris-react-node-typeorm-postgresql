import { str, wattsToKwhPerHour } from '@filametris/calc-engine';
import type { PrinterListQuery, printerSchema } from '@filametris/shared';
import { Brackets } from 'typeorm';
import type { z } from 'zod';
import type { RequestContext } from '../../lib/context.js';
import { conflict } from '../../lib/errors.js';
import { likeTerm, paginate } from '../../lib/pagination.js';
import { printerDerived } from '../costing/costing.service.js';
import { ProjectPrint } from '../projects/project-lines.entity.js';
import { getSettings } from '../settings/settings.service.js';
import { Printer } from './printer.entity.js';

type Out<S extends z.ZodType> = z.output<S>;

async function serialize(ctx: RequestContext, printers: Printer[]) {
  const settings = await getSettings(ctx);
  return printers.map((p) => ({ ...p, derived: printerDerived(p, settings.energyCostPerKwh) }));
}

const SORTABLE = {
  name: 'p.name',
  manufacturer: 'p.manufacturer',
  model: 'p.model',
  status: 'p.status',
  acquisitionValue: 'p.acquisitionValue',
  createdAt: 'p.createdAt',
};

export async function listPrinters(ctx: RequestContext, q: PrinterListQuery) {
  const qb = ctx.repo(Printer).qb('p');
  if (q.status) qb.andWhere('p.status = :status', { status: q.status });
  else if (q.archived) qb.andWhere(`p.status = 'archived'`);
  else qb.andWhere(`p.status <> 'archived'`);
  if (q.search) {
    qb.andWhere(
      new Brackets((w) =>
        w
          .where('p.name ILIKE :s', { s: likeTerm(q.search!) })
          .orWhere('p.manufacturer ILIKE :s')
          .orWhere('p.model ILIKE :s')
          .orWhere('p.serialNumber ILIKE :s'),
      ),
    );
  }
  return paginate(qb, q, SORTABLE, { key: 'name' }, (items) => serialize(ctx, items));
}

export async function getPrinter(ctx: RequestContext, id: string) {
  const p = await ctx.repo(Printer).getById(id);
  const [out] = await serialize(ctx, [p]);
  return out!;
}

function toEntity(input: Out<typeof printerSchema>) {
  const { powerWatts, powerKwhPerHour, ...rest } = input;
  return {
    ...rest,
    powerKwhPerHour: powerKwhPerHour ?? str(wattsToKwhPerHour(powerWatts ?? '0')),
  };
}

export async function createPrinter(ctx: RequestContext, input: Out<typeof printerSchema>) {
  const repo = ctx.repo(Printer);
  const saved = await repo.save(repo.create(toEntity(input)));
  return getPrinter(ctx, saved.id);
}

export async function updatePrinter(
  ctx: RequestContext,
  id: string,
  input: Out<typeof printerSchema>,
) {
  const repo = ctx.repo(Printer);
  const p = await repo.getById(id);
  Object.assign(p, toEntity(input));
  await repo.save(p);
  return getPrinter(ctx, id);
}

export async function duplicatePrinter(ctx: RequestContext, id: string) {
  const repo = ctx.repo(Printer);
  const p = await repo.getById(id);
  const { id: _id, createdAt: _c, updatedAt: _u, ...data } = p;
  const copy = await repo.save(
    repo.create({
      ...data,
      name: `${p.name} (cópia)`.slice(0, 120),
      serialNumber: null,
      status: 'active',
    }),
  );
  return getPrinter(ctx, copy.id);
}

export async function setPrinterArchived(ctx: RequestContext, id: string, archived: boolean) {
  const repo = ctx.repo(Printer);
  const p = await repo.getById(id);
  p.status = archived ? 'archived' : 'active';
  await repo.save(p);
  return getPrinter(ctx, id);
}

export async function deletePrinter(ctx: RequestContext, id: string) {
  const repo = ctx.repo(Printer);
  const p = await repo.getById(id);
  if (await ctx.repo(ProjectPrint).exists({ printerId: id })) {
    throw conflict('Impressora usada em projetos. Arquive-a para manter o histórico.');
  }
  await repo.remove(p);
}
