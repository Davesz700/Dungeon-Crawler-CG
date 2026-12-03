# Módulo Items

Implementação orientada a dados em `dungeon-crawler/src/items/`. As regras e os
valores iniciais estão em [items-design.md](items-design.md); decisões da equipe
estão na seção 21 de [ARCHITECTURE.md](../../ARCHITECTURE.md).

## Componentes

- `catalog.ts`: definições imutáveis e tipadas de armas, proteção, anéis, colares,
  poções de cura, mana e velocidade, kit universal e quatro armas alternativas
  do Guerreiro (espada curta, espada pesada, lança e machado de batalha), com
  validações na inicialização.
- `Inventory.ts`: exemplares, equipamento por classe, dois espaços de cinco
  consumíveis, atributos, RNG de crítico, desgaste, reparo, recargas e ativos.
- `ItemsManager.ts`: objetos no chão, garantias por andar, loot por derrota,
  seleção por mira/proximidade/oclusão, troca confirmada e descarte de pilhas.
- `contracts/equipment.ts`: dados compartilhados, snapshots e interface do
  inventário; sem dependência de implementações de Player ou UI.
- `shared/models/ItemModel.ts` e `EquipmentModels.ts`: malhas, UVs, materiais,
  proporções e aparência de quebra usados no chão, na mão e no corpo; a lança
  tem haste longa, empunhadura e ponta próprias. A seleção por mira usa o
  volume da peça, incluindo o topo de cajados e da lança, com tolerância de
  0,15 unidade; o limite de duas unidades e a oclusão por paredes permanecem.
- `shared/models/VariantModels.ts`: cajados alternativos, detalhes das sete
  armaduras reforçadas, colares e frascos distintos de cura, mana e velocidade. O corpo
  substitui a peça ao mudar sua definição e preserva a camada de câmera elevada.

## Fluxo jogável

I abre/fecha o inventário e pausa pelo Core. E interage com um item na mira,
a até duas unidades e sem parede no trajeto. Consumíveis são guardados, inclusive
com HP cheio; excedentes ficam no chão. Troca de equipamentos abre comparação
pausada, exige confirmação e devolve o exemplar anterior preservando seu estado.

1 e 2 usam os consumíveis correspondentes. Cura restaura até 25 HP; mana até 40,
somente no Mago; a poção de velocidade concede +30% de movimento por 10 s e não
consome outra unidade enquanto o efeito estiver ativo. Ausência de efeito não
consome. Kit abre seleção pausada,
restaura um equipamento a 100% e só é consumido após reparo válido. É possível
reparar antes da quebra e deixar uma pilha inteira no chão, com confirmação.

F ativa o colar equipado no Mago. O catálogo inicial contém Vento e Poder.
Passivos são recalculados ao trocar; ativos já iniciados preservam a potência
até acabar. Recargas e efeitos param com a simulação pausada e persistem entre
andares. Troca, reparo ou recolher o mesmo exemplar não zeram sua recarga.

## Integração

A composição cria Inventory, injeta sua interface no Player e no ItemsManager
e o retorna ao Core. GameSession reinicia o inventário somente ao iniciar uma
partida; troca de andar limpa somente os itens físicos. Player consulta os
atributos efetivos e mantém HP/recurso atuais absolutos, limitados aos máximos.

Core interpreta comandos e intenções da UI e coordena os painéis e o estado de
pausa. Fechar inventário aberto sobre uma pausa anterior não retoma a partida.
Perder foco enquanto o inventário está aberto impede retomada automática.
UI recebe snapshots por `inventory:changed` e apresentação por
`inventory:overlay`; não aplica dano nem administra quantidades.

Combat preserva dano/crítico do disparo e publica `HitResult.blocked` somente
quando houve bloqueio ativo. Isso impede que armadura passiva dispare a reação
de escudo na IA. A espada desgasta uma vez por ataque com acerto, mesmo em área.

## Ciclo de vida e validação

Inventory não cria renderer, timers ou listeners globais. ItemsManager mantém
um grupo próprio; cada modelo possui seus recursos, compartilhados somente
entre as malhas daquele modelo. Coleta, troca e transição descartam os recursos
do item removido sem afetar as versões na mão/no corpo. Encerramento também
desinscreve loot e remove o grupo. RNG de posicionamento,
loot e crítico são separados.

Testes de inventário, itens, Player e Combat verificam limites de pilhas,
restrições de classe, preservação de estado, proteção, quebra, reparo sem efeito,
recarga, crítico e limpeza. `inventory-browser.html` exercita UI e módulos reais
com teclado, mouse e relógio controlado; simula apenas Pointer Lock e fixa o
sorteio de crítico no trecho que verifica o multiplicador.
`item-models.test.mjs` compara as malhas/UVs/materiais das representações, verifica
os 34 itens do catálogo e a atualização visual após quebra e reparo.

Valores do catálogo e disponibilidade de loot são iniciais: balanceamento de
partidas reais e Pointer Lock humano continuam exigindo teste manual. Chefe,
salvamento permanente, crafting e novas ações como esquiva permanecem fora
desta implementação.
