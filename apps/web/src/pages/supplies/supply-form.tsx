import { zodResolver } from '@hookform/resolvers/zod';
import { supplySchema } from '@filametris/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import type { z } from 'zod';
import { Field, FormSection, fieldError, handleFormError } from '@/components/form';
import { Button } from '@/components/ui/button';
import { DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Checkbox, Input, NativeSelect, Textarea } from '@/components/ui/input';
import { http } from '@/lib/api';
import { toInput, todayIso } from '@/lib/format';
import { COST_DEPENDENTS, useSupplyCategories, useUnits } from '@/lib/queries';
import type { Supply } from '@/lib/types';

type In = z.input<typeof supplySchema>;
type Out = z.output<typeof supplySchema>;

export function SupplyForm({ supply, onDone }: { supply: Supply | null; onDone: () => void }) {
  const qc = useQueryClient();
  const units = useUnits();
  const categories = useSupplyCategories();
  const [withPurchase, setWithPurchase] = useState(!supply);
  const form = useForm<In, unknown, Out>({
    resolver: zodResolver(supplySchema),
    defaultValues: {
      name: supply?.name ?? '',
      description: supply?.description ?? '',
      categoryId: supply?.categoryId ?? '',
      unitId: supply?.unitId ?? '',
      manualUnitCost: toInput(supply?.manualUnitCost),
      supplierName: supply?.supplierName ?? '',
      purchaseUrl: supply?.purchaseUrl ?? '',
      notes: supply?.notes ?? '',
      initialPurchase: supply
        ? null
        : {
            purchasedOn: todayIso(),
            quantity: '',
            totalAmount: '',
            shippingAmount: '0',
            supplierName: '',
            notes: '',
          },
    },
  });
  const unitId = form.watch('unitId');
  const unit = units.data?.find((u) => u.id === unitId);

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      const body = {
        ...values,
        initialPurchase: withPurchase && !supply ? values.initialPurchase : null,
      };
      if (supply) await http.put(`/supplies/${supply.id}`, body);
      else await http.post('/supplies', body);
      await Promise.all(
        ['supplies', ...COST_DEPENDENTS].map((k) => qc.invalidateQueries({ queryKey: [k] })),
      );
      toast.success(supply ? 'Insumo atualizado.' : 'Insumo cadastrado.');
      onDone();
    } catch (err) {
      handleFormError(form, err);
    }
  });
  const e = form.formState.errors;
  return (
    <form onSubmit={onSubmit} className="grid gap-6" noValidate>
      <DialogHeader>
        <DialogTitle>{supply ? 'Editar insumo' : 'Novo insumo'}</DialogTitle>
      </DialogHeader>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Nome" error={e.name?.message} required className="sm:col-span-2">
          {(p) => (
            <Input
              {...p}
              placeholder="Ex.: Ímã de neodímio 6x3, tinta acrílica, parafuso M3"
              {...form.register('name')}
            />
          )}
        </Field>
        <Field label="Categoria" error={e.categoryId?.message}>
          {(p) => (
            <NativeSelect {...p} {...form.register('categoryId')}>
              <option value="">—</option>
              {categories.data?.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </NativeSelect>
          )}
        </Field>
        <Field
          label="Unidade de controle"
          error={e.unitId?.message}
          required
          hint={
            supply
              ? 'Mudar a unidade afeta como as compras são comparadas.'
              : 'O custo é calculado por esta unidade.'
          }
        >
          {(p) => (
            <NativeSelect {...p} {...form.register('unitId')}>
              <option value="">Selecione…</option>
              {units.data?.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} ({u.code})
                </option>
              ))}
            </NativeSelect>
          )}
        </Field>
        <Field
          label={`Custo manual por ${unit?.code ?? 'unidade'} (R$)`}
          error={e.manualUnitCost?.message}
          hint="Opcional. Substitui a média das compras."
        >
          {(p) => <Input {...p} inputMode="decimal" {...form.register('manualUnitCost')} />}
        </Field>
        <Field label="Fornecedor" error={e.supplierName?.message}>
          {(p) => <Input {...p} {...form.register('supplierName')} />}
        </Field>
        <Field label="Link de compra" error={e.purchaseUrl?.message} className="sm:col-span-2">
          {(p) => (
            <Input {...p} type="url" placeholder="https://" {...form.register('purchaseUrl')} />
          )}
        </Field>
        <Field label="Descrição" error={e.description?.message} className="sm:col-span-2">
          {(p) => <Textarea {...p} rows={2} {...form.register('description')} />}
        </Field>
      </div>
      {!supply && (
        <FormSection
          title="Primeira compra"
          description="Registre agora a compra que você já fez para o custo ser calculado."
        >
          <label className="flex items-center gap-2 text-sm">
            <Checkbox
              checked={withPurchase}
              onChange={(ev) => setWithPurchase(ev.target.checked)}
            />{' '}
            Registrar uma compra
          </label>
          {withPurchase && (
            <div className="grid gap-4 sm:grid-cols-4">
              <Field label="Data" error={fieldError(form, 'initialPurchase.purchasedOn')}>
                {(p) => (
                  <Input {...p} type="date" {...form.register('initialPurchase.purchasedOn')} />
                )}
              </Field>
              <Field
                label={`Quantidade (${unit?.code ?? 'un.'})`}
                error={fieldError(form, 'initialPurchase.quantity')}
              >
                {(p) => (
                  <Input
                    {...p}
                    inputMode="decimal"
                    {...form.register('initialPurchase.quantity')}
                  />
                )}
              </Field>
              <Field
                label="Valor pago (R$)"
                error={fieldError(form, 'initialPurchase.totalAmount')}
              >
                {(p) => (
                  <Input
                    {...p}
                    inputMode="decimal"
                    {...form.register('initialPurchase.totalAmount')}
                  />
                )}
              </Field>
              <Field label="Frete (R$)" error={fieldError(form, 'initialPurchase.shippingAmount')}>
                {(p) => (
                  <Input
                    {...p}
                    inputMode="decimal"
                    {...form.register('initialPurchase.shippingAmount')}
                  />
                )}
              </Field>
            </div>
          )}
        </FormSection>
      )}
      <DialogFooter>
        <Button type="submit" disabled={form.formState.isSubmitting}>
          Salvar
        </Button>
      </DialogFooter>
    </form>
  );
}
