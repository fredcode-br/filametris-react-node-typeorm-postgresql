import type {
  DeepPartial,
  FindManyOptions,
  FindOneOptions,
  FindOptionsWhere,
  ObjectLiteral,
  Repository,
  SelectQueryBuilder,
} from 'typeorm';
import { notFound } from './errors.js';

type Where<T> = FindOptionsWhere<T> | FindOptionsWhere<T>[];

/**
 * Wraps a TypeORM repository so that every read is filtered by organization and every
 * write is stamped with it. A record of another organization behaves as non-existent (404).
 */
export class TenantRepository<T extends ObjectLiteral & { organizationId: string }> {
  constructor(
    readonly repository: Repository<T>,
    readonly organizationId: string,
  ) {
    if (!organizationId) {
      throw new Error('TenantRepository requires an organization id');
    }
  }

  private scope(where?: Where<T>): Where<T> {
    const org = { organizationId: this.organizationId } as FindOptionsWhere<T>;
    if (!where) return org;
    if (Array.isArray(where)) return where.map((w) => ({ ...w, ...org }));
    return { ...where, ...org };
  }

  find(options: FindManyOptions<T> = {}): Promise<T[]> {
    return this.repository.find({
      ...options,
      where: this.scope(options.where as Where<T> | undefined),
    });
  }

  findOne(options: FindOneOptions<T>): Promise<T | null> {
    return this.repository.findOne({
      ...options,
      where: this.scope(options.where as Where<T> | undefined),
    });
  }

  findById(id: string, options: Omit<FindOneOptions<T>, 'where'> = {}): Promise<T | null> {
    return this.findOne({ ...options, where: { id } as unknown as FindOptionsWhere<T> });
  }

  async getById(
    id: string,
    options: Omit<FindOneOptions<T>, 'where'> = {},
    message?: string,
  ): Promise<T> {
    const entity = await this.findById(id, options);
    if (!entity) throw notFound(message);
    return entity;
  }

  count(where?: Where<T>): Promise<number> {
    return this.repository.count({ where: this.scope(where) });
  }

  exists(where?: Where<T>): Promise<boolean> {
    return this.repository.exists({ where: this.scope(where) });
  }

  create(data: DeepPartial<T>): T {
    return this.repository.create({
      ...data,
      organizationId: this.organizationId,
    } as DeepPartial<T>);
  }

  private assertOwned(entity: T | DeepPartial<T>) {
    const org = (entity as { organizationId?: string }).organizationId;
    if (org && org !== this.organizationId) {
      throw notFound();
    }
  }

  async save(entity: T): Promise<T> {
    this.assertOwned(entity);
    (entity as { organizationId: string }).organizationId = this.organizationId;
    return this.repository.save(entity);
  }

  async saveMany(entities: T[]): Promise<T[]> {
    entities.forEach((e) => {
      this.assertOwned(e);
      (e as { organizationId: string }).organizationId = this.organizationId;
    });
    return this.repository.save(entities);
  }

  async remove(entity: T): Promise<void> {
    this.assertOwned(entity);
    await this.repository.remove(entity);
  }

  async softRemove(entity: T): Promise<void> {
    this.assertOwned(entity);
    await this.repository.softRemove(entity);
  }

  /** Query builder already filtered by organization. */
  qb(alias: string): SelectQueryBuilder<T> {
    return this.repository
      .createQueryBuilder(alias)
      .where(`${alias}.organizationId = :__org`, { __org: this.organizationId });
  }

  /** Throws 404 unless every id belongs to this organization. */
  async assertAllExist(ids: string[], message?: string): Promise<void> {
    const unique = [...new Set(ids)];
    if (unique.length === 0) return;
    const count = await this.qb('e').andWhere('e.id IN (:...ids)', { ids: unique }).getCount();
    if (count !== unique.length) throw notFound(message);
  }
}
