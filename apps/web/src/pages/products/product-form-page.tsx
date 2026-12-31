import { zodResolver } from '@hookform/resolvers/zod';
import { COMMERCIAL_USE, PRODUCT_STATUSES, formatSku, productSchema } from '@filametris/shared';
import { useQueryClient } from '@tanstack/react-query';
import { Plus, X } from 'lucide-react';
import { useFieldArray, useForm } from 'react-hook-form';
import { useNavigate, useParams } from 'react-router';
import { toast } from 'sonner';
import type { z } from 'zod';
import { BackLink } from '@/components/back-link';
import { CategoryFields } from '@/components/category-select';
import { Field, FormSection, fieldError, handleFormError } from '@/components/form';
import { ErrorState, LoadingRows, PageHeader } from '@/components/page';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Checkbox, Input, NativeSelect, Textarea } from '@/components/ui/input';
import { http } from '@/lib/api';
import { toInput } from '@/lib/format';
import { COMMERCIAL_USE_LABELS, PRODUCT_STATUS } from '@/lib/labels';
import {
  useDetail,
  useProductCategories,
  useProductColors,
  useProductOptions,
} from '@/lib/queries';
import type { Category, Product, ProductColor } from '@/lib/types';

type In = z.input<typeof productSchema>;
type Out = z.output<typeof productSchema>;

export default function ProductFormPage() {
  const { id } = useParams();
  const { data, isLoading, error, refetch } = useDetail<Product>('products', id);
  if (id && error) return <ErrorState error={error} onRetry={() => void refetch()} />;
  if (id && (isLoading || !data)) return <LoadingRows rows={8} />;
  return <ProductForm product={id ? data! : null} />;
}

function ProductForm({ product }: { product: Product | null }) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const categories = useProductCategories();
  const products = useProductOptions();
  const colors = useProductColors();
  const form = useForm<In, unknown, Out>({
    resolver: zodResolver(productSchema),
    defaultValues: {
      name: product?.name ?? '',
      description: product?.description ?? '',
      categoryId: product?.categoryId ?? '',
      subcategoryId: product?.subcategoryId ?? '',
      colorId: product?.colorId ?? '',
      isKit: product?.isKit ?? false,
      piecesPerUnit: product?.piecesPerUnit ?? 1,
      stockQuantity: Math.max(0, product?.stockQuantity ?? 0),
      minStock: product?.minStock ?? 0,
      modelUrl: product?.modelUrl ?? '',
      modelAuthor: product?.modelAuthor ?? '',
      licenseType: product?.licenseType ?? '',
      commercialUse: (product?.commercialUse as In['commercialUse']) ?? 'unknown',
      licenseNotes: product?.licenseNotes ?? '',
      listingUrl: product?.listingUrl ?? '',
      notes: product?.notes ?? '',
      status: (product?.status as In['status']) ?? 'active',
      components:
        product?.components?.map((c) => ({
          name: c.name,
          quantity: toInput(c.quantity),
          componentProductId: c.componentProductId ?? '',
          notes: c.notes ?? '',
        })) ?? [],
    },
  });
  const components = useFieldArray({ control: form.control, name: 'components' });
  const isKit = form.watch('isKit');
  const categoryId = form.watch('categoryId');
  const colorId = form.watch('colorId');
  const category = (categories.data ?? []).find((c) => c.id === categoryId);
  const color = (colors.data ?? []).find((c) => c.id === colorId);
  // Archived color still shown when the product uses it.
  const colorOptions = [
    ...(colors.data ?? []),
    ...(product?.color && !colors.data?.some((c) => c.id === product.colorId)
      ? [product.color]
      : []),
  ];
  const sku = skuPreview(product, category, color);

  // Read during render: react-hook-form only tracks form state that is subscribed.
  const stockChanged = !!form.formState.dirtyFields.stockQuantity;
  const onSubmit = form.handleSubmit(async (values) => {
    try {
      const body = {
        ...values,
        components: values.isKit ? values.components : [],
        // Untouched stock is not sent: a sale may have changed it since the page was opened.
        stockQuantity: !product || stockChanged ? values.stockQuantity : undefined,
      };
      const saved = product
        ? await http.put<Product>(`/products/${product.id}`, body)
        : await http.post<Product>('/products', body);
      await qc.invalidateQueries({ queryKey: ['products'] });
      toast.success(
        product
          ? 'Produto atualizado.'
          : 'Produto cadastrado. Agora você pode adicionar imagens e arquivos.',
      );
      navigate(`/produtos/${saved.id}`);
    } catch (err) {
      handleFormError(form, err);
    }
  });
  const e = form.formState.errors;

  return (
    <>
      <PageHeader
        back={
          <BackLink
            to={product ? `/produtos/${product.id}` : '/produtos'}
            label={product ? product.name : 'Produtos'}
          />
        }
        title={product ? 'Editar produto' : 'Novo produto'}
      />
      <form onSubmit={onSubmit} noValidate>
        <Card>
          <CardContent className="grid gap-8 pt-5">
            <FormSection title="Dados do produto">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <Field label="Nome" error={e.name?.message} required className="sm:col-span-2">
                  {(p) => <Input {...p} {...form.register('name')} />}
                </Field>
                <Field label="SKU" hint={sku.hint}>
                  {(p) => (
                    <Input
                      {...p}
                      className="font-mono"
                      value={sku.value}
                      placeholder="Escolha categoria e cor"
                      readOnly
                      tabIndex={-1}
                    />
                  )}
                </Field>
                <Field label="Status" error={e.status?.message}>
                  {(p) => (
                    <NativeSelect {...p} {...form.register('status')}>
                      {PRODUCT_STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {PRODUCT_STATUS[s]?.label}
                        </option>
                      ))}
                    </NativeSelect>
                  )}
                </Field>
                <CategoryFields form={form} categories={categories.data ?? []} requiredCategory />
                <Field label="Cor" error={e.colorId?.message} required>
                  {(p) => (
                    <div className="flex items-center gap-2">
                      <span
                        aria-hidden
                        className="size-5 shrink-0 rounded-full border"
                        style={{
                          background:
                            color?.hexColor ??
                            (color
                              ? 'conic-gradient(#e33,#fc3,#3c6,#39f,#c3f,#e33)'
                              : 'transparent'),
                        }}
                      />
                      <NativeSelect {...p} {...form.register('colorId')}>
                        <option value="">Selecione…</option>
                        {colorOptions.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name} ({c.code})
                          </option>
                        ))}
                      </NativeSelect>
                    </div>
                  )}
                </Field>
                <Field
                  label="Peças por unidade vendida"
                  error={e.piecesPerUnit?.message}
                  hint="Ex.: um par de brincos = 2 peças."
                >
                  {(p) => (
                    <Input {...p} type="number" min={1} {...form.register('piecesPerUnit')} />
                  )}
                </Field>
                <label className="flex items-center gap-2 self-end pb-2 text-sm">
                  <Checkbox {...form.register('isKit')} /> É um kit (composto por outros itens)
                </label>
                <Field
                  label="Descrição"
                  error={e.description?.message}
                  className="sm:col-span-2 lg:col-span-4"
                >
                  {(p) => <Textarea {...p} rows={3} {...form.register('description')} />}
                </Field>
              </div>
            </FormSection>
            <FormSection
              title="Estoque"
              description="Em unidades prontas para venda. Vendas e anúncios vinculados do Mercado Livre e da Shopee são atualizados automaticamente."
            >
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <Field
                  label="Quantidade atual"
                  error={e.stockQuantity?.message}
                  hint={
                    product && product.stockQuantity < 0
                      ? `Saldo atual: ${product.stockQuantity} (vendeu mais do que havia).`
                      : undefined
                  }
                >
                  {(p) => (
                    <Input
                      {...p}
                      type="number"
                      min={0}
                      inputMode="numeric"
                      {...form.register('stockQuantity')}
                    />
                  )}
                </Field>
                <Field
                  label="Quantidade mínima"
                  error={e.minStock?.message}
                  hint="Avisa quando o estoque ficar abaixo. 0 = sem aviso."
                >
                  {(p) => (
                    <Input
                      {...p}
                      type="number"
                      min={0}
                      inputMode="numeric"
                      {...form.register('minStock')}
                    />
                  )}
                </Field>
              </div>
            </FormSection>
            {isKit && (
              <FormSection
                title="Componentes do kit"
                description="Itens que formam o kit. Podem ser outros produtos cadastrados."
              >
                {fieldError(form, 'components') && (
                  <p className="text-sm text-destructive">{fieldError(form, 'components')}</p>
                )}
                <div className="grid gap-2">
                  {components.fields.map((f, i) => (
                    <div
                      key={f.id}
                      className="grid grid-cols-[1fr_auto] gap-2 rounded-lg border p-2 sm:grid-cols-[1fr_1fr_7rem_auto]"
                    >
                      <Input
                        aria-label="Nome do componente"
                        placeholder="Nome do componente"
                        aria-invalid={!!fieldError(form, `components.${i}.name`)}
                        {...form.register(`components.${i}.name`)}
                        className="col-span-2 sm:col-span-1"
                      />
                      <NativeSelect
                        aria-label="Produto cadastrado"
                        {...form.register(`components.${i}.componentProductId`, {
                          onChange: (ev) => {
                            const p = products.data?.find((x) => x.id === ev.target.value);
                            if (p && !form.getValues(`components.${i}.name`))
                              form.setValue(`components.${i}.name`, p.name);
                          },
                        })}
                      >
                        <option value="">Sem vínculo com produto</option>
                        {products.data
                          ?.filter((p) => p.id !== product?.id)
                          .map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name}
                            </option>
                          ))}
                      </NativeSelect>
                      <Input
                        aria-label="Quantidade"
                        inputMode="decimal"
                        placeholder="Qtd."
                        {...form.register(`components.${i}.quantity`)}
                      />
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => components.remove(i)}
                        aria-label="Remover componente"
                      >
                        <X />
                      </Button>
                    </div>
                  ))}
                  <div>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        components.append({
                          name: '',
                          quantity: '1',
                          componentProductId: '',
                          notes: '',
                        })
                      }
                    >
                      <Plus /> Adicionar componente
                    </Button>
                  </div>
                </div>
              </FormSection>
            )}
            <FormSection
              title="Modelo e licença"
              description="Registre de onde veio o modelo e se o uso comercial é permitido."
            >
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Link do modelo" error={e.modelUrl?.message}>
                  {(p) => (
                    <Input
                      {...p}
                      type="url"
                      placeholder="https://"
                      {...form.register('modelUrl')}
                    />
                  )}
                </Field>
                <Field label="Autor do modelo" error={e.modelAuthor?.message}>
                  {(p) => <Input {...p} {...form.register('modelAuthor')} />}
                </Field>
                <Field label="Licença" error={e.licenseType?.message}>
                  {(p) => (
                    <Input
                      {...p}
                      placeholder="Ex.: CC BY-NC, licença comercial"
                      {...form.register('licenseType')}
                    />
                  )}
                </Field>
                <Field label="Uso comercial" error={e.commercialUse?.message}>
                  {(p) => (
                    <NativeSelect {...p} {...form.register('commercialUse')}>
                      {COMMERCIAL_USE.map((c) => (
                        <option key={c} value={c}>
                          {COMMERCIAL_USE_LABELS[c]}
                        </option>
                      ))}
                    </NativeSelect>
                  )}
                </Field>
                <Field
                  label="Observações da licença"
                  error={e.licenseNotes?.message}
                  className="sm:col-span-2"
                >
                  {(p) => <Textarea {...p} rows={2} {...form.register('licenseNotes')} />}
                </Field>
              </div>
            </FormSection>
            <FormSection title="Venda">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Link do anúncio" error={e.listingUrl?.message}>
                  {(p) => (
                    <Input
                      {...p}
                      type="url"
                      placeholder="https://"
                      {...form.register('listingUrl')}
                    />
                  )}
                </Field>
                <Field label="Observações" error={e.notes?.message}>
                  {(p) => <Textarea {...p} rows={2} {...form.register('notes')} />}
                </Field>
              </div>
            </FormSection>
            <div className="flex gap-2">
              <Button type="submit" disabled={form.formState.isSubmitting}>
                Salvar produto
              </Button>
              <Button variant="ghost" onClick={() => navigate(-1)}>
                Cancelar
              </Button>
            </div>
          </CardContent>
        </Card>
      </form>
    </>
  );
}

const SKU_PATTERN = /^([A-Z]{3})(\d{4,})([A-Z]{3})$/;

/** What the API will set as SKU (mirrors applySku in the API). Every product gets one. */
function skuPreview(
  product: Product | null,
  category: Category | undefined,
  color: ProductColor | undefined,
): { value: string; hint: string } {
  const keep = product?.sku
    ? { value: product.sku, hint: 'O SKU de um produto nunca é reutilizado.' }
    : null;
  if (!category || !color)
    return keep ?? { value: '', hint: 'Categoria e cor formam o SKU, gerado ao salvar.' };
  if (product?.sku) {
    const categoryChanged = !!product.categoryId && product.categoryId !== category.id;
    const colorChanged = !!product.colorId && product.colorId !== color.id;
    if (!categoryChanged && !colorChanged) return keep!;
    if (!categoryChanged && category.code) {
      const typed = product.sku.match(SKU_PATTERN);
      const n = product.skuNumber ?? (typed?.[1] === category.code ? Number(typed[2]) : null);
      if (n !== null)
        return {
          value: formatSku(category.code, n, color.code),
          hint: `Mesmo número, nova cor. ${product.sku} fica reservado.`,
        };
    }
  }
  if (!category.code)
    return {
      value: '',
      hint: 'Defina o código de 3 letras desta categoria em Configurações › Categorias.',
    };
  return {
    value: formatSku(category.code, (category.skuSequence ?? 0) + 1, color.code),
    hint: product?.sku
      ? `Novo número na categoria; ${product.sku} fica reservado.`
      : 'Gerado ao salvar; o número pode mudar se outro produto for salvo antes.',
  };
}
