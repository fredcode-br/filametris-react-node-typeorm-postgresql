import {
  Box,
  Calculator,
  ChevronsLeft,
  ChevronsRight,
  CircleUser,
  FolderKanban,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Package,
  Printer,
  Receipt,
  Settings,
  Sun,
  Wrench,
  Disc3,
  X,
} from 'lucide-react';
import { Dialog } from 'radix-ui';
import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useAuth } from '@/lib/auth';
import { cn } from '@/lib/utils';
import { Logo } from './logo';

const NAV = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/projetos', label: 'Projetos', icon: FolderKanban },
  { to: '/impressoes', label: 'Impressões', icon: Layers },
  { to: '/calculadora', label: 'Calculadora rápida', icon: Calculator },
  { to: '/produtos', label: 'Produtos', icon: Box },
  { to: '/filamentos', label: 'Filamentos', icon: Disc3 },
  { to: '/impressoras', label: 'Impressoras', icon: Printer },
  { to: '/insumos', label: 'Insumos', icon: Wrench },
  { to: '/embalagens', label: 'Embalagens', icon: Package },
  { to: '/despesas', label: 'Despesas', icon: Receipt },
  { to: '/configuracoes', label: 'Configurações', icon: Settings },
];

export function useTheme() {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'));
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    try {
      localStorage.setItem('fm-theme', dark ? 'dark' : 'light');
    } catch {
      /* private mode */
    }
  }, [dark]);
  return { dark, toggle: () => setDark((d) => !d) };
}

function NavItems({ collapsed, onNavigate }: { collapsed: boolean; onNavigate?: () => void }) {
  return (
    <nav className="grid gap-0.5 px-2" aria-label="Menu principal">
      {NAV.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.end}
          onClick={onNavigate}
          title={collapsed ? item.label : undefined}
          className={({ isActive }) =>
            cn(
              'flex h-9 items-center gap-3 pointer-coarse:h-11 rounded-md px-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground',
              isActive && 'bg-primary/10 text-primary hover:bg-primary/15 hover:text-primary',
              collapsed && 'justify-center px-0',
            )
          }
        >
          <item.icon className="size-4 shrink-0" />
          {!collapsed && <span className="truncate">{item.label}</span>}
        </NavLink>
      ))}
    </nav>
  );
}

export function AppLayout() {
  const { user, organization, signOut } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const theme = useTheme();
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('fm-sidebar') === '1');
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    localStorage.setItem('fm-sidebar', collapsed ? '1' : '0');
  }, [collapsed]);
  useEffect(() => setMobileOpen(false), [location.pathname]);
  // The open menu locks the page scroll, so close it when the fixed sidebar takes over (rotation).
  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 64rem)');
    const close = () => desktop.matches && setMobileOpen(false);
    desktop.addEventListener('change', close);
    return () => desktop.removeEventListener('change', close);
  }, []);

  return (
    <div className="flex min-h-dvh">
      <a
        href="#conteudo"
        className="sr-only z-50 rounded bg-primary px-3 py-2 text-primary-foreground focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        Pular para o conteúdo
      </a>
      {/* Desktop sidebar */}
      <aside
        className={cn(
          'sticky top-0 hidden h-dvh shrink-0 flex-col border-r bg-sidebar transition-[width] duration-200 lg:flex',
          collapsed ? 'w-16' : 'w-60',
        )}
      >
        <div className={cn('flex h-14 items-center px-4', collapsed && 'justify-center px-0')}>
          <Link to="/" aria-label="Filametris — início">
            <Logo compact={collapsed} />
          </Link>
        </div>
        <div className="flex-1 overflow-y-auto py-2">
          <NavItems collapsed={collapsed} />
        </div>
        <div className="border-t p-2">
          <Button
            variant="ghost"
            size="sm"
            className={cn(
              'w-full justify-start text-muted-foreground',
              collapsed && 'justify-center',
            )}
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? 'Expandir menu' : 'Recolher menu'}
          >
            {collapsed ? <ChevronsRight /> : <ChevronsLeft />}
            {!collapsed && 'Recolher'}
          </Button>
        </div>
      </aside>

      {/* Mobile drawer */}
      <Dialog.Root open={mobileOpen} onOpenChange={setMobileOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-40 bg-black/50 animate-in fade-in-0 lg:hidden" />
          <Dialog.Content
            aria-describedby={undefined}
            className="fixed inset-y-0 left-0 z-50 flex w-72 max-w-[85vw] flex-col bg-sidebar shadow-xl outline-none animate-in slide-in-from-left lg:hidden"
          >
            <Dialog.Title className="sr-only">Menu</Dialog.Title>
            <div className="flex h-14 shrink-0 items-center justify-between pr-2 pl-4">
              <Logo />
              <Dialog.Close asChild>
                <Button variant="ghost" size="icon" aria-label="Fechar menu">
                  <X />
                </Button>
              </Dialog.Close>
            </div>
            {organization?.name && (
              <p className="truncate px-4 pb-2 text-sm text-muted-foreground">
                {organization.name}
              </p>
            )}
            <div className="flex-1 overflow-y-auto py-2">
              <NavItems collapsed={false} onNavigate={() => setMobileOpen(false)} />
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b bg-background/85 px-4 backdrop-blur sm:px-6">
          <Button
            variant="ghost"
            size="icon"
            className="lg:hidden"
            onClick={() => setMobileOpen(true)}
            aria-label="Abrir menu"
          >
            <Menu />
          </Button>
          <div className="lg:hidden">
            <Logo />
          </div>
          <p className="hidden truncate text-sm text-muted-foreground lg:block">
            {organization?.name}
          </p>
          <div className="ml-auto flex items-center gap-1">
            <Button
              variant="ghost"
              size="icon"
              onClick={theme.toggle}
              aria-label={theme.dark ? 'Usar tema claro' : 'Usar tema escuro'}
            >
              {theme.dark ? <Sun /> : <Moon />}
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="sm" className="gap-2" aria-label="Menu da conta">
                  <span className="flex size-7 items-center justify-center rounded-full bg-primary/15 text-xs font-semibold text-primary">
                    {user?.name.slice(0, 1).toUpperCase()}
                  </span>
                  <span className="hidden max-w-32 truncate sm:inline">{user?.name}</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel>
                  <p className="truncate">{user?.name}</p>
                  <p className="truncate text-xs font-normal text-muted-foreground">
                    {user?.email}
                  </p>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => navigate('/perfil')}>
                  <CircleUser /> Meu perfil
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => navigate('/configuracoes')}>
                  <Settings /> Configurações
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onSelect={() => void signOut().then(() => navigate('/entrar', { replace: true }))}
                >
                  <LogOut /> Sair
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>
        <main id="conteudo" className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:py-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
