import { PRODUCT_FILE_FORMATS, type StoredFileDto } from '@filametris/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ExternalLink, FileBox, Link2, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { useConfirm } from '@/components/confirm';
import { FileLink, UploadButton } from '@/components/files';
import { LoadingRows } from '@/components/page';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, NativeSelect } from '@/components/ui/input';
import { errorMessage, http } from '@/lib/api';
import { formatBytes } from '@/lib/format';
import type { ProjectFile } from '@/lib/types';

type Format = (typeof PRODUCT_FILE_FORMATS)[number];

function formatOf(name: string): Format | null {
  const ext = name.split('.').pop()?.toLowerCase();
  return ext && (PRODUCT_FILE_FORMATS as readonly string[]).includes(ext) ? (ext as Format) : null;
}

/** Print files of a project (STL, 3MF, G-code…): upload several at once or add a link. */
export function ProjectFilesCard({
  projectId,
  hasProduct,
}: {
  projectId: string;
  hasProduct: boolean;
}) {
  const qc = useQueryClient();
  const confirm = useConfirm();
  const key = ['projects', 'files', projectId];
  const { data, isLoading } = useQuery({
    queryKey: key,
    queryFn: async () =>
      (await http.get<{ data: ProjectFile[] }>(`/projects/${projectId}/files`)).data,
  });
  const [linkOpen, setLinkOpen] = useState(false);
  const [link, setLink] = useState({ name: '', url: '', format: 'stl' as Format });
  const files = data ?? [];
  const refresh = (list: { data: ProjectFile[] }) => qc.setQueryData(key, list.data);

  const attach = async (uploaded: StoredFileDto[]) => {
    for (const f of uploaded) {
      try {
        refresh(
          await http.post<{ data: ProjectFile[] }>(`/projects/${projectId}/files`, {
            name: f.originalName.replace(/\.[^.]+$/, '').slice(0, 120),
            format: formatOf(f.originalName) ?? 'stl',
            fileId: f.id,
          }),
        );
      } catch (err) {
        toast.error(`${f.originalName}: ${errorMessage(err)}`);
      }
    }
    toast.success(uploaded.length === 1 ? 'Arquivo adicionado.' : 'Arquivos adicionados.');
  };

  const addLink = async () => {
    try {
      refresh(
        await http.post<{ data: ProjectFile[] }>(`/projects/${projectId}/files`, {
          name: link.name || 'Link',
          format: link.format,
          externalUrl: link.url,
        }),
      );
      setLink({ name: '', url: '', format: 'stl' });
      setLinkOpen(false);
      toast.success('Link adicionado.');
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  const remove = async (f: ProjectFile) => {
    if (
      !(await confirm({
        title: `Remover "${f.name}"?`,
        confirmLabel: 'Remover',
        destructive: true,
      }))
    )
      return;
    try {
      refresh(await http.delete<{ data: ProjectFile[] }>(`/projects/${projectId}/files/${f.id}`));
      toast.success('Arquivo removido.');
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
        <div>
          <CardTitle className="flex items-center gap-2">
            <FileBox className="size-4" /> Arquivos de impressão
          </CardTitle>
          <CardDescription>
            STL, 3MF, OBJ, G-code e STEP.{' '}
            {hasProduct
              ? 'Ficam na pasta Projetos do produto.'
              : 'Ficam em Projetos/<nome do projeto>.'}
          </CardDescription>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="ghost" size="sm" onClick={() => setLinkOpen(!linkOpen)}>
            <Link2 /> Link
          </Button>
          <UploadButton
            purpose="product_file"
            accept=".stl,.3mf,.obj,.gcode,.step,.stp"
            label="Adicionar arquivos"
            multiple
            variant="default"
            onBatch={(uploaded) => void attach(uploaded)}
          />
        </div>
      </CardHeader>
      <CardContent className="grid gap-3">
        {linkOpen && (
          <form
            className="grid gap-2 rounded-lg border p-3 sm:grid-cols-[1fr_2fr_auto_auto]"
            onSubmit={(e) => {
              e.preventDefault();
              void addLink();
            }}
          >
            <Input
              aria-label="Nome"
              placeholder="Nome"
              value={link.name}
              onChange={(e) => setLink({ ...link, name: e.target.value })}
            />
            <Input
              aria-label="Link"
              type="url"
              required
              placeholder="https://"
              value={link.url}
              onChange={(e) => setLink({ ...link, url: e.target.value })}
            />
            <NativeSelect
              aria-label="Formato"
              value={link.format}
              onChange={(e) => setLink({ ...link, format: e.target.value as Format })}
            >
              {PRODUCT_FILE_FORMATS.map((f) => (
                <option key={f} value={f}>
                  {f.toUpperCase()}
                </option>
              ))}
            </NativeSelect>
            <Button type="submit" size="sm" className="self-center">
              Salvar link
            </Button>
          </form>
        )}
        {isLoading ? (
          <LoadingRows rows={2} />
        ) : !files.length ? (
          <p className="text-sm text-muted-foreground">
            Nenhum arquivo ainda. Adicione os arquivos usados para imprimir este projeto.
          </p>
        ) : (
          <ul className="divide-y rounded-lg border">
            {files.map((f) => (
              <li key={f.id} className="flex items-center gap-3 px-3 py-2">
                <Badge variant="secondary" className="w-14 justify-center">
                  {f.format.toUpperCase()}
                </Badge>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{f.name}</p>
                  {f.file ? (
                    <span className="flex items-center gap-2">
                      <FileLink id={f.file.id} name={f.file.originalName} />
                      <span className="shrink-0 text-xs text-muted-foreground">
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
                </div>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Remover ${f.name}`}
                  onClick={() => void remove(f)}
                >
                  <Trash2 />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
