# Requisitos — Filametris

> Gestão inteligente para impressão 3D. Fonte: especificação original do projeto (seções 1 a 26) e as 16 decisões aprovadas no documento de análise (16/12/2026).

## Escopo da versão 1

| Área                 | Requisito                                                                                                      | Situação                                            |
| -------------------- | -------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| Autenticação         | Cadastro, login, logout, recuperação e alteração de senha, perfil                                              | API pronta, telas na Etapa 4                        |
| Multiempresa         | Cada usuário tem a própria organização, isolamento total dos dados                                             | Implementado (API)                                  |
| Dashboard            | Indicadores, 5 gráficos, filtro por período, listas e atalhos                                                  | API pronta, telas na Etapa 4                        |
| Despesas             | CRUD, categorias e subcategorias, status Vencido automático, recorrência, comprovante, filtros, totais, CSV    | API pronta, telas na Etapa 4                        |
| Filamentos           | Cadastro, tipos de material, preço por kg/g, comprimento do rolo, histórico de compras e preço médio ponderado | API pronta, telas na Etapa 4                        |
| Impressoras          | Cadastro, conversão W ↔ kWh/h, depreciação, manutenção, energia e custo operacional por hora                   | API pronta, telas na Etapa 4                        |
| Parâmetros           | Energia, mão de obra, falha, margem, impostos, custo adicional, arredondamento                                 | API pronta, telas na Etapa 4                        |
| Perfis de venda      | Venda direta e marketplaces configuráveis, perfis padrão                                                       | API pronta, telas na Etapa 4                        |
| Insumos              | Cadastro, unidades com conversão, compras e custo médio                                                        | API pronta, telas na Etapa 4                        |
| Embalagens           | Modelos compostos por insumos, custo atualizado automaticamente, duplicar e arquivar                           | API pronta, telas na Etapa 4                        |
| Produtos             | Cadastro, kits com componentes, imagens, arquivos de impressão, licença, histórico de custos                   | API pronta, telas na Etapa 4                        |
| Projetos             | Quatro partes, cálculo em tempo real, comparação de perfis, simulação, versões imutáveis                       | API pronta, telas na Etapa 4                        |
| Calculadora rápida   | Mesmo motor dos projetos, copiar resumo, converter em projeto                                                  | Motor e endpoint de prévia prontos, tela na Etapa 4 |
| Dados demonstrativos | Seed identificado como fictício                                                                                | Pendente (Etapa 6)                                  |

## Fora do escopo (preparado para o futuro, sem implementação)

Controle de estoque, ordens e fila de produção, manutenção de impressoras, clientes, fornecedores como cadastro, vendas, pedidos, fluxo de caixa, relatórios financeiros, integrações (marketplaces, impressoras, fatiadores), visualizador 3D e cobrança de assinaturas. Ver [ROADMAP.md](ROADMAP.md).

## Requisitos não funcionais

- Interface em pt-BR, moeda BRL, código em inglês.
- Aritmética decimal em todos os cálculos financeiros; nada de ponto flutuante nem arredondamento intermediário.
- O back-end recalcula e valida tudo antes de salvar.
- Tema claro e escuro, layout responsivo (celular, tablet e desktop).
- Senhas com argon2id; token de acesso curto e refresh token rotativo em cookie httpOnly.
- Toda tabela de negócio tem `organization_id` e todas as consultas são filtradas por ele.
