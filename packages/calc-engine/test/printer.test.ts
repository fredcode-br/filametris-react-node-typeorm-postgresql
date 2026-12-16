import { describe, expect, it } from 'vitest';
import {
  CalcError,
  kwhPerHourToWatts,
  printerDepreciationPerHour,
  printerEnergyPerHour,
  printerHourlyCosts,
  printerMaintenancePerHour,
  wattsToKwhPerHour,
} from '../src/index.js';

describe('printer hourly costs', () => {
  it('converts watts to kWh per hour and back', () => {
    expect(wattsToKwhPerHour('150').toFixed()).toBe('0.15');
    expect(kwhPerHourToWatts('0.15').toFixed()).toBe('150');
  });

  it('computes depreciation, maintenance and energy', () => {
    expect(printerDepreciationPerHour('4000', '1000', '6000').toFixed()).toBe('0.5');
    expect(printerMaintenancePerHour('1200', '6000').toFixed()).toBe('0.2');
    expect(printerEnergyPerHour('0.15', '0.95').toFixed()).toBe('0.1425');
  });

  it('sums the operational cost per hour and falls back to acquisition value', () => {
    const costs = printerHourlyCosts(
      {
        acquisitionValue: '4000',
        referenceValue: null,
        residualValue: '1000',
        lifespanHours: '6000',
        lifetimeMaintenanceCost: '1200',
        powerKwhPerHour: '0.15',
      },
      '0.95',
    );
    expect(costs.referenceValue.toFixed()).toBe('4000');
    expect(costs.operationalCostPerHour.toFixed()).toBe('0.8425');
  });

  it('uses the reference value when given', () => {
    const costs = printerHourlyCosts(
      {
        acquisitionValue: '5000',
        referenceValue: '3000',
        lifespanHours: '3000',
        powerKwhPerHour: '0',
      },
      '1',
    );
    expect(costs.depreciationPerHour.toFixed()).toBe('1');
  });

  it('rejects invalid lifespans and residual greater than reference', () => {
    expect(() => printerDepreciationPerHour('4000', '0', '0')).toThrow(CalcError);
    expect(() => printerDepreciationPerHour('1000', '2000', '100')).toThrow(/residual/);
    expect(() => printerMaintenancePerHour('100', '-5')).toThrow(CalcError);
  });
});
