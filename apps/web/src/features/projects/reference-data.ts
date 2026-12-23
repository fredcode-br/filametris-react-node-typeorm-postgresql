import { useQuery } from '@tanstack/react-query';
import { http } from '@/lib/api';
import type { ReferenceDataResponse } from '@/lib/types';

/** Current costs of every register + settings + profiles, for live calculation in the browser. */
export function useReferenceData(projectId?: string) {
  return useQuery({
    queryKey: ['reference-data', projectId ?? null],
    queryFn: () =>
      http.get<ReferenceDataResponse>(
        '/projects/reference-data',
        projectId ? { projectId } : undefined,
      ),
    staleTime: 30_000,
  });
}
