import { useId } from 'react';
import type * as React from 'react';
import type { FieldValues, Path, UseFormReturn } from 'react-hook-form';
import { toast } from 'sonner';
import { Label } from '@/components/ui/label';
import { ApiError, errorMessage } from '@/lib/api';
import { cn } from '@/lib/utils';

/**
 * Label + control + error/hint. The child receives id and aria props through render props so
 * screen readers announce the error.
 */
export function Field({
  label,
  error,
  hint,
  required,
  className,
  children,
}: {
  label: React.ReactNode;
  error?: string;
  hint?: React.ReactNode;
  required?: boolean;
  className?: string;
  children: (props: {
    id: string;
    'aria-invalid': boolean;
    'aria-describedby'?: string;
  }) => React.ReactNode;
}) {
  const id = useId();
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined;
  return (
    <div className={cn('grid content-start gap-1.5', className)}>
      <Label htmlFor={id}>
        {label}
        {required && (
          <span className="text-destructive" aria-hidden>
            *
          </span>
        )}
      </Label>
      {children({ id, 'aria-invalid': !!error, 'aria-describedby': describedBy })}
      {error ? (
        <p id={`${id}-error`} className="text-xs text-destructive" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-xs text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

/** Reads a nested error message ("items.0.quantity") from react-hook-form state. */
export function fieldError<T extends FieldValues>(
  form: UseFormReturn<T, unknown, unknown>,
  name: string,
): string | undefined {
  let node: unknown = form.formState.errors;
  for (const part of name.split('.')) {
    if (!node || typeof node !== 'object') return undefined;
    node = (node as Record<string, unknown>)[part];
  }
  const msg = (node as { message?: unknown } | undefined)?.message;
  if (typeof msg === 'string') return msg;
  const root = (node as { root?: { message?: unknown } } | undefined)?.root?.message;
  return typeof root === 'string' ? root : undefined;
}

/** Puts server validation errors on the matching fields; other errors become a toast. */
export function handleFormError<T extends FieldValues>(
  form: UseFormReturn<T, unknown, unknown>,
  err: unknown,
) {
  if (err instanceof ApiError) {
    const fields = Object.entries(err.fieldErrors);
    if (fields.length) {
      for (const [path, message] of fields) {
        form.setError(path as Path<T>, { type: 'server', message });
      }
      toast.error(err.message);
      return;
    }
  }
  toast.error(errorMessage(err));
}

export function FormSection({
  title,
  description,
  children,
  className,
}: {
  title: string;
  description?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={cn('grid gap-4', className)}>
      <div>
        <h2 className="font-semibold">{title}</h2>
        {description && <p className="text-sm text-muted-foreground">{description}</p>}
      </div>
      {children}
    </section>
  );
}
