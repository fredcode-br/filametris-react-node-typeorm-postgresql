import type { ProjectDraft, ReferenceData, RoundingMode } from '@filametris/calc-engine';
import { In, IsNull, Not } from 'typeorm';
import type { RequestContext } from '../../lib/context.js';
import {
  filamentDerivedMap,
  packagingDerivedMap,
  printerDerived,
  supplyDerivedMap,
} from '../costing/costing.service.js';
import { Filament } from '../filaments/filament.entity.js';
import { Packaging } from '../packagings/packaging.entity.js';
import { Printer } from '../printers/printer.entity.js';
import { PricingProfile } from '../settings/pricing-profile.entity.js';
import { getSettings, profileLevel } from '../settings/settings.service.js';
import { Supply } from '../supplies/supply.entity.js';
import { listUnits, unitRef } from '../units/units.service.js';

export interface ReferenceDataWithMeta extends ReferenceData {
  defaults: { directProfileId: string | null; marketplaceProfileId: string | null };
  /** Extra info for the screens (not used in calculations). */
  meta: {
    printers: Record<string, { model: string | null; status: string; archived: boolean }>;
    filaments: Record<
      string,
      { materialName: string; colorName: string | null; colorHex: string | null; archived: boolean }
    >;
    supplies: Record<string, { archived: boolean }>;
    packagings: Record<string, { archived: boolean }>;
  };
}

/**
 * Current reference values of every active item plus any item used by `draft` (even archived),
 * computed by the engine. This is what a project is calculated with "today".
 */
export async function loadReferenceData(
  ctx: RequestContext,
  draft?: ProjectDraft | null,
): Promise<ReferenceDataWithMeta> {
  const settings = await getSettings(ctx);
  const used = {
    printers: draft?.prints.map((p) => p.printerId).filter((v): v is string => !!v) ?? [],
    filaments: draft?.prints.map((p) => p.filamentId).filter((v): v is string => !!v) ?? [],
    supplies: draft?.supplies.map((s) => s.supplyId) ?? [],
    packagings: draft?.packagings.map((p) => p.packagingId) ?? [],
  };
  const orUsed = (ids: string[]) => (ids.length ? [{ id: In(ids) }] : []);
  // Sequential on purpose: this often runs inside a transaction, which holds a
  // single connection that cannot run queries in parallel.
  const printers = await ctx
    .repo(Printer)
    .find({ where: [{ status: Not('archived' as const) }, ...orUsed(used.printers)] });
  const filaments = await ctx.repo(Filament).find({
    where: [{ archivedAt: IsNull() }, ...orUsed(used.filaments)],
    relations: { material: true },
  });
  const supplies = await ctx.repo(Supply).find({
    where: [{ archivedAt: IsNull() }, ...orUsed(used.supplies)],
    relations: { unit: true },
  });
  const packagings = await ctx
    .repo(Packaging)
    .find({ where: [{ archivedAt: IsNull() }, ...orUsed(used.packagings)] });
  const units = await listUnits(ctx, true);
  const profiles = await ctx.repo(PricingProfile).find({ order: { kind: 'ASC', name: 'ASC' } });
  const filamentCosts = await filamentDerivedMap(ctx, filaments);
  const supplyCosts = await supplyDerivedMap(ctx, supplies);
  const packagingCosts = await packagingDerivedMap(ctx, packagings);

  const refs: ReferenceDataWithMeta = {
    settings: {
      energyCostPerKwh: settings.energyCostPerKwh,
      laborCostPerHour: settings.laborCostPerHour,
      failureRatePct: settings.failureRatePct,
      baseMarginPct: settings.baseMarginPct,
      salesTaxPct: settings.salesTaxPct,
      additionalCostPerUnit: settings.additionalCostPerUnit,
      roundingMode: settings.roundingMode as RoundingMode,
    },
    printers: {},
    filaments: {},
    supplies: {},
    packagings: {},
    units: {},
    profiles: profiles.map((p) => ({
      id: p.id,
      name: p.name,
      kind: p.kind,
      isActive: p.isActive,
      ...profileLevel(p),
    })),
    defaults: {
      directProfileId: settings.defaultDirectProfileId,
      marketplaceProfileId: settings.defaultMarketplaceProfileId,
    },
    meta: { printers: {}, filaments: {}, supplies: {}, packagings: {} },
  };
  for (const p of printers) {
    const d = printerDerived(p, settings.energyCostPerKwh);
    refs.printers[p.id] = {
      name: p.name,
      powerKwhPerHour: p.powerKwhPerHour,
      depreciationPerHour: d.depreciationPerHour,
      maintenancePerHour: d.maintenancePerHour,
    };
    refs.meta.printers[p.id] = {
      model: p.model,
      status: p.status,
      archived: p.status === 'archived',
    };
  }
  for (const f of filaments) {
    refs.filaments[f.id] = { name: f.name, pricePerGram: filamentCosts.get(f.id)!.pricePerGram };
    refs.meta.filaments[f.id] = {
      materialName: f.material.name,
      colorName: f.colorName,
      colorHex: f.colorHex,
      archived: !!f.archivedAt,
    };
  }
  for (const s of supplies) {
    refs.supplies[s.id] = {
      name: s.name,
      unitCost: supplyCosts.get(s.id)!.unitCost,
      unitId: s.unitId,
    };
    refs.meta.supplies[s.id] = { archived: !!s.archivedAt };
  }
  for (const p of packagings) {
    refs.packagings[p.id] = { name: p.name, unitCost: packagingCosts.get(p.id)!.totalCost };
    refs.meta.packagings[p.id] = { archived: !!p.archivedAt };
  }
  for (const u of units) refs.units[u.id] = { ...unitRef(u), code: u.code };
  return refs;
}

/** Keeps only the reference entries a draft uses (what goes into an immutable snapshot). */
export function trimReferenceData(refs: ReferenceData, draft: ProjectDraft): ReferenceData {
  const keep = <T>(source: Record<string, T>, ids: (string | null | undefined)[]) =>
    Object.fromEntries(
      ids.filter((id): id is string => !!id && !!source[id]).map((id) => [id, source[id]!]),
    );
  const supplyUnitIds = draft.supplies.map((s) => refs.supplies[s.supplyId]?.unitId);
  return {
    settings: refs.settings,
    printers: keep(
      refs.printers,
      draft.prints.map((p) => p.printerId),
    ),
    filaments: keep(
      refs.filaments,
      draft.prints.map((p) => p.filamentId),
    ),
    supplies: keep(
      refs.supplies,
      draft.supplies.map((s) => s.supplyId),
    ),
    packagings: keep(
      refs.packagings,
      draft.packagings.map((p) => p.packagingId),
    ),
    units: keep(refs.units, [...draft.supplies.map((s) => s.unitId), ...supplyUnitIds]),
    profiles: refs.profiles,
  };
}
