# Módulo World

**Diretório:** `dungeon-crawler/src/world/`
**Contratos:** `src/contracts/world.ts`
**Referências:** [ARCHITECTURE.md](../../ARCHITECTURE.md) §4, §10, §17, §18.2 e §20

## Estado atual

O World procedural está implementado e integrado à composição oficial. `DungeonWorld` gera a dungeon por algoritmo genético, mantém um grupo estável para a cena e expõe mapa, colisões, spawn, saída, seed e estatísticas de geração. `FixedWorld` permanece apenas como cenário previsível de testes.

```text
src/world/
├── DungeonWorld.ts            WorldModule + LightingControls
├── GeneticDungeonGenerator.ts população, seleção, crossover e mutação
├── genome.ts                  genes, validação e operadores genéticos
├── decodeGenome.ts            genoma → grade, spawn, saída e métricas
├── fitness.ts                 pontuação de layouts
├── SeededRandom.ts            RNG determinístico
├── DungeonMap.ts              WorldMap: colisão e sweep exatos
├── DungeonGeometry.ts         malhas, texturas, paredes e marcador de saída
├── WorldTextures.ts           biblioteca de texturas de piso/parede/madeira
├── worldUVs.ts                projeção planar de UVs em escala de mundo
├── config.ts                  WorldConfig e normalização
├── FixedWorld.ts              cenário fixo de testes
├── preview.ts / previewEntry.ts  página isolada de geração
└── ...
```

## Geração

1. `GeneticDungeonGenerator` monta uma população inicial com genoma fallback, layouts em grade, aleatórios e heurísticos.
2. `decodeGenome` transforma o genoma em grade de células, salas, corredores, spawn e saída.
3. `fitness.ts` pontua cobertura, quantidade/tamanho das salas, distância spawn–saída, conexidade e ciclos.
4. A seleção usa torneio, elitismo, crossover e mutação; há limite de estagnação e alvo de fitness.
5. Se o melhor layout for inválido, o gerador tenta reparar as arestas com uma MST; se ainda falhar, usa o fallback válido.
6. `buildDungeonGeometry` cria piso, paredes e o marcador emissivo da saída, aplicando texturas de pedra/alvenaria e UVs planares; `DungeonMap` indexa as células bloqueadas.

Todas as salas e a saída são alcançáveis a partir do spawn. O layout é determinístico para a mesma seed e configuração.

## Seed

- `GameSession.start()` cria a seed da partida com `createRunSeed()` (`src/core/seeds.ts`).
- Para cada andar, o Core deriva `deriveFloorSeed(runSeed, floor)` (splitmix32) e chama `DungeonWorld.generate(seed)`.
- `game:floor-changed` publica `{ floor, seed }`; a HUD exibe a seed atual.
- `DungeonWorld.getSeed()` e `getGenerationStats()` expõem a seed e o histórico da geração atual.
- A composição usa a seed do World em `deriveContentSeed` para os fluxos independentes de itens e inimigos; reforços também dependem das ações do Player.
- `generate()` sem argumento continua aceitando uma seed aleatória para a página de preview e usos isolados.

## Mapa e colisões

`WorldMap` expõe:

| API | Semântica |
|---|---|
| `width`, `height`, `cellSize` | dimensões da grade e tamanho da célula em unidades de mundo (padrão 2) |
| `exitRadius` | raio horizontal que conta como chegada à saída; acompanha o marcador visual (`cellSize * 0.4`) |
| `isWalkable(x, z)` | consulta por índices inteiros da grade |
| `canOccupy(position, radius)` | colisão do cilindro do personagem contra paredes e bordas |
| `sweepSphere(from, to, radius)` | primeiro impacto do projétil no segmento, com distância desde `from` |
| `getSpawnPoint()` / `getExitPoint()` | cópias em coordenadas de mundo |

`DungeonMap` resolve `canOccupy` célula a célula e `sweepSphere` por interseção segmento–AABB expandido. `FixedWorld` usa uma aproximação por amostragem.

## Texturas e UVs

- `DungeonWorld` cria uma `WorldTextureLibrary` no construtor e a mantém durante toda a vida do módulo. `generate()` reutiliza as mesmas texturas; trocar de andar não recarrega imagens.
- `DungeonWorldOptions` estende `Partial<WorldConfig>` com `uvChecker` e `load`. A composição passa `uvChecker` ao World e ao `EntitiesManager`; `load` permite injetar texturas nos testes ou desativar o carregamento sem DOM.
- `buildDungeonGeometry` usa `textures.color("floor"/"wall")` e `textures.height(...)`, com mapas de altura lineares e `bumpScale` de 0,06 no piso e 0,09 nas paredes.
- `applyPlanarWorldUVs` projeta UVs por face com 0,5 repetições por unidade no piso e nas paredes. Mapas de cor usam sRGB; mapas de altura usam `NoColorSpace`; ambos usam `RepeatWrapping` e anisotropia 4.
- `?uv-checker` substitui cor por um checker compartilhado e desativa o relevo, tanto no cenário quanto nos inimigos.
- Geometrias e materiais do andar são liberados em `reset()`, mas a biblioteca e suas texturas só são liberadas em `dispose()`.

## Saída e troca de andar

A detecção pertence ao Core, não ao World. Em `GameSession.update`, depois de Player e Items, o Core compara a posição XZ do Player com a saída:

```text
distância² ≤ (WorldMap.exitRadius + Player.collider.radius)²
```

Se estiver dentro do raio e não houver transição pendente, chama `requestNextFloor()`. A transição é consolidada para o fim do frame, limpa o andar e gera o próximo com a seed derivada. O World não reposiciona Player nem altera outros módulos.

## Ciclo de vida

- `initialize()` cria as luzes e mantém `getRoot()` estável.
- `generate(seed?)` limpa o andar anterior, gera o novo, adiciona a geometria e publica o mapa.
- `reset()` libera geometria, mapa, estatísticas e seed do andar, mantendo o root, as luzes e as texturas.
- `dispose()` faz `reset()`, libera a `WorldTextureLibrary` e remove o root da cena.
- As luzes hemisférica, direcional e pontual pertencem ao World; `LightingControls` permite ligar/desligar cada uma.

## Testes

- `tests/world-generation.test.mjs`: determinismo por seed, 100 seeds válidas e conectadas, fallback, crossover/mutação.
- `tests/world-map.test.mjs`: grade, colisão, `sweepSphere`, cópias de spawn/saída e `exitRadius`.
- `tests/world-lifecycle.test.mjs`: root estável, regeneração e descarte idempotente.
- `tests/world-textures.test.mjs`: biblioteca de texturas, projeção de UVs, reutilização entre andares e descarte; inclui o cenário fixo.
- `tests/fixed-world.test.mjs`: colisões, sweep e ciclo de vida do cenário de testes.
- `tests/seeds.test.mjs`: derivação determinística de seeds por partida/andar.

## Pendências

- Balanceamento definitivo de `WorldConfig` (dimensões, salas, cobertura e distância).
- Dificuldade/conteúdo por andar além da escala de inimigos e poções.
- Chefe, salas especiais e exploração persistente não fazem parte do escopo atual.
