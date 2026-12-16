import { ChevronLeft, ChevronRight, Search } from 'lucide-react';
import type { PageMeta } from '@filametris/shared';
import { Button } from '@/components/ui/button';
import { Checkbox, Input } from '@/components/ui/input';
import { formatNumber } from '@/lib/format';

export function SearchInput({
  value,
  onChange,
  placeholder = 'Buscar…',
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
}) {
  return (
    <div className="relative w-full sm:max-w-xs">
      <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="pl-8"
        aria-label={placeholder}
      />
    </div>
  );
}

export function ArchivedToggle({
  checked,
  onChange,
  label = 'Mostrar arquivados',
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label?: string;
}) {
  return (
    <label className="flex items-center gap-2 text-sm text-muted-foreground">
      <Checkbox checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  );
}

export function Pagination({
  meta,
  onPage,
}: {
  meta: PageMeta | undefined;
  onPage: (page: number) => void;
}) {
  if (!meta || meta.totalPages <= 1) {
    return meta ? (
      <p className="mt-3 text-xs text-muted-foreground">
        {formatNumber(meta.total)} {meta.total === 1 ? 'registro' : 'registros'}
      </p>
    ) : null;
  }
  return (
    <div className="mt-3 flex items-center justify-between gap-2 text-sm">
      <p className="text-xs text-muted-foreground">
        Página {meta.page} de {meta.totalPages} · {formatNumber(meta.total)} registros
      </p>
      <div className="flex gap-1">
        <Button
          variant="outline"
          size="icon-sm"
          onClick={() => onPage(meta.page - 1)}
          disabled={meta.page <= 1}
          aria-label="Página anterior"
        >
          <ChevronLeft />
        </Button>
        <Button
          variant="outline"
          size="icon-sm"
          onClick={() => onPage(meta.page + 1)}
          disabled={meta.page >= meta.totalPages}
          aria-label="Próxima página"
        >
          <ChevronRight />
        </Button>
      </div>
    </div>
  );
}
