import { Copy, ExternalLink } from 'lucide-react';
import type { ReactNode } from 'react';
import { toast } from 'sonner';
import type { ChannelStatus } from '@/lib/types';

/** What changes from one sales channel to another in the integration screens. */
export interface SalesChannel {
  /** Prefix of the query keys and name of the parameter with the result of the authorization. */
  key: 'ml' | 'shopee';
  base: string;
  name: string;
  /** With article: "Desconectar o Mercado Livre". */
  the: string;
  /** "vendas do Mercado Livre", "vendas da Shopee" */
  from: string;
  /** "Anúncios no Mercado Livre", "Anúncios na Shopee" */
  at: string;
  account: { label: string; connect: string; connected: string; disconnected: string };
  /** Value sent to the API when the quantity of the listing is the starting one. */
  listingSource: string;
  zeroStockHint: string;
  fullLabel: string;
  outcomes: Record<string, string>;
  setup: (status: ChannelStatus) => ReactNode;
}

function CopyValue({ value }: { value: string }) {
  return (
    <button
      type="button"
      title="Copiar"
      className="mt-1 flex w-full items-start gap-1.5 rounded-md bg-muted px-2 py-1.5 text-left font-mono text-xs break-all hover:bg-muted/70"
      onClick={() => {
        void navigator.clipboard?.writeText(value);
        toast.success('Copiado.');
      }}
    >
      <Copy className="mt-0.5 size-3.5 shrink-0" /> {value}
    </button>
  );
}

function ConsoleLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-1 text-primary hover:underline"
    >
      {children} <ExternalLink className="size-3.5" />
    </a>
  );
}

export function SetupSteps({ channel, status }: { channel: SalesChannel; status: ChannelStatus }) {
  return <ol className="grid list-decimal gap-3 pl-5">{channel.setup(status)}</ol>;
}

export const MERCADO_LIVRE: SalesChannel = {
  key: 'ml',
  base: '/integrations/mercado-livre',
  name: 'Mercado Livre',
  the: 'o Mercado Livre',
  from: 'do Mercado Livre',
  at: 'no Mercado Livre',
  account: {
    label: 'Conta',
    connect: 'Conectar conta',
    connected: 'Conta do Mercado Livre conectada',
    disconnected: 'Conta desconectada',
  },
  listingSource: 'mercado_livre',
  zeroStockHint: 'Com estoque zero, o Mercado Livre pausa o anúncio.',
  fullLabel: 'Estoque no Full',
  outcomes: {
    expired: 'A autorização expirou. Tente conectar de novo.',
    denied: 'A autorização não foi concluída no Mercado Livre.',
    in_use: 'Esta conta do Mercado Livre já está conectada a outra empresa.',
    failed: 'O Mercado Livre recusou a conexão. Confira os dados do aplicativo e tente de novo.',
  },
  setup: (status) => (
    <>
      <li>
        Entre no{' '}
        <ConsoleLink href="https://developers.mercadolivre.com.br/devcenter">
          DevCenter do Mercado Livre
        </ConsoleLink>{' '}
        com a conta da loja e crie um aplicativo, com permissão de leitura e escrita e acesso
        offline (refresh token).
      </li>
      <li>
        Em URI de redirect, informe:
        <CopyValue value={status.redirectUri} />
      </li>
      <li>
        Em notificações, marque o tópico <code>orders_v2</code> e informe:
        <CopyValue value={status.notificationsUrl} />
      </li>
      <li>
        Cadastre o ID e a chave secreta do aplicativo nas variáveis <code>ML_CLIENT_ID</code> e{' '}
        <code>ML_CLIENT_SECRET</code> do servidor. Depois, volte aqui para conectar a conta.
      </li>
    </>
  ),
};

export const SHOPEE: SalesChannel = {
  key: 'shopee',
  base: '/integrations/shopee',
  name: 'Shopee',
  the: 'a Shopee',
  from: 'da Shopee',
  at: 'na Shopee',
  account: {
    label: 'Loja',
    connect: 'Conectar loja',
    connected: 'Loja da Shopee conectada',
    disconnected: 'Loja desconectada',
  },
  listingSource: 'shopee',
  zeroStockHint: 'Com estoque zero, a Shopee mostra o anúncio como esgotado.',
  fullLabel: 'Estoque no depósito da Shopee',
  outcomes: {
    expired: 'A autorização expirou. Tente conectar de novo.',
    denied: 'A autorização não foi concluída na Shopee.',
    in_use: 'Esta loja da Shopee já está conectada a outra empresa.',
    many_shops: 'Autorize uma loja só: selecione apenas ela na tela da Shopee.',
    failed: 'A Shopee recusou a conexão. Confira os dados do aplicativo e tente de novo.',
  },
  setup: (status) => (
    <>
      <li>
        Crie uma conta de desenvolvedor na{' '}
        <ConsoleLink href="https://open.shopee.com">Shopee Open Platform</ConsoleLink>, do tipo
        Registered Business Seller. É preciso ter CNPJ e ao menos 1 pedido nos últimos 30 dias, e a
        Shopee leva até 3 dias úteis para aprovar.
      </li>
      <li>
        No Console, crie um aplicativo com acesso a produtos e pedidos e peça a publicação (Go
        Live). No domínio de redirecionamento de produção (Live Redirect URL Domain), informe:
        <CopyValue value={new URL(status.redirectUri).origin} />
      </li>
      <li>
        Nas notificações (Push Mechanism), ative <code>order_status_push</code> e informe:
        <CopyValue value={status.notificationsUrl} />
      </li>
      <li>
        Cadastre o Live Partner ID e a Live Partner Key nas variáveis <code>SHOPEE_PARTNER_ID</code>{' '}
        e <code>SHOPEE_PARTNER_KEY</code> do servidor. Depois, volte aqui para conectar a loja.
      </li>
    </>
  ),
};

export const SALES_CHANNELS = [MERCADO_LIVRE, SHOPEE];
