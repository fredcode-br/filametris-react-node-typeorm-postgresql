import { type DecimalLike } from './decimal.js';
import { CalcError } from './errors.js';
import {
  type ProfileComparison,
  type PricingProfileLevel,
  type RoundingMode,
  type SuggestedPrice,
  compareProfiles,
  resolvePricingParams,
} from './pricing.js';
import {
  type PackagingScope,
  type ProjectCostInput,
  type ProjectCostResult,
  type QuantityScope,
  type LaborKind,
  calculateProjectCost,
} from './project.js';
import type { UnitRef } from './units.js';

/** A project as typed by the user (ids point to registered items). */
export interface ProjectDraft {
  commercialUnits: DecimalLike;
  physicalPieces: DecimalLike;
  unitsPerOrder?: DecimalLike;
  /** Overrides; null/empty → value from settings. */
  failureRatePct?: DecimalLike | null;
  laborCostPerHour?: DecimalLike | null;
  energyCostPerKwh?: DecimalLike | null;
  marginPct?: DecimalLike | null;
  prints: {
    printerId?: string | null;
    filamentId?: string | null;
    gramsPerCycle: DecimalLike;
    minutesPerCycle: DecimalLike;
    cycles: DecimalLike;
    pricePerGramOverride?: DecimalLike | null;
    powerKwhPerHourOverride?: DecimalLike | null;
    depreciationPerHourOverride?: DecimalLike | null;
    maintenancePerHourOverride?: DecimalLike | null;
  }[];
  labor: {
    kind: LaborKind;
    description?: string | null;
    minutes: DecimalLike;
    scope: QuantityScope;
  }[];
  supplies: { supplyId: string; quantity: DecimalLike; unitId: string; scope: QuantityScope }[];
  packagings: { packagingId: string; quantity: DecimalLike; scope: PackagingScope }[];
  additionalCosts: {
    description: string;
    unitAmount: DecimalLike;
    quantity: DecimalLike;
    scope: QuantityScope;
  }[];
}

export interface ReferenceUnit extends UnitRef {
  code: string;
}

/** Reference values resolved from the registered items at a given moment (snapshot material). */
export interface ReferenceData {
  settings: {
    energyCostPerKwh: string;
    laborCostPerHour: string;
    failureRatePct: string;
    baseMarginPct: string;
    salesTaxPct: string;
    additionalCostPerUnit: string;
    roundingMode: RoundingMode;
  };
  printers: Record<
    string,
    {
      name: string;
      powerKwhPerHour: string;
      depreciationPerHour: string;
      maintenancePerHour: string;
    }
  >;
  filaments: Record<string, { name: string; pricePerGram: string }>;
  supplies: Record<string, { name: string; unitCost: string; unitId: string }>;
  packagings: Record<string, { name: string; unitCost: string }>;
  units: Record<string, ReferenceUnit>;
  profiles: ({
    id: string;
    name: string;
    kind: 'direct' | 'marketplace';
    isActive: boolean;
  } & PricingProfileLevel)[];
}

export interface ResolvedParameters {
  failureRatePct: string;
  laborCostPerHour: string;
  energyCostPerKwh: string;
  marginPct: string | null;
}

export interface ProjectEvaluation {
  cost: ProjectCostResult;
  pricing: ProfileComparison<{ id: string; name: string; kind: 'direct' | 'marketplace' }>[];
  parameters: ResolvedParameters;
}

const isSet = (v: DecimalLike | null | undefined): v is DecimalLike =>
  v !== null && v !== undefined && v !== '';
const pick = (override: DecimalLike | null | undefined, fallback: string) =>
  isSet(override) ? String(override) : fallback;

function missing(what: string): never {
  throw new CalcError('INVALID_INPUT', `${what} não encontrado(a) nos cadastros.`);
}

/** Converts a draft + reference data to the engine's cost input. */
export function buildCostInput(draft: ProjectDraft, refs: ReferenceData): ProjectCostInput {
  const s = refs.settings;
  return {
    commercialUnits: draft.commercialUnits,
    physicalPieces: draft.physicalPieces,
    energyCostPerKwh: pick(draft.energyCostPerKwh, s.energyCostPerKwh),
    laborCostPerHour: pick(draft.laborCostPerHour, s.laborCostPerHour),
    failureRatePct: pick(draft.failureRatePct, s.failureRatePct),
    prints: draft.prints.map((p, i) => {
      const printer = p.printerId ? (refs.printers[p.printerId] ?? missing('Impressora')) : null;
      const filament = p.filamentId ? (refs.filaments[p.filamentId] ?? missing('Filamento')) : null;
      const value = (
        override: DecimalLike | null | undefined,
        ref: string | undefined,
        label: string,
      ) => {
        if (isSet(override)) return override;
        if (ref !== undefined) return ref;
        throw new CalcError(
          'INVALID_INPUT',
          `Informe ${label} na etapa de impressão ${i + 1}.`,
          `prints.${i}`,
        );
      };
      return {
        label: [printer?.name, filament?.name].filter(Boolean).join(' · ') || `Impressão ${i + 1}`,
        gramsPerCycle: p.gramsPerCycle,
        minutesPerCycle: p.minutesPerCycle,
        cycles: p.cycles,
        pricePerGram: value(p.pricePerGramOverride, filament?.pricePerGram, 'o preço por grama'),
        powerKwhPerHour: value(
          p.powerKwhPerHourOverride,
          printer?.powerKwhPerHour,
          'o consumo de energia',
        ),
        depreciationPerHour: value(
          p.depreciationPerHourOverride,
          printer?.depreciationPerHour,
          'a depreciação por hora',
        ),
        maintenancePerHour: value(
          p.maintenancePerHourOverride,
          printer?.maintenancePerHour,
          'a manutenção por hora',
        ),
      };
    }),
    labor: draft.labor.map((l) => ({
      kind: l.kind,
      description: l.description ?? undefined,
      minutes: l.minutes,
      scope: l.scope,
    })),
    supplies: draft.supplies.map((s) => {
      const supply = refs.supplies[s.supplyId] ?? missing('Insumo');
      const supplyUnit = refs.units[supply.unitId] ?? missing('Unidade');
      const unit = refs.units[s.unitId] ?? missing('Unidade');
      return {
        label: supply.name,
        quantity: s.quantity,
        unit,
        supplyUnit,
        unitCost: supply.unitCost,
        scope: s.scope,
      };
    }),
    packagings: draft.packagings.map((p) => {
      const packaging = refs.packagings[p.packagingId] ?? missing('Embalagem');
      return {
        label: packaging.name,
        quantity: p.quantity,
        unitCost: packaging.unitCost,
        scope: p.scope,
      };
    }),
    additionalCosts: draft.additionalCosts.map((c) => ({
      description: c.description,
      unitAmount: c.unitAmount,
      quantity: c.quantity,
      scope: c.scope,
    })),
  };
}

/**
 * Full project evaluation: production cost + suggested price for every given profile.
 * Used both by the web (instant feedback) and by the API (validation before persisting).
 */
export function evaluateProject(
  draft: ProjectDraft,
  refs: ReferenceData,
  options: { profileIds?: string[] } = {},
): ProjectEvaluation {
  const cost = calculateProjectCost(buildCostInput(draft, refs));
  const settingsLevel = {
    taxPct: refs.settings.salesTaxPct,
    marginPct: refs.settings.baseMarginPct,
    additionalCostPerUnit: refs.settings.additionalCostPerUnit,
    roundingMode: refs.settings.roundingMode,
  };
  const profiles = refs.profiles.filter((p) =>
    options.profileIds ? options.profileIds.includes(p.id) : p.isActive,
  );
  const pricing = compareProfiles(
    {
      unitCost: cost.costs.perUnit,
      commercialUnits: cost.commercialUnits,
      unitsPerOrder: draft.unitsPerOrder ?? 1,
    },
    profiles.map((p) => ({
      id: p.id,
      name: p.name,
      kind: p.kind,
      params: resolvePricingParams(settingsLevel, p, { marginPct: draft.marginPct }),
    })),
  );
  return {
    cost,
    pricing,
    parameters: {
      failureRatePct: pick(draft.failureRatePct, refs.settings.failureRatePct),
      laborCostPerHour: pick(draft.laborCostPerHour, refs.settings.laborCostPerHour),
      energyCostPerKwh: pick(draft.energyCostPerKwh, refs.settings.energyCostPerKwh),
      marginPct: isSet(draft.marginPct) ? String(draft.marginPct) : null,
    },
  };
}

export type { SuggestedPrice };
