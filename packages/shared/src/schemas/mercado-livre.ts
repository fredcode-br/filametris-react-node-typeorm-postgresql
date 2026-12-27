import { z } from 'zod';

/** Where the starting quantity comes from when a listing is linked to a product. */
export const ML_LINK_SOURCES = ['mercado_livre', 'filametris'] as const;
export type MlLinkSource = (typeof ML_LINK_SOURCES)[number];

export const mlLinkSchema = z.object({
  productId: z.uuid({ error: 'Selecione o produto.' }),
  source: z.enum(ML_LINK_SOURCES),
});
export type MlLinkInput = z.input<typeof mlLinkSchema>;

export const mlSettingsSchema = z.object({ syncEnabled: z.boolean() });
