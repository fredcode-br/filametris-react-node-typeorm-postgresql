import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { errorMessage, http } from './api';
import type {
  Category,
  ProductColor,
  Filament,
  FilamentMaterial,
  Packaging,
  Paginated,
  PricingProfile,
  PricingSettings,
  Printer,
  Product,
  Supply,
  Unit,
} from './types';

type Params = Record<string, string | number | boolean | null | undefined>;

/** Paginated list with filters; keeps the previous page on screen while the next loads. */
export function useList<T>(resource: string, params: Params, enabled = true) {
  return useQuery({
    queryKey: [resource, 'list', params],
    queryFn: () => http.get<Paginated<T>>(`/${resource}`, params),
    placeholderData: keepPreviousData,
    enabled,
  });
}

export function useDetail<T>(resource: string, id: string | undefined) {
  return useQuery({
    queryKey: [resource, 'detail', id],
    queryFn: () => http.get<T>(`/${resource}/${id}`),
    enabled: !!id,
  });
}

/** All active items of a register, for selects (up to 100). */
function useOptions<T>(resource: string, extra: Params = {}) {
  return useQuery({
    queryKey: [resource, 'options', extra],
    queryFn: async () =>
      (await http.get<Paginated<T>>(`/${resource}`, { pageSize: 100, sort: 'name', ...extra }))
        .data,
    staleTime: 60_000,
  });
}

function useSimpleList<T>(resource: string, params: Params = {}) {
  return useQuery({
    queryKey: [resource, 'all', params],
    queryFn: async () => (await http.get<{ data: T[] }>(`/${resource}`, params)).data,
    staleTime: 60_000,
  });
}

export const useUnits = (archived = false) => useSimpleList<Unit>('units', { archived });
export const useMaterials = (archived = false) =>
  useSimpleList<FilamentMaterial>('filament-materials', { archived });
export const useExpenseCategories = (archived = false) =>
  useSimpleList<Category>('expense-categories', { archived });
export const useSupplyCategories = (archived = false) =>
  useSimpleList<Category>('supply-categories', { archived });
export const useProductCategories = (archived = false) =>
  useSimpleList<Category>('product-categories', { archived });
export const useProductColors = (archived = false) =>
  useSimpleList<ProductColor>('product-colors', { archived });
export const usePricingProfiles = () => useSimpleList<PricingProfile>('pricing-profiles');

export const useSettings = () =>
  useQuery({
    queryKey: ['settings'],
    queryFn: () => http.get<PricingSettings>('/settings'),
    staleTime: 60_000,
  });

export const useFilamentOptions = () => useOptions<Filament>('filaments');
export const usePrinterOptions = () => useOptions<Printer>('printers');
export const useSupplyOptions = () => useOptions<Supply>('supplies');
export const usePackagingOptions = () => useOptions<Packaging>('packagings');
export const useProductOptions = () => useOptions<Product>('products');

/**
 * Mutation that shows a toast and invalidates the given query roots.
 * Costs flow between registers (supply → packaging → project), so callers list every
 * resource whose derived values may change.
 */
export function useAction<TVars, TResult = unknown>(
  fn: (vars: TVars) => Promise<TResult>,
  {
    success,
    invalidate = [],
    onSuccess,
  }: {
    success?: string | ((result: TResult) => string);
    invalidate?: string[];
    onSuccess?: (result: TResult, vars: TVars) => void;
  } = {},
) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: async (result, vars) => {
      await Promise.all(invalidate.map((key) => qc.invalidateQueries({ queryKey: [key] })));
      if (success) toast.success(typeof success === 'function' ? success(result) : success);
      onSuccess?.(result, vars);
    },
    onError: (err) => toast.error(errorMessage(err)),
  });
}

/** Resources whose derived costs depend on registers: invalidated after register changes. */
export const COST_DEPENDENTS = ['packagings', 'projects', 'dashboard', 'reference-data'];
