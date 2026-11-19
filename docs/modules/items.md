# Módulo Items

**Diretório:** `dungeon-crawler/src/items/`
**Contratos:** `src/contracts/items.ts` e `player.ts`
**Referências:** [ARCHITECTURE.md](../../ARCHITECTURE.md) §18.4 e §18.5

## Estado atual

O primeiro item funcional é a **poção de cura**. `ItemsManager` implementa `ItemsModule` e cuida do objeto no cenário, da detecção de coleta e da limpeza por andar. Inventário, armas e outros efeitos continuam pendentes.

```text
src/items/
└── ItemsManager.ts   poções, posicionamento, coleta e eventos
```

## Contratos

| Tipo | Uso |
|---|---|
| `Item` | `id`, `name` e `type` (`"weapon"` ou `"potion"`) |
| `ItemCollector` | `collect(item): boolean`; `true` consome o item, `false` mantém no chão |
| `ItemsModule` | `initialize`, `populate(map, floor)`, `update`, `reset`, `dispose` |
| `PlayerModule.heal(amount)` | aplica cura limitada ao máximo e retorna o HP restaurado |

## Posicionamento

`populate(map, floor)`:

1. Limpa os itens do andar anterior.
2. Lista centros de células caminháveis que satisfaçam `canOccupy(center, 0.25)`.
3. Descarta células a até 2 células do spawn e a até 1 célula da saída.
4. Embaralha com RNG determinístico (`seedForFloor`). A composição oficial injeta `deriveContentSeed(world.getSeed(), "items")`; usos isolados mantêm o fallback baseado no número do andar.
5. Cria poções até o limite: `1 + floor(andar / 2)`, no máximo 6.

A mesma seed de andar produz as mesmas posições. As poções têm um grupo `name = "items"` na cena e cada garrafa usa geometria/material compartilhados.

## Coleta

- A cada `update(deltaTime)`, as garrafas giram e oscilam levemente.
- A distância XZ até `getCollectorPosition()` é comparada com o raio de coleta (padrão: 55% de `map.cellSize`).
- Dentro do raio, `collector.collect(item)` decide. Se aceitar, a garrafa sai da cena e o módulo publica `item:collected` com `{ itemId, name, type }`.
- Se recusar (por exemplo, inventário cheio), a poção permanece no chão.

Na composição oficial, o coletor é o Player: poção aplica `DEFAULT_POTION_HEAL` (25 HP) via `Player.heal` e retorna `true` apenas se houve cura. Com HP cheio, a poção permanece no chão.

## Ciclo de vida

- `initialize()` adiciona o grupo à cena uma única vez.
- `reset()` remove todas as poções do andar e zera o estado de animação; recursos compartilhados permanecem.
- `dispose()` limpa o andar, descarta geometrias/materiais compartilhados e remove o grupo da cena.
- Itens no chão não persistem na troca de andar, no reinício nem no descarte.

## Integração

`src/ui/composeApp.ts` constrói `ItemsManager` depois do Player, injeta o coletor e lê `player.getPosition()` por referência. O Core chama `populate(map, floor)` depois do spawn de inimigos e registra os alvos no Combat.

A HUD ainda não mostra quantidade de poções; a cura aparece em `player:health-changed` e no HUD de vida.

## Testes

`tests/items.test.mjs` cobre:

- spawn em células caminháveis, longe de spawn/saída;
- determinismo por andar;
- escala da quantidade com limite de 6;
- coleta, evento e remoção da garrafa;
- recusa do coletor mantendo o item;
- `reset`/`dispose` e limpeza do grupo.

## Pendências

- Inventário e armas (`ItemType = "weapon"` ainda sem comportamento).
- UI de inventário/contagem de poções.
- Balanceamento de quantidade, cura e raio de coleta.
