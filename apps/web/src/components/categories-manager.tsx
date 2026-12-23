import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { Archive, ArchiveRestore, Pencil, Plus } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { optionalUuid, requiredText, suggestCode } from '@filametris/shared';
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
import { CollapseToggle } from './collapse-toggle';
import { ArchivedToggle } from './list-controls';
import { usePersistentState } from '@/lib/hooks';
import { useQuery } from '@tanstack/react-query';

const schema = z.object({
  name: requiredText(80, 'Nome'),
  parentId: optionalUuid(),
  code: z.string().optional(),
});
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
  const [sectionOpen, setSectionOpen] = usePersistentState(`settings.${resource}.open`, true);
  // Parents whose subcategories are shown (collapsed by default).
  const [expanded, setExpanded] = usePersistentState<string[]>(`settings.${resource}.expanded`, []);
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
  const withSubs = roots.filter((c) => (c.subcategories ?? []).length > 0);
  const allExpanded = withSubs.length > 0 && withSubs.every((c) => expanded.includes(c.id));
  const toggle = (id: string) =>
    setExpanded((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  const rows = roots.flatMap((c) => [
    { cat: c, depth: 0 },
    ...(expanded.includes(c.id) ? (c.subcategories ?? []) : []).map((s) => ({
      cat: s,
      depth: 1,
    })),
  ]);

  return (
    <div className="grid content-start gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <CollapseToggle
          open={sectionOpen}
          onToggle={() => setSectionOpen(!sectionOpen)}
          label={`categorias de ${title}`}
        >
          <h3 className="font-semibold">{title}</h3>
          {!sectionOpen && data && (
            <span className="text-sm text-muted-foreground">({roots.length})</span>
          )}
        </CollapseToggle>
        <div className={sectionOpen ? 'flex flex-wrap items-center gap-3' : 'hidden'}>
          {withSubs.length > 0 && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setExpanded(allExpanded ? [] : withSubs.map((c) => c.id))}
            >
              {allExpanded ? 'Recolher todas' : 'Expandir todas'}
            </Button>
          )}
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
      {!sectionOpen ? null : isLoading ? (
        <LoadingRows rows={4} />
      ) : rows.length === 0 ? (
        <EmptyState title="Nenhuma categoria" />
      ) : (
        <ul className="divide-y rounded-lg border">
          {rows.map(({ cat, depth }) => (
            <li key={cat.id} className="flex items-center gap-2 px-3 py-2 text-sm">
              {depth === 0 && (cat.subcategories ?? []).length > 0 ? (
                <CollapseToggle
                  open={expanded.includes(cat.id)}
                  onToggle={() => toggle(cat.id)}
                  label={`subcategorias de ${cat.name}`}
                  className="font-medium"
                >
                  {cat.name}
                  <span className="text-xs font-normal text-muted-foreground">
                    ({cat.subcategories!.length})
                  </span>
                </CollapseToggle>
              ) : (
                <span className={depth ? 'pl-11 text-muted-foreground' : 'pl-5.5 font-medium'}>
                  {cat.name}
                </span>
              )}
              {cat.code && (
                <Badge variant="outline" className="font-mono">
                  {cat.code}
                </Badge>
              )}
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
              withCode={resource === 'product-categories'}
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
  withCode,
}: {
  category: Category | null;
  parents: Category[];
  onSaved: () => void;
  resource: string;
  withCode: boolean;
}) {
  const form = useForm<FormIn, unknown, FormOut>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: category?.name ?? '',
      parentId: category?.parentId ?? '',
      code: category?.code ?? '',
    },
  });
  // New category: suggest the code from the name until the user types one.
  const [codeTouched, setCodeTouched] = useState(!!category?.code);
  const isSub = !!form.watch('parentId');
  const onSubmit = form.handleSubmit(async ({ code, ...values }) => {
    try {
      const body = withCode ? { ...values, code: isSub ? null : code } : values;
      if (category) await http.put(`/${resource}/${category.id}`, body);
      else await http.post(`/${resource}`, body);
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
        {(p) => {
          const reg = form.register('name');
          return (
            <Input
              {...p}
              {...reg}
              autoFocus
              onChange={(ev) => {
                void reg.onChange(ev);
                if (withCode && !codeTouched) form.setValue('code', suggestCode(ev.target.value));
              }}
            />
          );
        }}
      </Field>
      {withCode && !isSub && (
        <Field
          label="Código do SKU"
          error={e.code?.message}
          required
          hint="3 letras, únicas na empresa. Vai no início do SKU (ex.: INF0001COL). Mudar o código não altera SKUs já gerados."
        >
          {(p) => {
            const reg = form.register('code');
            return (
              <Input
                {...p}
                {...reg}
                maxLength={3}
                className="w-28 font-mono uppercase"
                onChange={(ev) => {
                  setCodeTouched(true);
                  ev.target.value = ev.target.value.toUpperCase();
                  void reg.onChange(ev);
                }}
              />
            );
          }}
        </Field>
      )}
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
