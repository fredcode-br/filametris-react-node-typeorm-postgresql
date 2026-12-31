type Listener = (organizationId: string) => void;

const listeners = new Set<Listener>();

/** The workers of the sales channels register here to push new quantities right away. */
export function onStockChanged(fn: Listener) {
  listeners.add(fn);
}

/** Call after the transaction that changed the stock has committed. */
export function notifyStockChanged(organizationId: string) {
  for (const fn of listeners) fn(organizationId);
}
