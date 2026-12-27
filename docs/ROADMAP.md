# Roadmap — Filametris

## Versão 1 (esta entrega)

Etapas 1 a 7 da especificação: estrutura, base (banco, autenticação, multiempresa, layout), cadastros, motor de cálculo, projetos e precificação, calculadora rápida, dashboard, dados demonstrativos e documentação.

## Melhorias sugeridas (dependem de autorização)

| Melhoria                                              | Por que ajuda                                          | Esforço |
| ----------------------------------------------------- | ------------------------------------------------------ | ------- |
| Desperdício de filamento por etapa (%)                | Cobre purga, troca de cor e saia                       | Baixo   |
| Custo indireto opcional por hora de máquina           | Embute aluguel e internet no preço de forma explícita  | Baixo   |
| Alerta de margem baixa por perfil                     | Avisa quando a margem efetiva fica abaixo de um limite | Baixo   |
| Janela de tempo no preço médio (ex.: 12 meses)        | Compras antigas não distorcem o custo atual            | Médio   |
| Taxas de marketplace por faixa de preço               | Hoje exige um perfil por faixa                         | Médio   |
| Exportar projeto em PDF e CSV                         | Orçamentos e arquivo                                   | Médio   |
| Row Level Security no PostgreSQL                      | Segunda barreira de isolamento                         | Médio   |
| PWA instalável                                        | Calculadora no celular como aplicativo                 | Médio   |
| Perder o tempo de preparação em impressões que falham | Taxa de falha também sobre parte da mão de obra        | Baixo   |

## Versões futuras (estrutura preparada, não implementado)

- Estoque de filamentos e insumos (as compras já são registradas).
- Ordens de produção, fila de impressão e planejamento.
- Histórico de manutenção de impressoras.
- Clientes, fornecedores, vendas, pedidos, fluxo de caixa e relatórios financeiros.
- Integrações com outros marketplaces (Shopee), impressoras 3D e fatiadores; importação de dados de arquivos de impressão.
- Visualizador de modelos 3D.
- Vários usuários por empresa com convites e permissões; gestão de assinaturas (`organizations.plan` e `organization_members.role` já existem).
