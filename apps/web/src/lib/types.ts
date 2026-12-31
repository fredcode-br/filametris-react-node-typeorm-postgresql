/** Response shapes of the Filametris API (see docs/API.md and /api/docs). */
import type { PrintJobStatus, StockMovementType } from '@filametris/shared';
import type { ProjectEvaluation, ReferenceData } from '@filametris/calc-engine';

export type { Paginated, PageMeta } from '@filametris/shared';

interface Timestamps {
  id: string;
  createdAt: string;
  updatedAt: string;
}

export interface Named {
  id: string;
  name: string;
}

export interface Unit {
  id: string;
  organizationId: string | null;
  code: string;
  name: string;
  dimension: string;
  factorToBase: string;
  archivedAt: string | null;
}

export interface Category extends Timestamps {
  name: string;
  parentId: string | null;
  isSystem?: boolean;
  archivedAt: string | null;
  subcategories?: Category[];
  /** Product categories only: SKU code and last SKU number used. */
  code?: string | null;
  skuSequence?: number;
}

export interface ProductColor extends Timestamps {
  name: string;
  code: string;
  hexColor: string | null;
  archivedAt: string | null;
}

export interface PricingSettings extends Timestamps {
  currency: string;
  energyCostPerKwh: string;
  laborCostPerHour: string;
  failureRatePct: string;
  baseMarginPct: string;
  salesTaxPct: string;
  additionalCostPerUnit: string;
  roundingMode: string;
  defaultDirectProfileId: string | null;
  defaultMarketplaceProfileId: string | null;
}

export interface PricingProfile extends Timestamps {
  name: string;
  kind: 'direct' | 'marketplace';
  feePct: string;
  fixedFee: string;
  fixedFeeScope: 'unit' | 'order';
  taxPct: string | null;
  marginPct: string | null;
  sellerShippingCost: string;
  shippingScope: 'unit' | 'order';
  otherFixedCosts: string;
  otherFixedCostsScope: 'unit' | 'order';
  notes: string | null;
  isActive: boolean;
}

export interface Expense extends Timestamps {
  description: string;
  categoryId: string;
  category: Named | null;
  subcategoryId: string | null;
  subcategory: Named | null;
  supplierName: string | null;
  amount: string;
  expenseDate: string;
  dueDate: string | null;
  paidAt: string | null;
  status: 'pending' | 'paid' | 'cancelled';
  displayStatus: 'pending' | 'paid' | 'overdue' | 'cancelled';
  paymentMethod: string | null;
  notes: string | null;
  receiptFileId: string | null;
  recurrenceId: string | null;
}

export interface ExpenseSummary {
  total: string;
  paid: string;
  pending: string;
  overdue: string;
  cancelled: string;
  count: number;
}

export interface ExpenseRecurrence extends Timestamps {
  description: string;
  categoryId: string;
  category: Named | null;
  subcategoryId: string | null;
  subcategory: Named | null;
  supplierName: string | null;
  amount: string;
  paymentMethod: string | null;
  notes: string | null;
  frequency: 'weekly' | 'monthly' | 'yearly';
  interval: number;
  startDate: string;
  endDate: string | null;
  generatedUntil: string | null;
  isActive: boolean;
}

export interface FilamentMaterial extends Timestamps {
  name: string;
  defaultDensity: string | null;
  isSystem: boolean;
  archivedAt: string | null;
}

export interface FilamentPurchase extends Timestamps {
  purchasedOn: string;
  spoolCount: number;
  totalNetWeightKg: string;
  totalAmount: string;
  shippingAmount: string;
  supplierName: string | null;
  notes: string | null;
  cancelledAt: string | null;
}

export interface Filament extends Timestamps {
  name: string;
  manufacturer: string | null;
  brand: string | null;
  materialId: string;
  material: FilamentMaterial | null;
  colorName: string | null;
  colorHex: string | null;
  diameterMm: string;
  spoolPrice: string;
  netWeightKg: string;
  density: string | null;
  nozzleTempMin: string | null;
  nozzleTempMax: string | null;
  bedTempMin: string | null;
  bedTempMax: string | null;
  manualLengthM: string | null;
  manualPricePerKg: string | null;
  supplierName: string | null;
  purchaseUrl: string | null;
  notes: string | null;
  archivedAt: string | null;
  purchases?: FilamentPurchase[];
  derived: {
    pricePerKg: string;
    pricePerGram: string;
    spoolPricePerKg: string;
    averagePricePerKg: string | null;
    priceSource: 'manual' | 'average' | 'spool';
    density: string | null;
    lengthM: string | null;
    lengthSource: 'manual' | 'computed' | null;
  };
}

export interface Printer extends Timestamps {
  name: string;
  manufacturer: string | null;
  model: string | null;
  serialNumber: string | null;
  technology: string;
  acquisitionValue: string;
  referenceValue: string | null;
  residualValue: string;
  lifespanHours: string;
  lifetimeMaintenanceCost: string;
  powerKwhPerHour: string;
  acquiredOn: string | null;
  notes: string | null;
  status: string;
  derived: {
    referenceValue: string;
    depreciationPerHour: string;
    maintenancePerHour: string;
    energyPerHour: string;
    operationalCostPerHour: string;
    powerWatts: string;
  };
}

export interface SupplyPurchase extends Timestamps {
  purchasedOn: string;
  quantity: string;
  unitId: string;
  unit: Unit | null;
  totalAmount: string;
  shippingAmount: string;
  supplierName: string | null;
  notes: string | null;
  cancelledAt: string | null;
}

export interface Supply extends Timestamps {
  name: string;
  description: string | null;
  categoryId: string | null;
  category: Named | null;
  unitId: string;
  unit: Unit;
  manualUnitCost: string | null;
  supplierName: string | null;
  purchaseUrl: string | null;
  notes: string | null;
  archivedAt: string | null;
  purchases?: SupplyPurchase[];
  derived: {
    unitCost: string | null;
    costSource: 'manual' | 'average' | null;
    averageUnitCost: string | null;
    lastPurchase: {
      purchasedOn: string;
      quantity: string;
      totalAmount: string;
      unitCode: string;
    } | null;
  };
}

export interface Packaging extends Timestamps {
  name: string;
  description: string | null;
  lengthCm: string | null;
  widthCm: string | null;
  heightCm: string | null;
  weightG: string | null;
  notes: string | null;
  archivedAt: string | null;
  derived: {
    totalCost: string;
    items: {
      id: string;
      supplyId: string;
      supplyName: string;
      quantity: string;
      unitId: string;
      unitCode: string;
      supplyUnitCode: string;
      supplyUnitCost: string | null;
      cost: string | null;
      supplyArchived: boolean;
    }[];
  };
}

export interface StoredFileRef {
  id: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
}

export interface ProductFile extends Timestamps {
  name: string;
  version: string | null;
  description: string | null;
  format: string;
  kind: 'base' | 'project';
  fileId: string | null;
  file: StoredFileRef | null;
  externalUrl: string | null;
}

export interface Product extends Timestamps {
  name: string;
  sku: string | null;
  description: string | null;
  categoryId: string | null;
  category: Named | null;
  subcategoryId: string | null;
  subcategory: Named | null;
  colorId: string | null;
  color: ProductColor | null;
  skuNumber: number | null;
  mainImageFileId: string | null;
  isKit: boolean;
  /** Sellable units. Negative when more units were sold than counted. */
  stockQuantity: number;
  minStock: number;
  piecesPerUnit: number;
  modelUrl: string | null;
  modelAuthor: string | null;
  licenseType: string | null;
  commercialUse: string;
  licenseNotes: string | null;
  listingUrl: string | null;
  notes: string | null;
  status: string;
  archivedAt: string | null;
  mainImageFile?: StoredFileRef | null;
  images?: { id: string; position: number; file: StoredFileRef }[];
  components?: {
    id: string;
    name: string;
    quantity: string;
    componentProductId: string | null;
    notes: string | null;
  }[];
  files?: ProductFile[];
  projectCount?: number;
  /** Product folder, relative to the files folder (Empresa/Produtos/SKU - Nome). */
  folder?: string;
}

export interface ProductHistoryEntry {
  calculationId: string;
  calculatedAt: string;
  projectId: string;
  projectName: string;
  projectStatus: string;
  unitCost: string;
  pieceCost: string;
  totalCost: string;
  suggestedPrice: string | null;
  estimatedProfit: string | null;
}

export interface CalculationSummary {
  id: string;
  createdAt: string;
  engineVersion: string;
  totalCost: string;
  unitCost: string;
  pieceCost: string;
  primaryProfileId: string | null;
  primaryPrice: string | null;
  primaryProfit: string | null;
  filamentGrams: string;
  printMinutes: string;
  results?: ProjectEvaluation;
}

export interface ProjectLines {
  prints: {
    printerId: string | null;
    filamentId: string | null;
    gramsPerCycle: string;
    minutesPerCycle: string;
    cycles: string;
    pricePerGramOverride: string | null;
    powerKwhPerHourOverride: string | null;
    depreciationPerHourOverride: string | null;
    maintenancePerHourOverride: string | null;
  }[];
  labor: { kind: string; description: string | null; minutes: string; scope: string }[];
  supplies: { supplyId: string; quantity: string; unitId: string; scope: string }[];
  packagings: { packagingId: string; quantity: string; scope: string }[];
  additionalCosts: { description: string; unitAmount: string; quantity: string; scope: string }[];
}

export interface Project extends Timestamps {
  name: string;
  productId: string | null;
  product: { id: string; name: string; isKit: boolean; piecesPerUnit?: number } | null;
  commercialUnits: number;
  physicalPieces: number;
  unitsPerOrder: number;
  projectDate: string;
  status: 'draft' | 'calculated' | 'finalized' | 'cancelled';
  notes: string | null;
  primaryProfileId: string | null;
  failureRatePct: string | null;
  laborCostPerHour: string | null;
  energyCostPerKwh: string | null;
  marginPct: string | null;
  currentVersionId: string | null;
  lastCalculationId: string | null;
  origin: 'manual' | 'quick_calculator';
  finalizedAt: string | null;
  lines?: ProjectLines;
  lastCalculation: CalculationSummary | null;
}

export interface ProjectSaveResult {
  project: Project;
  calculationError: { code: string; message: string; field?: string } | null;
}

export interface ProjectVersion {
  id: string;
  projectId: string;
  versionNumber: number;
  reason: 'finalize' | 'recalculate';
  calculationId: string;
  createdAt: string;
  snapshot: {
    engineVersion: string;
    project: Record<string, unknown>;
    draft: unknown;
    refs: ReferenceData;
    evaluation: ProjectEvaluation;
  };
}

export interface ReferenceDataResponse extends ReferenceData {
  defaults: { directProfileId: string | null; marketplaceProfileId: string | null };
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

export interface DashboardData {
  period: { from: string; to: string; today: string };
  expenses: {
    total: string;
    paid: string;
    pending: string;
    count: number;
    overdue: string;
    overdueCount: number;
  };
  counts: { products: number; printers: number; filaments: number; projects: number };
  estimates: {
    projectsCounted: number;
    averageCost: string | null;
    potentialRevenue: string;
    estimatedProfit: string;
  };
  charts: {
    monthlyExpenses: { month: string; paid: string; open: string }[];
    expensesByCategory: { categoryId: string; name: string; total: string }[];
    costDistribution: { key: string; total: string }[];
    costVsPrice: { projectId: string; name: string; totalCost: string; price: string | null }[];
    filamentConsumption: { name: string; grams: string }[];
  };
  lists: {
    upcomingExpenses: Expense[];
    latestExpenses: Expense[];
    recentProjects: {
      id: string;
      name: string;
      status: Project['status'];
      projectDate: string;
      productName: string | null;
      totalCost: string | null;
      primaryPrice: string | null;
    }[];
  };
}

export interface ProjectFile {
  id: string;
  name: string;
  description: string | null;
  format: string;
  fileId: string | null;
  file: StoredFileRef | null;
  externalUrl: string | null;
  createdAt: string;
}

export interface StockMovement extends Timestamps {
  type: StockMovementType;
  quantity: number;
  balanceAfter: number;
  notes: string | null;
  printJobId: string | null;
  mlOrderId: string | null;
  shopeeOrderSn: string | null;
}

export interface PrintJob extends Timestamps {
  projectId: string;
  project: Named & { physicalPieces: number };
  product:
    | (Named & {
        sku: string | null;
        mainImageFileId: string | null;
        piecesPerUnit: number;
        stockQuantity: number;
      })
    | null;
  printerId: string | null;
  printer: Named | null;
  status: PrintJobStatus;
  producedPieces: number | null;
  startedAt: string;
  finishedAt: string | null;
  notes: string | null;
  stockPostedAt: string | null;
  stockUnits: number | null;
}

/** Connection with a sales channel (Mercado Livre, Shopee). */
export interface ChannelStatus {
  configured: boolean;
  redirectUri: string;
  notificationsUrl: string;
  connection: {
    nickname: string;
    status: 'active' | 'reauth_required';
    syncEnabled: boolean;
    lastSyncAt: string | null;
    /** Shopee only. */
    authorizationExpiresAt?: string | null;
    lastError: string | null;
  } | null;
}

type ListingProduct = Named & { sku: string | null; stockQuantity: number };

/** Listing, or variation of one, in a sales channel. */
export interface ChannelListing extends Timestamps {
  itemId: string;
  variationId: string;
  title: string;
  variationName: string | null;
  sku: string | null;
  permalink: string | null;
  status: string;
  isFull: boolean;
  /** Quantity in the listing. */
  remoteQuantity: number;
  productId: string | null;
  product: ListingProduct | null;
  suggestedProduct: ListingProduct | null;
  pushPending: boolean;
  lastPushedAt: string | null;
  lastError: string | null;
}
