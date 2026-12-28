import { zodResolver } from '@hookform/resolvers/zod';
import {
  PRODUCT_FILE_FORMATS,
  defaultProductFileKind,
  productFileSchema,
} from '@filametris/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ExternalLink, FileBox, FolderOpen, Pencil, Plus, Star, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useParams } from 'react-router';
import { toast } from 'sonner';
import type { z } from 'zod';
import { BackLink } from '@/components/back-link';
import { useConfirm } from '@/components/confirm';
import { FileLink, StoredImage, UploadButton } from '@/components/files';
import { Field, handleFormError } from '@/components/form';
import {
  EmptyState,
  ErrorState,
  LoadingRows,
  PageHeader,
  Stat,
  StatusBadge,
} from '@/components/page';
import { StockValue } from '@/components/stock-value';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input, NativeSelect, Textarea } from '@/components/ui/input';
import { TBody, TD, TH, THead, TR, Table } from '@/components/ui/misc';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { errorMessage, http } from '@/lib/api';
import { formatBytes, formatDate, formatDateTime, formatMoney, formatNumber } from '@/lib/format';
import { COMMERCIAL_USE_LABELS, PRODUCT_STATUS, PROJECT_STATUS } from '@/lib/labels';
import { useAction, useDetail } from '@/lib/queries';
import { ProductLabelButton } from './label-dialog';
import { StockTab } from './stock-tab';
import type { Product, ProductFile, ProductHistoryEntry, Project } from '@/lib/types';

export default function ProductDetailPage() {
  const { id } = useParams();
  const { data: p, isLoading, error, refetch } = useDetail<Product>('products', id);
  if (error) return <ErrorState error={error} onRetry={() => void refetch()} />;
  if (isLoading || !p) return <LoadingRows rows={8} />;
  return (
    <>
      <PageHeader
        back={<BackLink to="/produtos" label="Produtos" />}
        title={
          <span className="flex flex-wrap items-center gap-2">
            {p.name} {p.isKit && <Badge variant="secondary">Kit</Badge>}
            {p.archivedAt && <Badge variant="outline">Arquivado</Badge>}
          </span>
        }
        description={[p.sku, p.category?.name, p.subcategory?.name, p.color?.name]
          .filter(Boolean)
          .join(' · ')}
        actions={
          <>
            <ProductLabelButton product={p} />
            <Button variant="outline" asChild>
              <Link to={`/produtos/${p.id}/editar`}>
                <Pencil /> Editar
              </Link>
            </Button>
            <Button asChild>
              <Link to={`/projetos/novo?produto=${p.id}`}>
                <Plus /> Novo projeto
              </Link>
            </Button>
          </>
        }
      />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="grid content-start gap-6">
          <ImagesCard product={p} />
          <Card>
            <CardHeader>
              <CardTitle>Informações</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="grid grid-cols-2 gap-4 text-sm">
                <Stat
                  label="Status"
                  value={<StatusBadge map={PRODUCT_STATUS} value={p.status} />}
                />
                <Stat
                  label="Estoque"
                  value={<StockValue product={p} />}
                  hint={p.minStock > 0 ? `Mínimo: ${p.minStock}` : undefined}
                />
                <Stat label="Peças por unidade" value={p.piecesPerUnit} />
                <Stat label="Uso comercial" value={COMMERCIAL_USE_LABELS[p.commercialUse]} />
                <Stat label="Licença" value={p.licenseType ?? '—'} />
                <Stat label="Autor do modelo" value={p.modelAuthor ?? '—'} />
                <Stat label="Projetos" value={p.projectCount ?? 0} />
              </dl>
              {p.folder && (
                <div className="mt-4 grid gap-1 text-sm">
                  <span className="text-muted-foreground">Pasta dos arquivos</span>
                  <button
                    type="button"
                    title="Copiar caminho"
                    className="flex items-start gap-1.5 break-all rounded-md bg-muted px-2 py-1.5 text-left font-mono text-xs hover:bg-muted/70"
                    onClick={() => {
                      void navigator.clipboard?.writeText(p.folder!.replaceAll('/', '\\'));
                      toast.success('Caminho copiado.');
                    }}
                  >
                    <FolderOpen className="mt-0.5 size-3.5 shrink-0" />
                    {p.folder.replaceAll('/', ' › ')}
                  </button>
                </div>
              )}
              <div className="mt-4 grid gap-1 text-sm">
                {p.modelUrl && (
                  <a
                    className="inline-flex items-center gap-1 text-primary hover:underline"
                    href={p.modelUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <ExternalLink className="size-3.5" /> Modelo original
                  </a>
                )}
                {p.listingUrl && (
                  <a
                    className="inline-flex items-center gap-1 text-primary hover:underline"
                    href={p.listingUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <ExternalLink className="size-3.5" /> Anúncio
                  </a>
                )}
              </div>
              {p.description && (
                <p className="mt-4 whitespace-pre-line text-sm text-muted-foreground">
                  {p.description}
                </p>
              )}
              {p.licenseNotes && (
                <p className="mt-2 whitespace-pre-line text-xs text-muted-foreground">
                  {p.licenseNotes}
                </p>
              )}
              {p.isKit && !!p.components?.length && (
                <div className="mt-4 border-t pt-4">
                  <p className="mb-2 text-sm font-medium">Componentes</p>
                  <ul className="grid gap-1 text-sm">
                    {p.components.map((c) => (
                      <li key={c.id} className="flex justify-between gap-2">
                        {c.componentProductId ? (
                          <Link
                            to={`/produtos/${c.componentProductId}`}
                            className="truncate text-primary hover:underline"
                          >
                            {c.name}
                          </Link>
                        ) : (
                          <span className="truncate">{c.name}</span>
                        )}
                        <span className="tabular text-muted-foreground">
                          × {formatNumber(c.quantity, 3)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
        <div className="lg:col-span-2">
          <Tabs defaultValue="history">
            <TabsList>
              <TabsTrigger value="history">Custos e preços</TabsTrigger>
              <TabsTrigger value="stock">Estoque</TabsTrigger>
              <TabsTrigger value="projects">Projetos</TabsTrigger>
              <TabsTrigger value="files">Arquivos de impressão</TabsTrigger>
            </TabsList>
            <TabsContent value="history">
              <HistoryTab productId={p.id} />
            </TabsContent>
            <TabsContent value="stock">
              <StockTab product={p} />
            </TabsContent>
            <TabsContent value="projects">
              <ProjectsTab productId={p.id} />
            </TabsContent>
            <TabsContent value="files">
              <FilesTab product={p} />
            </TabsContent>
          </Tabs>
        </div>
      </div>
    </>
  );
}

function ImagesCard({ product }: { product: Product }) {
  const qc = useQueryClient();
  const images = product.images ?? [];
  const save = async (imageFileIds: string[], mainImageFileId: string | null) => {
    try {
      await http.put(`/products/${product.id}/images`, { imageFileIds, mainImageFileId });
      await qc.invalidateQueries({ queryKey: ['products'] });
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };
  const ids = images.map((i) => i.file.id);
  const main = product.mainImageFileId;
  return (
    <Card>
      <CardContent className="grid gap-3 pt-5">
        <StoredImage
          fileId={main ?? ids[0]}
          alt={product.name}
          className="aspect-square w-full rounded-lg"
          size="full"
        />
        {images.length > 0 && (
          <div className="grid grid-cols-5 gap-2">
            {images.map((img) => (
              <div key={img.id} className="group relative">
                <StoredImage
                  fileId={img.file.id}
                  alt=""
                  className={`aspect-square w-full rounded-md ${img.file.id === main ? 'ring-2 ring-primary' : ''}`}
                />
                <div className="absolute inset-0 flex items-start justify-between p-0.5 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
                  <button
                    className="rounded bg-background/90 p-0.5"
                    aria-label="Usar como imagem principal"
                    onClick={() => void save(ids, img.file.id)}
                  >
                    <Star
                      className={`size-3.5 ${img.file.id === main ? 'fill-warning text-warning' : ''}`}
                    />
                  </button>
                  <button
                    className="rounded bg-background/90 p-0.5"
                    aria-label="Remover imagem"
                    onClick={() =>
                      void save(
                        ids.filter((x) => x !== img.file.id),
                        main === img.file.id ? null : main,
                      )
                    }
                  >
                    <X className="size-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
        <div>
          <UploadButton
            purpose="product_image"
            label="Adicionar imagens"
            multiple
            onBatch={(files) =>
              void save([...ids, ...files.map((f) => f.id)], main ?? files[0]?.id ?? null)
            }
          />
          <p className="mt-1 text-xs text-muted-foreground">JPG, PNG ou WebP até 10 MB.</p>
        </div>
      </CardContent>
    </Card>
  );
}

function HistoryTab({ productId }: { productId: string }) {
  const { data, isLoading } = useQuery({
    queryKey: ['products', 'history', productId],
    queryFn: async () =>
      (await http.get<{ data: ProductHistoryEntry[] }>(`/products/${productId}/history`)).data,
  });
  if (isLoading) return <LoadingRows />;
  if (!data?.length)
    return (
      <EmptyState
        title="Sem cálculos ainda"
        description="Crie um projeto para este produto e o histórico de custo e preço aparece aqui."
      />
    );
  return (
    <Card>
      <Table stack>
        <THead>
          <TR>
            <TH>Data</TH>
            <TH>Projeto</TH>
            <TH className="text-right">Custo/un.</TH>
            <TH className="text-right">Preço sugerido</TH>
            <TH className="text-right">Lucro estimado</TH>
          </TR>
        </THead>
        <TBody>
          {data.map((h) => (
            <TR key={h.calculationId}>
              <TD className="tabular text-sm">{formatDateTime(h.calculatedAt)}</TD>
              <TD label="Projeto">
                <Link to={`/projetos/${h.projectId}`} className="hover:underline">
                  {h.projectName}
                </Link>{' '}
                <StatusBadge map={PROJECT_STATUS} value={h.projectStatus} />
              </TD>
              <TD label="Custo/un." className="tabular text-right">
                {formatMoney(h.unitCost)}
              </TD>
              <TD label="Preço sugerido" className="tabular text-right">
                {formatMoney(h.suggestedPrice)}
              </TD>
              <TD label="Lucro estimado" className="tabular text-right">
                {formatMoney(h.estimatedProfit)}
              </TD>
            </TR>
          ))}
        </TBody>
      </Table>
    </Card>
  );
}

function ProjectsTab({ productId }: { productId: string }) {
  const { data, isLoading } = useQuery({
    queryKey: ['products', 'projects', productId],
    queryFn: async () =>
      (await http.get<{ data: Project[] }>(`/products/${productId}/projects`)).data,
  });
  if (isLoading) return <LoadingRows />;
  if (!data?.length) return <EmptyState title="Nenhum projeto vinculado" />;
  return (
    <Card>
      <Table stack>
        <THead>
          <TR>
            <TH>Projeto</TH>
            <TH>Data</TH>
            <TH>Status</TH>
            <TH className="text-right">Unidades</TH>
          </TR>
        </THead>
        <TBody>
          {data.map((pr) => (
            <TR key={pr.id}>
              <TD>
                <Link to={`/projetos/${pr.id}`} className="font-medium hover:underline">
                  {pr.name}
                </Link>
              </TD>
              <TD label="Data" className="tabular">
                {formatDate(pr.projectDate)}
              </TD>
              <TD label="Status">
                <StatusBadge map={PROJECT_STATUS} value={pr.status} />
              </TD>
              <TD label="Unidades" className="tabular text-right">
                {pr.commercialUnits}
              </TD>
            </TR>
          ))}
        </TBody>
      </Table>
    </Card>
  );
}

function FilesTab({ product }: { product: Product }) {
  const [editing, setEditing] = useState<ProductFile | 'new' | null>(null);
  const confirm = useConfirm();
  const del = useAction(
    (fileId: string) => http.delete(`/products/${product.id}/files/${fileId}`),
    {
      invalidate: ['products'],
      success: 'Arquivo removido.',
    },
  );
  const files = product.files ?? [];
  return (
    <div className="grid gap-3">
      <div className="flex justify-end">
        <Button size="sm" onClick={() => setEditing('new')}>
          <Plus /> Adicionar arquivo
        </Button>
      </div>
      {!files.length ? (
        <EmptyState
          icon={FileBox}
          title="Nenhum arquivo"
          description="Guarde STL, 3MF, G-code ou links para os arquivos de impressão, com versão."
        />
      ) : (
        <Card>
          <Table stack>
            <THead>
              <TR>
                <TH>Arquivo</TH>
                <TH>Formato</TH>
                <TH>Versão</TH>
                <TH />
              </TR>
            </THead>
            <TBody>
              {files.map((f) => (
                <TR key={f.id}>
                  <TD>
                    <p className="font-medium">{f.name}</p>
                    {f.file ? (
                      <span className="flex items-center gap-2">
                        <FileLink id={f.file.id} name={f.file.originalName} />
                        <span className="text-xs text-muted-foreground">
                          {formatBytes(f.file.sizeBytes)}
                        </span>
                      </span>
                    ) : f.externalUrl ? (
                      <a
                        href={f.externalUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-sm text-primary hover:underline"
                      >
                        <ExternalLink className="size-3.5" /> Link externo
                      </a>
                    ) : null}
                    {f.description && (
                      <p className="text-xs text-muted-foreground">{f.description}</p>
                    )}
                  </TD>
                  <TD label="Formato">
                    <Badge variant="secondary">{f.format.toUpperCase()}</Badge>{' '}
                    <span className="text-xs text-muted-foreground">
                      {f.kind === 'project' ? 'Projeto' : 'Base'}
                    </span>
                  </TD>
                  <TD label="Versão">{f.version ?? '—'}</TD>
                  <TD className="text-right">
                    <div className="flex justify-end">
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label="Editar arquivo"
                        onClick={() => setEditing(f)}
                      >
                        <Pencil />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label="Remover arquivo"
                        onClick={async () => {
                          if (
                            await confirm({
                              title: `Remover "${f.name}"?`,
                              confirmLabel: 'Remover',
                              destructive: true,
                            })
                          )
                            del.mutate(f.id);
                        }}
                      >
                        <Trash2 />
                      </Button>
                    </div>
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </Card>
      )}
      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-w-lg">
          {editing && (
            <ProductFileForm
              productId={product.id}
              file={editing === 'new' ? null : editing}
              onDone={() => setEditing(null)}
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

type FIn = z.input<typeof productFileSchema>;
type FOut = z.output<typeof productFileSchema>;

function ProductFileForm({
  productId,
  file,
  onDone,
}: {
  productId: string;
  file: ProductFile | null;
  onDone: () => void;
}) {
  const qc = useQueryClient();
  const [uploaded, setUploaded] = useState<{ id: string; name: string } | null>(
    file?.file ? { id: file.file.id, name: file.file.originalName } : null,
  );
  const form = useForm<FIn, unknown, FOut>({
    resolver: zodResolver(productFileSchema),
    defaultValues: {
      name: file?.name ?? '',
      version: file?.version ?? '',
      description: file?.description ?? '',
      format: (file?.format as FIn['format']) ?? 'stl',
      kind: file?.kind ?? 'base',
      fileId: file?.fileId ?? '',
      externalUrl: file?.externalUrl ?? '',
    },
  });
  const onSubmit = form.handleSubmit(async (values) => {
    try {
      if (file) await http.put(`/products/${productId}/files/${file.id}`, values);
      else await http.post(`/products/${productId}/files`, values);
      await qc.invalidateQueries({ queryKey: ['products'] });
      toast.success('Arquivo salvo.');
      onDone();
    } catch (err) {
      handleFormError(form, err);
    }
  });
  const e = form.formState.errors;
  return (
    <form onSubmit={onSubmit} className="grid gap-4" noValidate>
      <DialogHeader>
        <DialogTitle>{file ? 'Editar arquivo' : 'Adicionar arquivo de impressão'}</DialogTitle>
      </DialogHeader>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Nome" error={e.name?.message} required className="sm:col-span-2">
          {(p) => <Input {...p} placeholder="Ex.: Corpo do vaso" {...form.register('name')} />}
        </Field>
        <Field label="Formato" error={e.format?.message}>
          {(p) => (
            <NativeSelect
              {...p}
              {...form.register('format', {
                onChange: (ev: React.ChangeEvent<HTMLSelectElement>) =>
                  form.setValue('kind', defaultProductFileKind(ev.target.value as FIn['format'])),
              })}
            >
              {PRODUCT_FILE_FORMATS.map((f) => (
                <option key={f} value={f}>
                  {f.toUpperCase()}
                </option>
              ))}
            </NativeSelect>
          )}
        </Field>
        <Field
          label="Tipo"
          error={e.kind?.message}
          hint="Define a pasta: o arquivo base fica na pasta do produto; projetos ficam em Projetos."
          className="sm:col-span-2"
        >
          {(p) => (
            <NativeSelect {...p} {...form.register('kind')}>
              <option value="base">Arquivo base (modelo: STL, OBJ, STEP)</option>
              <option value="project">Projeto de impressão (3MF, G-code)</option>
            </NativeSelect>
          )}
        </Field>
        <Field label="Versão" error={e.version?.message}>
          {(p) => <Input {...p} placeholder="v2" {...form.register('version')} />}
        </Field>
        <div className="grid gap-1.5 sm:col-span-2">
          <span className="text-sm font-medium">Arquivo</span>
          {uploaded ? (
            <div className="flex items-center gap-2">
              <FileLink id={uploaded.id} name={uploaded.name} />
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="Remover"
                onClick={() => {
                  setUploaded(null);
                  form.setValue('fileId', '');
                }}
              >
                <X />
              </Button>
            </div>
          ) : (
            <div>
              <UploadButton
                purpose="product_file"
                accept=".stl,.3mf,.obj,.gcode,.step,.stp"
                label="Enviar arquivo (até 200 MB)"
                onUploaded={(f) => {
                  setUploaded({ id: f.id, name: f.originalName });
                  form.setValue('fileId', f.id);
                  if (!form.getValues('name'))
                    form.setValue('name', f.originalName.replace(/\.[^.]+$/, ''));
                  const ext = f.originalName.split('.').pop()?.toLowerCase();
                  if (ext && (PRODUCT_FILE_FORMATS as readonly string[]).includes(ext)) {
                    form.setValue('format', ext as FIn['format']);
                    form.setValue('kind', defaultProductFileKind(ext as FIn['format']));
                  }
                }}
              />
            </div>
          )}
        </div>
        <Field
          label="Ou link externo"
          error={e.externalUrl?.message}
          className="sm:col-span-2"
          hint="Printables, Thingiverse, Google Drive…"
        >
          {(p) => (
            <Input {...p} type="url" placeholder="https://" {...form.register('externalUrl')} />
          )}
        </Field>
        <Field label="Descrição" error={e.description?.message} className="sm:col-span-2">
          {(p) => <Textarea {...p} rows={2} {...form.register('description')} />}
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
