import { AuditLog } from '../modules/audit/audit-log.entity.js';
import { AuthSession } from '../modules/auth/auth-session.entity.js';
import { PasswordResetToken } from '../modules/auth/password-reset-token.entity.js';
import { User } from '../modules/auth/user.entity.js';
import { ExpenseCategory } from '../modules/expenses/expense-category.entity.js';
import { ExpenseRecurrence } from '../modules/expenses/expense-recurrence.entity.js';
import { Expense } from '../modules/expenses/expense.entity.js';
import { StoredFile } from '../modules/files/stored-file.entity.js';
import { FilamentMaterial } from '../modules/filaments/filament-material.entity.js';
import { FilamentPurchase } from '../modules/filaments/filament-purchase.entity.js';
import { Filament } from '../modules/filaments/filament.entity.js';
import { OrganizationMember } from '../modules/organizations/organization-member.entity.js';
import { Organization } from '../modules/organizations/organization.entity.js';
import { PackagingItem } from '../modules/packagings/packaging-item.entity.js';
import { Packaging } from '../modules/packagings/packaging.entity.js';
import { Printer } from '../modules/printers/printer.entity.js';
import { MlConnection } from '../modules/mercado-livre/ml-connection.entity.js';
import { MlListing } from '../modules/mercado-livre/ml-listing.entity.js';
import { MlOrderItem } from '../modules/mercado-livre/ml-order-item.entity.js';
import { PrintJob } from '../modules/print-jobs/print-job.entity.js';
import { ShopeeConnection } from '../modules/shopee/shopee-connection.entity.js';
import { ShopeeListing } from '../modules/shopee/shopee-listing.entity.js';
import { ShopeeOrderItem } from '../modules/shopee/shopee-order-item.entity.js';
import { StockMovement } from '../modules/stock/stock-movement.entity.js';
import { ProductCategory } from '../modules/products/product-category.entity.js';
import { ProductColor } from '../modules/products/product-color.entity.js';
import { ProductComponent } from '../modules/products/product-component.entity.js';
import { ProductFile } from '../modules/products/product-file.entity.js';
import { ProjectFile } from '../modules/projects/project-file.entity.js';
import { ProductImage } from '../modules/products/product-image.entity.js';
import { Product } from '../modules/products/product.entity.js';
import { RetiredSku } from '../modules/products/retired-sku.entity.js';
import { ProjectCalculation, ProjectVersion } from '../modules/projects/project-history.entity.js';
import {
  ProjectAdditionalCost,
  ProjectLabor,
  ProjectPackaging,
  ProjectPrint,
  ProjectSupply,
} from '../modules/projects/project-lines.entity.js';
import { Project } from '../modules/projects/project.entity.js';
import { PricingProfile } from '../modules/settings/pricing-profile.entity.js';
import { PricingSettings } from '../modules/settings/pricing-settings.entity.js';
import { SupplyCategory } from '../modules/supplies/supply-category.entity.js';
import { SupplyPurchase } from '../modules/supplies/supply-purchase.entity.js';
import { Supply } from '../modules/supplies/supply.entity.js';
import { Unit } from '../modules/units/unit.entity.js';

export const entities = [
  User,
  AuthSession,
  PasswordResetToken,
  Organization,
  OrganizationMember,
  AuditLog,
  PricingSettings,
  PricingProfile,
  Unit,
  StoredFile,
  ExpenseCategory,
  ExpenseRecurrence,
  Expense,
  FilamentMaterial,
  Filament,
  FilamentPurchase,
  Printer,
  SupplyCategory,
  Supply,
  SupplyPurchase,
  Packaging,
  PackagingItem,
  ProductCategory,
  ProductColor,
  Product,
  RetiredSku,
  ProductImage,
  ProductComponent,
  ProductFile,
  ProjectFile,
  Project,
  ProjectPrint,
  ProjectLabor,
  ProjectSupply,
  ProjectPackaging,
  ProjectAdditionalCost,
  ProjectCalculation,
  ProjectVersion,
  PrintJob,
  StockMovement,
  MlConnection,
  MlListing,
  MlOrderItem,
  ShopeeConnection,
  ShopeeListing,
  ShopeeOrderItem,
];
