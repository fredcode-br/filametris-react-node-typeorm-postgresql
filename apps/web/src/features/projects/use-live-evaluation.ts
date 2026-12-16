import {
  type ProjectDraft,
  type ProjectEvaluation,
  evaluateProject,
} from '@filametris/calc-engine';
import { projectSchema } from '@filametris/shared';
import { useDeferredValue, useMemo } from 'react';
import type { ReferenceDataResponse } from '@/lib/types';

export type LiveResult =
  | { state: 'ok'; evaluation: ProjectEvaluation }
  | { state: 'incomplete'; message: string }
  | { state: 'loading' };

/**
 * Validates the form values with the shared schema and evaluates them with the same engine the
 * API uses. Runs on every change (deferred so typing stays responsive).
 */
export function useLiveEvaluation(
  values: unknown,
  refs: ReferenceDataResponse | undefined,
): LiveResult {
  const deferred = useDeferredValue(values);
  const key = JSON.stringify(deferred);
  return useMemo<LiveResult>(() => {
    if (!refs) return { state: 'loading' };
    const parsed = projectSchema.safeParse({ name: 'cálculo', ...(JSON.parse(key) as object) });
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      return {
        state: 'incomplete',
        message: issue ? describeIssue(issue.path, issue.message) : 'Complete os campos.',
      };
    }
    try {
      return {
        state: 'ok',
        evaluation: evaluateProject(parsed.data as unknown as ProjectDraft, refs),
      };
    } catch (err) {
      return { state: 'incomplete', message: (err as Error).message };
    }
  }, [key, refs]);
}

const SECTION: Record<string, string> = {
  prints: 'Impressão',
  labor: 'Mão de obra',
  supplies: 'Insumos',
  packagings: 'Embalagens',
  additionalCosts: 'Custos adicionais',
};

function describeIssue(path: PropertyKey[], message: string): string {
  const [section, index] = path;
  if (typeof section === 'string' && SECTION[section] && typeof index === 'number')
    return `${SECTION[section]}, linha ${index + 1}: ${message}`;
  return message;
}
