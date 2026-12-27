import type {
  PrintJobListQuery,
  printJobPostStockSchema,
  printJobSchema,
} from '@filametris/shared';
import { Brackets } from 'typeorm';
import type { z } from 'zod';
import type { RequestContext } from '../../lib/context.js';
import { conflict, notFound, unprocessable } from '../../lib/errors.js';
import { likeTerm, paginate } from '../../lib/pagination.js';
import { audit } from '../audit/audit.service.js';
import { Printer } from '../printers/printer.entity.js';
import { type Product } from '../products/product.entity.js';
import { Project } from '../projects/project.entity.js';
import { notifyStockChanged } from '../stock/stock-events.js';
import { changeStock } from '../stock/stock.service.js';
import { PrintJob } from './print-job.entity.js';

type PrintJobData = z.output<typeof printJobSchema>;

const SORTABLE = { startedAt: 'j.startedAt', status: 'j.status', project: 'project.name' };

const baseQuery = (ctx: RequestContext) =>
  ctx
    .repo(PrintJob)
    .qb('j')
    .innerJoinAndSelect('j.project', 'project')
    .leftJoinAndSelect('project.product', 'product')
    .leftJoinAndSelect('j.stockProduct', 'stockProduct')
    .leftJoinAndSelect('j.printer', 'printer');

const productRef = (p: Product | null) =>
  p && {
    id: p.id,
    name: p.name,
    sku: p.sku,
    mainImageFileId: p.mainImageFileId,
    piecesPerUnit: p.piecesPerUnit,
    stockQuantity: p.stockQuantity,
  };

function serialize(j: PrintJob) {
  const { project, printer, stockProduct, ...job } = j;
  return {
    ...job,
    project: { id: project.id, name: project.name, physicalPieces: project.physicalPieces },
    // Once posted, show the product that received the units.
    product: productRef(j.stockPostedAt ? stockProduct : project.product),
    printer: printer && { id: printer.id, name: printer.name },
  };
}

export async function listPrintJobs(ctx: RequestContext, q: PrintJobListQuery) {
  const qb = baseQuery(ctx);
  if (q.status) qb.andWhere('j.status = :status', { status: q.status });
  if (q.projectId) qb.andWhere('j.projectId = :projectId', { projectId: q.projectId });
  if (q.pendingStock) qb.andWhere(`j.status = 'done' AND j.stockPostedAt IS NULL`);
  const tz = ctx.auth.timezone;
  if (q.from) qb.andWhere(`(j.startedAt AT TIME ZONE :tz)::date >= :from`, { tz, from: q.from });
  if (q.to) qb.andWhere(`(j.startedAt AT TIME ZONE :tz)::date <= :to`, { tz, to: q.to });
  if (q.search)
    qb.andWhere(
      new Brackets((w) =>
        w
          .where('project.name ILIKE :s', { s: likeTerm(q.search!) })
          .orWhere('product.name ILIKE :s')
          .orWhere('product.sku ILIKE :s'),
      ),
    );
  return paginate(qb, q, SORTABLE, { key: 'startedAt', order: 'desc' }, (items) =>
    items.map(serialize),
  );
}

export async function getPrintJob(ctx: RequestContext, id: string) {
  const j = await baseQuery(ctx).andWhere('j.id = :id', { id }).getOne();
  if (!j) throw notFound('Impressão não encontrada.');
  return serialize(j);
}

async function validate(ctx: RequestContext, input: PrintJobData, current?: PrintJob) {
  if (input.projectId !== current?.projectId) {
    const project = await ctx.repo(Project).getById(input.projectId, {}, 'Projeto não encontrado.');
    if (project.status === 'cancelled') throw unprocessable('Este projeto está cancelado.');
  }
  if (input.printerId)
    await ctx.repo(Printer).getById(input.printerId, {}, 'Impressora não encontrada.');
}

function applyInput(j: PrintJob, input: PrintJobData) {
  const { startedAt, ...fields } = input;
  Object.assign(j, fields);
  if (startedAt) j.startedAt = new Date(startedAt);
  else j.startedAt ??= new Date();
  j.finishedAt = input.status === 'printing' ? null : (j.finishedAt ?? new Date());
}

export async function createPrintJob(ctx: RequestContext, input: PrintJobData) {
  return ctx.transaction(async (tx) => {
    await validate(tx, input);
    const repo = tx.repo(PrintJob);
    const job = repo.create({});
    applyInput(job, input);
    const saved = await repo.save(job);
    await audit(tx, 'print_job', saved.id, 'create', { status: input.status });
    return getPrintJob(tx, saved.id);
  });
}

/** Locked until the transaction ends, so a print is never posted or reversed twice. */
async function lockJob(tx: RequestContext, id: string) {
  const job = await tx
    .repo(PrintJob)
    .findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
  if (!job) throw notFound('Impressão não encontrada.');
  return job;
}

const assertNotPosted = (job: PrintJob) => {
  if (job.stockPostedAt)
    throw conflict('Esta impressão já está no estoque. Estorne o lançamento antes de alterá-la.');
};

export async function updatePrintJob(ctx: RequestContext, id: string, input: PrintJobData) {
  return ctx.transaction(async (tx) => {
    const job = await lockJob(tx, id);
    assertNotPosted(job);
    await validate(tx, input, job);
    const before = job.status;
    applyInput(job, input);
    await tx.repo(PrintJob).save(job);
    await audit(tx, 'print_job', id, 'update', { from: before, to: input.status });
    return getPrintJob(tx, id);
  });
}

export async function deletePrintJob(ctx: RequestContext, id: string) {
  await ctx.transaction(async (tx) => {
    const job = await lockJob(tx, id);
    assertNotPosted(job);
    await tx.repo(PrintJob).remove(job);
    await audit(tx, 'print_job', id, 'delete');
  });
}

/** Adds the printed units to the product's stock; linked listings follow automatically. */
export async function postToStock(
  ctx: RequestContext,
  id: string,
  input: z.output<typeof printJobPostStockSchema>,
) {
  const result = await ctx.transaction(async (tx) => {
    const job = await lockJob(tx, id);
    if (job.stockPostedAt) throw conflict('Esta impressão já foi lançada no estoque.');
    if (job.status !== 'done' || !job.producedPieces)
      throw conflict('Só impressões marcadas como Impresso podem ser lançadas no estoque.');
    const project = await tx.repo(Project).getById(job.projectId, { relations: { product: true } });
    const product = project.product;
    if (!product)
      throw unprocessable(
        'O projeto não tem produto. Vincule um produto ao projeto para lançar no estoque.',
      );
    const units = input.units ?? Math.floor(job.producedPieces / product.piecesPerUnit);
    if (units < 1)
      throw unprocessable(
        `As peças não completam uma unidade (${product.piecesPerUnit} peças por unidade).`,
      );
    if (units > job.producedPieces)
      throw unprocessable('As unidades não podem passar da quantidade de peças impressas.');
    await changeStock(tx, product.id, units, {
      type: 'print',
      notes: project.name,
      printJobId: job.id,
    });
    job.stockPostedAt = new Date();
    job.stockUnits = units;
    job.stockProductId = product.id;
    await tx.repo(PrintJob).save(job);
    await audit(tx, 'print_job', id, 'status', { stock: 'posted', units });
    return getPrintJob(tx, id);
  });
  notifyStockChanged(ctx.organizationId);
  return result;
}

/** Undoes postToStock, so the print can be corrected. */
export async function reverseStock(ctx: RequestContext, id: string) {
  const result = await ctx.transaction(async (tx) => {
    const job = await lockJob(tx, id);
    if (!job.stockPostedAt || !job.stockUnits)
      throw conflict('Esta impressão não está lançada no estoque.');
    if (job.stockProductId)
      await changeStock(tx, job.stockProductId, -job.stockUnits, {
        type: 'print_reversal',
        notes: 'Estorno de impressão',
        printJobId: job.id,
      });
    await audit(tx, 'print_job', id, 'status', { stock: 'reversed', units: job.stockUnits });
    job.stockPostedAt = null;
    job.stockUnits = null;
    job.stockProductId = null;
    await tx.repo(PrintJob).save(job);
    return getPrintJob(tx, id);
  });
  notifyStockChanged(ctx.organizationId);
  return result;
}
