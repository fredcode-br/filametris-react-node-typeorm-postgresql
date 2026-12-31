import { zodResolver } from '@hookform/resolvers/zod';
import {
  FIXED_COST_SCOPES,
  PRICING_PROFILE_KINDS,
  ROUNDING_MODES,
  UNIT_DIMENSIONS,
  filamentMaterialSchema,
  pricingProfileSchema,
  pricingSettingsSchema,
  unitSchema,
} from '@filametris/shared';
import { useQueryClient } from '@tanstack/react-query';
import { Archive, ArchiveRestore, Pencil, Plus, Star, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useSearchParams } from 'react-router';
import { toast } from 'sonner';
import type { z } from 'zod';
import { CategoriesManager } from '@/components/categories-manager';
import { ColorsManager } from '@/components/colors-manager';
import { useConfirm } from '@/components/confirm';
import { Field, handleFormError } from '@/components/form';
import { ArchivedToggle } from '@/components/list-controls';
import { EmptyState, ErrorState, LoadingRows, PageHeader } from '@/components/page';
import { RowActions } from '@/components/row-actions';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Checkbox, Input, NativeSelect, Textarea } from '@/components/ui/input';
import { TBody, TD, TH, THead, TR, Table } from '@/components/ui/misc';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { http } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { formatMoney, formatPercent, toInput, toMoneyInput } from '@/lib/format';
import {
  FIXED_SCOPE_LABELS,
  PROFILE_KIND_LABELS,
  ROUNDING_LABELS,
  UNIT_DIMENSION_LABELS,
} from '@/lib/labels';
import {
  COST_DEPENDENTS,
  useAction,
  useMaterials,
  usePricingProfiles,
  useSettings,
  useUnits,
} from '@/lib/queries';
import { SalesChannelSection } from './sales-channel-section';
import { SALES_CHANNELS } from './sales-channels';
import type { FilamentMaterial, PricingProfile, PricingSettings, Unit } from '@/lib/types';

const TABS = ['params', 'profiles', 'units', 'materials', 'categories', 'integracoes'];

export default function SettingsPage() {
  const [params, setParams] = useSearchParams();
  const tab = params.get('aba') ?? '';
  return (
    <>
      <PageHeader
        title="Configurações"
        description="Parâmetros de cálculo, perfis de venda, unidades, materiais, categorias e integrações."
      />
      <Tabs
        value={TABS.includes(tab) ? tab : 'params'}
        onValueChange={(aba) => setParams({ aba }, { replace: true })}
      >
        <TabsList>
          <TabsTrigger value="params">Parâmetros</TabsTrigger>
          <TabsTrigger value="profiles">Perfis de venda</TabsTrigger>
          <TabsTrigger value="units">Unidades</TabsTrigger>
          <TabsTrigger value="materials">Materiais</TabsTrigger>
          <TabsTrigger value="categories">Categorias e cores</TabsTrigger>
          <TabsTrigger value="integracoes">Integrações</TabsTrigger>
        </TabsList>
        <TabsContent value="integracoes">
          <div className="grid gap-6">
            {SALES_CHANNELS.map((channel) => (
              <SalesChannelSection key={channel.key} channel={channel} />
            ))}
          </div>
        </TabsContent>
        <TabsContent value="params">
          <ParametersTab />
        </TabsContent>
        <TabsContent value="profiles">
          <ProfilesTab />
        </TabsContent>
        <TabsContent value="units">
          <UnitsTab />
        </TabsContent>
        <TabsContent value="materials">
          <MaterialsTab />
        </TabsContent>
        <TabsContent value="categories" className="grid items-start gap-8 lg:grid-cols-2">
          <CategoriesManager resource="expense-categories" withSubcategories title="Despesas" />
          <CategoriesManager resource="product-categories" withSubcategories title="Produtos" />
          <CategoriesManager
            resource="supply-categories"
            withSubcategories={false}
            title="Insumos"
          />
          <ColorsManager />
        </TabsContent>
      </Tabs>
    </>
  );
}

// ─── Parameters ──────────────────────────────────────────────────────────────

type SettingsIn = z.input<typeof pricingSettingsSchema>;
type SettingsOut = z.output<typeof pricingSettingsSchema>;

function ParametersTab() {
  const { data, error, refetch } = useSettings();
  const profiles = usePricingProfiles();
  if (error) return <ErrorState error={error} onRetry={() => void refetch()} />;
  if (!data || !profiles.data) return <LoadingRows rows={6} />;
  return <ParametersForm settings={data} profiles={profiles.data} />;
}

function ParametersForm({
  settings,
  profiles,
}: {
  settings: PricingSettings;
  profiles: PricingProfile[];
}) {
  const qc = useQueryClient();
  const { organization } = useAuth();
  const canEdit = organization?.role === 'owner' || organization?.role === 'admin';
  const form = useForm<SettingsIn, unknown, SettingsOut>({
    resolver: zodResolver(pricingSettingsSchema),
    defaultValues: {
      energyCostPerKwh: toInput(settings.energyCostPerKwh),
      laborCostPerHour: toMoneyInput(settings.laborCostPerHour),
      failureRatePct: toInput(settings.failureRatePct),
      baseMarginPct: toInput(settings.baseMarginPct),
      salesTaxPct: toInput(settings.salesTaxPct),
      additionalCostPerUnit: toMoneyInput(settings.additionalCostPerUnit),
      roundingMode: settings.roundingMode as SettingsIn['roundingMode'],
      defaultDirectProfileId: settings.defaultDirectProfileId ?? '',
      defaultMarketplaceProfileId: settings.defaultMarketplaceProfileId ?? '',
    },
  });
  const onSubmit = form.handleSubmit(async (values) => {
    try {
      await http.put('/settings', values);
      await Promise.all(
        ['settings', ...COST_DEPENDENTS].map((k) => qc.invalidateQueries({ queryKey: [k] })),
      );
      form.reset(form.getValues());
      toast.success('Parâmetros salvos. Novos cálculos já usam esses valores.');
    } catch (err) {
      handleFormError(form, err);
    }
  });
  const e = form.formState.errors;
  const active = profiles.filter((p) => p.isActive);

  return (
    <form onSubmit={onSubmit} noValidate>
      <fieldset disabled={!canEdit} className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Custos de produção</CardTitle>
            <CardDescription>Valores padrão; cada projeto pode sobrescrever.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Energia (R$ por kWh)"
              error={e.energyCostPerKwh?.message}
              required
              hint="Veja na sua conta de luz, com impostos."
            >
              {(p) => <Input {...p} inputMode="decimal" {...form.register('energyCostPerKwh')} />}
            </Field>
            <Field label="Mão de obra (R$ por hora)" error={e.laborCostPerHour?.message} required>
              {(p) => <Input {...p} inputMode="decimal" {...form.register('laborCostPerHour')} />}
            </Field>
            <Field
              label="Taxa de falha (%)"
              error={e.failureRatePct?.message}
              required
              hint="Aplicada só sobre o custo de impressão."
            >
              {(p) => <Input {...p} inputMode="decimal" {...form.register('failureRatePct')} />}
            </Field>
            <Field
              label="Custo adicional por unidade (R$)"
              error={e.additionalCostPerUnit?.message}
              required
            >
              {(p) => (
                <Input {...p} inputMode="decimal" {...form.register('additionalCostPerUnit')} />
              )}
            </Field>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Precificação</CardTitle>
            <CardDescription>Margem e impostos sobre o preço de venda.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Margem desejada (%)"
              error={e.baseMarginPct?.message}
              required
              hint="Lucro sobre o preço de venda."
            >
              {(p) => <Input {...p} inputMode="decimal" {...form.register('baseMarginPct')} />}
            </Field>
            <Field
              label="Impostos sobre a venda (%)"
              error={e.salesTaxPct?.message}
              required
              hint="Ex.: Simples Nacional."
            >
              {(p) => <Input {...p} inputMode="decimal" {...form.register('salesTaxPct')} />}
            </Field>
            <Field
              label="Arredondamento do preço"
              error={e.roundingMode?.message}
              className="sm:col-span-2"
            >
              {(p) => (
                <NativeSelect {...p} {...form.register('roundingMode')}>
                  {ROUNDING_MODES.map((m) => (
                    <option key={m} value={m}>
                      {ROUNDING_LABELS[m]}
                    </option>
                  ))}
                </NativeSelect>
              )}
            </Field>
            <Field label="Perfil padrão de venda direta" error={e.defaultDirectProfileId?.message}>
              {(p) => (
                <NativeSelect {...p} {...form.register('defaultDirectProfileId')}>
                  <option value="">—</option>
                  {active.map((pr) => (
                    <option key={pr.id} value={pr.id}>
                      {pr.name}
                    </option>
                  ))}
                </NativeSelect>
              )}
            </Field>
            <Field
              label="Perfil padrão de marketplace"
              error={e.defaultMarketplaceProfileId?.message}
            >
              {(p) => (
                <NativeSelect {...p} {...form.register('defaultMarketplaceProfileId')}>
                  <option value="">—</option>
                  {active.map((pr) => (
                    <option key={pr.id} value={pr.id}>
                      {pr.name}
                    </option>
                  ))}
                </NativeSelect>
              )}
            </Field>
          </CardContent>
        </Card>
      </fieldset>
      <div className="mt-6 flex items-center gap-3">
        <Button
          type="submit"
          disabled={!canEdit || form.formState.isSubmitting || !form.formState.isDirty}
        >
          Salvar parâmetros
        </Button>
        {!canEdit && (
          <p className="text-sm text-muted-foreground">
            Só o dono ou administradores podem alterar.
          </p>
        )}
      </div>
    </form>
  );
}

// ─── Pricing profiles ────────────────────────────────────────────────────────

type ProfileIn = z.input<typeof pricingProfileSchema>;
type ProfileOut = z.output<typeof pricingProfileSchema>;

function ProfilesTab() {
  const { data, isLoading } = usePricingProfiles();
  const settings = useSettings();
  const confirm = useConfirm();
  const [editing, setEditing] = useState<PricingProfile | 'new' | null>(null);
  const del = useAction((id: string) => http.delete(`/pricing-profiles/${id}`), {
    invalidate: ['pricing-profiles', 'reference-data'],
    success: 'Perfil excluído.',
  });
  const defaults = [
    settings.data?.defaultDirectProfileId,
    settings.data?.defaultMarketplaceProfileId,
  ];

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="max-w-2xl text-sm text-muted-foreground">
          Cada perfil representa um canal de venda com suas taxas. O preço sugerido é calculado para
          todos os perfis ativos.
        </p>
        <Button size="sm" onClick={() => setEditing('new')}>
          <Plus /> Novo perfil
        </Button>
      </div>
      {isLoading ? (
        <LoadingRows />
      ) : !data?.length ? (
        <EmptyState title="Nenhum perfil de venda" />
      ) : (
        <Card>
          <Table stack>
            <THead>
              <TR>
                <TH>Perfil</TH>
                <TH>Tipo</TH>
                <TH className="text-right">Comissão</TH>
                <TH className="text-right">Taxa fixa</TH>
                <TH className="text-right">Frete</TH>
                <TH className="text-right">Margem</TH>
                <TH />
              </TR>
            </THead>
            <TBody>
              {data.map((p) => (
                <TR key={p.id}>
                  <TD>
                    <div className="flex items-center gap-2 font-medium">
                      {p.name}
                      {defaults.includes(p.id) && (
                        <Star className="size-3.5 fill-warning text-warning" aria-label="Padrão" />
                      )}
                      {!p.isActive && <Badge variant="outline">Inativo</Badge>}
                    </div>
                  </TD>
                  <TD label="Tipo">{PROFILE_KIND_LABELS[p.kind]}</TD>
                  <TD label="Comissão" className="tabular text-right">
                    {formatPercent(p.feePct)}
                  </TD>
                  <TD label="Taxa fixa" className="tabular text-right">
                    {formatMoney(p.fixedFee)}{' '}
                    <span className="text-xs text-muted-foreground">
                      /{p.fixedFeeScope === 'order' ? 'pedido' : 'un.'}
                    </span>
                  </TD>
                  <TD label="Frete" className="tabular text-right">
                    {formatMoney(p.sellerShippingCost)}
                  </TD>
                  <TD label="Margem" className="tabular text-right">
                    {p.marginPct ? (
                      formatPercent(p.marginPct)
                    ) : (
                      <span className="text-muted-foreground">padrão</span>
                    )}
                  </TD>
                  <TD className="text-right">
                    <RowActions
                      actions={[
                        { label: 'Editar', icon: Pencil, onSelect: () => setEditing(p) },
                        {
                          label: 'Excluir',
                          icon: Trash2,
                          destructive: true,
                          separatorBefore: true,
                          onSelect: async () => {
                            if (
                              await confirm({
                                title: `Excluir o perfil "${p.name}"?`,
                                description:
                                  'Perfis usados em projetos não podem ser excluídos; desative-os.',
                                confirmLabel: 'Excluir',
                                destructive: true,
                              })
                            )
                              del.mutate(p.id);
                          },
                        },
                      ]}
                    />
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </Card>
      )}
      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-w-2xl">
          {editing && (
            <ProfileForm
              key={editing === 'new' ? 'new' : editing.id}
              profile={editing === 'new' ? null : editing}
              onDone={() => setEditing(null)}
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function ProfileForm({ profile, onDone }: { profile: PricingProfile | null; onDone: () => void }) {
  const qc = useQueryClient();
  const form = useForm<ProfileIn, unknown, ProfileOut>({
    resolver: zodResolver(pricingProfileSchema),
    defaultValues: {
      name: profile?.name ?? '',
      kind: profile?.kind ?? 'marketplace',
      feePct: toInput(profile?.feePct ?? '0'),
      fixedFee: toMoneyInput(profile?.fixedFee ?? '0'),
      fixedFeeScope: profile?.fixedFeeScope ?? 'unit',
      taxPct: toInput(profile?.taxPct),
      marginPct: toInput(profile?.marginPct),
      sellerShippingCost: toMoneyInput(profile?.sellerShippingCost ?? '0'),
      shippingScope: profile?.shippingScope ?? 'order',
      otherFixedCosts: toMoneyInput(profile?.otherFixedCosts ?? '0'),
      otherFixedCostsScope: profile?.otherFixedCostsScope ?? 'unit',
      notes: profile?.notes ?? '',
      isActive: profile?.isActive ?? true,
    },
  });
  const onSubmit = form.handleSubmit(async (values) => {
    try {
      if (profile) await http.put(`/pricing-profiles/${profile.id}`, values);
      else await http.post('/pricing-profiles', values);
      await Promise.all(
        ['pricing-profiles', 'reference-data', 'settings'].map((k) =>
          qc.invalidateQueries({ queryKey: [k] }),
        ),
      );
      toast.success('Perfil salvo.');
      onDone();
    } catch (err) {
      handleFormError(form, err);
    }
  });
  const e = form.formState.errors;
  const scopeSelect = (name: 'fixedFeeScope' | 'shippingScope' | 'otherFixedCostsScope') => (
    <NativeSelect aria-label="Base" className="w-36" {...form.register(name)}>
      {FIXED_COST_SCOPES.map((s) => (
        <option key={s} value={s}>
          {FIXED_SCOPE_LABELS[s]}
        </option>
      ))}
    </NativeSelect>
  );

  return (
    <form onSubmit={onSubmit} className="grid gap-4" noValidate>
      <DialogHeader>
        <DialogTitle>{profile ? 'Editar perfil de venda' : 'Novo perfil de venda'}</DialogTitle>
      </DialogHeader>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Nome" error={e.name?.message} required>
          {(p) => (
            <Input {...p} placeholder="Ex.: Shopee, Mercado Livre" {...form.register('name')} />
          )}
        </Field>
        <Field label="Tipo" error={e.kind?.message}>
          {(p) => (
            <NativeSelect {...p} {...form.register('kind')}>
              {PRICING_PROFILE_KINDS.map((k) => (
                <option key={k} value={k}>
                  {PROFILE_KIND_LABELS[k]}
                </option>
              ))}
            </NativeSelect>
          )}
        </Field>
        <Field label="Comissão / taxa da maquininha (%)" error={e.feePct?.message} required>
          {(p) => <Input {...p} inputMode="decimal" {...form.register('feePct')} />}
        </Field>
        <Field label="Taxa fixa (R$)" error={e.fixedFee?.message} required>
          {(p) => (
            <div className="flex gap-2">
              <Input {...p} inputMode="decimal" {...form.register('fixedFee')} />
              {scopeSelect('fixedFeeScope')}
            </div>
          )}
        </Field>
        <Field label="Frete pago pelo vendedor (R$)" error={e.sellerShippingCost?.message} required>
          {(p) => (
            <div className="flex gap-2">
              <Input {...p} inputMode="decimal" {...form.register('sellerShippingCost')} />
              {scopeSelect('shippingScope')}
            </div>
          )}
        </Field>
        <Field label="Outros custos fixos (R$)" error={e.otherFixedCosts?.message} required>
          {(p) => (
            <div className="flex gap-2">
              <Input {...p} inputMode="decimal" {...form.register('otherFixedCosts')} />
              {scopeSelect('otherFixedCostsScope')}
            </div>
          )}
        </Field>
        <Field
          label="Impostos (%)"
          error={e.taxPct?.message}
          hint="Vazio usa o valor dos parâmetros."
        >
          {(p) => <Input {...p} inputMode="decimal" {...form.register('taxPct')} />}
        </Field>
        <Field
          label="Margem desejada (%)"
          error={e.marginPct?.message}
          hint="Vazio usa a margem padrão."
        >
          {(p) => <Input {...p} inputMode="decimal" {...form.register('marginPct')} />}
        </Field>
        <Field label="Observações" error={e.notes?.message} className="sm:col-span-2">
          {(p) => <Textarea {...p} rows={2} {...form.register('notes')} />}
        </Field>
        <label className="flex items-center gap-2 text-sm">
          <Checkbox {...form.register('isActive')} /> Perfil ativo
        </label>
      </div>
      <DialogFooter>
        <Button type="submit" disabled={form.formState.isSubmitting}>
          Salvar
        </Button>
      </DialogFooter>
    </form>
  );
}

// ─── Units ───────────────────────────────────────────────────────────────────

type UnitIn = z.input<typeof unitSchema>;
type UnitOut = z.output<typeof unitSchema>;

function UnitsTab() {
  const [showArchived, setShowArchived] = useState(false);
  const { data, isLoading } = useUnits(showArchived);
  const [editing, setEditing] = useState<Unit | 'new' | null>(null);
  const archive = useAction(
    ({ id, archived }: { id: string; archived: boolean }) =>
      http.post(`/units/${id}/${archived ? 'archive' : 'restore'}`),
    { invalidate: ['units'], success: 'Unidade atualizada.' },
  );
  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="max-w-2xl text-sm text-muted-foreground">
          Unidades da mesma dimensão são convertidas automaticamente (ex.: g ↔ kg). As unidades do
          sistema não podem ser alteradas.
        </p>
        <div className="flex items-center gap-3">
          <ArchivedToggle
            checked={showArchived}
            onChange={setShowArchived}
            label="Incluir arquivadas"
          />
          <Button size="sm" onClick={() => setEditing('new')}>
            <Plus /> Nova unidade
          </Button>
        </div>
      </div>
      {isLoading ? (
        <LoadingRows />
      ) : (
        <Card>
          <Table stack>
            <THead>
              <TR>
                <TH>Sigla</TH>
                <TH>Nome</TH>
                <TH>Dimensão</TH>
                <TH className="text-right">Fator para a base</TH>
                <TH />
              </TR>
            </THead>
            <TBody>
              {data?.map((u) => (
                <TR key={u.id}>
                  <TD className="font-medium">{u.code}</TD>
                  <TD label="Nome">
                    {u.name} {!u.organizationId && <Badge variant="secondary">Sistema</Badge>}{' '}
                    {u.archivedAt && <Badge variant="outline">Arquivada</Badge>}
                  </TD>
                  <TD label="Dimensão">{UNIT_DIMENSION_LABELS[u.dimension]}</TD>
                  <TD label="Fator para a base" className="tabular text-right">
                    {toInput(u.factorToBase)}
                  </TD>
                  <TD className="text-right">
                    {u.organizationId && (
                      <RowActions
                        actions={[
                          { label: 'Editar', icon: Pencil, onSelect: () => setEditing(u) },
                          {
                            label: 'Arquivar',
                            icon: Archive,
                            hidden: !!u.archivedAt,
                            onSelect: () => archive.mutate({ id: u.id, archived: true }),
                          },
                          {
                            label: 'Restaurar',
                            icon: ArchiveRestore,
                            hidden: !u.archivedAt,
                            onSelect: () => archive.mutate({ id: u.id, archived: false }),
                          },
                        ]}
                      />
                    )}
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </Card>
      )}
      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-w-md">
          {editing && (
            <UnitForm
              key={editing === 'new' ? 'new' : editing.id}
              unit={editing === 'new' ? null : editing}
              onDone={() => setEditing(null)}
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function UnitForm({ unit, onDone }: { unit: Unit | null; onDone: () => void }) {
  const qc = useQueryClient();
  const form = useForm<UnitIn, unknown, UnitOut>({
    resolver: zodResolver(unitSchema),
    defaultValues: {
      code: unit?.code ?? '',
      name: unit?.name ?? '',
      dimension: (unit?.dimension as UnitIn['dimension']) ?? 'custom',
      factorToBase: toInput(unit?.factorToBase ?? '1'),
    },
  });
  const dimension = form.watch('dimension');
  const onSubmit = form.handleSubmit(async (values) => {
    try {
      if (unit) await http.put(`/units/${unit.id}`, values);
      else await http.post('/units', values);
      await qc.invalidateQueries({ queryKey: ['units'] });
      toast.success('Unidade salva.');
      onDone();
    } catch (err) {
      handleFormError(form, err);
    }
  });
  const e = form.formState.errors;
  const base: Record<string, string> = { count: 'un', mass: 'g', length: 'm', volume: 'ml' };
  return (
    <form onSubmit={onSubmit} className="grid gap-4" noValidate>
      <DialogHeader>
        <DialogTitle>{unit ? 'Editar unidade' : 'Nova unidade'}</DialogTitle>
      </DialogHeader>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Sigla" error={e.code?.message} required>
          {(p) => <Input {...p} placeholder="Ex.: rolo, par, cx" {...form.register('code')} />}
        </Field>
        <Field label="Nome" error={e.name?.message} required>
          {(p) => <Input {...p} {...form.register('name')} />}
        </Field>
        <Field label="Dimensão" error={e.dimension?.message}>
          {(p) => (
            <NativeSelect {...p} {...form.register('dimension')}>
              {UNIT_DIMENSIONS.map((d) => (
                <option key={d} value={d}>
                  {UNIT_DIMENSION_LABELS[d]}
                </option>
              ))}
            </NativeSelect>
          )}
        </Field>
        <Field
          label="Fator para a base"
          error={e.factorToBase?.message}
          hint={
            dimension === 'custom'
              ? 'Unidades personalizadas não convertem para outras.'
              : `Quantos ${base[dimension]} cabem em 1 desta unidade.`
          }
        >
          {(p) => (
            <Input
              {...p}
              inputMode="decimal"
              disabled={dimension === 'custom'}
              {...form.register('factorToBase')}
            />
          )}
        </Field>
      </div>
      <DialogFooter>
        <Button type="submit" disabled={form.formState.isSubmitting}>
          Salvar
        </Button>
      </DialogFooter>
    </form>
  );
}

// ─── Filament materials ──────────────────────────────────────────────────────

type MaterialIn = z.input<typeof filamentMaterialSchema>;
type MaterialOut = z.output<typeof filamentMaterialSchema>;

function MaterialsTab() {
  const [showArchived, setShowArchived] = useState(false);
  const { data, isLoading } = useMaterials(showArchived);
  const [editing, setEditing] = useState<FilamentMaterial | 'new' | null>(null);
  const archive = useAction(
    ({ id, archived }: { id: string; archived: boolean }) =>
      http.post(`/filament-materials/${id}/${archived ? 'archive' : 'restore'}`),
    { invalidate: ['filament-materials'], success: 'Material atualizado.' },
  );
  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="max-w-2xl text-sm text-muted-foreground">
          A densidade padrão é usada para estimar o comprimento do rolo quando o filamento não
          informa a sua.
        </p>
        <div className="flex items-center gap-3">
          <ArchivedToggle
            checked={showArchived}
            onChange={setShowArchived}
            label="Incluir arquivados"
          />
          <Button size="sm" onClick={() => setEditing('new')}>
            <Plus /> Novo material
          </Button>
        </div>
      </div>
      {isLoading ? (
        <LoadingRows />
      ) : (
        <Card>
          <Table>
            <THead>
              <TR>
                <TH>Material</TH>
                <TH className="text-right">Densidade (g/cm³)</TH>
                <TH />
              </TR>
            </THead>
            <TBody>
              {data?.map((m) => (
                <TR key={m.id}>
                  <TD className="font-medium">
                    {m.name} {m.isSystem && <Badge variant="secondary">Padrão</Badge>}{' '}
                    {m.archivedAt && <Badge variant="outline">Arquivado</Badge>}
                  </TD>
                  <TD className="tabular text-right">{toInput(m.defaultDensity) || '—'}</TD>
                  <TD className="text-right">
                    <RowActions
                      actions={[
                        { label: 'Editar', icon: Pencil, onSelect: () => setEditing(m) },
                        {
                          label: 'Arquivar',
                          icon: Archive,
                          hidden: !!m.archivedAt,
                          onSelect: () => archive.mutate({ id: m.id, archived: true }),
                        },
                        {
                          label: 'Restaurar',
                          icon: ArchiveRestore,
                          hidden: !m.archivedAt,
                          onSelect: () => archive.mutate({ id: m.id, archived: false }),
                        },
                      ]}
                    />
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </Card>
      )}
      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-w-md">
          {editing && (
            <MaterialForm
              key={editing === 'new' ? 'new' : editing.id}
              material={editing === 'new' ? null : editing}
              onDone={() => setEditing(null)}
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function MaterialForm({
  material,
  onDone,
}: {
  material: FilamentMaterial | null;
  onDone: () => void;
}) {
  const qc = useQueryClient();
  const form = useForm<MaterialIn, unknown, MaterialOut>({
    resolver: zodResolver(filamentMaterialSchema),
    defaultValues: {
      name: material?.name ?? '',
      defaultDensity: toInput(material?.defaultDensity),
    },
  });
  const onSubmit = form.handleSubmit(async (values) => {
    try {
      if (material) await http.put(`/filament-materials/${material.id}`, values);
      else await http.post('/filament-materials', values);
      await qc.invalidateQueries({ queryKey: ['filament-materials'] });
      await qc.invalidateQueries({ queryKey: ['filaments'] });
      toast.success('Material salvo.');
      onDone();
    } catch (err) {
      handleFormError(form, err);
    }
  });
  const e = form.formState.errors;
  return (
    <form onSubmit={onSubmit} className="grid gap-4" noValidate>
      <DialogHeader>
        <DialogTitle>{material ? 'Editar material' : 'Novo material'}</DialogTitle>
      </DialogHeader>
      <Field label="Nome" error={e.name?.message} required>
        {(p) => <Input {...p} placeholder="Ex.: PLA Silk" {...form.register('name')} />}
      </Field>
      <Field label="Densidade padrão (g/cm³)" error={e.defaultDensity?.message}>
        {(p) => (
          <Input
            {...p}
            inputMode="decimal"
            placeholder="1,24"
            {...form.register('defaultDensity')}
          />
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
