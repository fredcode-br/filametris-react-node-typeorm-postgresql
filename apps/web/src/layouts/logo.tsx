import { cn } from '@/lib/utils';

export function Logo({ compact, className }: { compact?: boolean; className?: string }) {
  return (
    <span className={cn('flex items-center gap-2 font-semibold tracking-tight', className)}>
      <svg viewBox="0 0 32 32" className="size-7 shrink-0" aria-hidden>
        <rect width="32" height="32" rx="8" className="fill-primary" />
        <path
          d="M9 23V9h14M9 16h10"
          stroke="currentColor"
          className="text-primary-foreground"
          strokeWidth="3"
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="23" cy="22" r="3" fill="#5eead4" />
      </svg>
      {!compact && <span className="text-lg">Filametris</span>}
    </span>
  );
}
