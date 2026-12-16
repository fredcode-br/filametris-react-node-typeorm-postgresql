import { Outlet } from 'react-router';
import { Logo } from './logo';

export function AuthLayout() {
  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <div className="flex flex-col px-6 py-8 sm:px-10">
        <Logo />
        <div className="flex flex-1 items-center justify-center py-10">
          <div className="w-full max-w-sm">
            <Outlet />
          </div>
        </div>
        <p className="text-xs text-muted-foreground">Gestão inteligente para impressão 3D</p>
      </div>
      <div className="relative hidden overflow-hidden bg-primary lg:block">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_20%,rgba(255,255,255,0.18),transparent_55%)]" />
        <div className="relative flex h-full flex-col justify-end p-12 text-primary-foreground">
          <p className="max-w-md text-3xl leading-tight font-semibold">
            Saiba quanto custa cada peça e por quanto vender.
          </p>
          <p className="mt-4 max-w-md text-primary-foreground/80">
            Filamento, energia, depreciação, mão de obra, insumos, embalagens, falhas e taxas de
            marketplace em um só cálculo.
          </p>
        </div>
      </div>
    </div>
  );
}
