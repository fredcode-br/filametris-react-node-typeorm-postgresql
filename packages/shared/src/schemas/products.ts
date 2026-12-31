import { z } from 'zod';
import { listQuerySchema } from '../common.js';
import {
  COMMERCIAL_USE,
  PRODUCT_FILE_FORMATS,
  PRODUCT_FILE_KINDS,
  PRODUCT_STATUSES,
  type ProductFileFormat,
} from '../enums.js';

/** 3MF and G-code are print projects; STL, OBJ and STEP are models. */
export const defaultProductFileKind = (format: ProductFileFormat) =>
  format === '3mf' || format === 'gcode' ? ('project' as const) : ('base' as const);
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

/** Highest quantity sent to the listings (limit of Mercado Livre). */
export const MAX_STOCK = 99_999;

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

/** Whole units in stock. Empty = not informed (the current value is kept). */
const optionalStock = () =>
  z.preprocess(
    (v) => (v === '' || v === null ? undefined : v),
    z.coerce
      .number({ error: 'Informe um número inteiro.' })
      .int('Informe um número inteiro.')
      .min(0, 'O valor não pode ser negativo.')
      .max(MAX_STOCK, `O valor máximo é ${MAX_STOCK}.`)
      .optional(),
  );

const requiredUuid = (message: string) =>
  z.preprocess((v) => (v === '' || v === null ? undefined : v), z.uuid({ error: message }));

export const productComponentSchema = z.object({
  name: requiredText(120, 'Nome do componente'),
  quantity: quantity({ greaterThan: '0' }),
  componentProductId: optionalUuid(),
  notes: optionalText(500),
});

export const productSchema = z
  .object({
    name: requiredText(120, 'Nome'),
    description: optionalText(4000),
    /** Category and color are required: the SKU is always generated from them (see formatSku). */
    categoryId: requiredUuid('Selecione a categoria.'),
    subcategoryId: optionalUuid(),
    colorId: requiredUuid('Selecione a cor.'),
    isKit: z.boolean().default(false),
    piecesPerUnit: z.coerce
      .number()
      .int('Informe um número inteiro.')
      .min(1, 'Mínimo 1.')
      .max(10000)
      .default(1),
    /** Sellable units. Send only when the user changed it: sales may change it meanwhile. */
    stockQuantity: optionalStock(),
    /** Low-stock alert below this quantity (0 = no alert). */
    minStock: optionalStock(),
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
    /** base = model (root of the product folder); project = print/slicer file (Projetos). */
    kind: z.enum(PRODUCT_FILE_KINDS).optional(),
    fileId: optionalUuid(),
    externalUrl: optionalUrl(),
  })
  .refine((v) => !!v.fileId || !!v.externalUrl, {
    message: 'Envie um arquivo ou informe um link externo.',
    path: ['externalUrl'],
  })
  .transform((v) => ({ ...v, kind: v.kind ?? defaultProductFileKind(v.format) }));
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
  /** Products created before SKUs were mandatory and still without one. */
  withoutSku: booleanish().optional(),
  /** Only products below their minimum stock. */
  lowStock: booleanish().optional(),
  isKit: booleanish().optional(),
  status: z.enum(PRODUCT_STATUSES).optional(),
});
export type ProductListQuery = z.infer<typeof productListQuerySchema>;
