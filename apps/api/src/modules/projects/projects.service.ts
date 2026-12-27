import {
  CalcError,
  ENGINE_VERSION,
  type ProjectDraft,
  type ProjectEvaluation,
  type ReferenceData,
  evaluateProject,
  money,
  D,
  fixed,
  resolvePricingParams,
  simulatePrice,
} from '@filametris/calc-engine';
import type {
  ProjectListQuery,
  priceSimulationSchema,
  projectFileSchema,
  projectSchema,
} from '@filametris/shared';
import { Brackets, In } from 'typeorm';
import type { z } from 'zod';
import type { RequestContext } from '../../lib/context.js';
import { conflict, fromCalcError, notFound, unprocessable } from '../../lib/errors.js';
import { likeTerm, paginate } from '../../lib/pagination.js';
import { audit } from '../audit/audit.service.js';
import { moveUnusedToTrash, syncProjectFiles } from '../files/file-folders.js';
import { getOwnedFile, serializeFile } from '../files/files.service.js';
import { Filament } from '../filaments/filament.entity.js';
import { Packaging } from '../packagings/packaging.entity.js';
import { PrintJob } from '../print-jobs/print-job.entity.js';
import { Printer } from '../printers/printer.entity.js';
import { Product } from '../products/product.entity.js';
import { PricingProfile } from '../settings/pricing-profile.entity.js';
import { getSettings } from '../settings/settings.service.js';
import { Supply } from '../supplies/supply.entity.js';
import { getUnitsMap } from '../units/units.service.js';
import { ProjectCalculation, ProjectVersion } from './project-history.entity.js';
import {
  ProjectAdditionalCost,
  ProjectLabor,
  ProjectPackaging,
  ProjectPrint,
  ProjectSupply,
} from './project-lines.entity.js';
import { ProjectFile } from './project-file.entity.js';
import { Project } from './project.entity.js';
import { loadReferenceData, trimReferenceData } from './reference-data.js';

type ProjectData = z.output<typeof projectSchema>;

const LINE_RELATIONS = {
  prints: true,
  labor: true,
  supplies: true,
  packagings: true,
  additionalCosts: true,
} as const;

const byPosition = <T extends { position: number }>(a: T, b: T) => a.position - b.position;

/** Engine draft from a saved project. */
export function toDraft(p: Project): ProjectDraft {
  return {
    commercialUnits: String(p.commercialUnits),
    physicalPieces: String(p.physicalPieces),
    unitsPerOrder: String(p.unitsPerOrder),
    failureRatePct: p.failureRatePct,
    laborCostPerHour: p.laborCostPerHour,
    energyCostPerKwh: p.energyCostPerKwh,
    marginPct: p.marginPct,
    prints: [...(p.prints ?? [])].sort(byPosition).map((l) => ({
      printerId: l.printerId,
      filamentId: l.filamentId,
      gramsPerCycle: l.gramsPerCycle,
      minutesPerCycle: l.minutesPerCycle,
      cycles: String(l.cycles),
      pricePerGramOverride: l.pricePerGramOverride,
      powerKwhPerHourOverride: l.powerKwhPerHourOverride,
      depreciationPerHourOverride: l.depreciationPerHourOverride,
      maintenancePerHourOverride: l.maintenancePerHourOverride,
    })),
    labor: [...(p.labor ?? [])].sort(byPosition).map((l) => ({
      kind: l.kind,
      description: l.description,
      minutes: l.minutes,
      scope: l.scope,
    })),
    supplies: [...(p.supplies ?? [])].sort(byPosition).map((l) => ({
      supplyId: l.supplyId,
      quantity: l.quantity,
      unitId: l.unitId,
      scope: l.scope,
    })),
    packagings: [...(p.packagings ?? [])].sort(byPosition).map((l) => ({
      packagingId: l.packagingId,
      quantity: l.quantity,
      scope: l.scope,
    })),
    additionalCosts: [...(p.additionalCosts ?? [])].sort(byPosition).map((l) => ({
      description: l.description,
      unitAmount: l.unitAmount,
      quantity: l.quantity,
      scope: l.scope,
    })),
  };
}

/** Draft straight from the request body (preview / quick calculator). */
export function inputToDraft(input: ProjectData): ProjectDraft {
  return {
    commercialUnits: String(input.commercialUnits),
    physicalPieces: String(input.physicalPieces),
    unitsPerOrder: String(input.unitsPerOrder),
    failureRatePct: input.failureRatePct,
    laborCostPerHour: input.laborCostPerHour,
    energyCostPerKwh: input.energyCostPerKwh,
    marginPct: input.marginPct,
    prints: input.prints,
    labor: input.labor,
    supplies: input.supplies,
    packagings: input.packagings,
    additionalCosts: input.additionalCosts,
  };
}

async function loadProject(ctx: RequestContext, id: string): Promise<Project> {
  return ctx
    .repo(Project)
    .getById(id, { relations: { ...LINE_RELATIONS, product: true, primaryProfile: true } });
}

/** All referenced records must belong to the organization; units must be compatible. */
async function validateReferences(ctx: RequestContext, input: ProjectData) {
  if (input.productId)
    await ctx.repo(Product).getById(input.productId, {}, 'Produto não encontrado.');
  if (input.primaryProfileId)
    await ctx
      .repo(PricingProfile)
      .getById(input.primaryProfileId, {}, 'Perfil de venda não encontrado.');
  await ctx.repo(Printer).assertAllExist(
    input.prints.map((p) => p.printerId).filter((v): v is string => !!v),
    'Impressora não encontrada.',
  );
  await ctx.repo(Filament).assertAllExist(
    input.prints.map((p) => p.filamentId).filter((v): v is string => !!v),
    'Filamento não encontrado.',
  );
  await ctx.repo(Packaging).assertAllExist(
    input.packagings.map((p) => p.packagingId),
    'Embalagem não encontrada.',
  );
  if (input.supplies.length) {
    const supplies = await ctx
      .repo(Supply)
      .find({ where: { id: In(input.supplies.map((s) => s.supplyId)) } });
    const units = await getUnitsMap(ctx, [
      ...input.supplies.map((s) => s.unitId),
      ...supplies.map((s) => s.unitId),
    ]);
    for (const line of input.supplies) {
      const supply = supplies.find((s) => s.id === line.supplyId);
      if (!supply) throw notFound('Insumo não encontrado.');
      const a = units.get(line.unitId)!;
      const b = units.get(supply.unitId)!;
      const compatible =
        a.dimension === 'custom' || b.dimension === 'custom'
          ? a.id === b.id
          : a.dimension === b.dimension;
      if (!compatible)
        throw unprocessable(
          `Unidade incompatível para o insumo "${supply.name}" (use ${b.code} ou equivalente).`,
        );
    }
  }
}

async function replaceLines(ctx: RequestContext, projectId: string, input: ProjectData) {
  const where = { projectId, organizationId: ctx.organizationId };
  for (const entity of [
    ProjectPrint,
    ProjectLabor,
    ProjectSupply,
    ProjectPackaging,
    ProjectAdditionalCost,
  ]) {
    await ctx.manager.getRepository(entity).delete(where);
  }
  const save = async <T extends { organizationId: string; position: number; projectId: string }>(
    entity: new () => T,
    rows: object[],
  ) => {
    if (!rows.length) return;
    const repo = ctx.repo(entity as never) as unknown as ReturnType<RequestContext['repo']>;
    await repo.saveMany(
      rows.map((r, position) => repo.create({ ...r, projectId, position } as never)) as never,
    );
  };
  await save(
    ProjectPrint,
    input.prints.map((p) => ({ ...p, cycles: Number(p.cycles) })),
  );
  await save(ProjectLabor, input.labor);
  await save(ProjectSupply, input.supplies);
  await save(ProjectPackaging, input.packagings);
  await save(ProjectAdditionalCost, input.additionalCosts);
}

function projectFields(input: ProjectData) {
  const {
    prints: _p,
    labor: _l,
    supplies: _s,
    packagings: _pk,
    additionalCosts: _a,
    ...fields
  } = input;
  return fields;
}

/** Chooses the primary profile: project's, else settings' default direct profile, else the first active. */
function primaryProfileId(
  project: Project,
  refs: ReferenceData & { defaults?: { directProfileId: string | null } },
) {
  return (
    project.primaryProfileId ??
    refs.defaults?.directProfileId ??
    refs.profiles.find((p) => p.isActive)?.id ??
    null
  );
}

/** Calculates on the server with the given reference data and stores a ProjectCalculation. */
async function storeCalculation(
  ctx: RequestContext,
  project: Project,
  draft: ProjectDraft,
  refs: ReferenceData & { defaults?: { directProfileId: string | null } },
): Promise<{
  calculation: ProjectCalculation;
  evaluation: ProjectEvaluation;
  trimmed: ReferenceData;
}> {
  const evaluation = evaluateProject(draft, refs);
  const primaryId = primaryProfileId(project, refs);
  const primary = evaluation.pricing.find((p) => p.id === primaryId);
  const trimmed = trimReferenceData(refs, draft);
  const repo = ctx.manager.getRepository(ProjectCalculation);
  const calculation = await repo.save(
    repo.create({
      organizationId: ctx.organizationId,
      projectId: project.id,
      engineVersion: ENGINE_VERSION,
      inputs: { draft, refs: trimmed } as never,
      results: evaluation as never,
      totalCost: money(D(evaluation.cost.costs.total)),
      unitCost: fixed(D(evaluation.cost.costs.perUnit), 6),
      pieceCost: fixed(D(evaluation.cost.costs.perPiece), 6),
      primaryProfileId: primary ? primary.id : null,
      primaryPrice: primary?.ok ? money(D(primary.result.totalPrice)) : null,
      primaryProfit: primary?.ok ? money(D(primary.result.totalProfit)) : null,
      filamentGrams: fixed(D(evaluation.cost.totals.filamentGrams), 4),
      printMinutes: fixed(D(evaluation.cost.totals.printHours).times(60), 2),
      calculatedBy: ctx.userId || null,
    }),
  );
  return { calculation, evaluation, trimmed };
}

/**
 * Saves lines and recalculates on the server. A valid calculation moves the project to
 * "calculated"; an incomplete one keeps it as "draft" and the errors are returned.
 */
async function recalculateAndStore(ctx: RequestContext, project: Project) {
  const fresh = await loadProject(ctx, project.id);
  const draft = toDraft(fresh);
  const hasContent =
    draft.prints.length +
      draft.labor.length +
      draft.supplies.length +
      draft.packagings.length +
      draft.additionalCosts.length >
    0;
  if (!hasContent) {
    fresh.status = 'draft';
    fresh.lastCalculationId = null;
    await ctx.repo(Project).save(stripLines(fresh));
    return null;
  }
  try {
    const refs = await loadReferenceData(ctx, draft);
    const { calculation } = await storeCalculation(ctx, fresh, draft, refs);
    fresh.status = 'calculated';
    fresh.lastCalculationId = calculation.id;
    await ctx.repo(Project).save(stripLines(fresh));
    return null;
  } catch (err) {
    if (err instanceof CalcError) {
      fresh.status = 'draft';
      fresh.lastCalculationId = null;
      await ctx.repo(Project).save(stripLines(fresh));
      return { code: err.code, message: err.message, field: err.field ?? null };
    }
    throw err;
  }
}

/** Avoids TypeORM cascading stale line arrays when saving the parent row. */
function stripLines(p: Project): Project {
  const copy = Object.assign(Object.create(Object.getPrototypeOf(p)) as Project, p);
  delete (copy as Partial<Project>).prints;
  delete (copy as Partial<Project>).labor;
  delete (copy as Partial<Project>).supplies;
  delete (copy as Partial<Project>).packagings;
  delete (copy as Partial<Project>).additionalCosts;
  delete (copy as Partial<Project>).product;
  delete (copy as Partial<Project>).primaryProfile;
  return copy;
}

function assertEditable(p: Project) {
  if (p.status === 'finalized')
    throw conflict('Projeto finalizado é somente leitura. Reabra-o para editar.');
  if (p.status === 'cancelled') throw conflict('Projeto cancelado. Reabra-o para editar.');
}

// ─── Queries ─────────────────────────────────────────────────────────────────

const SORTABLE = {
  name: 'p.name',
  projectDate: 'p.projectDate',
  status: 'p.status',
  createdAt: 'p.createdAt',
  updatedAt: 'p.updatedAt',
  totalCost: 'calc.totalCost',
  unitCost: 'calc.unitCost',
};

export async function listProjects(ctx: RequestContext, q: ProjectListQuery) {
  const qb = ctx
    .repo(Project)
    .qb('p')
    .leftJoinAndSelect('p.product', 'product')
    .leftJoinAndMapOne(
      'p.lastCalculation',
      ProjectCalculation,
      'calc',
      'calc.id = p.lastCalculationId',
    );
  if (q.status) qb.andWhere('p.status = :status', { status: q.status });
  if (q.productId) qb.andWhere('p.productId = :productId', { productId: q.productId });
  if (q.from) qb.andWhere('p.projectDate >= :from', { from: q.from });
  if (q.to) qb.andWhere('p.projectDate <= :to', { to: q.to });
  if (q.search) {
    qb.andWhere(
      new Brackets((w) =>
        w.where('p.name ILIKE :s', { s: likeTerm(q.search!) }).orWhere('product.name ILIKE :s'),
      ),
    );
  }
  return paginate(qb, q, SORTABLE, { key: 'projectDate', order: 'desc' }, (items) =>
    items.map((p) => {
      const calc = (p as Project & { lastCalculation?: ProjectCalculation }).lastCalculation;
      return {
        ...p,
        product: p.product
          ? { id: p.product.id, name: p.product.name, isKit: p.product.isKit }
          : null,
        lastCalculation: calc ? summarizeCalculation(calc) : null,
      };
    }),
  );
}

function summarizeCalculation(c: ProjectCalculation) {
  return {
    id: c.id,
    createdAt: c.createdAt,
    engineVersion: c.engineVersion,
    totalCost: c.totalCost,
    unitCost: c.unitCost,
    pieceCost: c.pieceCost,
    primaryProfileId: c.primaryProfileId,
    primaryPrice: c.primaryPrice,
    primaryProfit: c.primaryProfit,
    filamentGrams: c.filamentGrams,
    printMinutes: c.printMinutes,
  };
}

export async function getProject(ctx: RequestContext, id: string) {
  const p = await loadProject(ctx, id);
  // Sequential: also called inside transactions (single connection).
  const calculation = p.lastCalculationId
    ? await ctx.manager.getRepository(ProjectCalculation).findOneBy({ id: p.lastCalculationId })
    : null;
  const versions = await ctx.manager.getRepository(ProjectVersion).find({
    where: { projectId: id, organizationId: ctx.organizationId },
    select: {
      id: true,
      versionNumber: true,
      reason: true,
      createdAt: true,
      calculationId: true,
      createdBy: true,
    },
    order: { versionNumber: 'DESC' },
  });
  const currentVersion = versions.find((v) => v.id === p.currentVersionId) ?? null;
  const draft = toDraft(p);
  return {
    ...stripLines(p),
    product: p.product
      ? {
          id: p.product.id,
          name: p.product.name,
          isKit: p.product.isKit,
          piecesPerUnit: p.product.piecesPerUnit,
        }
      : null,
    lines: draft,
    lastCalculation: calculation
      ? { ...summarizeCalculation(calculation), results: calculation.results }
      : null,
    versions,
    currentVersion,
  };
}

export async function referenceDataFor(ctx: RequestContext, projectId?: string) {
  if (!projectId) return loadReferenceData(ctx);
  const p = await loadProject(ctx, projectId);
  return loadReferenceData(ctx, toDraft(p));
}

/** Evaluates unsaved data with current values (no persistence). */
export async function preview(ctx: RequestContext, input: ProjectData) {
  await validateReferences(ctx, input);
  const draft = inputToDraft(input);
  const refs = await loadReferenceData(ctx, draft);
  try {
    return { ok: true as const, evaluation: evaluateProject(draft, refs) };
  } catch (err) {
    if (err instanceof CalcError) throw fromCalcError(err);
    throw err;
  }
}

// ─── Commands ────────────────────────────────────────────────────────────────

export async function createProject(ctx: RequestContext, input: ProjectData) {
  return ctx.transaction(async (tx) => {
    await validateReferences(tx, input);
    const repo = tx.repo(Project);
    const project = await repo.save(repo.create({ ...projectFields(input), status: 'draft' }));
    await replaceLines(tx, project.id, input);
    const calcError = await recalculateAndStore(tx, project);
    await audit(tx, 'project', project.id, 'create', { name: input.name });
    return { project: await getProject(tx, project.id), calculationError: calcError };
  });
}

export async function updateProject(ctx: RequestContext, id: string, input: ProjectData) {
  const result = await ctx.transaction(async (tx) => {
    const repo = tx.repo(Project);
    const project = await repo.getById(id);
    assertEditable(project);
    await validateReferences(tx, input);
    Object.assign(project, projectFields(input));
    await repo.save(stripLines(project));
    await replaceLines(tx, id, input);
    const calcError = await recalculateAndStore(tx, project);
    await audit(tx, 'project', id, 'update', { name: input.name });
    return { project: await getProject(tx, id), calculationError: calcError };
  });
  // The product may have changed: its print files follow it.
  await syncProjectFiles(ctx, id);
  return result;
}

async function createVersion(
  ctx: RequestContext,
  project: Project,
  reason: 'finalize' | 'recalculate',
) {
  const fresh = await loadProject(ctx, project.id);
  const draft = toDraft(fresh);
  const refs = await loadReferenceData(ctx, draft);
  let stored;
  try {
    stored = await storeCalculation(ctx, fresh, draft, refs);
  } catch (err) {
    if (err instanceof CalcError) throw fromCalcError(err);
    throw err;
  }
  const versions = ctx.manager.getRepository(ProjectVersion);
  const last = await versions.findOne({
    where: { projectId: project.id },
    order: { versionNumber: 'DESC' },
  });
  const version = await versions.save(
    versions.create({
      organizationId: ctx.organizationId,
      projectId: project.id,
      versionNumber: (last?.versionNumber ?? 0) + 1,
      calculationId: stored.calculation.id,
      reason,
      createdBy: ctx.userId || null,
      snapshot: {
        engineVersion: ENGINE_VERSION,
        project: {
          name: fresh.name,
          productId: fresh.productId,
          productName: fresh.product?.name ?? null,
          projectDate: fresh.projectDate,
          primaryProfileId: primaryProfileId(fresh, refs),
          notes: fresh.notes,
        },
        draft,
        refs: stored.trimmed,
        evaluation: stored.evaluation,
      } as never,
    }),
  );
  fresh.status = 'finalized';
  fresh.currentVersionId = version.id;
  fresh.lastCalculationId = stored.calculation.id;
  fresh.finalizedAt = fresh.finalizedAt ?? new Date();
  await ctx.repo(Project).save(stripLines(fresh));
  return version;
}

/** Freezes the project: version N with resolved inputs and results. */
export async function finalizeProject(ctx: RequestContext, id: string) {
  return ctx.transaction(async (tx) => {
    const project = await tx.repo(Project).getById(id);
    if (project.status !== 'calculated') {
      throw conflict(
        project.status === 'finalized'
          ? 'O projeto já está finalizado.'
          : 'Só projetos calculados podem ser finalizados. Complete e salve o projeto antes.',
      );
    }
    const version = await createVersion(tx, project, 'finalize');
    await audit(tx, 'project', id, 'status', {
      status: 'finalized',
      version: version.versionNumber,
    });
    return getProject(tx, id);
  });
}

/** New version with today's values; previous versions are kept untouched. */
export async function recalculateFinalized(ctx: RequestContext, id: string) {
  return ctx.transaction(async (tx) => {
    const project = await tx.repo(Project).getById(id);
    if (project.status !== 'finalized')
      throw conflict('Só projetos finalizados geram nova versão.');
    const version = await createVersion(tx, project, 'recalculate');
    await audit(tx, 'project', id, 'update', {
      recalculated: true,
      version: version.versionNumber,
    });
    return getProject(tx, id);
  });
}

export async function reopenProject(ctx: RequestContext, id: string) {
  return ctx.transaction(async (tx) => {
    const repo = tx.repo(Project);
    const project = await repo.getById(id);
    if (project.status !== 'finalized' && project.status !== 'cancelled') {
      throw conflict('O projeto já está aberto para edição.');
    }
    project.status = 'draft';
    await repo.save(project);
    await recalculateAndStore(tx, project);
    await audit(tx, 'project', id, 'status', { status: 'reopened' });
    return getProject(tx, id);
  });
}

export async function cancelProject(ctx: RequestContext, id: string) {
  return ctx.transaction(async (tx) => {
    const repo = tx.repo(Project);
    const project = await repo.getById(id);
    if (project.status === 'cancelled') throw conflict('O projeto já está cancelado.');
    project.status = 'cancelled';
    await repo.save(project);
    await audit(tx, 'project', id, 'status', { status: 'cancelled' });
    return getProject(tx, id);
  });
}

export async function duplicateProject(ctx: RequestContext, id: string) {
  const p = await loadProject(ctx, id);
  const draft = toDraft(p);
  const input: ProjectData = {
    name: `${p.name} (cópia)`.slice(0, 160),
    productId: p.productId,
    commercialUnits: p.commercialUnits,
    physicalPieces: p.physicalPieces,
    unitsPerOrder: p.unitsPerOrder,
    projectDate: p.projectDate,
    notes: p.notes,
    primaryProfileId: p.primaryProfileId,
    failureRatePct: p.failureRatePct,
    laborCostPerHour: p.laborCostPerHour,
    energyCostPerKwh: p.energyCostPerKwh,
    marginPct: p.marginPct,
    origin: 'manual',
    prints: draft.prints.map((l) => ({
      printerId: l.printerId ?? null,
      filamentId: l.filamentId ?? null,
      gramsPerCycle: String(l.gramsPerCycle),
      minutesPerCycle: String(l.minutesPerCycle),
      cycles: String(l.cycles),
      pricePerGramOverride: (l.pricePerGramOverride as string | null) ?? null,
      powerKwhPerHourOverride: (l.powerKwhPerHourOverride as string | null) ?? null,
      depreciationPerHourOverride: (l.depreciationPerHourOverride as string | null) ?? null,
      maintenancePerHourOverride: (l.maintenancePerHourOverride as string | null) ?? null,
    })),
    labor: draft.labor.map((l) => ({
      ...l,
      description: l.description ?? null,
      minutes: String(l.minutes),
    })),
    supplies: draft.supplies.map((l) => ({ ...l, quantity: String(l.quantity) })),
    packagings: draft.packagings.map((l) => ({ ...l, quantity: String(l.quantity) })),
    additionalCosts: draft.additionalCosts.map((l) => ({
      ...l,
      unitAmount: String(l.unitAmount),
      quantity: String(l.quantity),
    })),
  };
  return createProject(ctx, input);
}

/** Only projects without versions can be deleted (they are working material). */
export async function deleteProject(ctx: RequestContext, id: string) {
  const fileIds = (await ctx.repo(ProjectFile).find({ where: { projectId: id } })).map(
    (f) => f.fileId,
  );
  await ctx.transaction(async (tx) => {
    const project = await tx.repo(Project).getById(id);
    const hasVersions = await tx.manager
      .getRepository(ProjectVersion)
      .exists({ where: { projectId: id } });
    if (hasVersions || project.status === 'finalized') {
      throw conflict(
        'Projeto com versões finalizadas não pode ser excluído. Cancele-o para manter o histórico.',
      );
    }
    if (await tx.repo(PrintJob).exists({ projectId: id }))
      throw conflict(
        'Projeto com impressões lançadas não pode ser excluído. Cancele-o para manter o histórico.',
      );
    await tx.manager
      .getRepository(ProjectCalculation)
      .delete({ projectId: id, organizationId: tx.organizationId });
    await tx.repo(Project).remove(project);
    await audit(tx, 'project', id, 'delete', { name: project.name });
  });
  await moveUnusedToTrash(ctx, fileIds);
}

export async function listVersions(ctx: RequestContext, id: string) {
  await ctx.repo(Project).getById(id);
  return ctx.manager.getRepository(ProjectVersion).find({
    where: { projectId: id, organizationId: ctx.organizationId },
    order: { versionNumber: 'DESC' },
  });
}

export async function getVersion(ctx: RequestContext, id: string, versionNumber: number) {
  await ctx.repo(Project).getById(id);
  const v = await ctx.manager
    .getRepository(ProjectVersion)
    .findOne({ where: { projectId: id, organizationId: ctx.organizationId, versionNumber } });
  if (!v) throw notFound('Versão não encontrada.');
  return v;
}

/** Simulation with a manually informed price, on the unit cost of the last server calculation. */
export async function simulate(
  ctx: RequestContext,
  id: string,
  input: z.output<typeof priceSimulationSchema>,
) {
  const p = await ctx.repo(Project).getById(id);
  if (!p.lastCalculationId)
    throw unprocessable('Salve o projeto com dados completos antes de simular preços.');
  const calc = await ctx.manager
    .getRepository(ProjectCalculation)
    .findOneByOrFail({ id: p.lastCalculationId });
  const results = calc.results as unknown as ProjectEvaluation;
  const profile = await ctx
    .repo(PricingProfile)
    .getById(input.profileId, {}, 'Perfil de venda não encontrado.');
  const settings = await getSettings(ctx);
  const params = resolvePricingParams(
    {
      taxPct: settings.salesTaxPct,
      marginPct: settings.baseMarginPct,
      additionalCostPerUnit: settings.additionalCostPerUnit,
      roundingMode: settings.roundingMode as never,
    },
    profile,
    { marginPct: p.marginPct },
  );
  try {
    return simulatePrice({
      unitCost: results.cost.costs.perUnit,
      commercialUnits: String(p.commercialUnits),
      unitsPerOrder: String(p.unitsPerOrder),
      params,
      unitPrice: input.unitPrice,
    });
  } catch (err) {
    if (err instanceof CalcError) throw fromCalcError(err);
    throw err;
  }
}

// ─── Print files ─────────────────────────────────────────────────────────────

type ProjectFileData = z.output<typeof projectFileSchema>;

export async function listFiles(ctx: RequestContext, projectId: string) {
  await ctx.repo(Project).getById(projectId);
  const files = await ctx.repo(ProjectFile).find({
    where: { projectId },
    relations: { file: true },
    order: { createdAt: 'ASC' },
  });
  return {
    data: files.map((f) => ({
      id: f.id,
      name: f.name,
      description: f.description,
      format: f.format,
      fileId: f.fileId,
      externalUrl: f.externalUrl,
      file: f.file ? serializeFile(f.file) : null,
      createdAt: f.createdAt,
    })),
  };
}

/** Files can be attached at any status: they do not change the calculation. */
export async function addFile(ctx: RequestContext, projectId: string, input: ProjectFileData) {
  await ctx.repo(Project).getById(projectId);
  if (input.fileId) await getOwnedFile(ctx, input.fileId, 'product_file');
  const repo = ctx.repo(ProjectFile);
  await repo.save(repo.create({ ...input, projectId }));
  await syncProjectFiles(ctx, projectId);
  return listFiles(ctx, projectId);
}

export async function updateFile(
  ctx: RequestContext,
  projectId: string,
  fileId: string,
  input: ProjectFileData,
) {
  const repo = ctx.repo(ProjectFile);
  const f = await repo.getById(fileId);
  if (f.projectId !== projectId) throw notFound();
  if (input.fileId) await getOwnedFile(ctx, input.fileId, 'product_file');
  const previous = f.fileId;
  Object.assign(f, input);
  await repo.save(f);
  await syncProjectFiles(ctx, projectId);
  await moveUnusedToTrash(ctx, [previous]);
  return listFiles(ctx, projectId);
}

export async function removeFile(ctx: RequestContext, projectId: string, fileId: string) {
  const repo = ctx.repo(ProjectFile);
  const f = await repo.getById(fileId);
  if (f.projectId !== projectId) throw notFound();
  const stored = f.fileId;
  await repo.remove(f);
  await moveUnusedToTrash(ctx, [stored]);
  return listFiles(ctx, projectId);
}
