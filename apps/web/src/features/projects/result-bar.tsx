import type { ProjectEvaluation } from '@filametris/calc-engine';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { formatMoney } from '@/lib/format';

/**
 * Below the desktop layout the result card sits after the whole form. This bar keeps the cost and
 * price in view while typing, and disappears once the card itself is on screen.
 */
export function ResultBar({
  evaluation,
  primaryProfileId,
  targetId,
}: {
  evaluation: ProjectEvaluation | null;
  primaryProfileId?: string | null;
  targetId: string;
}) {
  const [resultVisible, setResultVisible] = useState(true);
  useEffect(() => {
    const target = document.getElementById(targetId);
    if (!target) return;
    const observer = new IntersectionObserver(([entry]) =>
      setResultVisible(!!entry?.isIntersecting),
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [targetId]);

  if (!evaluation || resultVisible) return null;
  const primary = evaluation.pricing.find((p) => p.id === primaryProfileId);
  return (
    <div className="fixed inset-x-0 bottom-0 z-20 flex items-center gap-4 border-t bg-background/95 px-4 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur sm:px-6 lg:hidden">
      <div className="min-w-0">
        <p className="text-xs text-muted-foreground">Custo/un.</p>
        <p className="tabular font-semibold">{formatMoney(evaluation.cost.costs.perUnit)}</p>
      </div>
      {primary?.ok && (
        <div className="min-w-0">
          <p className="text-xs text-muted-foreground">Preço/un.</p>
          <p className="tabular font-semibold text-primary">
            {formatMoney(primary.result.unitPrice)}
          </p>
        </div>
      )}
      <Button
        size="sm"
        variant="outline"
        className="ml-auto"
        onClick={() =>
          document.getElementById(targetId)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
        }
      >
        Ver resultado
      </Button>
    </div>
  );
}
