import { z } from 'zod';
import { listQuerySchema } from '../common.js';
import { COMMERCIAL_USE, PRODUCT_FILE_FORMATS, PRODUCT_STATUSES } from '../enums.js';
import {
  booleanish,
  optionalText,
  optionalUrl,
  optionalUuid,
  hexColor,
  quantity,
  requiredText,
  skuCode,
} from '../primitives.js';

/** Main categories need a unique 3-letter code (used in SKUs); subcategories have none. */
export const productCategorySchema = z
  .object({
    name: requiredText(80, 'Nome'),
    parentId: optionalUuid(),
    code: z.preprocess((v) => (v === '' || v === undefined ? null : v), skuCode().nullable()),
  })
  .refine((v) => !!v.parentId || !!v.code, {
    message: 'Informe o código de 3 letras da categoria.',
    path: ['code'],
  })
  .transform((v) => ({ ...v, code: v.parentId ? null : v.code }));
export type ProductCategoryInput = z.input<typeof productCategorySchema>;

export const productColorSchema = z.object({
  name: requiredText(40, 'Nome'),
  code: skuCode(),
  hexColor: hexColor(),
});
export type ProductColorInput = z.input<typeof productColorSchema>;

export const productComponentSchema = z.object({
  name: requiredText(120, 'Nome do componente'),
  quantity: quantity({ greaterThan: '0' }),
  componentProductId: optionalUuid(),
  notes: optionalText(500),
});

export const productSchema = z
  .object({
    name: requiredText(120, 'Nome'),
    sku: z.preprocess(
      (v) => (typeof v === 'string' && v.trim() === '' ? null : v === undefined ? null : v),
      z
        .string()
        .trim()
        .max(60)
        .regex(/^[A-Za-z0-9._\-/]+$/, 'Use letras, números, ponto, hífen ou barra, sem espaços.')
        .nullable(),
    ),
    description: optionalText(4000),
    categoryId: optionalUuid(),
    subcategoryId: optionalUuid(),
    /** With category and color set, the SKU is generated automatically and `sku` is ignored. */
    colorId: optionalUuid(),
    isKit: z.boolean().default(false),
    piecesPerUnit: z.coerce
      .number()
      .int('Informe um número inteiro.')
      .min(1, 'Mínimo 1.')
      .max(10000)
      .default(1),
    modelUrl: optionalUrl(),
    modelAuthor: optionalText(120),
    licenseType: optionalText(80),
    commercialUse: z.enum(COMMERCIAL_USE).default('unknown'),
    licenseNotes: optionalText(),
    listingUrl: optionalUrl(),
    notes: optionalText(),
    status: z.enum(PRODUCT_STATUSES).default('active'),
    components: z.array(productComponentSchema).max(100).default([]),
  })
  .refine((v) => v.isKit || v.components.length === 0, {
    message: 'Componentes só podem ser informados em kits.',
    path: ['components'],
  });
export type ProductInput = z.input<typeof productSchema>;

export const productFileSchema = z
  .object({
    name: requiredText(120, 'Nome'),
    version: optionalText(40),
    description: optionalText(1000),
    format: z.enum(PRODUCT_FILE_FORMATS),
    fileId: optionalUuid(),
    externalUrl: optionalUrl(),
  })
  .refine((v) => !!v.fileId || !!v.externalUrl, {
    message: 'Envie um arquivo ou informe um link externo.',
    path: ['externalUrl'],
  });
export type ProductFileInput = z.input<typeof productFileSchema>;

export const productImagesSchema = z.object({
  mainImageFileId: optionalUuid(),
  imageFileIds: z.array(z.uuid()).max(20).default([]),
});
export type ProductImagesInput = z.input<typeof productImagesSchema>;

export const productListQuerySchema = listQuerySchema.extend({
  categoryId: z.uuid().optional(),
  subcategoryId: z.uuid().optional(),
  colorId: z.uuid().optional(),
  isKit: booleanish().optional(),
  status: z.enum(PRODUCT_STATUSES).optional(),
});
export type ProductListQuery = z.infer<typeof productListQuerySchema>;
