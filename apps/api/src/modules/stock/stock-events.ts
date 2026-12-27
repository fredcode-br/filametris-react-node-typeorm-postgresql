type Listener = (organizationId: string) => void;

let listener: Listener | null = null;

/** The Mercado Livre worker registers here to push new quantities right away. */
export function onStockChanged(fn: Listener | null) {
  listener = fn;
}

/** Call after the transaction that changed the stock has committed. */
export function notifyStockChanged(organizationId: string) {
  listener?.(organizationId);
}
