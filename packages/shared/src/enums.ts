export const ROLES = ['owner', 'admin', 'member'] as const;
export type Role = (typeof ROLES)[number];

export const EXPENSE_STATUSES = ['pending', 'paid', 'cancelled'] as const;
export type ExpenseStoredStatus = (typeof EXPENSE_STATUSES)[number];
/** Status shown to the user: "overdue" is derived (pending + due date before today). */
export const EXPENSE_DISPLAY_STATUSES = ['pending', 'paid', 'overdue', 'cancelled'] as const;
export type ExpenseStatus = (typeof EXPENSE_DISPLAY_STATUSES)[number];

export const PAYMENT_METHODS = [
  'pix',
  'cash',
  'credit_card',
  'debit_card',
  'bank_slip',
  'bank_transfer',
  'other',
] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const RECURRENCE_FREQUENCIES = ['weekly', 'monthly', 'yearly'] as const;
export type RecurrenceFrequency = (typeof RECURRENCE_FREQUENCIES)[number];

export const PRINTER_STATUSES = ['active', 'maintenance', 'inactive', 'archived'] as const;
export type PrinterStatus = (typeof PRINTER_STATUSES)[number];

export const PRINTER_TECHNOLOGIES = ['fdm', 'resin', 'sls', 'other'] as const;
export type PrinterTechnology = (typeof PRINTER_TECHNOLOGIES)[number];

export const PRODUCT_STATUSES = ['active', 'inactive'] as const;
export type ProductStatus = (typeof PRODUCT_STATUSES)[number];

export const COMMERCIAL_USE = ['yes', 'no', 'unknown'] as const;
export type CommercialUse = (typeof COMMERCIAL_USE)[number];

export const PRODUCT_FILE_FORMATS = ['stl', '3mf', 'obj', 'gcode', 'step', 'stp'] as const;
export type ProductFileFormat = (typeof PRODUCT_FILE_FORMATS)[number];

export const PRODUCT_FILE_KINDS = ['base', 'project'] as const;
export type ProductFileKind = (typeof PRODUCT_FILE_KINDS)[number];

export const PROJECT_STATUSES = ['draft', 'calculated', 'finalized', 'cancelled'] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

export const PROJECT_ORIGINS = ['manual', 'quick_calculator'] as const;
export type ProjectOrigin = (typeof PROJECT_ORIGINS)[number];

export const PROJECT_VERSION_REASONS = ['finalize', 'recalculate'] as const;
export type ProjectVersionReason = (typeof PROJECT_VERSION_REASONS)[number];

export const QUANTITY_SCOPES = ['batch', 'unit', 'piece'] as const;
export type QuantityScope = (typeof QUANTITY_SCOPES)[number];

export const PACKAGING_SCOPES = ['batch', 'unit'] as const;
export type PackagingScope = (typeof PACKAGING_SCOPES)[number];

export const LABOR_KINDS = [
  'setup',
  'removal',
  'finishing',
  'assembly',
  'packing',
  'other',
] as const;
export type LaborKind = (typeof LABOR_KINDS)[number];

export const PRICING_PROFILE_KINDS = ['direct', 'marketplace'] as const;
export type PricingProfileKind = (typeof PRICING_PROFILE_KINDS)[number];

export const FIXED_COST_SCOPES = ['unit', 'order'] as const;
export type FixedCostScope = (typeof FIXED_COST_SCOPES)[number];

export const ROUNDING_MODES = ['none', 'up_0_10', 'up_0_50', 'up_1_00', 'ending_90'] as const;
export type RoundingMode = (typeof ROUNDING_MODES)[number];

export const UNIT_DIMENSIONS = ['count', 'mass', 'length', 'volume', 'custom'] as const;
export type UnitDimension = (typeof UNIT_DIMENSIONS)[number];

export const FILE_PURPOSES = ['receipt', 'product_image', 'product_file'] as const;
export type FilePurpose = (typeof FILE_PURPOSES)[number];

/** Upload limits (bytes). */
export const FILE_LIMITS = {
  receipt: 10 * 1024 * 1024,
  product_image: 10 * 1024 * 1024,
  product_file: 200 * 1024 * 1024,
} as const satisfies Record<FilePurpose, number>;

export const ALLOWED_MIME_TYPES = {
  receipt: ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'],
  product_image: ['image/jpeg', 'image/png', 'image/webp'],
  product_file: [],
} as const satisfies Record<FilePurpose, readonly string[]>;

export const PRINT_JOB_STATUSES = ['printing', 'done', 'cancelled', 'failed'] as const;
export type PrintJobStatus = (typeof PRINT_JOB_STATUSES)[number];

export const STOCK_MOVEMENT_TYPES = [
  'initial',
  'in',
  'out',
  'adjustment',
  'print',
  'print_reversal',
  'ml_import',
  'ml_sale',
  'ml_cancel',
  'shopee_import',
  'shopee_sale',
  'shopee_cancel',
] as const;
export type StockMovementType = (typeof STOCK_MOVEMENT_TYPES)[number];

export const AUDIT_ACTIONS = [
  'create',
  'update',
  'delete',
  'archive',
  'restore',
  'status',
] as const;
export type AuditAction = (typeof AUDIT_ACTIONS)[number];
