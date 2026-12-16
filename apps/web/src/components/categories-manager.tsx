import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { Archive, ArchiveRestore, Pencil, Plus } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { optionalUuid, requiredText } from '@filametris/shared';
import { Field, handleFormError } from '@/components/form';
import { EmptyState, LoadingRows } from '@/components/page';
import { RowActions } from '@/components/row-actions';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input, NativeSelect } from '@/components/ui/input';
import { http } from '@/lib/api';
import { useAction } from '@/lib/queries';
import type { Category } from '@/lib/types';
import { ArchivedToggle } from './list-controls';
import { useQuery } from '@tanstack/react-query';

const schema = z.object({ name: requiredText(80, 'Nome'), parentId: optionalUuid() });
type FormIn = z.input<typeof schema>;
type FormOut = z.output<typeof schema>;

/** Category tree editor for expenses, supplies and products. */
export function CategoriesManager({
  resource,
  withSubcategories,
  title,
}: {
  resource: 'expense-categories' | 'supply-categories' | 'product-categories';
  withSubcategories: boolean;
  title: string;
}) {
  const qc = useQueryClient();
  const [showArchived, setShowArchived] = useState(false);
  const [editing, setEditing] = useState<Category | 'new' | null>(null);
  const { data, isLoading } = useQuery({
    queryKey: [resource, 'all', { archived: showArchived }],
    queryFn: async () =>
      (await http.get<{ data: Category[] }>(`/${resource}`, { archived: showArchived })).data,
  });
  const archive = useAction(
    ({ id, archived }: { id: string; archived: boolean }) =>
      http.post(`/${resource}/${id}/${archived ? 'archive' : 'restore'}`),
    { invalidate: [resource], success: (_r) => 'Categoria atualizada.' },
  );

  const roots = data ?? [];
  const rows = roots.flatMap((c) => [
    { cat: c, depth: 0 },
    ...(c.subcategories ?? []).map((s) => ({ cat: s, depth: 1 })),
  ]);

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">{title}</h3>
        <div className="flex items-center gap-3">
          <ArchivedToggle
            checked={showArchived}
            onChange={setShowArchived}
            label="Incluir arquivadas"
          />
          <Button size="sm" onClick={() => setEditing('new')}>
            <Plus /> Nova categoria
          </Button>
        </div>
      </div>
      {isLoading ? (
        <LoadingRows rows={4} />
      ) : rows.length === 0 ? (
        <EmptyState title="Nenhuma categoria" />
      ) : (
        <ul className="divide-y rounded-lg border">
          {rows.map(({ cat, depth }) => (
            <li key={cat.id} className="flex items-center gap-2 px-3 py-2 text-sm">
              <span className={depth ? 'pl-5 text-muted-foreground' : 'font-medium'}>
                {depth ? '↳ ' : ''}
                {cat.name}
              </span>
              {cat.isSystem && <Badge variant="secondary">Padrão</Badge>}
              {cat.archivedAt && <Badge variant="outline">Arquivada</Badge>}
              <div className="ml-auto">
                <RowActions
                  actions={[
                    { label: 'Editar', icon: Pencil, onSelect: () => setEditing(cat) },
                    {
                      label: 'Arquivar',
                      icon: Archive,
                      hidden: !!cat.archivedAt,
                      onSelect: () => archive.mutate({ id: cat.id, archived: true }),
                    },
                    {
                      label: 'Restaurar',
                      icon: ArchiveRestore,
                      hidden: !cat.archivedAt,
                      onSelect: () => archive.mutate({ id: cat.id, archived: false }),
                    },
                  ]}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-w-md">
          {editing && (
            <CategoryForm
              key={editing === 'new' ? 'new' : editing.id}
              category={editing === 'new' ? null : editing}
              parents={withSubcategories ? roots.filter((r) => !r.archivedAt) : []}
              onSaved={() => {
                void qc.invalidateQueries({ queryKey: [resource] });
                setEditing(null);
              }}
              resource={resource}
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function CategoryForm({
  category,
  parents,
  onSaved,
  resource,
}: {
  category: Category | null;
  parents: Category[];
  onSaved: () => void;
  resource: string;
}) {
  const form = useForm<FormIn, unknown, FormOut>({
    resolver: zodResolver(schema),
    defaultValues: { name: category?.name ?? '', parentId: category?.parentId ?? '' },
  });
  const onSubmit = form.handleSubmit(async (values) => {
    try {
      if (category) await http.put(`/${resource}/${category.id}`, values);
      else await http.post(`/${resource}`, values);
      onSaved();
    } catch (err) {
      handleFormError(form, err);
    }
  });
  const e = form.formState.errors;
  return (
    <form onSubmit={onSubmit} className="grid gap-4" noValidate>
      <DialogHeader>
        <DialogTitle>{category ? 'Editar categoria' : 'Nova categoria'}</DialogTitle>
      </DialogHeader>
      <Field label="Nome" error={e.name?.message} required>
        {(p) => <Input {...p} {...form.register('name')} autoFocus />}
      </Field>
      {parents.length > 0 && (
        <Field
          label="Subcategoria de"
          error={e.parentId?.message}
          hint="Deixe vazio para categoria principal."
        >
          {(p) => (
            <NativeSelect {...p} {...form.register('parentId')}>
              <option value="">— Categoria principal —</option>
              {parents
                .filter((c) => c.id !== category?.id)
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
            </NativeSelect>
          )}
        </Field>
      )}
      <DialogFooter>
        <Button type="submit" disabled={form.formState.isSubmitting}>
          Salvar
        </Button>
      </DialogFooter>
    </form>
  );
}
