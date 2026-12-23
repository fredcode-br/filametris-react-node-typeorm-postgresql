import { ChevronRight } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/** Chevron button that opens/closes a block (aria-expanded for screen readers). */
export function CollapseToggle({
  open,
  onToggle,
  label,
  children,
  className,
}: {
  open: boolean;
  onToggle: () => void;
  label: string;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={open}
      aria-label={children ? undefined : `${open ? 'Recolher' : 'Expandir'} ${label}`}
      title={`${open ? 'Recolher' : 'Expandir'} ${label}`}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-md text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        className,
      )}
    >
      <ChevronRight
        aria-hidden
        className={cn(
          'size-4 shrink-0 text-muted-foreground transition-transform',
          open && 'rotate-90',
        )}
      />
      {children}
    </button>
  );
}
