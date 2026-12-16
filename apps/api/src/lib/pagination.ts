import type { ObjectLiteral, SelectQueryBuilder } from 'typeorm';
import type { ListQuery, Paginated } from '@filametris/shared';

/** Applies sorting (whitelisted) and pagination and returns the standard list envelope. */
export async function paginate<T extends ObjectLiteral, R = T>(
  qb: SelectQueryBuilder<T>,
  query: Pick<ListQuery, 'page' | 'pageSize' | 'sort' | 'order'>,
  sortable: Record<string, string>,
  defaultSort: { key: string; order?: 'asc' | 'desc' },
  map?: (items: T[]) => R[] | Promise<R[]>,
): Promise<Paginated<R>> {
  const sortKey = query.sort && sortable[query.sort] ? query.sort : defaultSort.key;
  const order = (
    query.sort && sortable[query.sort] ? query.order : (defaultSort.order ?? 'asc')
  ).toUpperCase() as 'ASC' | 'DESC';
  const column = sortable[sortKey];
  if (column) qb.orderBy(column, order, 'NULLS LAST');
  // Stable order for equal values.
  qb.addOrderBy(`${qb.alias}.id`, 'ASC');
  qb.skip((query.page - 1) * query.pageSize).take(query.pageSize);
  const [items, total] = await qb.getManyAndCount();
  const data = map ? await map(items) : (items as unknown as R[]);
  return {
    data,
    meta: {
      page: query.page,
      pageSize: query.pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
    },
  };
}

/** Escapes LIKE wildcards in user search text. */
export function likeTerm(search: string): string {
  return `%${search.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}
