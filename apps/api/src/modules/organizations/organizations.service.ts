import { randomBytes } from 'node:crypto';
import type { EntityManager } from 'typeorm';
import { ExpenseCategory } from '../expenses/expense-category.entity.js';
import { FilamentMaterial } from '../filaments/filament-material.entity.js';
import { ProductColor } from '../products/product-color.entity.js';
import { PricingProfile } from '../settings/pricing-profile.entity.js';
import { PricingSettings } from '../settings/pricing-settings.entity.js';
import { SupplyCategory } from '../supplies/supply-category.entity.js';
import {
  DEFAULT_DIRECT_PROFILE,
  DEFAULT_EXPENSE_CATEGORIES,
  DEFAULT_FILAMENT_MATERIALS,
  DEFAULT_PRICING_SETTINGS,
  DEFAULT_PRODUCT_COLORS,
  DEFAULT_SUPPLY_CATEGORIES,
} from './defaults.js';
import { OrganizationMember } from './organization-member.entity.js';
import { Organization } from './organization.entity.js';

export function slugify(name: string): string {
  const base = name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 100);
  return `${base || 'empresa'}-${randomBytes(3).toString('hex')}`;
}

/** Creates an organization with its owner and the initial records. Must run inside a transaction. */
export async function createOrganization(
  manager: EntityManager,
  name: string,
  ownerUserId: string,
  timezone = 'America/Sao_Paulo',
): Promise<Organization> {
  const org = await manager
    .getRepository(Organization)
    .save(
      manager
        .getRepository(Organization)
        .create({ name, slug: slugify(name), timezone, currency: 'BRL' }),
    );
  const organizationId = org.id;
  await manager
    .getRepository(OrganizationMember)
    .insert({ organizationId, userId: ownerUserId, role: 'owner' });
  await manager
    .getRepository(ExpenseCategory)
    .insert(DEFAULT_EXPENSE_CATEGORIES.map((n) => ({ organizationId, name: n, isSystem: true })));
  await manager.getRepository(FilamentMaterial).insert(
    DEFAULT_FILAMENT_MATERIALS.map((m) => ({
      organizationId,
      name: m.name,
      defaultDensity: m.density,
      isSystem: true,
    })),
  );
  await manager
    .getRepository(SupplyCategory)
    .insert(DEFAULT_SUPPLY_CATEGORIES.map((n) => ({ organizationId, name: n })));
  await manager
    .getRepository(ProductColor)
    .insert(DEFAULT_PRODUCT_COLORS.map((c) => ({ organizationId, ...c })));
  const direct = await manager
    .getRepository(PricingProfile)
    .save(
      manager.getRepository(PricingProfile).create({ organizationId, ...DEFAULT_DIRECT_PROFILE }),
    );
  await manager.getRepository(PricingSettings).insert({
    organizationId,
    currency: 'BRL',
    ...DEFAULT_PRICING_SETTINGS,
    defaultDirectProfileId: direct.id,
    defaultMarketplaceProfileId: null,
  });
  return org;
}
