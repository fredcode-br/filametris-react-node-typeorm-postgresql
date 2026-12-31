import type { StockMovementType } from '@filametris/shared';
import type { BadgeVariant } from '@/components/ui/badge';

export const PAYMENT_METHOD_LABELS: Record<string, string> = {
  pix: 'Pix',
  cash: 'Dinheiro',
  credit_card: 'Cartão de crédito',
  debit_card: 'Cartão de débito',
  bank_slip: 'Boleto',
  bank_transfer: 'Transferência',
  other: 'Outro',
};

export const EXPENSE_STATUS: Record<string, { label: string; variant: BadgeVariant }> = {
  pending: { label: 'Pendente', variant: 'warning' },
  paid: { label: 'Pago', variant: 'success' },
  overdue: { label: 'Vencido', variant: 'destructive' },
  cancelled: { label: 'Cancelado', variant: 'outline' },
};

export const RECURRENCE_LABELS: Record<string, string> = {
  weekly: 'Semanal',
  monthly: 'Mensal',
  yearly: 'Anual',
};

export const PRINTER_STATUS: Record<string, { label: string; variant: BadgeVariant }> = {
  active: { label: 'Ativa', variant: 'success' },
  maintenance: { label: 'Em manutenção', variant: 'warning' },
  inactive: { label: 'Inativa', variant: 'outline' },
  archived: { label: 'Arquivada', variant: 'outline' },
};

export const PRINTER_TECH_LABELS: Record<string, string> = {
  fdm: 'FDM (filamento)',
  resin: 'Resina',
  sls: 'SLS',
  other: 'Outra',
};

export const PRODUCT_STATUS: Record<string, { label: string; variant: BadgeVariant }> = {
  active: { label: 'Ativo', variant: 'success' },
  inactive: { label: 'Inativo', variant: 'outline' },
};

export const COMMERCIAL_USE_LABELS: Record<string, string> = {
  yes: 'Permitido',
  no: 'Não permitido',
  unknown: 'Não verificado',
};

export const PROJECT_STATUS: Record<string, { label: string; variant: BadgeVariant }> = {
  draft: { label: 'Rascunho', variant: 'secondary' },
  calculated: { label: 'Calculado', variant: 'default' },
  finalized: { label: 'Finalizado', variant: 'success' },
  cancelled: { label: 'Cancelado', variant: 'outline' },
};

export const PRINT_JOB_STATUS: Record<string, { label: string; variant: BadgeVariant }> = {
  printing: { label: 'Imprimindo', variant: 'warning' },
  done: { label: 'Impresso', variant: 'success' },
  cancelled: { label: 'Cancelado', variant: 'outline' },
  failed: { label: 'Falhou', variant: 'destructive' },
};

export const STOCK_MOVEMENT_LABELS: Record<StockMovementType, string> = {
  initial: 'Estoque inicial',
  in: 'Entrada',
  out: 'Saída',
  adjustment: 'Contagem',
  print: 'Impressão',
  print_reversal: 'Estorno de impressão',
  ml_import: 'Quantidade do Mercado Livre',
  ml_sale: 'Venda no Mercado Livre',
  ml_cancel: 'Venda cancelada no Mercado Livre',
  shopee_import: 'Quantidade da Shopee',
  shopee_sale: 'Venda na Shopee',
  shopee_cancel: 'Venda cancelada na Shopee',
};

/** Listings of Mercado Livre and Shopee. */
export const LISTING_STATUS: Record<string, { label: string; variant: BadgeVariant }> = {
  active: { label: 'Ativo', variant: 'success' },
  paused: { label: 'Pausado', variant: 'outline' },
  closed: { label: 'Encerrado', variant: 'destructive' },
  under_review: { label: 'Em revisão', variant: 'warning' },
  inactive: { label: 'Inativo', variant: 'outline' },
  unlisted: { label: 'Não listado', variant: 'outline' },
  banned: { label: 'Banido', variant: 'destructive' },
};

export const SCOPE_LABELS: Record<string, string> = {
  batch: 'Lote inteiro',
  unit: 'Por unidade',
  piece: 'Por peça',
};

export const FIXED_SCOPE_LABELS: Record<string, string> = {
  unit: 'Por unidade',
  order: 'Por pedido',
};

export const LABOR_KIND_LABELS: Record<string, string> = {
  setup: 'Preparação',
  removal: 'Retirada das peças',
  finishing: 'Acabamento',
  assembly: 'Montagem',
  packing: 'Embalagem',
  other: 'Outro',
};

export const ROUNDING_LABELS: Record<string, string> = {
  none: 'Sem arredondamento',
  up_0_10: 'Para cima, de R$ 0,10 em R$ 0,10',
  up_0_50: 'Para cima, de R$ 0,50 em R$ 0,50',
  up_1_00: 'Para cima, para o real inteiro',
  ending_90: 'Terminar em ,90',
};

export const PROFILE_KIND_LABELS: Record<string, string> = {
  direct: 'Venda direta',
  marketplace: 'Marketplace',
};

export const UNIT_DIMENSION_LABELS: Record<string, string> = {
  count: 'Contagem',
  mass: 'Massa',
  length: 'Comprimento',
  volume: 'Volume',
  custom: 'Personalizada',
};

export const COST_KEY_LABELS: Record<string, string> = {
  filament: 'Filamento',
  energy: 'Energia',
  depreciation: 'Depreciação',
  maintenance: 'Manutenção',
  labor: 'Mão de obra',
  supplies: 'Insumos',
  packaging: 'Embalagens',
  additional: 'Custos adicionais',
  failure: 'Falhas',
};

export const PRICE_SOURCE_LABELS: Record<string, string> = {
  manual: 'valor manual',
  average: 'média ponderada das compras',
  spool: 'preço do rolo',
};
