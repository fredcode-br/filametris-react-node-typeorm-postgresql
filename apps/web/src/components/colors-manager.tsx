import { zodResolver } from '@hookform/resolvers/zod';
import { productColorSchema, suggestCode } from '@filametris/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Archive, ArchiveRestore, Pencil, Plus } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import type { z } from 'zod';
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
import { Input } from '@/components/ui/input';
import { http } from '@/lib/api';
import { useAction } from '@/lib/queries';
import type { ProductColor } from '@/lib/types';
import { CollapseToggle } from './collapse-toggle';
import { ArchivedToggle } from './list-controls';
import { usePersistentState } from '@/lib/hooks';

type FormIn = z.input<typeof productColorSchema>;
type FormOut = z.output<typeof productColorSchema>;
const RESOURCE = 'product-colors';

export function ColorSwatch({ color }: { color: Pick<ProductColor, 'hexColor'> | null }) {
  return (
    <span
      aria-hidden
      className="inline-block size-4 shrink-0 rounded-full border align-middle"
      style={{
        background: color?.hexColor ?? 'conic-gradient(#e33,#fc3,#3c6,#39f,#c3f,#e33)',
      }}
    />
  );
}

/** Product colors; the 3-letter code is the end of the SKU. */
export function ColorsManager() {
  const qc = useQueryClient();
  const [showArchived, setShowArchived] = useState(false);
  const [editing, setEditing] = useState<ProductColor | 'new' | null>(null);
  const [open, setOpen] = usePersistentState('settings.product-colors.open', true);
  const { data, isLoading } = useQuery({
    queryKey: [RESOURCE, 'all', { archived: showArchived }],
    queryFn: async () =>
      (await http.get<{ data: ProductColor[] }>(`/${RESOURCE}`, { archived: showArchived })).data,
  });
  const archive = useAction(
    ({ id, archived }: { id: string; archived: boolean }) =>
      http.post(`/${RESOURCE}/${id}/${archived ? 'archive' : 'restore'}`),
    { invalidate: [RESOURCE], success: () => 'Cor atualizada.' },
  );
  const rows = data ?? [];

  return (
    <div className="grid content-start gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <CollapseToggle open={open} onToggle={() => setOpen(!open)} label="cores de produtos">
            <h3 className="font-semibold">Cores de produtos</h3>
            {!open && data && (
              <span className="text-sm text-muted-foreground">({rows.length})</span>
            )}
          </CollapseToggle>
          <p className="pl-5.5 text-sm text-muted-foreground">O código vai no fim do SKU.</p>
        </div>
        <div className={open ? 'flex items-center gap-3' : 'hidden'}>
          <ArchivedToggle
            checked={showArchived}
            onChange={setShowArchived}
            label="Incluir arquivadas"
          />
          <Button size="sm" onClick={() => setEditing('new')}>
            <Plus /> Nova cor
          </Button>
        </div>
      </div>
      {!open ? null : isLoading ? (
        <LoadingRows rows={4} />
      ) : rows.length === 0 ? (
        <EmptyState title="Nenhuma cor" />
      ) : (
        <ul className="grid divide-y rounded-lg border sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-1 xl:grid-cols-2">
          {rows.map((c) => (
            <li key={c.id} className="flex items-center gap-2 border-b px-3 py-2 text-sm">
              <ColorSwatch color={c} />
              <span className="min-w-0 font-medium break-words">{c.name}</span>
              <Badge variant="outline" className="font-mono">
                {c.code}
              </Badge>
              {c.archivedAt && <Badge variant="outline">Arquivada</Badge>}
              <div className="ml-auto">
                <RowActions
                  actions={[
                    { label: 'Editar', icon: Pencil, onSelect: () => setEditing(c) },
                    {
                      label: 'Arquivar',
                      icon: Archive,
                      hidden: !!c.archivedAt,
                      onSelect: () => archive.mutate({ id: c.id, archived: true }),
                    },
                    {
                      label: 'Restaurar',
                      icon: ArchiveRestore,
                      hidden: !c.archivedAt,
                      onSelect: () => archive.mutate({ id: c.id, archived: false }),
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
            <ColorForm
              key={editing === 'new' ? 'new' : editing.id}
              color={editing === 'new' ? null : editing}
              onSaved={() => {
                void qc.invalidateQueries({ queryKey: [RESOURCE] });
                void qc.invalidateQueries({ queryKey: ['products'] });
                setEditing(null);
              }}
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function ColorForm({ color, onSaved }: { color: ProductColor | null; onSaved: () => void }) {
  const form = useForm<FormIn, unknown, FormOut>({
    resolver: zodResolver(productColorSchema),
    defaultValues: {
      name: color?.name ?? '',
      code: color?.code ?? '',
      hexColor: color?.hexColor ?? '',
    },
  });
  const [codeTouched, setCodeTouched] = useState(!!color);
  const hex = form.watch('hexColor');
  const onSubmit = form.handleSubmit(async (values) => {
    try {
      if (color) await http.put(`/${RESOURCE}/${color.id}`, values);
      else await http.post(`/${RESOURCE}`, values);
      onSaved();
    } catch (err) {
      handleFormError(form, err);
    }
  });
  const e = form.formState.errors;
  const name = form.register('name');
  const code = form.register('code');
  return (
    <form onSubmit={onSubmit} className="grid gap-4" noValidate>
      <DialogHeader>
        <DialogTitle>{color ? 'Editar cor' : 'Nova cor'}</DialogTitle>
      </DialogHeader>
      <Field label="Nome" error={e.name?.message} required>
        {(p) => (
          <Input
            {...p}
            {...name}
            autoFocus
            onChange={(ev) => {
              void name.onChange(ev);
              if (!codeTouched) form.setValue('code', suggestCode(ev.target.value));
            }}
          />
        )}
      </Field>
      <Field
        label="Código do SKU"
        error={e.code?.message}
        required
        hint="3 letras, únicas na empresa. Ex.: COL para Colorido. Mudar o código não altera SKUs já gerados."
      >
        {(p) => (
          <Input
            {...p}
            {...code}
            maxLength={3}
            className="w-28 font-mono uppercase"
            onChange={(ev) => {
              setCodeTouched(true);
              ev.target.value = ev.target.value.toUpperCase();
              void code.onChange(ev);
            }}
          />
        )}
      </Field>
      <Field
        label="Cor de exibição"
        error={e.hexColor?.message}
        hint="Opcional. Deixe vazio para multicolorido ou transparente."
      >
        {(p) => (
          <div className="flex items-center gap-2">
            <input
              type="color"
              aria-label="Escolher cor"
              className="h-9 w-12 cursor-pointer rounded border bg-transparent"
              value={typeof hex === 'string' && /^#[0-9a-fA-F]{6}$/.test(hex) ? hex : '#888888'}
              onChange={(ev) => form.setValue('hexColor', ev.target.value.toUpperCase())}
            />
            <Input {...p} {...form.register('hexColor')} placeholder="#RRGGBB" className="w-32" />
          </div>
        )}
      </Field>
      <DialogFooter>
        <Button type="submit" disabled={form.formState.isSubmitting}>
          Salvar
        </Button>
      </DialogFooter>
    </form>
  );
}
