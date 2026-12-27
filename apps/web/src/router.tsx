import { Loader2 } from 'lucide-react';
import { lazy, Suspense } from 'react';
import {
  createBrowserRouter,
  Link,
  Navigate,
  Outlet,
  useLocation,
  useRouteError,
} from 'react-router';
import { Button } from '@/components/ui/button';
import { AppLayout } from '@/layouts/app-layout';
import { AuthLayout } from '@/layouts/auth-layout';
import { useAuth } from '@/lib/auth';
import {
  ForgotPasswordPage,
  LoginPage,
  RegisterPage,
  ResetPasswordPage,
} from '@/pages/auth/auth-pages';

const DashboardPage = lazy(() => import('@/pages/dashboard/dashboard-page'));
const ExpensesPage = lazy(() => import('@/pages/expenses/expenses-page'));
const FilamentsPage = lazy(() => import('@/pages/filaments/filaments-page'));
const FilamentDetailPage = lazy(() => import('@/pages/filaments/filament-detail-page'));
const PrintersPage = lazy(() => import('@/pages/printers/printers-page'));
const SuppliesPage = lazy(() => import('@/pages/supplies/supplies-page'));
const SupplyDetailPage = lazy(() => import('@/pages/supplies/supply-detail-page'));
const PackagingsPage = lazy(() => import('@/pages/packagings/packagings-page'));
const ProductsPage = lazy(() => import('@/pages/products/products-page'));
const ProductFormPage = lazy(() => import('@/pages/products/product-form-page'));
const ProductDetailPage = lazy(() => import('@/pages/products/product-detail-page'));
const ProjectsPage = lazy(() => import('@/pages/projects/projects-page'));
const ProjectEditorPage = lazy(() => import('@/pages/projects/project-editor-page'));
const ProjectDetailPage = lazy(() => import('@/pages/projects/project-detail-page'));
const PrintJobsPage = lazy(() => import('@/pages/print-jobs/print-jobs-page'));
const CalculatorPage = lazy(() => import('@/pages/calculator/calculator-page'));
const SettingsPage = lazy(() => import('@/pages/settings/settings-page'));
const ProfilePage = lazy(() => import('@/pages/profile/profile-page'));

function FullScreenLoader() {
  return (
    <div className="flex min-h-[50vh] items-center justify-center" aria-label="Carregando">
      <Loader2 className="size-6 animate-spin text-muted-foreground" />
    </div>
  );
}

function RequireAuth() {
  const { status } = useAuth();
  const location = useLocation();
  if (status === 'loading') return <FullScreenLoader />;
  if (status === 'anonymous')
    return <Navigate to="/entrar" replace state={{ from: location.pathname + location.search }} />;
  return (
    <Suspense fallback={<FullScreenLoader />}>
      <Outlet />
    </Suspense>
  );
}

function GuestOnly() {
  const { status } = useAuth();
  if (status === 'loading') return <FullScreenLoader />;
  if (status === 'authenticated') return <Navigate to="/" replace />;
  return <Outlet />;
}

function RouteError() {
  const error = useRouteError() as { status?: number } | undefined;
  const notFound = error?.status === 404;
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 text-center">
      <p className="text-5xl font-semibold text-muted-foreground">{notFound ? '404' : 'Ops'}</p>
      <p className="text-muted-foreground">
        {notFound ? 'Página não encontrada.' : 'Algo deu errado ao abrir esta página.'}
      </p>
      <Button asChild variant="outline">
        <Link to="/">Ir para o início</Link>
      </Button>
    </div>
  );
}

export const router = createBrowserRouter([
  {
    errorElement: <RouteError />,
    children: [
      {
        element: <GuestOnly />,
        children: [
          {
            element: <AuthLayout />,
            children: [
              { path: '/entrar', element: <LoginPage /> },
              { path: '/cadastro', element: <RegisterPage /> },
              { path: '/esqueci-senha', element: <ForgotPasswordPage /> },
            ],
          },
        ],
      },
      {
        element: <AuthLayout />,
        children: [{ path: '/redefinir-senha', element: <ResetPasswordPage /> }],
      },
      {
        element: <RequireAuth />,
        children: [
          {
            element: <AppLayout />,
            errorElement: <RouteError />,
            children: [
              { index: true, element: <DashboardPage /> },
              { path: 'projetos', element: <ProjectsPage /> },
              { path: 'projetos/novo', element: <ProjectEditorPage /> },
              { path: 'projetos/:id', element: <ProjectDetailPage /> },
              { path: 'projetos/:id/editar', element: <ProjectEditorPage /> },
              { path: 'impressoes', element: <PrintJobsPage /> },
              { path: 'calculadora', element: <CalculatorPage /> },
              { path: 'produtos', element: <ProductsPage /> },
              { path: 'produtos/novo', element: <ProductFormPage /> },
              { path: 'produtos/:id', element: <ProductDetailPage /> },
              { path: 'produtos/:id/editar', element: <ProductFormPage /> },
              { path: 'filamentos', element: <FilamentsPage /> },
              { path: 'filamentos/:id', element: <FilamentDetailPage /> },
              { path: 'impressoras', element: <PrintersPage /> },
              { path: 'insumos', element: <SuppliesPage /> },
              { path: 'insumos/:id', element: <SupplyDetailPage /> },
              { path: 'embalagens', element: <PackagingsPage /> },
              { path: 'despesas', element: <ExpensesPage /> },
              { path: 'configuracoes', element: <SettingsPage /> },
              { path: 'perfil', element: <ProfilePage /> },
              { path: '*', element: <RouteError /> },
            ],
          },
        ],
      },
    ],
  },
]);
