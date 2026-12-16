import type {
  PricingParams,
  PricingProfileLevel,
  PricingSettingsLevel,
  RoundingMode,
} from '@filametris/calc-engine';
import { resolvePricingParams } from '@filametris/calc-engine';
import type { pricingProfileSchema, pricingSettingsSchema } from '@filametris/shared';
import type { z } from 'zod';
import type { RequestContext } from '../../lib/context.js';
import { conflict, notFound, unprocessable } from '../../lib/errors.js';
import { Project } from '../projects/project.entity.js';
import { PricingProfile } from './pricing-profile.entity.js';
import { PricingSettings } from './pricing-settings.entity.js';

export async function getSettings(ctx: RequestContext): Promise<PricingSettings> {
  const settings = await ctx.repo(PricingSettings).findOne({ where: {} });
  if (!settings) throw notFound('Configurações não encontradas.');
  return settings;
}

export async function updateSettings(
  ctx: RequestContext,
  input: z.output<typeof pricingSettingsSchema>,
) {
  return ctx.transaction(async (tx) => {
    const settings = await getSettings(tx);
    const profiles = tx.repo(PricingProfile);
    if (input.defaultDirectProfileId) {
      const p = await profiles.getById(
        input.defaultDirectProfileId,
        {},
        'Perfil de venda direta não encontrado.',
      );
      if (!p.isActive) throw unprocessable('O perfil padrão precisa estar ativo.');
    }
    if (input.defaultMarketplaceProfileId) {
      const p = await profiles.getById(
        input.defaultMarketplaceProfileId,
        {},
        'Perfil de marketplace não encontrado.',
      );
      if (!p.isActive) throw unprocessable('O perfil padrão precisa estar ativo.');
    }
    Object.assign(settings, input);
    return tx.repo(PricingSettings).save(settings);
  });
}

export function listProfiles(ctx: RequestContext, includeInactive = true) {
  return ctx.repo(PricingProfile).find({
    where: includeInactive ? {} : { isActive: true },
    order: { kind: 'ASC', name: 'ASC' },
  });
}

export async function createProfile(
  ctx: RequestContext,
  input: z.output<typeof pricingProfileSchema>,
) {
  const repo = ctx.repo(PricingProfile);
  return repo.save(repo.create(input));
}

export async function updateProfile(
  ctx: RequestContext,
  id: string,
  input: z.output<typeof pricingProfileSchema>,
) {
  return ctx.transaction(async (tx) => {
    const repo = tx.repo(PricingProfile);
    const profile = await repo.getById(id);
    if (!input.isActive && profile.isActive) await assertNotDefault(tx, id);
    Object.assign(profile, input);
    return repo.save(profile);
  });
}

async function assertNotDefault(ctx: RequestContext, id: string) {
  const settings = await getSettings(ctx);
  if (settings.defaultDirectProfileId === id || settings.defaultMarketplaceProfileId === id) {
    throw conflict('Este perfil é padrão nas configurações. Escolha outro padrão antes.');
  }
}

export async function deleteProfile(ctx: RequestContext, id: string) {
  await ctx.transaction(async (tx) => {
    const repo = tx.repo(PricingProfile);
    const profile = await repo.getById(id);
    await assertNotDefault(tx, id);
    const used = await tx.repo(Project).exists({ primaryProfileId: id });
    if (used) throw conflict('Perfil usado em projetos. Desative-o em vez de excluir.');
    await repo.remove(profile);
  });
}

export function settingsLevel(settings: PricingSettings): PricingSettingsLevel {
  return {
    taxPct: settings.salesTaxPct,
    marginPct: settings.baseMarginPct,
    additionalCostPerUnit: settings.additionalCostPerUnit,
    roundingMode: settings.roundingMode as RoundingMode,
  };
}

export function profileLevel(p: PricingProfile): PricingProfileLevel {
  return {
    feePct: p.feePct,
    fixedFee: p.fixedFee,
    fixedFeeScope: p.fixedFeeScope,
    taxPct: p.taxPct,
    marginPct: p.marginPct,
    sellerShippingCost: p.sellerShippingCost,
    shippingScope: p.shippingScope,
    otherFixedCosts: p.otherFixedCosts,
    otherFixedCostsScope: p.otherFixedCostsScope,
  };
}

export function paramsFor(
  settings: PricingSettings,
  profile: PricingProfile,
  marginOverride?: string | null,
): PricingParams {
  return resolvePricingParams(settingsLevel(settings), profileLevel(profile), {
    marginPct: marginOverride,
  });
}
