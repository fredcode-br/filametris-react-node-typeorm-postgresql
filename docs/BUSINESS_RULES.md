# Regras de negócio — Filametris

As 16 decisões abaixo foram aprovadas em 16/12/2026 (documento de análise). Regras de baixo impacto tomadas durante a implementação estão marcadas com **(implementação)**.

## Decisões aprovadas

1. **Fórmula única de preço** para todos os perfis. Venda direta é um perfil com taxa percentual própria, zerada por padrão. A pergunta sobre taxa de maquininha ficou sem resposta; foi adotada a recomendação (campo configurável, padrão 0).
2. **Taxa de falha** só sobre o subtotal de impressão (filamento, energia, depreciação, manutenção). Padrão nas configurações, ajustável por projeto.
3. **Taxas fixas e frete** por unidade ou por pedido, definido em cada perfil. O projeto informa unidades por pedido (padrão 1).
4. **Precedência** de margem, impostos e taxas: projeto > perfil > configurações gerais.
5. **Multiempresa**: banco único, `organization_id` em toda tabela de negócio; a organização nasce no cadastro.
6. **Arquivos** em pasta local (padrão) ou armazenamento compatível com S3, chave por organização, URL assinada. Limites: 10 MB para imagens e comprovantes, 200 MB para arquivos 3D.
7. **Histórico**: só "Finalizado" congela. Finalizar grava uma versão imutável; recalcular cria a próxima versão e mantém a anterior.
8. **Vencido** é calculado na consulta (pendente com vencimento antes de hoje no fuso da empresa). Despesa sem vencimento nunca vence.
9. **Recorrências** geram ocorrências até 90 dias à frente, sem duplicar. Alterar a regra muda só ocorrências futuras não pagas.
10. **Custo de referência**: média ponderada das compras não canceladas, com frete. Ordem: manual > média > preço do cadastro.
11. **Base das quantidades**: cada linha declara se o valor é por ciclo, peça, unidade comercial ou lote.
12. **Indicadores de projetos** do dashboard: projetos Calculados e Finalizados, último cálculo, perfil principal (padrão: venda direta).
13. **Arredondamento** só no preço final, sempre para cima.
14. **Exclusão**: arquivamento ou exclusão lógica; cadastro usado em projeto só pode ser arquivado.
15. **Kits**: componentes com nome, quantidade e vínculo opcional a outro produto; o custo vem do projeto.
16. **Período do dashboard**: totais pela data da despesa; vencidas e próximas a vencer pela data de vencimento.

## Despesas

- Status gravados: pendente, pago, cancelado. "Vencido" é derivado (decisão 8).
- Marcar como paga exige data de pagamento. Cancelar mantém o registro.
- Excluir é lógico (`deleted_at`) e fica na auditoria. **Despesa paga não pode ser excluída**, só cancelada.
- Categoria obrigatória; a subcategoria precisa pertencer à categoria. Categorias e subcategorias podem ser criadas, renomeadas e arquivadas; as 14 iniciais vêm com a empresa.
- Recorrência: semanal, mensal ou anual, com intervalo. Mensal no dia 31 cai no último dia dos meses menores **(implementação)**. As ocorrências são geradas ao abrir a lista de despesas ou o dashboard, de forma idempotente (índice único por recorrência e data) **(implementação)**. Encerrar uma recorrência remove as ocorrências futuras não pagas e mantém o histórico.
- Despesas **não** entram no custo dos projetos (evita contar o mesmo filamento duas vezes).
- O CSV usa `;`, vírgula decimal e BOM UTF-8 para abrir corretamente no Excel; células que começam com `=`, `+`, `-` ou `@` são neutralizadas **(implementação)**.
- No dashboard, "Vencidas" mostra a situação de hoje, independente do período **(implementação)**.

## Cadastros

- Exclusão física só quando o registro não tem uso (compras, embalagens, projetos); caso contrário a API responde 409 e sugere arquivar.
- Duplicar cria uma cópia com "(cópia)" no nome; produtos duplicados ficam sem SKU (SKU é único por empresa).
- Filamento: diâmetro e peso maiores que zero; temperatura mínima ≤ máxima. Compras canceladas saem da média.
- Impressora: informe consumo em kWh/h **ou** potência em W; status ativa, em manutenção, inativa ou arquivada. A tarifa de energia vem das configurações.
- Insumo: a compra precisa usar unidade compatível com a do insumo. A unidade do insumo só muda para outra incompatível se ele ainda não tiver uso.
- Embalagem: cada insumo aparece uma vez; o custo é recalculado a cada leitura.
- Produto: kit tem peças por unidade e componentes; produto que não é kit não aceita componentes. Arquivo de impressão exige upload ou link (STL, 3MF, OBJ, GCODE, STEP, STP).
- Unidades do sistema não podem ser alteradas; a dimensão e o fator de uma unidade personalizada são fixos após a criação **(implementação)**.

## Projetos

- Status: Rascunho → Calculado → Finalizado, ou Cancelado.
- **Salvar** grava as linhas e o servidor recalcula. Com dados completos e válidos o projeto vira **Calculado** e um `project_calculation` é gravado; senão fica **Rascunho** e o motivo é devolvido **(implementação)**.
- **Finalizar** exige status Calculado e grava a versão 1 com linhas, preços resolvidos, parâmetros, perfis, versão do motor e resultados. O projeto fica somente leitura.
- **Recalcular** (finalizado) cria a versão seguinte com os valores de hoje; as anteriores continuam consultáveis.
- **Reabrir** volta o projeto para edição (Rascunho/Calculado); a próxima finalização gera nova versão.
- **Excluir** só projetos sem versões; os demais podem ser cancelados **(implementação)**.
- Peças físicas começam como unidades × peças por unidade do produto e podem ser editadas.
- Impressão sem filamento ou impressora cadastrados é aceita com valores manuais (preço por grama, kWh/h, depreciação/h, manutenção/h) — usado pela calculadora rápida **(implementação)**.
- O perfil principal do projeto define o preço e o lucro usados no dashboard e no histórico do produto; vazio usa o perfil padrão de venda direta.

## Valores iniciais de uma nova empresa **(implementação)**

Editáveis em Configurações: tarifa de energia R$ 0,95/kWh, mão de obra R$ 25,00/h, taxa de falha 5%, margem 30%, impostos 0%, sem arredondamento, perfil "Venda direta" (taxas zeradas) como padrão. Nenhum perfil de marketplace é criado com taxas fixas no código: o usuário cadastra os seus.

## Segurança e integridade

- IDs de outra organização respondem 404. Referências cruzadas (ex.: projeto apontando para impressora de outra empresa) são recusadas.
- `CHECK` no banco impedem quantidades, valores e percentuais fora da faixa, além da validação Zod.
- Divisões por zero e denominadores ≤ 0 são bloqueados pelo motor com mensagem clara.
