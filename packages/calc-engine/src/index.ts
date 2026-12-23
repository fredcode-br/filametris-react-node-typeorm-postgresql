/**
 * Filametris calculation engine. Pure functions, decimal arithmetic, no I/O.
 * Bump ENGINE_VERSION whenever a formula changes: it is stored with every saved calculation.
 */
export const ENGINE_VERSION = '1.0.0';

export * from './decimal.js';
export * from './errors.js';
export * from './units.js';
export * from './filament.js';
export * from './printer.js';
export * from './supply.js';
export * from './packaging.js';
export * from './project.js';
export * from './pricing.js';
export * from './evaluation.js';
