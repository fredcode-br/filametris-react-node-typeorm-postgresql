import { zodResolver } from '@hookform/resolvers/zod';
import {
  filamentPricePerGram,
  filamentPricePerKg,
  filamentSpoolLengthM,
} from '@filametris/calc-engine';
import { filamentSchema } from '@filametris/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import type { z } from 'zod';
import { Field, FormSection, handleFormError } from '@/components/form';
import { Stat } from '@/components/page';
import { Button } from '@/components/ui/button';
import { DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input, NativeSelect, Textarea } from '@/components/ui/input';
import { http } from '@/lib/api';
import { num, optNum, tryCalc } from '@/lib/calc';
import { formatMoney, formatNumber, formatUnitCost, toInput, toMoneyInput } from '@/lib/format';
import { COST_DEPENDENTS, useMaterials } from '@/lib/queries';
import type { Filament } from '@/lib/types';

type In = z.input<typeof filamentSchema>;
type Out = z.output<typeof filamentSchema>;

export function FilamentForm({
  filament,
  onDone,
}: {
  filament: Filament | null;
  onDone: (saved?: Filament) => void;
}) {
  const qc = useQueryClient();
  const materials = useMaterials();
  const form = useForm<In, unknown, Out>({
    resolver: zodResolver(filamentSchema),
    defaultValues: {
      name: filament?.name ?? '',
      manufacturer: filament?.manufacturer ?? '',
      brand: filament?.brand ?? '',
      materialId: filament?.materialId ?? '',
      colorName: filament?.colorName ?? '',
      colorHex: filament?.colorHex ?? '',
      diameterMm: toInput(filament?.diameterMm ?? '1.75'),
      spoolPrice: toMoneyInput(filament?.spoolPrice),
      netWeightKg: toInput(filament?.netWeightKg ?? '1'),
      density: toInput(filament?.density),
      nozzleTempMin: toInput(filament?.nozzleTempMin),
      nozzleTempMax: toInput(filament?.nozzleTempMax),
      bedTempMin: toInput(filament?.bedTempMin),
      bedTempMax: toInput(filament?.bedTempMax),
      manualLengthM: toInput(filament?.manualLengthM),
      manualPricePerKg: toInput(filament?.manualPricePerKg),
      supplierName: filament?.supplierName ?? '',
      purchaseUrl: filament?.purchaseUrl ?? '',
      notes: filament?.notes ?? '',
    },
  });
  const v = form.watch();
  const material = materials.data?.find((m) => m.id === v.materialId);
  const perKg = tryCalc(() => filamentPricePerKg(num(v.spoolPrice), num(v.netWeightKg)));
  const density = tryCalc(() => optNum(v.density)) ?? material?.defaultDensity ?? null;
  const length = tryCalc(() =>
    density ? filamentSpoolLengthM(num(v.netWeightKg), density, num(v.diameterMm)) : null,
  );

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      const saved = filament
        ? await http.put<Filament>(`/filaments/${filament.id}`, values)
        : await http.post<Filament>('/filaments', values);
      await Promise.all(
        ['filaments', ...COST_DEPENDENTS].map((k) => qc.invalidateQueries({ queryKey: [k] })),
      );
      toast.success(filament ? 'Filamento atualizado.' : 'Filamento cadastrado.');
      onDone(saved);
    } catch (err) {
      handleFormError(form, err);
    }
  });
  const e = form.formState.errors;
  const dec = (name: keyof In, label: string, hint?: string, required?: boolean) => (
    <Field label={label} error={e[name]?.message} hint={hint} required={required}>
      {(p) => <Input {...p} inputMode="decimal" {...form.register(name)} />}
    </Field>
  );

  return (
    <form onSubmit={onSubmit} className="grid gap-6" noValidate>
      <DialogHeader>
        <DialogTitle>{filament ? 'Editar filamento' : 'Novo filamento'}</DialogTitle>
      </DialogHeader>
      <FormSection title="Identificação">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nome" error={e.name?.message} required className="sm:col-span-2">
            {(p) => <Input {...p} placeholder="Ex.: PLA Preto Fosco" {...form.register('name')} />}
          </Field>
          <Field label="Material" error={e.materialId?.message} required>
            {(p) => (
              <NativeSelect {...p} {...form.register('materialId')}>
                <option value="">Selecione…</option>
                {materials.data?.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </NativeSelect>
            )}
          </Field>
          <Field label="Fabricante" error={e.manufacturer?.message}>
            {(p) => <Input {...p} {...form.register('manufacturer')} />}
          </Field>
          <Field label="Marca / linha" error={e.brand?.message}>
            {(p) => <Input {...p} {...form.register('brand')} />}
          </Field>
          <Field label="Cor" error={e.colorName?.message ?? e.colorHex?.message}>
            {(p) => (
              <div className="flex gap-2">
                <Input {...p} placeholder="Ex.: Preto" {...form.register('colorName')} />
                <input
                  type="color"
                  aria-label="Amostra da cor"
                  className="h-9 w-12 shrink-0 cursor-pointer rounded-md border bg-card p-1"
                  value={typeof v.colorHex === 'string' && v.colorHex ? v.colorHex : '#000000'}
                  onChange={(ev) =>
                    form.setValue('colorHex', ev.target.value, { shouldDirty: true })
                  }
                />
              </div>
            )}
          </Field>
        </div>
      </FormSection>
      <FormSection title="Rolo e preço">
        <div className="grid gap-4 sm:grid-cols-3">
          {dec('spoolPrice', 'Preço do rolo (R$)', undefined, true)}
          {dec('netWeightKg', 'Peso líquido (kg)', undefined, true)}
          {dec('diameterMm', 'Diâmetro (mm)', undefined, true)}
          {dec(
            'density',
            'Densidade (g/cm³)',
            material?.defaultDensity
              ? `Vazio usa ${toInput(material.defaultDensity)} do material.`
              : undefined,
          )}
          {dec('manualLengthM', 'Comprimento informado (m)', 'Se a embalagem informar.')}
          {dec('manualPricePerKg', 'Preço manual por kg (R$)', 'Substitui a média das compras.')}
        </div>
        <dl className="grid grid-cols-3 gap-4 rounded-lg bg-muted/60 p-3 text-sm">
          <Stat label="Preço por kg (rolo)" value={formatMoney(perKg?.toString())} />
          <Stat
            label="Preço por grama"
            value={formatUnitCost(perKg ? filamentPricePerGram(perKg).toString() : null)}
          />
          <Stat
            label="Comprimento estimado"
            value={length ? `${formatNumber(length.toString(), 0)} m` : '—'}
          />
        </dl>
      </FormSection>
      <FormSection title="Temperaturas (°C)">
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          {dec('nozzleTempMin', 'Bico mín.')}
          {dec('nozzleTempMax', 'Bico máx.')}
          {dec('bedTempMin', 'Mesa mín.')}
          {dec('bedTempMax', 'Mesa máx.')}
        </div>
      </FormSection>
      <FormSection title="Compra e observações">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Fornecedor" error={e.supplierName?.message}>
            {(p) => <Input {...p} {...form.register('supplierName')} />}
          </Field>
          <Field label="Link de compra" error={e.purchaseUrl?.message}>
            {(p) => (
              <Input {...p} type="url" placeholder="https://" {...form.register('purchaseUrl')} />
            )}
          </Field>
          <Field label="Observações" error={e.notes?.message} className="sm:col-span-2">
            {(p) => <Textarea {...p} rows={2} {...form.register('notes')} />}
          </Field>
        </div>
      </FormSection>
      <DialogFooter>
        <Button type="submit" disabled={form.formState.isSubmitting}>
          Salvar
        </Button>
      </DialogFooter>
    </form>
  );
}
