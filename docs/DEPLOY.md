# Publicação no Railway

O sistema roda em **um serviço** (API e front-end no mesmo endereço, pelo `Dockerfile` da raiz) e **um PostgreSQL**, com um **volume** para os arquivos enviados. O Railway detecta o `Dockerfile` sozinho; não há `railway.json`, porque o Railway descontinuou esse formato.

## Montagem

1. Crie um projeto com um PostgreSQL (serviço `Postgres`).
2. Crie um serviço a partir deste repositório, branch `main`.
3. Anexe um volume ao serviço em `/app/uploads`.
4. Gere um domínio público para o serviço.
5. Defina as variáveis abaixo e, nas configurações, o healthcheck em `/health`.

| Variável                  | Valor                                           | Motivo                                              |
| ------------------------- | ----------------------------------------------- | --------------------------------------------------- |
| `DATABASE_URL`            | `${{Postgres.DATABASE_URL}}`                    | Rede privada do projeto                             |
| `DATABASE_RUN_MIGRATIONS` | `true`                                          | Atualiza o banco a cada deploy                      |
| `JWT_ACCESS_SECRET`       | saída de `openssl rand -base64 48`              | Assina as sessões; não reutilize o do ambiente dev  |
| `API_PUBLIC_URL`          | `https://${{RAILWAY_PUBLIC_DOMAIN}}`            | Links dos arquivos                                  |
| `WEB_URL`                 | `https://${{RAILWAY_PUBLIC_DOMAIN}}`            | Link de recuperação de senha                        |
| `CORS_ORIGINS`            | `https://${{RAILWAY_PUBLIC_DOMAIN}}`            | Origem permitida                                    |
| `COOKIE_SECURE`           | `true`                                          | Cookie só por HTTPS                                 |
| `STORAGE_DRIVER`          | `local`                                         | Arquivos no volume                                  |
| `STORAGE_LOCAL_DIR`       | `/app/uploads`                                  | Ponto de montagem do volume                         |
| `RAILWAY_RUN_UID`         | `0`                                             | O volume pertence ao root                           |
| `CLIENT_IP_HEADER`        | `x-real-ip`                                     | Limite de tentativas de login por cliente           |
| `ALLOW_REGISTRATION`      | `false` (`true` só para criar a primeira conta) | Qualquer pessoa com o endereço poderia se cadastrar |

Para as lojas, veja [Mercado Livre](#mercado-livre) e [Shopee](#shopee).

`PORT` é definida pelo Railway.

Não execute os dados demonstrativos (`seeds/demo.js`) em um endereço público: a senha da conta é conhecida.

## Mercado Livre

A integração fica desligada até o servidor ter `ML_CLIENT_ID` e `ML_CLIENT_SECRET`.

1. No [DevCenter](https://developers.mercadolivre.com.br/devcenter), entre com a conta da loja (o aplicativo não pode ser transferido depois) e crie um aplicativo com leitura, escrita e acesso offline.
2. URI de redirect: `https://<domínio>/api/v1/integrations/mercado-livre/callback`.
3. Notificações: tópico `orders_v2`, em `https://<domínio>/api/v1/integrations/mercado-livre/notifications`.
4. Cadastre as duas variáveis no serviço. A chave secreta não vai para o repositório.
5. No sistema, em Configurações › Integrações, conecte com o administrador da conta, busque os anúncios e vincule-os aos produtos.

Renovar a chave secreta, trocar a senha da conta ou revogar o acesso exige conectar de novo.

## Shopee

A integração fica desligada até o servidor ter `SHOPEE_PARTNER_ID` e `SHOPEE_PARTNER_KEY`.

1. Na [Shopee Open Platform](https://open.shopee.com), crie uma conta de desenvolvedor do tipo Shopee Seller › Registered Business Seller. No Brasil, a [Shopee exige](https://open.shopee.com/developer-guide/12) CNPJ e ao menos 1 pedido nos últimos 30 dias; a análise leva até 3 dias úteis.
2. No Console, crie um aplicativo com acesso a produtos e pedidos e peça a publicação (Go Live).
3. Live Redirect URL Domain: `https://<domínio>`. O retorno é `https://<domínio>/api/v1/integrations/shopee/callback`.
4. Push Mechanism: ative `order_status_push`, em `https://<domínio>/api/v1/integrations/shopee/notifications`.
5. Cadastre o Live Partner ID e a Live Partner Key nas duas variáveis. A chave não vai para o repositório.
6. No sistema, em Configurações › Integrações, conecte a loja, busque os anúncios e vincule-os aos produtos.

A Live Partner Key vence a cada 180 dias: gere outra no Console e atualize a variável, sem conectar de novo. Para usar outra conta de desenvolvedor, troque as duas variáveis e conecte a mesma loja; os vínculos continuam. Trocar `JWT_ACCESS_SECRET` também exige conectar de novo, porque os tokens são cifrados com ela.

Para testar no ambiente de testes da Shopee, defina também `SHOPEE_AUTH_URL=https://open.sandbox.test-stable.shopee.com.br` e `SHOPEE_API_URL=https://openplatform.sandbox.test-stable.shopee.sg`.

## Limites

- **E-mail**: o Railway só libera SMTP a partir do plano Pro. Sem isso, "Esqueci minha senha" não envia o link; a troca de senha com a sessão aberta funciona.
- **Arquivos**: o volume tem o limite do plano (5 GB no Hobby). Cada envio precisa terminar em até 5 minutos.
- **Atualizações**: com volume, cada deploy deixa o sistema fora do ar por alguns instantes.
- **Backup**: `scripts/backup.ps1` copia só o banco do Docker do computador. No Railway, ative os backups do volume do PostgreSQL e do volume de arquivos.
