import type { FilePurpose, StoredFileDto } from '@filametris/shared';
import { ALLOWED_MIME_TYPES, FILE_LIMITS } from '@filametris/shared';
import { useQuery } from '@tanstack/react-query';
import { ImageOff, Loader2, Paperclip, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { errorMessage, http, openStoredFile, uploadFile } from '@/lib/api';
import { formatBytes } from '@/lib/format';
import { cn } from '@/lib/utils';

export function UploadButton({
  purpose,
  onUploaded,
  onBatch,
  label = 'Enviar arquivo',
  accept,
  multiple,
  variant = 'outline',
}: {
  purpose: FilePurpose;
  onUploaded?: (file: StoredFileDto) => void;
  /** Called once with every file uploaded in the selection (for multiple uploads). */
  onBatch?: (files: StoredFileDto[]) => void;
  label?: string;
  accept?: string;
  multiple?: boolean;
  variant?: 'outline' | 'secondary' | 'default';
}) {
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const allowed = ALLOWED_MIME_TYPES[purpose] as readonly string[];

  const onFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    const done: StoredFileDto[] = [];
    try {
      for (const file of Array.from(files)) {
        if (file.size > FILE_LIMITS[purpose]) {
          toast.error(`${file.name}: o limite é ${formatBytes(FILE_LIMITS[purpose])}.`);
          continue;
        }
        if (allowed.length && !allowed.includes(file.type)) {
          toast.error(`${file.name}: formato não aceito.`);
          continue;
        }
        const stored = await uploadFile(file, purpose);
        done.push(stored);
        onUploaded?.(stored);
      }
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      if (done.length) onBatch?.(done);
      setBusy(false);
      if (ref.current) ref.current.value = '';
    }
  };

  return (
    <>
      <input
        ref={ref}
        type="file"
        className="sr-only"
        tabIndex={-1}
        accept={accept ?? (allowed.length ? allowed.join(',') : undefined)}
        multiple={multiple}
        onChange={(e) => void onFiles(e.target.files)}
      />
      <Button variant={variant} size="sm" disabled={busy} onClick={() => ref.current?.click()}>
        {busy ? <Loader2 className="animate-spin" /> : <Upload />}
        {busy ? 'Enviando…' : label}
      </Button>
    </>
  );
}

export function FileLink({ id, name }: { id: string; name: string }) {
  return (
    <button
      type="button"
      className="inline-flex max-w-full items-center gap-1 truncate text-sm text-primary hover:underline"
      onClick={() => openStoredFile(id).catch((err) => toast.error(errorMessage(err)))}
    >
      <Paperclip className="size-3.5 shrink-0" />
      <span className="truncate">{name}</span>
    </button>
  );
}

/** Image from storage through a short-lived signed URL. */
export function StoredImage({
  fileId,
  alt,
  className,
}: {
  fileId: string | null | undefined;
  alt: string;
  className?: string;
}) {
  const { data, isError } = useQuery({
    queryKey: ['file-url', fileId],
    queryFn: () => http.get<{ url: string }>(`/files/${fileId}/url`),
    enabled: !!fileId,
    staleTime: 4 * 60 * 1000,
  });
  if (!fileId || isError)
    return (
      <div
        className={cn('flex items-center justify-center bg-muted text-muted-foreground', className)}
      >
        <ImageOff className="size-5" />
      </div>
    );
  if (!data) return <div className={cn('animate-pulse bg-muted', className)} />;
  return <img src={data.url} alt={alt} className={cn('object-cover', className)} loading="lazy" />;
}
