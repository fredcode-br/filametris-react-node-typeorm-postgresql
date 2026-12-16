import {
  filamentReferencePrice,
  kwhPerHourToWatts,
  filamentSpoolLengthM,
  packagingCost,
  printerHourlyCosts,
  str,
  supplyReferenceCost,
} from '@filametris/calc-engine';
import { In } from 'typeorm';
import type { RequestContext } from '../../lib/context.js';
import { FilamentPurchase } from '../filaments/filament-purchase.entity.js';
import type { Filament } from '../filaments/filament.entity.js';
import { PackagingItem } from '../packagings/packaging-item.entity.js';
import type { Packaging } from '../packagings/packaging.entity.js';
import type { Printer } from '../printers/printer.entity.js';
import { SupplyPurchase } from '../supplies/supply-purchase.entity.js';
import type { Supply } from '../supplies/supply.entity.js';
import { unitRef } from '../units/units.service.js';

/**
 * Derived reference costs of registered items, always computed by the calculation engine from
 * the source data (never stored). Shared by the list screens and the project calculation.
 */

export interface FilamentDerived {
  pricePerKg: string;
  pricePerGram: string;
  spoolPricePerKg: string;
  averagePricePerKg: string | null;
  priceSource: 'manual' | 'average' | 'spool';
  density: string | null;
  lengthM: string | null;
  lengthSource: 'manual' | 'computed' | null;
}

export async function filamentDerivedMap(
  ctx: RequestContext,
  filaments: Filament[],
): Promise<Map<string, FilamentDerived>> {
  const ids = filaments.map((f) => f.id);
  const purchases = ids.length
    ? await ctx.repo(FilamentPurchase).find({ where: { filamentId: In(ids) } })
    : [];
  const map = new Map<string, FilamentDerived>();
  for (const f of filaments) {
    const ref = filamentReferencePrice({
      spoolPrice: f.spoolPrice,
      netWeightKg: f.netWeightKg,
      manualPricePerKg: f.manualPricePerKg,
      purchases: purchases
        .filter((p) => p.filamentId === f.id)
        .map((p) => ({
          totalNetWeightKg: p.totalNetWeightKg,
          totalAmount: p.totalAmount,
          shippingAmount: p.shippingAmount,
          cancelled: !!p.cancelledAt,
        })),
    });
    const density = f.density ?? f.material?.defaultDensity ?? null;
    let lengthM: string | null = null;
    let lengthSource: FilamentDerived['lengthSource'] = null;
    if (f.manualLengthM) {
      lengthM = f.manualLengthM;
      lengthSource = 'manual';
    } else if (density) {
      lengthM = str(filamentSpoolLengthM(f.netWeightKg, density, f.diameterMm));
      lengthSource = 'computed';
    }
    map.set(f.id, {
      pricePerKg: str(ref.pricePerKg),
      pricePerGram: str(ref.pricePerGram),
      spoolPricePerKg: str(ref.spoolPricePerKg),
      averagePricePerKg: ref.averagePricePerKg ? str(ref.averagePricePerKg) : null,
      priceSource: ref.source,
      density,
      lengthM,
      lengthSource,
    });
  }
  return map;
}

export interface PrinterDerived {
  referenceValue: string;
  depreciationPerHour: string;
  maintenancePerHour: string;
  energyPerHour: string;
  operationalCostPerHour: string;
  powerWatts: string;
}

export function printerDerived(printer: Printer, energyCostPerKwh: string): PrinterDerived {
  const c = printerHourlyCosts(
    {
      acquisitionValue: printer.acquisitionValue,
      referenceValue: printer.referenceValue,
      residualValue: printer.residualValue,
      lifespanHours: printer.lifespanHours,
      lifetimeMaintenanceCost: printer.lifetimeMaintenanceCost,
      powerKwhPerHour: printer.powerKwhPerHour,
    },
    energyCostPerKwh,
  );
  return {
    referenceValue: str(c.referenceValue),
    depreciationPerHour: str(c.depreciationPerHour),
    maintenancePerHour: str(c.maintenancePerHour),
    energyPerHour: str(c.energyPerHour),
    operationalCostPerHour: str(c.operationalCostPerHour),
    powerWatts: str(kwhPerHourToWatts(printer.powerKwhPerHour)),
  };
}

export interface SupplyDerived {
  unitCost: string;
  costSource: 'manual' | 'average' | 'none';
  averageUnitCost: string | null;
  lastPurchase: {
    purchasedOn: string;
    quantity: string;
    totalAmount: string;
    unitCode: string;
  } | null;
}

/** Supplies must be loaded with their `unit` relation. */
export async function supplyDerivedMap(
  ctx: RequestContext,
  supplies: Supply[],
): Promise<Map<string, SupplyDerived>> {
  const ids = supplies.map((s) => s.id);
  const purchases = ids.length
    ? await ctx.repo(SupplyPurchase).find({
        where: { supplyId: In(ids) },
        relations: { unit: true },
        order: { purchasedOn: 'DESC', createdAt: 'DESC' },
      })
    : [];
  const map = new Map<string, SupplyDerived>();
  for (const s of supplies) {
    const own = purchases.filter((p) => p.supplyId === s.id);
    const ref = supplyReferenceCost({
      manualUnitCost: s.manualUnitCost,
      unit: unitRef(s.unit),
      purchases: own.map((p) => ({
        quantity: p.quantity,
        unit: unitRef(p.unit),
        totalAmount: p.totalAmount,
        shippingAmount: p.shippingAmount,
        cancelled: !!p.cancelledAt,
      })),
    });
    const last = own.find((p) => !p.cancelledAt);
    map.set(s.id, {
      unitCost: str(ref.unitCost),
      costSource: ref.source,
      averageUnitCost: ref.averageUnitCost ? str(ref.averageUnitCost) : null,
      lastPurchase: last
        ? {
            purchasedOn: last.purchasedOn,
            quantity: last.quantity,
            totalAmount: last.totalAmount,
            unitCode: last.unit.code,
          }
        : null,
    });
  }
  return map;
}

export interface PackagingDerived {
  totalCost: string;
  items: {
    id: string;
    supplyId: string;
    supplyName: string;
    quantity: string;
    unitId: string;
    unitCode: string;
    supplyUnitCode: string;
    supplyUnitCost: string;
    cost: string;
    supplyArchived: boolean;
  }[];
}

export async function packagingDerivedMap(
  ctx: RequestContext,
  packagings: Packaging[],
): Promise<Map<string, PackagingDerived>> {
  const ids = packagings.map((p) => p.id);
  const items = ids.length
    ? await ctx.repo(PackagingItem).find({
        where: { packagingId: In(ids) },
        relations: { supply: { unit: true }, unit: true },
        order: { position: 'ASC' },
      })
    : [];
  const supplies = [...new Map(items.map((i) => [i.supplyId, i.supply])).values()];
  const supplyCosts = await supplyDerivedMap(ctx, supplies);
  const map = new Map<string, PackagingDerived>();
  for (const p of packagings) {
    const own = items.filter((i) => i.packagingId === p.id);
    const result = packagingCost(
      own.map((i) => ({
        quantity: i.quantity,
        unit: unitRef(i.unit),
        supplyUnit: unitRef(i.supply.unit),
        supplyUnitCost: supplyCosts.get(i.supplyId)?.unitCost ?? '0',
      })),
    );
    map.set(p.id, {
      totalCost: str(result.total),
      items: own.map((i, idx) => ({
        id: i.id,
        supplyId: i.supplyId,
        supplyName: i.supply.name,
        quantity: i.quantity,
        unitId: i.unitId,
        unitCode: i.unit.code,
        supplyUnitCode: i.supply.unit.code,
        supplyUnitCost: supplyCosts.get(i.supplyId)?.unitCost ?? '0',
        cost: str(result.items[idx]!.cost),
        supplyArchived: !!i.supply.archivedAt,
      })),
    });
  }
  return map;
}
