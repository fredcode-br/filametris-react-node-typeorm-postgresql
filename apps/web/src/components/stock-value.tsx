import { Badge } from '@/components/ui/badge';
import { formatNumber } from '@/lib/format';
import type { Product } from '@/lib/types';

/** Units in stock, with a warning when below the minimum. */
export function StockValue({ product }: { product: Pick<Product, 'stockQuantity' | 'minStock'> }) {
  const low = product.minStock > 0 && product.stockQuantity < product.minStock;
  return (
    <span className="inline-flex items-center gap-1.5">
      {low && <Badge variant="warning">Baixo</Badge>}
      <span className={product.stockQuantity < 0 ? 'text-destructive' : undefined}>
        {formatNumber(product.stockQuantity, 0)}
      </span>
    </span>
  );
}
