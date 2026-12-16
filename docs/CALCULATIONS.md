# Fórmulas de cálculo — Filametris

Todas as fórmulas estão em `packages/calc-engine` e são cobertas por testes (`packages/calc-engine/test`). Percentuais são digitados como na tela (14,5 = 14,5%) e convertidos para decimal (0,145) antes do cálculo. Valores intermediários mantêm precisão total (40 dígitos); a tela mostra 2 casas.

## Filamentos

| Valor                         | Fórmula                                                        |
| ----------------------------- | -------------------------------------------------------------- |
| Preço por kg                  | preço do rolo ÷ peso líquido (kg)                              |
| Preço por grama               | preço por kg ÷ 1.000                                           |
| Comprimento do rolo (m)       | (peso kg × 1.000) ÷ (densidade g/cm³ × π × (diâmetro mm ÷ 2)²) |
| Preço médio ponderado (R$/kg) | Σ(valor + frete das compras não canceladas) ÷ Σ(peso líquido)  |

- Comprimento: usa o comprimento informado pelo fabricante, se houver; senão calcula com a densidade do filamento ou, na falta dela, a densidade padrão do material (PLA 1,24; PETG 1,27; ABS 1,04; ASA 1,07; TPU 1,21; Nylon 1,14; PC 1,20).
- Preço de referência usado nos projetos: **valor manual > preço médio ponderado > preço do rolo ÷ peso**.
- Exemplo: 1 kg de PLA 1,75 mm → 1.000 ÷ (1,24 × π × 0,875²) = **335,28 m**.

## Impressoras

| Valor               | Fórmula                                                |
| ------------------- | ------------------------------------------------------ |
| Consumo             | W ÷ 1.000 = kWh por hora (150 W = 0,15 kWh/h)          |
| Depreciação/h       | (valor de referência − valor residual) ÷ vida útil (h) |
| Manutenção/h        | custo de manutenção na vida útil ÷ vida útil (h)       |
| Energia/h           | consumo (kWh/h) × tarifa (R$/kWh)                      |
| Custo operacional/h | depreciação/h + manutenção/h + energia/h               |

Valor de referência vazio usa o valor de aquisição. O residual não pode superar o valor de referência; a vida útil precisa ser maior que zero.

Exemplo: referência R$ 4.000, residual R$ 1.000, 6.000 h, manutenção R$ 1.200, 150 W, tarifa R$ 0,95 → 0,50 + 0,20 + 0,1425 = **R$ 0,8425/h**.

## Insumos, unidades e embalagens

- Custo unitário = valor total ÷ quantidade. Custo de referência: **valor manual > média ponderada das compras** (Σ valor + frete ÷ Σ quantidade convertida para a unidade do insumo).
- Conversões: un; g ↔ kg (×1.000); cm ↔ m (×0,01); ml ↔ L (×1.000). Unidades personalizadas sem dimensão só se relacionam com elas mesmas. Unidades incompatíveis são rejeitadas.
- Custo da embalagem = Σ(quantidade convertida × custo unitário do insumo). Muda automaticamente quando o custo do insumo muda; projetos finalizados guardam o valor da época.
- Exemplo da especificação: caixa R$ 1,20 + 0,30 m de plástico bolha (R$ 1,50/m) R$ 0,45 + etiqueta R$ 0,10 + 50 cm de fita (R$ 0,30/m) R$ 0,15 = **R$ 1,90**.

## Custo do projeto (lote)

Cada linha declara sua base, e o motor converte tudo para o lote:

| Linha                            | Base                            | Multiplicador            |
| -------------------------------- | ------------------------------- | ------------------------ |
| Impressão                        | por ciclo                       | × ciclos                 |
| Trabalho, insumos, outros custos | lote, unidade comercial ou peça | × 1, × unidades, × peças |
| Embalagens                       | lote ou unidade comercial       | × 1, × unidades          |

| Custo                        | Fórmula                                                                 |
| ---------------------------- | ----------------------------------------------------------------------- |
| Filamento                    | gramas totais × preço por grama                                         |
| Energia                      | horas de impressão × kWh/h × tarifa                                     |
| Depreciação                  | horas de impressão × depreciação/h                                      |
| Manutenção                   | horas de impressão × manutenção/h                                       |
| Mão de obra                  | horas de trabalho humano × custo/h (independente do tempo de impressão) |
| Insumos                      | Σ quantidade no lote × custo unitário                                   |
| Embalagens                   | Σ quantidade no lote × custo da embalagem                               |
| Outros custos                | Σ quantidade no lote × valor                                            |
| **Subtotal de impressão**    | filamento + energia + depreciação + manutenção                          |
| Custo esperado de impressão  | subtotal de impressão ÷ (1 − taxa de falha)                             |
| **Custo estimado de falhas** | custo esperado − subtotal de impressão                                  |
| **Subtotal geral**           | subtotal de impressão + mão de obra + insumos + embalagens + outros     |
| **Custo total**              | subtotal geral + custo estimado de falhas                               |
| Custo por unidade comercial  | custo total ÷ unidades comerciais                                       |
| Custo por peça física        | custo total ÷ peças físicas                                             |

A taxa de falha incide **só** sobre o subtotal de impressão (decisão 2). Faixa aceita: 0% a 99%.

Exemplo da especificação: 150 g e 4 h por ciclo, 3 ciclos → 450 g e 12 h. Com R$ 0,09/g, 0,15 kWh/h, tarifa R$ 1, depreciação R$ 0,50/h e manutenção R$ 0,20/h: 40,50 + 1,80 + 6,00 + 2,40 = **R$ 50,70**. Com falha de 5% sobre R$ 10,00: custo esperado R$ 10,53 e falhas R$ 0,53.

Kit: 10 kits de 4 peças = 10 unidades e 40 peças; um ímã por peça e uma caixa por kit consomem 40 ímãs e 10 caixas.

## Precificação (uma fórmula para todos os perfis)

```
Fᵤ = taxa fixa/u + frete assumido/u + outros custos fixos/u + custo adicional por unidade (configurações)
P  = (Cᵤ + Fᵤ) ÷ (1 − m − t − f)
```

- Cᵤ: custo de produção por unidade comercial; m: margem sobre o preço; t: impostos sobre o preço; f: taxa percentual do canal.
- Valores "por pedido" são divididos pelas unidades por pedido do projeto (padrão 1).
- Venda direta é um perfil como os outros: taxa percentual própria (maquininha, Pix, gateway), zerada por padrão.
- **Precedência**: projeto > perfil de venda > configurações gerais (campo vazio herda).
- Se m + t + f ≥ 100%, o cálculo é bloqueado: "A soma de margem, impostos e taxas precisa ser menor que 100%".
- **Arredondamento** (só no preço final, sempre para cima): nenhum, R$ 0,10, R$ 0,50, R$ 1,00 ou final ,90. Lucro e margem são recalculados com o preço arredondado.

No preço P:

| Valor                       | Fórmula                                          |
| --------------------------- | ------------------------------------------------ |
| Taxas                       | P × f + taxa fixa/u                              |
| Impostos                    | P × t                                            |
| Receita líquida             | P − taxas − impostos − frete/u − outros custos/u |
| Lucro                       | receita líquida − Cᵤ                             |
| Margem efetiva              | lucro ÷ P                                        |
| Markup                      | P ÷ Cᵤ                                           |
| Preço mínimo (sem prejuízo) | (Cᵤ + Fᵤ) ÷ (1 − t − f)                          |

Exemplo aprovado: Cᵤ R$ 20,00, taxa fixa R$ 6,00/u, m 30%, t 6%, f 14% → P = 26 ÷ 0,50 = **R$ 52,00**; taxas R$ 13,28, impostos R$ 3,12, lucro R$ 15,60 (30%), markup 2,6×. Com a taxa fixa por pedido e 3 unidades por pedido: P = **R$ 44,00**.

A **simulação** recebe um preço digitado e mostra os mesmos valores; lucro negativo gera alerta de prejuízo.
