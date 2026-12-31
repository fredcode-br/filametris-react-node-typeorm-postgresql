import { z } from 'zod';

/** Where the starting quantity comes from when a listing is linked to a product. */
export const SHOPEE_LINK_SOURCES = ['shopee', 'filametris'] as const;

export const shopeeLinkSchema = z.object({
  productId: z.uuid({ error: 'Selecione o produto.' }),
  source: z.enum(SHOPEE_LINK_SOURCES),
});

export const shopeeSettingsSchema = z.object({ syncEnabled: z.boolean() });
