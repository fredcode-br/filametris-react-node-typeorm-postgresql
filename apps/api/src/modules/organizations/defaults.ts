/**
 * Initial records created for every new organization. All values are editable by the user;
 * see docs/BUSINESS_RULES.md ("Valores iniciais").
 */
export const DEFAULT_EXPENSE_CATEGORIES = [
  'Filamentos',
  'Impressoras',
  'Equipamentos',
  'Ferramentas',
  'Insumos',
  'Embalagens',
  'Energia elétrica',
  'Manutenção',
  'Marketing',
  'Transporte',
  'Impostos',
  'Taxas',
  'Serviços',
  'Outros',
];

/** Typical densities (g/cm³) used to pre-fill filaments. "Outros" has none. */
export const DEFAULT_FILAMENT_MATERIALS: { name: string; density: string | null }[] = [
  { name: 'PLA', density: '1.24' },
  { name: 'PLA+', density: '1.24' },
  { name: 'PETG', density: '1.27' },
  { name: 'ABS', density: '1.04' },
  { name: 'ASA', density: '1.07' },
  { name: 'TPU', density: '1.21' },
  { name: 'Nylon', density: '1.14' },
  { name: 'PC', density: '1.20' },
  { name: 'Outros', density: null },
];

export const DEFAULT_SUPPLY_CATEGORIES = [
  'Fixação',
  'Acabamento',
  'Embalagem',
  'Eletrônicos',
  'Outros',
];

export const DEFAULT_PRICING_SETTINGS = {
  energyCostPerKwh: '0.95',
  laborCostPerHour: '25',
  failureRatePct: '5',
  baseMarginPct: '30',
  salesTaxPct: '0',
  additionalCostPerUnit: '0',
  roundingMode: 'none',
};

export const DEFAULT_DIRECT_PROFILE = {
  name: 'Venda direta',
  kind: 'direct' as const,
  feePct: '0',
  fixedFee: '0',
  fixedFeeScope: 'unit' as const,
  taxPct: null,
  marginPct: null,
  sellerShippingCost: '0',
  shippingScope: 'order' as const,
  otherFixedCosts: '0',
  otherFixedCostsScope: 'unit' as const,
  notes: 'Informe aqui a taxa da maquininha, Pix ou gateway, se houver.',
  isActive: true,
};
