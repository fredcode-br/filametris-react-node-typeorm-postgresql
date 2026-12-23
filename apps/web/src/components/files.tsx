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

type ImageSize = 'thumb' | 'full';

// Links requested in the same moment go to the API in one request (a list of 20 products makes
// one call, not 20).
const queued: Record<ImageSize, Map<string, ((url: string | null) => void)[]>> = {
  thumb: new Map(),
  full: new Map(),
};
let flushTimer: ReturnType<typeof setTimeout> | null = null;

function flush() {
  flushTimer = null;
  for (const size of ['thumb', 'full'] as const) {
    const batch = queued[size];
    if (!batch.size) continue;
    queued[size] = new Map();
    const ids = [...batch.keys()];
    for (let i = 0; i < ids.length; i += 100) {
      const chunk = ids.slice(i, i + 100);
      http
        .get<{ data: Record<string, string> }>('/files/urls', { ids: chunk.join(','), size })
        .then((r) => chunk.forEach((id) => batch.get(id)!.forEach((cb) => cb(r.data[id] ?? null))))
        .catch(() => chunk.forEach((id) => batch.get(id)!.forEach((cb) => cb(null))));
    }
  }
}

function imageUrl(fileId: string, size: ImageSize): Promise<string> {
  return new Promise((resolve, reject) => {
    const list = queued[size].get(fileId) ?? [];
    list.push((url) => (url ? resolve(url) : reject(new Error('Arquivo não encontrado.'))));
    queued[size].set(fileId, list);
    flushTimer ??= setTimeout(flush, 10);
  });
}

function useImageUrl(fileId: string | null | undefined, size: ImageSize) {
  return useQuery({
    queryKey: ['file-url', size, fileId],
    queryFn: () => imageUrl(fileId!, size),
    enabled: !!fileId,
    // The API keeps image links the same for the day, so the browser cache serves them.
    staleTime: 6 * 60 * 60 * 1000,
    gcTime: 12 * 60 * 60 * 1000,
    retry: 1,
  });
}

/**
 * Image from storage. "thumb" (default) loads a small copy made by the API; "full" shows the
 * small copy first and swaps to the original once it has loaded.
 */
export function StoredImage({
  fileId,
  alt,
  className,
  size = 'thumb',
}: {
  fileId: string | null | undefined;
  alt: string;
  className?: string;
  size?: ImageSize;
}) {
  const thumb = useImageUrl(fileId, 'thumb');
  const full = useImageUrl(size === 'full' ? fileId : null, 'full');
  const [loadedUrl, setLoadedUrl] = useState<string | null>(null);
  if (!fileId || (thumb.isError && (size === 'thumb' || full.isError)))
    return (
      <div
        className={cn('flex items-center justify-center bg-muted text-muted-foreground', className)}
      >
        <ImageOff className="size-5" />
      </div>
    );
  const fullReady = size === 'full' && full.data && loadedUrl === full.data;
  if (!thumb.data && !fullReady)
    return (
      <div className={cn('relative', className)}>
        <div className="absolute inset-0 animate-pulse rounded-[inherit] bg-muted" />
        {size === 'full' && full.data && (
          <img
            src={full.data}
            alt=""
            className="absolute inset-0 size-full rounded-[inherit] object-cover opacity-0"
            onLoad={() => setLoadedUrl(full.data!)}
          />
        )}
      </div>
    );
  return (
    <div className={cn('relative overflow-hidden bg-muted', className)}>
      {thumb.data && !fullReady && (
        <img
          src={thumb.data}
          alt={alt}
          className="absolute inset-0 size-full object-cover"
          loading="lazy"
          decoding="async"
        />
      )}
      {size === 'full' && full.data && (
        <img
          src={full.data}
          alt={fullReady ? alt : ''}
          className={cn(
            'absolute inset-0 size-full object-cover transition-opacity duration-200',
            fullReady ? 'opacity-100' : 'opacity-0',
          )}
          decoding="async"
          onLoad={() => setLoadedUrl(full.data!)}
        />
      )}
    </div>
  );
}
