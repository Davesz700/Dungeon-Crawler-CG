---
name: dungeon-item-creation
description: Create or update data-driven items, equipment, consumables, and their 3D models in the Dungeon Crawler repository. Use when a request changes an item definition, appearance, pickup model, equipped representation, inventory icon, or item documentation.
---

# Criação de itens do Dungeon Crawler

Use esta skill para levar um pedido de item até uma integração coerente com o jogo. Preserve as decisões da equipe e o estilo procedural existente.

## Antes de editar

1. Leia `AGENTS.md`, `ARCHITECTURE.md` (com atenção à seção 21) e `docs/modules/items-design.md`. A documentação do repositório prevalece sobre este resumo quando houver diferença.
2. Confira `.agent-local/assignment.md` e respeite o procedimento local de módulo antes de mudar código. Uma tarefa explicitamente fora do módulo selecionado pode ser atendida dentro do escopo pedido.
3. Inspecione o estado real dos arquivos relevantes: `dungeon-crawler/src/contracts/equipment.ts`, `src/items/catalog.ts`, `src/shared/models/ItemModel.ts`, `EquipmentModels.ts`, `VariantModels.ts`, `ModelBuilder.ts`, `src/player/PlayerAvatar.ts`, `PlayerViewModel.ts`, `src/items/ItemsManager.ts`, `src/ui/components/ItemIcon.tsx` e os testes existentes. Os caminhos são relativos a `dungeon-crawler/` salvo indicação contrária.
4. Descubra os scripts disponíveis em `dungeon-crawler/package.json`. Não presuma comandos.

Se o usuário estiver descrevendo uma ideia ou pedindo brainstorming, não altere arquivos. Se pedir implementação, determine a categoria, classe permitida, espaço, atributos, durabilidade/desgaste, efeitos, recarga, estilo visual e representações afetadas. Faça perguntas apenas quando faltar uma decisão que não possa ser inferida com segurança das regras aprovadas.

## Fonte de dados e regras

- Mantenha definições imutáveis e tipadas em `src/items/catalog.ts`, usando os contratos existentes em `src/contracts/equipment.ts`. Não espalhe nomes, estatísticas ou regras do item em condicionais desconectadas.
- Use efeitos e estilos discriminados por tipos conhecidos. Não execute funções arbitrárias vindas de uma definição de item e não use `any` para contornar contratos.
- Preserve as regras de classe, espaço, inventário, pilhas, atributos absolutos, durabilidade, quebra, reparo, recarga e balanceamento registradas em `ARCHITECTURE.md` e `docs/modules/items-design.md`. Não altere regras de combate ou progressão como efeito colateral de adicionar conteúdo.
- Para um item puramente visual, não mude suas estatísticas. Para estatísticas novas, confirme que os consumidores existentes as suportam e atualize os contratos e integrações necessários na mesma mudança.
- Não introduza dependências para criar um item.

## Modelos e integração visual

- Modelos de equipamento e consumíveis são geometria Three.js procedural em `src/shared/models/`. `createItemModel(item)` é a fonte comum para pickup, mão e equipamento; prefira adicionar uma variante orientada por dados a duplicar o modelo em cada contexto.
- Para variantes de modelos, use o `visual.modelStyle` tipado e amplie o despacho existente em `ItemModel.ts`/`VariantModels.ts`. Use `addItemDetails` quando detalhes devem compor uma peça base. Preserve nomes de malhas e materiais usados como pontos de integração, como `sword-blade`, `sword-grip` e `item-crystal`.
- Use `ModelBuilder` para criar malhas, materiais e texturas. Cada modelo é dono de seus recursos; compartilhe materiais/texturas somente dentro desse modelo e preserve a limpeza via `disposeModel`. Não compartilhe uma malha ou material descartável entre pickup, mão e corpo.
- Se a peça veste o personagem, confira seus mounts e a substituição/liberação em `PlayerAvatar.ts`. Se é arma ou escudo na primeira pessoa, confira `PlayerViewModel.ts`. Não mostre anéis no corpo: a decisão atual é mantê-los invisíveis quando equipados.
- Confira o pickup em `ItemsManager.ts`, incluindo escala, ponto de apoio e volume usado para seleção por mira. Evite colocar detalhes importantes fora do volume selecionável.
- Atualize o ícone SVG em `src/ui/components/ItemIcon.tsx` se a silhueta/categoria exigir novo ícone. Preserve tooltip, durabilidade, quantidade, atalhos e atributos apresentados pelos componentes de inventário.
- Use texturas e UVs compatíveis com a geometria quando melhorarem o modelo; evite distorção e preserve a integração com as luzes. Para o estilo atual, prefira formas simples, materiais Three.js e detalhes geométricos locais em vez de novas imagens rasterizadas.
- Caso o modelo precise de uma regra visual nova (cor de quebra, escala da lâmina ou material emissivo, por exemplo), implemente-a na aparência compartilhada para que seja consistente em todas as representações.

## Direção visual já aprovada

Consulte `docs/modules/items-design.md` para o registro completo. Preserve especialmente:

- Todas as espadas são pontiagudas. A básica tem cabo amarelo; a curta usa lâmina 30% menor e cabo verde; a pesada tem cabo vermelho.
- O kit de reparo é uma caixa de ferramentas com martelo e serrote cruzados.
- Anéis têm aro dourado e faixa contínua: Vitalidade verde; Força vermelha com cabeça de touro preta; Celeridade roxa com estrela rosa de quatro pontas; Precisão vermelha com retícula preta; Proteção verde com escudo verde sólido. O anel de Vitalidade não tem emblemas em V. O escudo de Proteção não tem contorno nem detalhes de outras cores.
- Cajado Ágil: haste fina, cristais verdes e folhas facetadas. Cajado de Impacto: haste grossa, cristal laranja e armação dourada.
- Armaduras reforçadas distinguem-se das básicas por detalhes próprios. Colar do Vento usa asas douradas e cristal azul; Colar do Poder usa cristal facetado laranja e moldura losangular.
- Poção de cura: frasco arredondado vermelho com cruz clara. Poção de mana: frasco azul facetado com raio dourado.
- Respeite a paleta e a construção low-poly já presentes; mantenha o modelo reconhecível em escala pequena e sob a iluminação do jogo.

## Testes e documentação

- Estenda `dungeon-crawler/tests/item-models.test.mjs` para variantes ou aparências; verifique geometria, UVs, independência de recursos e representação coerente no pickup, mão e corpo quando aplicável.
- Atualize os testes de catálogo, inventário, UI ou navegador que cubram o novo comportamento. Não enfraqueça assertions existentes para acomodar a implementação.
- Execute as verificações pertinentes disponíveis no `package.json` (por exemplo `npm test`, `npm run typecheck`, `npm run build` e o teste de navegador quando a integração visual/jogável mudar). Informe exatamente o que executou e o resultado; não alegue verificações não executadas.
- Atualize `docs/modules/items-design.md` para decisões de design ou balanceamento aprovadas e `docs/modules/items.md`/`ARCHITECTURE.md` quando a arquitetura ou responsabilidades realmente mudarem. Não replique documentação por uma alteração apenas cosmética.
- Mantenha relatórios e entregas em `docs/entrega-*` fora dos commits, conforme `.gitignore` e a preferência do usuário.

## Conclusão da tarefa

Resuma o item e as representações integradas, liste os arquivos alterados, registre testes executados e aponte decisões ou limitações que ainda dependam do usuário. Não faça commit ou push a menos que isso seja solicitado.
