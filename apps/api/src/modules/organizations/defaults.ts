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

/** Product colors; the code is the SKU suffix. */
export const DEFAULT_PRODUCT_COLORS: { name: string; code: string; hexColor: string | null }[] = [
  { name: 'Branco', code: 'BRA', hexColor: '#FFFFFF' },
  { name: 'Preto', code: 'PRE', hexColor: '#000000' },
  { name: 'Cinza', code: 'CIN', hexColor: '#808080' },
  { name: 'Vermelho', code: 'VRM', hexColor: '#D32F2F' },
  { name: 'Azul', code: 'AZU', hexColor: '#1E63D6' },
  { name: 'Verde', code: 'VRD', hexColor: '#2E7D32' },
  { name: 'Amarelo', code: 'AMA', hexColor: '#F9C80E' },
  { name: 'Laranja', code: 'LAR', hexColor: '#F57C00' },
  { name: 'Rosa', code: 'ROS', hexColor: '#EC6FA6' },
  { name: 'Roxo', code: 'ROX', hexColor: '#6A3FB5' },
  { name: 'Marrom', code: 'MAR', hexColor: '#6D4C41' },
  { name: 'Bege', code: 'BEG', hexColor: '#D8C3A5' },
  { name: 'Dourado', code: 'DOU', hexColor: '#C9A227' },
  { name: 'Prateado', code: 'PRA', hexColor: '#BFC4C9' },
  { name: 'Transparente', code: 'TRA', hexColor: null },
  { name: 'Colorido', code: 'COL', hexColor: null },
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
