import type { UseFormReturn } from 'react-hook-form';
import { Field, fieldError } from '@/components/form';
import { NativeSelect } from '@/components/ui/input';
import type { Category } from '@/lib/types';

/** Category + dependent subcategory selects bound to `categoryId` / `subcategoryId`. */
export function CategoryFields({
  form,
  categories,
  requiredCategory,
}: {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  form: UseFormReturn<any, unknown, any>;
  categories: Category[];
  requiredCategory?: boolean;
}) {
  const categoryId = form.watch('categoryId') as string | null | undefined;
  const subs = categories.find((c) => c.id === categoryId)?.subcategories ?? [];
  return (
    <>
      <Field label="Categoria" error={fieldError(form, 'categoryId')} required={requiredCategory}>
        {(p) => (
          <NativeSelect
            {...p}
            {...form.register('categoryId', {
              onChange: () => form.setValue('subcategoryId', ''),
            })}
          >
            <option value="">Selecione…</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </NativeSelect>
        )}
      </Field>
      <Field label="Subcategoria" error={fieldError(form, 'subcategoryId')}>
        {(p) => (
          <NativeSelect {...p} disabled={!subs.length} {...form.register('subcategoryId')}>
            <option value="">{subs.length ? '—' : 'Sem subcategorias'}</option>
            {subs.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </NativeSelect>
        )}
      </Field>
    </>
  );
}
