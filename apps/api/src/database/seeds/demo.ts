/**
 * Demo data — FICTITIOUS. Creates the account demo@filametris.app / Demo1234 with a small
 * 3D-printing business: printers, filaments with purchases, supplies, packagings, products,
 * sales profiles, expenses (one-off and recurring) and projects (some finalized).
 *
 * Prices and marketplace fees are illustrative examples, not real quotes.
 * Running it again does nothing if the demo account already exists.
 *
 *   pnpm db:seed
 */
import {
  expenseRecurrenceSchema,
  expenseSchema,
  filamentPurchaseSchema,
  filamentSchema,
  packagingSchema,
  pricingProfileSchema,
  printJobSchema,
  printerSchema,
  productCategorySchema,
  productSchema,
  projectSchema,
  registerSchema,
  supplySchema,
} from '@filametris/shared';
import { dataSource } from '../data-source.js';
import { RequestContext } from '../../lib/context.js';
import { User } from '../../modules/auth/user.entity.js';
import { register } from '../../modules/auth/auth.service.js';
import * as expenses from '../../modules/expenses/expenses.service.js';
import * as filaments from '../../modules/filaments/filaments.service.js';
import * as packagings from '../../modules/packagings/packagings.service.js';
import * as printJobs from '../../modules/print-jobs/print-jobs.service.js';
import * as printers from '../../modules/printers/printers.service.js';
import * as products from '../../modules/products/products.service.js';
import * as projects from '../../modules/projects/projects.service.js';
import * as settings from '../../modules/settings/settings.service.js';
import * as supplies from '../../modules/supplies/supplies.service.js';
import { listUnits } from '../../modules/units/units.service.js';

export const DEMO_EMAIL = 'demo@filametris.app';
export const DEMO_PASSWORD = 'Demo1234';

function isoDaysAgo(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString().slice(0, 10);
}

function monthDay(monthsAgo: number, day: number): string {
  const d = new Date();
  d.setDate(1);
  d.setMonth(d.getMonth() - monthsAgo);
  d.setDate(day);
  return d.toISOString().slice(0, 10);
}

export async function seedDemo(): Promise<'created' | 'exists'> {
  const exists = await dataSource
    .getRepository(User)
    .createQueryBuilder('u')
    .where('lower(u.email) = :email', { email: DEMO_EMAIL })
    .getExists();
  if (exists) return 'exists';

  const session = await register(
    registerSchema.parse({
      name: 'Usuário Demonstração',
      email: DEMO_EMAIL,
      password: DEMO_PASSWORD,
      organizationName: 'Ateliê Demonstração (dados fictícios)',
    }),
    { ip: null, userAgent: 'seed' },
  );
  const ctx = new RequestContext(session.auth, dataSource.manager);

  // ─── Reference lookups ─────────────────────────────────────────────────────
  const units = await listUnits(ctx);
  const unit = (code: string) => units.find((u) => u.code === code)!.id;
  const materials = await filaments.listMaterials(ctx);
  const material = (name: string) => materials.find((m) => m.name === name)!.id;
  const expenseCats = await expenses.listCategories(ctx);
  const expenseCat = (name: string) => expenseCats.find((c) => c.name === name)!.id;
  const supplyCats = await supplies.listCategories(ctx);
  const supplyCat = (name: string) => supplyCats.find((c) => c.name === name)!.id;

  // ─── Sales profiles (example fees) ─────────────────────────────────────────
  const marketplace = await settings.createProfile(
    ctx,
    pricingProfileSchema.parse({
      name: 'Marketplace A (exemplo)',
      kind: 'marketplace',
      feePct: '20',
      fixedFee: '4',
      fixedFeeScope: 'unit',
      sellerShippingCost: '0',
      shippingScope: 'order',
      otherFixedCosts: '0',
      otherFixedCostsScope: 'unit',
      notes: 'Taxas fictícias para demonstração. Confira as taxas reais do seu canal.',
    }),
  );
  await settings.createProfile(
    ctx,
    pricingProfileSchema.parse({
      name: 'Marketplace B (exemplo)',
      kind: 'marketplace',
      feePct: '16',
      fixedFee: '6',
      fixedFeeScope: 'order',
      sellerShippingCost: '8',
      shippingScope: 'order',
      otherFixedCosts: '0',
      otherFixedCostsScope: 'unit',
      notes: 'Taxas fictícias para demonstração.',
    }),
  );
  const current = await settings.getSettings(ctx);
  await settings.updateSettings(ctx, {
    energyCostPerKwh: '0.95',
    laborCostPerHour: '25',
    failureRatePct: '5',
    baseMarginPct: '35',
    salesTaxPct: '6',
    additionalCostPerUnit: '0',
    roundingMode: 'ending_90',
    defaultDirectProfileId: current.defaultDirectProfileId,
    defaultMarketplaceProfileId: marketplace.id,
  });

  // ─── Printers ──────────────────────────────────────────────────────────────
  const printerA = await printers.createPrinter(
    ctx,
    printerSchema.parse({
      name: 'Impressora FDM 1',
      manufacturer: 'Fabricante Exemplo',
      model: 'Modelo X1',
      acquisitionValue: '4200',
      residualValue: '600',
      lifespanHours: '6000',
      lifetimeMaintenanceCost: '900',
      powerWatts: '130',
      acquiredOn: isoDaysAgo(300),
    }),
  );
  const printerB = await printers.createPrinter(
    ctx,
    printerSchema.parse({
      name: 'Impressora FDM 2',
      manufacturer: 'Fabricante Exemplo',
      model: 'Modelo M2',
      acquisitionValue: '1800',
      residualValue: '200',
      lifespanHours: '4000',
      lifetimeMaintenanceCost: '500',
      powerWatts: '180',
      acquiredOn: isoDaysAgo(600),
    }),
  );

  // ─── Filaments with purchases ──────────────────────────────────────────────
  const filamentData = [
    {
      name: 'PLA Branco',
      material: 'PLA',
      colorName: 'Branco',
      colorHex: '#f5f5f5',
      price: '89.90',
      buys: [
        ['2', '170', '18', 70],
        ['1', '95', '15', 20],
      ],
    },
    {
      name: 'PLA Preto Fosco',
      material: 'PLA',
      colorName: 'Preto',
      colorHex: '#1f1f1f',
      price: '99.90',
      buys: [['3', '279', '20', 45]],
    },
    {
      name: 'PETG Azul',
      material: 'PETG',
      colorName: 'Azul',
      colorHex: '#2563eb',
      price: '109.90',
      buys: [['2', '210', '18', 30]],
    },
    {
      name: 'PLA Silk Dourado',
      material: 'PLA',
      colorName: 'Dourado',
      colorHex: '#d4a017',
      price: '129.90',
      buys: [],
    },
  ] as const;
  const fil: Record<string, string> = {};
  for (const f of filamentData) {
    const created = await filaments.createFilament(
      ctx,
      filamentSchema.parse({
        name: f.name,
        manufacturer: 'Marca Exemplo',
        materialId: material(f.material),
        colorName: f.colorName,
        colorHex: f.colorHex,
        diameterMm: '1.75',
        spoolPrice: f.price,
        netWeightKg: '1',
        nozzleTempMin: f.material === 'PETG' ? '230' : '200',
        nozzleTempMax: f.material === 'PETG' ? '250' : '220',
      }),
    );
    fil[f.name] = created.id;
    for (const [spools, amount, shipping, daysAgo] of f.buys) {
      await filaments.addPurchase(
        ctx,
        created.id,
        filamentPurchaseSchema.parse({
          purchasedOn: isoDaysAgo(daysAgo),
          spoolCount: spools,
          totalNetWeightKg: spools,
          totalAmount: amount,
          shippingAmount: shipping,
          supplierName: 'Loja Exemplo',
        }),
      );
    }
  }

  // ─── Supplies ──────────────────────────────────────────────────────────────
  const supplyData = [
    { name: 'Ímã de neodímio 6x3 mm', cat: 'Fixação', unit: 'un', qty: '100', total: '35' },
    { name: 'Argola para chaveiro', cat: 'Fixação', unit: 'un', qty: '200', total: '28' },
    { name: 'Tinta acrílica', cat: 'Acabamento', unit: 'ml', qty: '250', total: '32' },
    { name: 'Caixa de papelão P', cat: 'Embalagem', unit: 'un', qty: '50', total: '60' },
    { name: 'Plástico bolha', cat: 'Embalagem', unit: 'm', qty: '50', total: '45' },
    { name: 'Etiqueta adesiva', cat: 'Embalagem', unit: 'un', qty: '500', total: '40' },
  ];
  const sup: Record<string, string> = {};
  for (const s of supplyData) {
    const created = await supplies.createSupply(
      ctx,
      supplySchema.parse({
        name: s.name,
        categoryId: supplyCat(s.cat),
        unitId: unit(s.unit),
        supplierName: 'Fornecedor Exemplo',
        initialPurchase: {
          purchasedOn: isoDaysAgo(40),
          quantity: s.qty,
          totalAmount: s.total,
          shippingAmount: '0',
        },
      }),
    );
    sup[s.name] = created.id;
  }

  // ─── Packagings ────────────────────────────────────────────────────────────
  const boxP = await packagings.createPackaging(
    ctx,
    packagingSchema.parse({
      name: 'Caixa P protegida',
      lengthCm: '16',
      widthCm: '11',
      heightCm: '6',
      items: [
        { supplyId: sup['Caixa de papelão P'], quantity: '1', unitId: unit('un') },
        { supplyId: sup['Plástico bolha'], quantity: '40', unitId: unit('cm') },
        { supplyId: sup['Etiqueta adesiva'], quantity: '1', unitId: unit('un') },
      ],
    }),
  );
  const envelope = await packagings.createPackaging(
    ctx,
    packagingSchema.parse({
      name: 'Envelope simples',
      items: [
        { supplyId: sup['Plástico bolha'], quantity: '20', unitId: unit('cm') },
        { supplyId: sup['Etiqueta adesiva'], quantity: '1', unitId: unit('un') },
      ],
    }),
  );

  // ─── Products ──────────────────────────────────────────────────────────────
  // Category + color → automatic SKU (e.g. DEC0001BRA).
  const category = async (name: string, code: string) =>
    (await products.createCategory(ctx, productCategorySchema.parse({ name, code }))).id;
  const decor = await category('Decoração', 'DEC');
  const accessories = await category('Acessórios', 'ACE');
  const kits = await category('Kits', 'KIT');
  const colors = await products.listColors(ctx);
  const color = (code: string) => colors.find((c) => c.code === code)!.id;
  const vase = await products.createProduct(
    ctx,
    productSchema.parse({
      name: 'Vaso geométrico P',
      categoryId: decor,
      colorId: color('BRA'),
      description: 'Vaso decorativo facetado, 10 cm.',
      stockQuantity: 3,
      minStock: 5,
      commercialUse: 'yes',
      licenseType: 'Modelo próprio',
    }),
  );
  const keychain = await products.createProduct(
    ctx,
    productSchema.parse({
      name: 'Chaveiro personalizado',
      categoryId: accessories,
      colorId: color('COL'),
      description: 'Chaveiro com nome, duas cores.',
      stockQuantity: 25,
      minStock: 10,
      commercialUse: 'yes',
      licenseType: 'Modelo próprio',
    }),
  );
  const magnets = await products.createProduct(
    ctx,
    productSchema.parse({
      name: 'Ímãs de geladeira (par)',
      categoryId: decor,
      colorId: color('COL'),
      piecesPerUnit: 2,
      commercialUse: 'unknown',
      licenseType: 'CC BY (exemplo)',
      licenseNotes: 'Confirme a licença do autor antes de vender.',
    }),
  );
  await products.createProduct(
    ctx,
    productSchema.parse({
      name: 'Kit presente decoração',
      categoryId: kits,
      colorId: color('COL'),
      isKit: true,
      components: [
        { name: 'Vaso geométrico P', quantity: '1', componentProductId: vase.id },
        { name: 'Ímãs de geladeira (par)', quantity: '1', componentProductId: magnets.id },
      ],
    }),
  );

  // ─── Projects ──────────────────────────────────────────────────────────────
  const baseProject = { unitsPerOrder: 1, supplies: [], additionalCosts: [] };
  const vaseProject = await projects.createProject(
    ctx,
    projectSchema.parse({
      ...baseProject,
      name: 'Lote de vasos — dezembro',
      productId: vase.id,
      commercialUnits: 12,
      physicalPieces: 12,
      projectDate: isoDaysAgo(12),
      prints: [
        {
          printerId: printerA.id,
          filamentId: fil['PLA Branco'],
          gramsPerCycle: '68',
          minutesPerCycle: '145',
          cycles: '12',
        },
      ],
      labor: [
        { kind: 'setup', minutes: '20', scope: 'batch' },
        { kind: 'finishing', minutes: '4', scope: 'unit' },
      ],
      packagings: [{ packagingId: boxP.id, quantity: '1', scope: 'unit' }],
    }),
  );
  const keyProject = await projects.createProject(
    ctx,
    projectSchema.parse({
      ...baseProject,
      name: 'Chaveiros para evento',
      productId: keychain.id,
      commercialUnits: 40,
      physicalPieces: 40,
      unitsPerOrder: 10,
      projectDate: isoDaysAgo(6),
      primaryProfileId: marketplace.id,
      prints: [
        {
          printerId: printerB.id,
          filamentId: fil['PLA Preto Fosco'],
          gramsPerCycle: '42',
          minutesPerCycle: '95',
          cycles: '4',
        },
        {
          printerId: printerB.id,
          filamentId: fil['PETG Azul'],
          gramsPerCycle: '18',
          minutesPerCycle: '40',
          cycles: '4',
        },
      ],
      labor: [{ kind: 'assembly', minutes: '1.5', scope: 'unit' }],
      supplies: [
        { supplyId: sup['Argola para chaveiro'], quantity: '1', unitId: unit('un'), scope: 'unit' },
      ],
      packagings: [{ packagingId: envelope.id, quantity: '1', scope: 'batch' }],
    }),
  );
  await projects.createProject(
    ctx,
    projectSchema.parse({
      ...baseProject,
      name: 'Ímãs — teste de cores',
      productId: magnets.id,
      commercialUnits: 15,
      physicalPieces: 30,
      projectDate: isoDaysAgo(2),
      prints: [
        {
          printerId: printerA.id,
          filamentId: fil['PLA Silk Dourado'],
          gramsPerCycle: '45',
          minutesPerCycle: '110',
          cycles: '2',
        },
      ],
      labor: [{ kind: 'finishing', minutes: '1', scope: 'piece' }],
      supplies: [
        {
          supplyId: sup['Ímã de neodímio 6x3 mm'],
          quantity: '1',
          unitId: unit('un'),
          scope: 'piece',
        },
      ],
      additionalCosts: [
        {
          description: 'Cartão de agradecimento',
          unitAmount: '0.35',
          quantity: '1',
          scope: 'unit',
        },
      ],
    }),
  );
  await projects.finalizeProject(ctx, vaseProject.project.id);
  await projects.finalizeProject(ctx, keyProject.project.id);

  // ─── Prints ────────────────────────────────────────────────────────────────
  const print = (input: object) => printJobs.createPrintJob(ctx, printJobSchema.parse(input));
  const vasePrint = { projectId: vaseProject.project.id, printerId: printerA.id };
  const posted = await print({ ...vasePrint, status: 'done', producedPieces: 1 });
  await printJobs.postToStock(ctx, posted.id, {});
  await print({ ...vasePrint, status: 'done', producedPieces: 11 });
  await print({ ...vasePrint, status: 'failed', notes: 'Descolou da mesa.' });
  await print({ projectId: keyProject.project.id, status: 'printing' });

  // ─── Expenses ──────────────────────────────────────────────────────────────
  await expenses.createRecurrence(
    ctx,
    expenseRecurrenceSchema.parse({
      description: 'Aluguel do espaço (exemplo)',
      categoryId: expenseCat('Serviços'),
      amount: '650',
      frequency: 'monthly',
      startDate: monthDay(3, 10),
      paymentMethod: 'pix',
    }),
  );
  await expenses.createRecurrence(
    ctx,
    expenseRecurrenceSchema.parse({
      description: 'Internet',
      categoryId: expenseCat('Serviços'),
      amount: '119.90',
      frequency: 'monthly',
      startDate: monthDay(3, 15),
      paymentMethod: 'credit_card',
    }),
  );
  const oneOff: [string, string, string, number, boolean][] = [
    ['Conta de energia', 'Energia elétrica', '212.37', 50, true],
    ['Conta de energia', 'Energia elétrica', '238.15', 20, true],
    ['Bicos de reposição', 'Manutenção', '64.90', 35, true],
    ['Anúncio patrocinado', 'Marketing', '150', 15, true],
    ['Lixas e estiletes', 'Ferramentas', '48.50', 10, true],
    ['Envio de amostras', 'Transporte', '37.80', 4, false],
    ['DAS (exemplo)', 'Impostos', '76.60', 1, false],
  ];
  for (const [description, category, amount, daysAgo, paid] of oneOff) {
    await expenses.createExpense(
      ctx,
      expenseSchema.parse({
        description,
        categoryId: expenseCat(category),
        amount,
        expenseDate: isoDaysAgo(daysAgo),
        dueDate: isoDaysAgo(daysAgo - 5),
        status: paid ? 'paid' : 'pending',
        paidAt: paid ? isoDaysAgo(daysAgo - 3) : null,
        paymentMethod: paid ? 'pix' : null,
      }),
    );
  }
  // Mark the past recurring occurrences as paid, except the latest one.
  const past = await expenses.listExpenses(ctx, {
    page: 1,
    pageSize: 100,
    order: 'asc',
    sort: 'dueDate',
    status: 'overdue',
  });
  for (const e of past.data.slice(0, -1)) {
    if (e.recurrenceId) await expenses.markPaid(ctx, e.id, { paidAt: e.dueDate ?? e.expenseDate });
  }
  return 'created';
}

const isMain = process.argv[1] && /seeds[/\\]demo\.(ts|js)$/.test(process.argv[1]);
if (isMain) {
  await dataSource.initialize();
  try {
    const result = await seedDemo();
    console.warn(
      result === 'created'
        ? `Dados demonstrativos criados. Entre com ${DEMO_EMAIL} / ${DEMO_PASSWORD}`
        : `A conta ${DEMO_EMAIL} já existe; nada foi alterado.`,
    );
  } finally {
    await dataSource.destroy();
  }
}
