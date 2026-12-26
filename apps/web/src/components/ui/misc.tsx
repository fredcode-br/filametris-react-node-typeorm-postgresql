import type * as React from 'react';
import { cn } from '@/lib/utils';

export function Skeleton({ className, ...props }: React.ComponentProps<'div'>) {
  return <div className={cn('animate-pulse rounded-md bg-muted', className)} {...props} />;
}

export function Separator({ className, ...props }: React.ComponentProps<'div'>) {
  return <div role="separator" className={cn('h-px w-full bg-border', className)} {...props} />;
}

/**
 * With `stack`, each row becomes a block of label/value pairs when the table has little room (phones,
 * narrow columns): the first cell is the title, the last unlabelled cell holds the actions, and the
 * others show their `label`. Styles in index.css (.table-stack).
 */
export function Table({
  className,
  stack,
  ...props
}: React.ComponentProps<'table'> & { stack?: boolean }) {
  return (
    <div className={cn('relative w-full overflow-x-auto', stack && '@container')}>
      <table
        className={cn('w-full caption-bottom text-sm', stack && 'table-stack', className)}
        {...props}
      />
    </div>
  );
}

export function THead({ className, ...props }: React.ComponentProps<'thead'>) {
  return <thead className={cn('[&_tr]:border-b', className)} {...props} />;
}

export function TBody({ className, ...props }: React.ComponentProps<'tbody'>) {
  return <tbody className={cn('[&_tr:last-child]:border-0', className)} {...props} />;
}

export function TR({ className, ...props }: React.ComponentProps<'tr'>) {
  return (
    <tr className={cn('border-b transition-colors hover:bg-muted/40', className)} {...props} />
  );
}

export function TH({ className, ...props }: React.ComponentProps<'th'>) {
  return (
    <th
      className={cn(
        'h-10 px-3 text-left align-middle text-xs font-medium whitespace-nowrap text-muted-foreground uppercase tracking-wide',
        className,
      )}
      {...props}
    />
  );
}

export function TD({
  className,
  label,
  ...props
}: React.ComponentProps<'td'> & {
  /** Column name shown next to the value when the table is stacked. */
  label?: string;
}) {
  return <td data-label={label} className={cn('px-3 py-2.5 align-middle', className)} {...props} />;
}
