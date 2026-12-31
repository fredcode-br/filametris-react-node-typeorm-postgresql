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
- Duplicar cria uma cópia com "(cópia)" no nome; a cópia recebe um SKU automático novo (SKU é único por empresa).
- Filamento: diâmetro e peso maiores que zero; temperatura mínima ≤ máxima. Compras canceladas saem da média.
- Impressora: informe consumo em kWh/h **ou** potência em W; status ativa, em manutenção, inativa ou arquivada. A tarifa de energia vem das configurações.
- Insumo: a compra precisa usar unidade compatível com a do insumo. A unidade do insumo só muda para outra incompatível se ele ainda não tiver uso.
- Embalagem: cada insumo aparece uma vez; o custo é recalculado a cada leitura.
- Produto: kit tem peças por unidade e componentes; produto que não é kit não aceita componentes. Arquivo de impressão exige upload ou link (STL, 3MF, OBJ, GCODE, STEP, STP).
- Unidades do sistema não podem ser alteradas; a dimensão e o fator de uma unidade personalizada são fixos após a criação **(implementação)**.

## SKU automático

- Formato: código da categoria (3 letras) + número com 4 dígitos + código da cor (3 letras), sem separadores. Ex.: categoria Informática (INF), primeiro produto, cor Colorido (COL) → **INF0001COL**. O formato fica em `packages/shared/src/sku.ts` (`formatSku`).
- Toda categoria principal de produto tem um código de 3 letras (A–Z), único na empresa, arquivadas incluídas. Subcategorias não têm código. As categorias que já existiam receberam um código derivado do nome na migração `ProductSku`.
- Cores de produto são um cadastro próprio (nome, código de 3 letras único e cor de exibição opcional). Toda empresa começa com 16 cores (Branco BRA, Preto PRE, Colorido COL…).
- Todo produto tem SKU: categoria e cor são obrigatórias e o SKU é sempre gerado pelo sistema ao salvar (não há campo para digitar). A numeração é sequencial por categoria.
- Um SKU nunca se repete: a verificação inclui produtos arquivados e os SKUs reservados (tabela `retired_skus`). Ao excluir um produto, o SKU dele fica reservado para sempre. Quando o SKU de um produto muda (troca de cor ou de categoria), o anterior também fica reservado; só o próprio produto pode voltar a usá-lo (por exemplo, ao voltar para a cor original).
- Trocar só a cor mantém o número e troca o sufixo (INF0001COL → INF0001PRE). Trocar a categoria pega o próximo número da nova categoria. Salvar sem mudar categoria e cor mantém o SKU.
- Mudar o código de uma categoria ou cor não altera SKUs já gerados.
- Produtos cadastrados antes dessa regra e ainda sem SKU aparecem num aviso na lista de produtos; ao editar e escolher categoria e cor, o SKU é gerado. SKUs digitados antes (em qualquer formato) são mantidos ao escolher categoria e cor pela primeira vez.
- Se o SKU calculado já existir (por exemplo, digitado à mão antes), o próximo número livre é usado.
- SKUs digitados antes no mesmo formato são aproveitados: a migração `AdoptExistingSkus` dá à categoria o prefixo usado nos seus produtos (se estiver livre), guarda o número e escolhe a cor pelo sufixo; a sequência continua depois do maior número. Ao escolher a cor de um produto com SKU digitado nesse formato e com o código da categoria, o número é mantido.

## Pastas de arquivos

- Cada produto tem uma pasta `<Empresa>/Produtos/<SKU - Nome>` (só o nome quando não há SKU; um código curto é acrescentado se dois produtos tiverem o mesmo nome). Arquivos base ficam na raiz, imagens em `Imagens` e projetos de impressão em `Projetos`.
- O tipo do arquivo de impressão (base ou projeto) é escolhido no cadastro; o padrão é base para STL, OBJ e STEP e projeto para 3MF e G-code.
- Arquivos de impressão de um projeto (STL, 3MF, OBJ, G-code, STEP, por envio ou link) ficam na pasta `Projetos` do produto do projeto. Projeto sem produto guarda os arquivos em `<Empresa>/Projetos/<Nome do projeto>`; ao vincular um produto, os arquivos vão para a pasta dele. Podem ser anexados em qualquer status, porque não mudam o cálculo. Ao duplicar um projeto, os arquivos não são copiados.
- Comprovantes ficam em `<Empresa>/Despesas/<AAAA-MM>/<data> <descrição>`.
- Um envio fica em `<Empresa>/_Envios` até ser usado por um cadastro. Arquivo removido de um cadastro, ou de um produto excluído, vai para `<Empresa>/Lixeira` e nunca é apagado automaticamente.
- Produto duplicado recebe cópias dos arquivos, na pasta dele.
- Imagens de produto ganham uma miniatura WebP de até 480 px em `.cache/miniaturas` (no envio e, para as antigas, ao iniciar a API). Listas mostram a miniatura; a página do produto mostra a miniatura e troca pela original quando ela termina de carregar. O link de uma imagem é o mesmo durante o dia, para o navegador guardá-la em cache.
- Nomes repetidos na mesma pasta recebem " (2)", " (3)"…
- O sistema só move os arquivos que ele mesmo cadastrou. Outras pastas e arquivos colocados ali (por exemplo, `<Empresa>/Backups`) nunca são alterados. Se a empresa for renomeada, os arquivos do sistema vão para a pasta com o novo nome, e o resto fica onde está.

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

## Estoque

- Contado em **unidades de venda** (não em peças), só em números inteiros. Cada produto tem quantidade atual e mínima; abaixo da mínima aparece o aviso "Baixo" (mínima 0 = sem aviso).
- Toda mudança gera uma movimentação (`stock_movements`) com o saldo resultante: estoque inicial, entrada, saída, contagem, impressão, estorno, venda e cancelamento no Mercado Livre e na Shopee.
- Editar o produto sem mexer na quantidade não altera o estoque, mesmo que tenha havido venda com a tela aberta.
- Saída manual maior que o saldo é recusada. Uma venda do Mercado Livre ou da Shopee pode deixar o saldo negativo: significa que vendeu mais do que havia.
- Kits têm estoque próprio: vender ou lançar um kit não mexe no estoque dos componentes.
- Produto duplicado começa com estoque zero.

## Impressões

- Cada impressão pertence a um projeto não cancelado e tem status Imprimindo, Impresso, Cancelado ou Falhou. Impresso exige quantas peças boas resultaram.
- **Lançar no estoque** soma ao produto do projeto as peças ÷ peças por unidade, arredondadas para baixo; a quantidade pode ser ajustada antes. Só pode ser feito uma vez por impressão.
- Impressão lançada não pode ser editada nem excluída; estorne o lançamento antes. Projeto com impressões não pode ser excluído.
- Impressões não entram no custo dos projetos nem descontam filamento.

## Mercado Livre

- Uma conta por empresa. Só anúncios **vinculados** a um produto são alterados. Um produto pode ter vários anúncios; em anúncio com variações, o vínculo é por variação.
- **O Filametris é o principal**: a quantidade dele é enviada ao anúncio. Mudar a quantidade direto no Mercado Livre é desfeito na próxima atualização.
- Ao vincular, o usuário escolhe se vale a quantidade do anúncio ou a do Filametris. "Vincular por SKU" só vincula quando não há dúvida (produto nunca contado, ou quantidades iguais).
- Vendas são lidas pelos avisos do Mercado Livre e, por garantia, a cada 5 minutos. Cada pedido desconta uma única vez. Pedidos anteriores ao vínculo são ignorados.
- Em cada rodada as vendas são lidas antes do envio das quantidades. Se o anúncio tiver menos unidades que o esperado, o envio espera até 3 minutos pelo pedido, para não recolocar à venda uma unidade vendida.
- Pedido cancelado antes do envio volta ao estoque; depois do envio, não volta (lance a entrada manualmente se a peça retornar).
- Estoque zero pausa o anúncio (regra do Mercado Livre); ao repor, ele é reativado.
- Anúncios no **Full** não são sincronizados: o estoque fica no depósito do Mercado Livre.
- Falha de envio fica registrada no anúncio e é tentada de novo, com intervalo crescente até 1 hora.
- Os tokens são gravados cifrados; os avisos recebidos não são assinados, então servem só para antecipar a leitura na API.

## Shopee

Valem as regras do Mercado Livre (vínculo, Filametris como principal, espera pelo pedido, novas tentativas), com estas diferenças:

- Uma loja por empresa. Trocar o aplicativo da Shopee (`SHOPEE_PARTNER_ID`) exige conectar de novo; se a loja for a mesma, os vínculos continuam e as vendas do intervalo são lidas. Conectar outra loja apaga os vínculos da anterior.
- A Shopee separa a unidade assim que o pedido é feito, então pedidos ainda não pagos também descontam. Se o pagamento não vier, a Shopee cancela o pedido e a unidade volta.
- Cancelamento de parte de um pedido devolve só as unidades canceladas. Depois da coleta, nada volta sozinho.
- Estoque zero deixa o anúncio esgotado, sem pausá-lo.
- A Shopee não aceita quantidade menor que a reservada para uma promoção. O aviso aparece no anúncio até a promoção ser reduzida ou terminar.
- Não são sincronizados: anúncios com estoque no depósito da Shopee e anúncios com estoque em mais de um depósito.
- A autorização da loja vale no máximo 365 dias, e a chave do aplicativo, 180. A data da autorização aparece em Integrações.
- Dados do comprador não são pedidos à Shopee.

### Produto nas duas lojas

O estoque é um só. Uma venda em uma loja é enviada à outra na rodada seguinte, em segundos quando o aviso do pedido chega e em até cerca de 5 minutos quando ele se perde. Nesse intervalo, a última unidade pode ser vendida nas duas; o saldo então fica negativo.

## Valores iniciais de uma nova empresa **(implementação)**

Editáveis em Configurações: tarifa de energia R$ 0,95/kWh, mão de obra R$ 25,00/h, taxa de falha 5%, margem 30%, impostos 0%, sem arredondamento, perfil "Venda direta" (taxas zeradas) como padrão. Nenhum perfil de marketplace é criado com taxas fixas no código: o usuário cadastra os seus.

## Segurança e integridade

- IDs de outra organização respondem 404. Referências cruzadas (ex.: projeto apontando para impressora de outra empresa) são recusadas.
- `CHECK` no banco impedem quantidades, valores e percentuais fora da faixa, além da validação Zod.
- Divisões por zero e denominadores ≤ 0 são bloqueados pelo motor com mensagem clara.
