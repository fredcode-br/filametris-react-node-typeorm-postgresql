import { D, type Decimal, type DecimalLike } from './decimal.js';
import { CalcError } from './errors.js';
import { assertNonNegative, assertPositive } from './guards.js';

/** 150 W → 0,15 kWh por hora. */
export function wattsToKwhPerHour(watts: DecimalLike): Decimal {
  return assertNonNegative(D(watts), 'watts', 'Potência').div(1000);
}

export function kwhPerHourToWatts(kwhPerHour: DecimalLike): Decimal {
  return assertNonNegative(D(kwhPerHour), 'powerKwhPerHour', 'Consumo').times(1000);
}

/** Depreciação/h = (valor de referência − valor residual) / vida útil (h). */
export function printerDepreciationPerHour(
  referenceValue: DecimalLike,
  residualValue: DecimalLike,
  lifespanHours: DecimalLike,
): Decimal {
  const reference = assertNonNegative(D(referenceValue), 'referenceValue', 'Valor de referência');
  const residual = assertNonNegative(D(residualValue, 0), 'residualValue', 'Valor residual');
  const lifespan = assertPositive(D(lifespanHours), 'lifespanHours', 'Vida útil');
  if (residual.gt(reference)) {
    throw new CalcError(
      'INVALID_INPUT',
      'O valor residual não pode ser maior que o valor de referência.',
      'residualValue',
    );
  }
  return reference.minus(residual).div(lifespan);
}

/** Manutenção/h = custo de manutenção na vida útil / vida útil (h). */
export function printerMaintenancePerHour(
  lifetimeMaintenanceCost: DecimalLike,
  lifespanHours: DecimalLike,
): Decimal {
  const cost = assertNonNegative(
    D(lifetimeMaintenanceCost, 0),
    'lifetimeMaintenanceCost',
    'Custo de manutenção',
  );
  const lifespan = assertPositive(D(lifespanHours), 'lifespanHours', 'Vida útil');
  return cost.div(lifespan);
}

/** Energia/h = consumo (kWh/h) × tarifa (R$/kWh). */
export function printerEnergyPerHour(
  powerKwhPerHour: DecimalLike,
  energyCostPerKwh: DecimalLike,
): Decimal {
  const power = assertNonNegative(D(powerKwhPerHour), 'powerKwhPerHour', 'Consumo de energia');
  const tariff = assertNonNegative(D(energyCostPerKwh), 'energyCostPerKwh', 'Tarifa de energia');
  return power.times(tariff);
}

export interface PrinterCostInput {
  acquisitionValue: DecimalLike;
  /** Empty → uses acquisitionValue. */
  referenceValue?: DecimalLike | null;
  residualValue?: DecimalLike | null;
  lifespanHours: DecimalLike;
  lifetimeMaintenanceCost?: DecimalLike | null;
  powerKwhPerHour: DecimalLike;
}

export interface PrinterHourlyCosts {
  referenceValue: Decimal;
  depreciationPerHour: Decimal;
  maintenancePerHour: Decimal;
  energyPerHour: Decimal;
  operationalCostPerHour: Decimal;
}

/** Custo operacional/h = depreciação/h + manutenção/h + energia/h. */
export function printerHourlyCosts(
  printer: PrinterCostInput,
  energyCostPerKwh: DecimalLike,
): PrinterHourlyCosts {
  const referenceValue =
    printer.referenceValue === null ||
    printer.referenceValue === undefined ||
    printer.referenceValue === ''
      ? D(printer.acquisitionValue)
      : D(printer.referenceValue);
  const depreciationPerHour = printerDepreciationPerHour(
    referenceValue,
    printer.residualValue ?? 0,
    printer.lifespanHours,
  );
  const maintenancePerHour = printerMaintenancePerHour(
    printer.lifetimeMaintenanceCost ?? 0,
    printer.lifespanHours,
  );
  const energyPerHour = printerEnergyPerHour(printer.powerKwhPerHour, energyCostPerKwh);
  return {
    referenceValue,
    depreciationPerHour,
    maintenancePerHour,
    energyPerHour,
    operationalCostPerHour: depreciationPerHour.plus(maintenancePerHour).plus(energyPerHour),
  };
}
