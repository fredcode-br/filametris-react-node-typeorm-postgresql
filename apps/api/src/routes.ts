import { Router } from 'express';
import { authRouter } from './modules/auth/auth.routes.js';
import { dashboardRouter } from './modules/dashboard/dashboard.routes.js';
import { expensesRouter } from './modules/expenses/expenses.routes.js';
import { filamentsRouter } from './modules/filaments/filaments.routes.js';
import { filesRouter } from './modules/files/files.routes.js';
import { packagingsRouter } from './modules/packagings/packagings.routes.js';
import { printersRouter } from './modules/printers/printers.routes.js';
import { productsRouter } from './modules/products/products.routes.js';
import { projectsRouter } from './modules/projects/projects.routes.js';
import { settingsRouter } from './modules/settings/settings.routes.js';
import { mercadoLivreRouter } from './modules/mercado-livre/mercado-livre.routes.js';
import { printJobsRouter } from './modules/print-jobs/print-jobs.routes.js';
import { shopeeRouter } from './modules/shopee/shopee.routes.js';
import { stockRouter } from './modules/stock/stock.routes.js';
import { suppliesRouter } from './modules/supplies/supplies.routes.js';
import { unitsRouter } from './modules/units/units.routes.js';

/** All /api/v1 routers. Each module declares its own paths. */
export function buildApiRouter(): Router {
  const router = Router();
  for (const r of [
    authRouter,
    settingsRouter,
    unitsRouter,
    filesRouter,
    expensesRouter,
    filamentsRouter,
    printersRouter,
    suppliesRouter,
    packagingsRouter,
    productsRouter,
    projectsRouter,
    stockRouter,
    printJobsRouter,
    mercadoLivreRouter,
    shopeeRouter,
    dashboardRouter,
  ]) {
    router.use(r);
  }
  return router;
}
