# Módulo Combat & Entities

**Branches:** `feat/combat-entities` (Fase 1) e `feat/entrega-04-enemy-ai-textures` (Entrega 04)
**Diretórios:** `dungeon-crawler/src/entities/` e `dungeon-crawler/src/combat/` (implementados); `dungeon-crawler/scripts/textures/` e `dungeon-crawler/public/textures/enemies/` (texturas)
**Referências:** [ARCHITECTURE.md](../../ARCHITECTURE.md) §5, §6, §8, §16, §17 e §18.3; contratos em `src/contracts/entity.ts`, `entities.ts` e `combat.ts`.

Este documento registra o que o módulo entrega, como ele é montado por dentro e como o Core deve integrá-lo. Ele é atualizado a cada etapa. A seção da Entrega 04 descreve o estado atual; as seções seguintes são o registro histórico da Fase 1.

## Estrutura atual

```text
src/combat/
└── CombatManager.ts         CombatSystem: melee, projéteis, eventos combat:*
src/entities/
├── EntitiesManager.ts       EntitiesModule: spawn, IA, mortes, texturas, limpeza
├── Enemy.ts                 Base: Damageable + EnemyBody (HP, posição, pose)
├── Zombie.ts / Slime.ts     Stats, perfil de IA (ZOMBIE_AI/SLIME_AI) e modelo
├── ai/
│   ├── difficulty.ts        Escala de atributos por andar
│   ├── EnemyAIProfile.ts    Parâmetros de comportamento e EnemyPose
│   ├── EnemyBrain.ts        Máquina de estados e seguimento de caminho
│   └── GridPathfinder.ts    A* na grade do World
├── spawn/
│   ├── SpawnGrid.ts         Sala × corredor, sala inicial, distância por caminho
│   ├── EnemySpawner.ts      Regras e distribuição do spawn inicial
│   └── Reinforcements.ts    Reforços durante a partida
└── models/
    ├── EnemyModel.ts        Interface e estado de animação, flash, dispose, withTexture/prepareUVs
    ├── EnemyTextures.ts     Biblioteca de texturas compartilhada
    ├── uvMapping.ts         UVs em escala de mundo
    ├── createZombieModel.ts
    └── createSlimeModel.ts
scripts/textures/            png.mjs, generate-enemy-textures.mjs, export-uv-layouts.mjs
scripts/spawn/               export-spawn-maps.mjs (mapas do spawn antes/depois)
```

## Entrega 05 — Spawn, regras de combate e animações

**Branch:** `feat/entrega-05-spawn-gameplay`, a partir da `main` com o mundo procedural (PR #7). Foco pedido pelo PM: **spawn dos inimigos**, dentro do que a entrega "Jogabilidade, interação e pontuação" exige do módulo.

### Etapa 1 — Spawn por andar (`src/entities/spawn/`)

**Problema medido antes:** o spawn herdado da sala fixa escolhia células livres ao acaso, evitando só 2 células em volta do Player. Medição em 80 andares procedurais (40 seeds × andares 1 e 3), com a mesma classificação sala × corredor do `SpawnGrid`:

| | Antes | Depois |
|---|---|---|
| Inimigos em corredor | 69 de 560 (12%) | 0 |
| Inimigos na **sala inicial** (que a seção 18.2 exige segura) | 25, em 19 de 80 andares (24%) | 0 |
| Pares de inimigos a menos de 3 u | 45 | 0 |
| Andar 10 | 23 inimigos, sem teto | 12 (teto) |

Uma estimativa inicial, feita com um critério mais grosseiro (≤ 2 vizinhos), contava cantos e bordas de sala como corredor e superestimava os corredores. Os números acima são os corretos.

```text
src/entities/spawn/
├── SpawnGrid.ts      Leitura da grade por andar: sala × corredor, salas, sala inicial, distância por caminho
└── EnemySpawner.ts   Regras, composição por andar, células elegíveis e distribuição determinística
```

**`SpawnGrid`** (calculado uma vez por andar, só com `WorldMap`, sem mudar o contrato do World):
- **Sala × corredor:** uma célula é de sala se pertence a um bloco 2 × 2 todo caminhável. Os corredores do World têm 1 célula de largura e nunca formam esses blocos.
- **Salas:** componentes conexos de células de sala com ao menos 6 células.
- **Sala inicial:** a que contém o spawn do Player.
- **Distância por caminho:** BFS desde o spawn do Player. Células inalcançáveis ficam com -1.

**Regras** (`DEFAULT_SPAWN_RULES`, ajustáveis por `EntitiesManagerOptions.spawnRules`):

| Regra | Valor | Efeito |
|---|---|---|
| `maxEnemies` | 18 | Teto de inimigos iniciais por andar |
| `safeCells` | 2 | Raio de Chebyshev livre em volta do Player |
| `minPathCells` | 4 | Distância mínima por caminho até o Player |
| `exitClearance` | 1 | Raio livre em volta da saída |
| `minSeparation` | 2,5 u | Distância mínima entre dois inimigos |
| `maxPerRoom` | 4 | Tamanho máximo dos grupos por sala na primeira passada |

**Distribuição** (`planSpawns`):
1. Células elegíveis: alcançáveis, longe do Player (raio e caminho), longe da saída e **fora da sala inicial** quando há outras salas. Numa sala única, como a `FixedWorld`, valem só as distâncias.
2. Salas em ordem embaralhada, um inimigo por sala a cada rodada, com célula que respeite `minSeparation` e `canOccupy`.
3. Se todas as salas chegarem a `maxPerRoom`, uma segunda passada lota salas. **Corredores só recebem inimigos se não houver lugar em nenhuma sala.**
4. Pedidos sem lugar válido são descartados.

**Composição** (`floorComposition`, constantes em `FLOOR_COMPOSITION`): `3 + 2·andar` zumbis e `5 + 2·andar` slimes, reduzida proporcionalmente ao teto. São 12 no andar 1, 16 no andar 2, 20 no andar 3 e 24 (teto) a partir do andar 4. `counts` fixos continuam aceitos. Valores elevados no ajuste de dificuldade (ver "Ajuste de dificuldade").

**Determinismo:** a composição oficial injeta `seedForFloor` com `deriveContentSeed(world.getSeed(), "enemies")`. Spawn inicial e fluxo de reforços derivam da seed real do andar. Sem injeção, permanece o fallback que combina andar, tamanho do mapa e células de spawn/saída. Reproduzir reforços também exige a mesma sequência de ações do jogador.

**Exemplos (spawn atual):**

| Seed / andar | Inimigos | Em corredor | Na sala inicial | Salas usadas | Menor distância entre inimigos |
|---|---|---|---|---|---|
| 123 / 1 | 5 | 0 | 0 | 5 de 10 | 14,6 u |
| 999 / 1 | 5 | 0 | 0 | 5 de 9 | 12,6 u |
| 123 / 3 | 9 | 0 | 0 | 9 de 10 | 10,0 u |
| 123 / 10 | 12 (teto) | 0 | 0 | 9 de 10 | 4,5 u |

Testes: `tests/enemy-spawn.test.mjs` (6 casos):
- Classificação sala × corredor, sala inicial e BFS num mapa feito à mão.
- Exclusões de sala inicial, saída e células inalcançáveis.
- Distribuição por salas com separação.
- Composição e teto.
- **40 seeds do mapa procedural**, validando posição livre, distância por caminho, sala inicial, saída e separação, com no máximo 10% em corredores.
- Determinismo.

### Etapa 2 — Reforços durante a partida (`src/entities/spawn/Reinforcements.ts`)

Inimigos que surgem enquanto o Player explora o andar, criando pressão sem nascer à vista.

**Regras** (`DEFAULT_REINFORCEMENT_RULES`, ajustáveis por `EntitiesManagerOptions.reinforcements`; `false` desliga):

| Regra | Valor | Efeito |
|---|---|---|
| `interval` | 15 s | Tempo de jogo entre reforços (só conta em `playing`) |
| `maxPerFloor` | 5 | Cota por andar; impede inimigos e pontos infinitos |
| `maxAlive` | 18 | Com tantos vivos, espera alguém morrer |
| `minDistance` | 10 u | Distância mínima em linha reta até o Player |
| `minPathCells` | 8 | Distância mínima por caminho até o Player |
| `minSeparation` | 3 u | Distância mínima até outros inimigos |
| `exitClearance` | 1 | Raio livre em volta da saída |
| `emergeDuration` | 0,8 s | Animação de surgimento; a IA só age depois |

**Escolha da célula** (`pickReinforcementCell`):
- BFS a partir da posição **atual** do Player; células inalcançáveis ou perto demais saem.
- **Fora da visão:** o sweep do World entre os olhos do Player e o corpo do inimigo precisa encontrar parede. Se não houver célula escondida, não surge.
- Salas têm preferência sobre corredores.
- No máximo 80 candidatos por tentativa, para o custo ficar limitado. Sem lugar válido, nova tentativa 1 s depois, sem gastar a cota.

**Tipo:** sorteado na proporção da composição do andar.

**Ciclo de vida:**
- `ReinforcementDirector` só avança no `update` do gerenciador, então pausa e estados finais congelam o temporizador.
- `spawn()` e `reset()` zeram a cota e o tempo do andar.
- Sem alvo, ou com o Player morto, nada surge.
- O reforço é registrado no Combat pelo próprio Entities, como a seção 16 da arquitetura prevê para spawns posteriores.
- O gerador é determinístico por andar e mapa.

**Surgimento:** `Enemy.emerge(d)` faz o corpo crescer a partir do chão em `d` segundos (escala Y com leve ultrapassagem no fim). Enquanto `isEmerging`, o `EnemyBrain` não é atualizado, então o inimigo não percebe nem ataca, mas já pode levar dano.

Testes: `tests/reinforcements.test.mjs` (6 casos):
- Intervalo, cota, teto de vivos e nova tentativa.
- Proporção do tipo.
- **30 seeds procedurais**, validando célula escondida, distante, livre e separada.
- Sala totalmente visível não recebe reforço.
- Integração: surge escondido, cresce do chão, é registrado no Combat, respeita a cota e zera por andar.
- Desligado sem alvo, com `false`, sem `update` ou com o Player morto.

### Etapa 3 — Correção das animações (`Enemy.ts` e `models/`)

Bugs encontrados na revisão do código e corrigidos:

| # | Bug | Causa | Correção |
|---|---|---|---|
| A1 | Slime tremia ao começar ou parar de perseguir | Fase do pulo = `tempo / período`, com período variando com a velocidade: mudar o período fazia a fase saltar vários ciclos | Fase da passada (`stride`) acumulada pela distância percorrida; parado, um balanço independente pelo tempo, misturado por `gait` (já suavizado) |
| A2 | Poses de ataque "teleportavam" | Um único canal `attack` pulava de 1 para 0 sem transição | Canais separados `windup` e `strike`, suavizados exponencialmente no Enemy (~0,1 s, independente do FPS) |
| A3 | Morte congelava a última pose; slime morto no ar encolhia flutuando | A morte só escalava `root` | Canal `death`: zumbi cai para trás girando nos pés e afunda; slime derrete até virar poça no chão. `root.scale` deixa de ser usado na morte |
| A4 | Pés deslizando | Passo dependia do tempo, não da velocidade real | `stride` avança com a distância (`strideLength`: zumbi 1,4 u por ciclo, slime 1,5 u por pulo). `setPosition` não conta passos |
| A5 | Zumbi parado "andava no lugar" | Amplitude mínima de 0,2 nas pernas | Pernas só se movem com `gait`; parado, apenas respiração no tronco e no corpo |
| A6 | Golpe recebido sem reação além do brilho | Não havia canal de dano | Canal `hurt` (decai em ~0,3 s): zumbi joga o tronco e a cabeça para trás; slime achata |

**Novo contrato interno de animação** (`EnemyModel.animate(state: AnimationState)`, só dentro do Entities): `time`, `stride`, `gait`, `windup`, `strike`, `hurt` e `death`. O Enemy monta esse estado a cada frame, reaproveitando o objeto. Os modelos só convertem em rotações e escalas de grupos internos, nunca em `root.position`.

**`EnemyPose`** (IA → Enemy) passou de `{ gait, attack }` para `{ gait, windup, strike }`.

**Duração da morte:** 0,65 s (queda em 60%, afundamento no restante), dentro do limite de 0,7 s que `tests/combat-browser.mjs` exige para remover o modelo.

Grupos nomeados para inspeção e testes: `zombie-body`, `zombie-torso`, `zombie-hip-left/right`, `slime-jelly`, `slime-squash`.

Testes: `tests/enemy-animation.test.mjs` (8 casos), um por bug, mais o surgimento:
- A1: nenhum frame move o pulo mais de 0,06 u enquanto a velocidade muda.
- A4: sem deslocamento não há passo; 1,4 u fecham um ciclo.
- A5: pernas paradas, corpo respirando.
- A2: nenhum frame leva mais de 25% da transição do golpe.
- A3: zumbi deitado e afundado; slime a menos de 0,06 u do chão.
- A6: recuo visível que volta em menos de 0,4 s.

### Etapa 4 — Regras e reações de combate

Dão consequência às ações do Player ("atacar", "desviar") e às interações entre personagens.

**Atordoamento e empurrão** (`EnemyBrain.onDamaged`/`updateStagger`):
- Todo golpe recebido atordoa o inimigo por `staggerDuration`: ele não anda nem ataca.
- **Uma preparação ainda não desferida é cancelada:** acertar o inimigo durante o aviso interrompe o ataque dele. O golpe já desferido não é desfeito.
- O empurrão leva o inimigo para longe do Player, na primeira metade do atordoamento, deslizando nas paredes com `canOccupy` e parando ao encostar.
- **Só o golpe crítico empurra a distância cheia (`knockback`)**; golpes comuns empurram metade (`NORMAL_HIT_KNOCKBACK_SCALE = 0.5`). O `EntitiesManager` lê `hit.critical` em `combat:hit` e avisa o cérebro (`markCriticalHit`), sem alterar contratos. O atordoamento tem a mesma duração nos dois casos.
- Valores: zumbi 0,3 s / 0,95 u comum / 1,9 u crítico; slime 0,45 s / 1,6 u comum / 3,2 u crítico (o slime é mais leve).
- **Destaque visual do crítico:** o brilho de dano do inimigo fica dourado (`CRITICAL_HIT_COLOR`), mais intenso e dura 0,32 s em vez de 0,18 s (`Enemy.markCriticalHit`, chamado pelo `EntitiesManager` junto do cérebro). No Combat, um projétil crítico que acerta uma entidade gera impacto dourado, maior e de 0,4 s (`CRITICAL_IMPACT` em `ProjectileVisuals`); crítico que bate na parede usa o impacto comum.

**Separação entre inimigos** (`EntitiesManager.separateEnemies`):
- Pares de inimigos vivos sobrepostos são afastados metade da invasão para cada lado, com folga de 0,1 u, só onde `canOccupy` permite.
- Mortos não participam. O Player continua livre para atravessar inimigos (ARCHITECTURE §4).

**Alerta em grupo** (`EnemyBrain.consumeAlert`/`alert` + `EntitiesManager.propagateAlerts`):
- Um inimigo que acorda sozinho (viu o Player ou levou dano) acorda os vizinhos parados a até 7 u **que ele enxerga** (sweep do World).
- Quem foi acordado por alerta não repassa, então não há cascata pelo andar.

**Dificuldade por andar** (`src/entities/ai/difficulty.ts`):
- **Andar 1 usa exatamente os valores base** (o teste de combate real depende disso).
- A cada andar seguinte, cresce linearmente até um teto:

| Atributo | Por andar | Teto |
|---|---|---|
| HP | +15% | ×2,5 |
| Dano | +15% | ×2,5 |
| Velocidade, giro e frequência de ataque (cooldown ÷ multiplicador) | +10% | ×1,8 |
| Percepção e desistência | +5% | ×1,4 |

- `Zombie`/`Slime` recebem o andar no construtor; o `EntitiesManager` repassa o andar atual, inclusive para reforços.

Testes: `tests/combat-rules.test.mjs`:
- Golpe na preparação cancela o ataque e atordoa.
- Golpe comum empurra metade do perfil; crítico empurra a distância cheia; o aviso de crítico vale só para o golpe seguinte; o `EntitiesManager` repassa `hit.critical` de `combat:hit`.
- Flash crítico dourado e mais longo; aviso sem dano recente não acende nada. Impacto crítico do projétil em `tests/combat.test.mjs`.
- Empurrão sem entrar na parede.
- Separação entre vivos, morto ignorado.
- Alerta com raio, linha de visão e sem cascata.
- Escala por andar: andar 1 idêntico, tetos e construtores.

### Etapa 5 — Sinais para pontuação e conclusão

O Combat & Entities **publica os dados**; somar a pontuação (Progression/Core), exibi-la (UI) e decidir a vitória (`finishRun`, Progression) ficam com os donos desses módulos.

**Contratos** (somente acréscimos):
- `contracts/entities.ts`: `EnemyKind = "zombie" | "slime"`.
- `contracts/events.ts`:

| Evento | Quando | Payload |
|---|---|---|
| `enemy:defeated` | Uma vez por inimigo, junto do `entity:died` (mantido para a UI) | `{ entityId, kind, points, killerId, floor, position }` |
| `enemies:floor-cleared` | Uma vez por andar, quando todos os inimigos que surgiram (iniciais e reforços) foram derrotados | `{ floor, defeated }` |

**Pontos** (provisórios, nas classes): slime `SLIME_POINTS = 10`, zumbi `ZOMBIE_POINTS = 25`. Bônus por andar, tempo ou multiplicadores ficam com quem soma.

**Autor da morte (`killerId`):**
- O `EntitiesManager` escuta `combat:hit` (inscrição em `initialize`, cancelada em `dispose`) e guarda o autor do golpe fatal.
- Funciona para espada e projétil, porque o Combat publica antes do `update` de Entities detectar a morte.
- Mortes fora do Combat publicam `null`.
- `position` é cópia.

**Regras:**
- Troca de andar e reinício descartam inimigos **sem** publicar derrotas.
- Andar sem inimigos não é considerado limpo.
- **Andar limpo encerra os reforços daquele andar**, como recompensa por limpar.

Sugestões para quem consumir os sinais:
- **Placar:** somar `points` quando `killerId` for o Player.
- **Vitória:** `enemies:floor-cleared` no andar final, ou andar final limpo mais chegada à saída.

Testes: `tests/score-signals.test.mjs` (6 casos):
- Payload completo e único.
- Autor por projétil e `null` fora do Combat.
- Andar limpo uma única vez.
- Nada em troca de andar, reinício ou andar vazio.
- Reforços encerrados no andar limpo.
- `dispose` cancela a escuta.

### Etapa 6 — Integração, verificação e vídeo

Verificação final da branch:

| Comando | Resultado |
|---|---|
| `npm test` | **121 testes passando** (90 anteriores + 6 spawn + 6 reforços + 8 animação + 5 regras + 6 sinais) |
| `npm run typecheck` | sem erros |
| `npm run build` | ok, com os mesmos avisos de antes |
| `npm run test:browser` | PASS nas quatro verificações (apresentação, combate real, texturas normal e checker) |

**Verificação visual** (Chrome headless, imagens locais em `docs/entrega-05/`):
- Mapas de spawn antes/depois em várias seeds.
- Poses de preparação, golpe, dano, morte e surgimento com os modelos reais.

Ao revisar as capturas, duas falhas que os testes não pegavam foram corrigidas e ganharam teste:
- Braços do zumbi apontando para cima na morte.
- Surgimento rápido demais (corpo inteiro já na metade do tempo).

**Opção de demonstração:** `?fast-reinforcements` na URL faz os reforços surgirem a cada 5 s, para o vídeo. É uma linha em `src/ui/composeApp.ts`, como `?uv-checker`.

**Roteiro sugerido do trecho de Combat & Entities no vídeo** (cerca de 1 min):
1. Iniciar como Guerreiro e mostrar a sala inicial vazia (spawn seguro). Abrir a vista elevada (**C**) para mostrar inimigos espalhados por salas diferentes.
2. Entrar numa sala: um inimigo percebe o Player e acorda o vizinho (alerta).
3. Esperar o zumbi erguer os braços e golpeá-lo durante a preparação: o ataque é cancelado, ele recua e é empurrado.
4. Derrotar o zumbi (cai para trás) e um slime (derrete). Mostrar o placar, quando a UI exibir os pontos de `enemy:defeated`.
5. Com `?fast-reinforcements`, ficar alguns segundos no corredor e mostrar um reforço surgindo do chão fora da visão e vindo atrás do Player.
6. Deixar um slime acertar o Player até a derrota, mostrando a consequência e o reinício.

**Pontos de atenção no merge:**
- `src/contracts/events.ts` e `src/contracts/entities.ts` (Core) ganharam **somente acréscimos**: `enemy:defeated`, `enemies:floor-cleared` e `EnemyKind`.
- `src/ui/composeApp.ts`: a URL é lida uma vez em `params` e há a nova opção `reinforcements` para `?fast-reinforcements`.
- `EnemyPose` e `EnemyModel.animate` mudaram de assinatura, mas são internos ao Entities.
- A morte dura 0,65 s para caber nos 0,7 s que `tests/combat-browser.mjs` exige.
- O `.gitignore` da equipe mantém as imagens de entrega locais; elas vão anexadas na PR.

**Fora do escopo (outros módulos):**
- Somar e exibir a pontuação (Progression/Core e UI).
- Regra de vitória e `finishRun` (Progression).
- Controles, pulo e esquiva do Player (Player).
- Itens (Items).
- Chefe: extra não iniciado nesta entrega.

### Ajuste de dificuldade: mais inimigos

Pedido após a etapa 6: deixar o jogo mais difícil com mais inimigos. Só valores mudaram; as regras de posicionamento continuam valendo.

| Parâmetro | Antes | Agora |
|---|---|---|
| Inimigos por andar (`FLOOR_COMPOSITION`) | `1+andar` zumbis, `2+andar` slimes (andar 1 = 5) | `2+andar` zumbis, `4+andar` slimes (andar 1 = **8**, andar 3 = 12) |
| Teto por andar (`maxEnemies`) | 12 | **18** |
| Grupo máximo por sala (`maxPerRoom`) | 3 | **4** |
| Distância mínima entre inimigos (`minSeparation`) | 3 u | **2,5 u** |
| Reforços por andar / intervalo / vivos | 3 / 20 s / 12 | **5 / 15 s / 18** |

- **Capacidade:** em 300 seeds procedurais, os andares 1, 2 e 3 sempre receberam a quantidade pedida.
- **Testes de navegador:** `tests/browser.html` e `tests/combat-browser.mjs` (Core) tinham as quantidades fixas (5, 7 e 8 registros). Passaram a calculá-las com `floorComposition`, então novos ajustes de balanceamento não os quebram.
- **Testes de `tests/entities.test.mjs`:** também passaram a usar a composição.

### Ajuste de dificuldade 2: ainda mais inimigos, mais rápidos e mais dano

Segundo pedido: mais inimigos, ficando mais rápidos com os andares, e mais dano.

| Parâmetro | Ajuste 1 | Ajuste 2 |
|---|---|---|
| Inimigos por andar (`FLOOR_COMPOSITION`) | `2+andar` / `4+andar` (andar 1 = 8) | `3+2·andar` zumbis / `5+2·andar` slimes (andar 1 = **12**, 2 = 16, 3 = 20) |
| Teto por andar / por sala | 18 / 4 | **24 / 5** |
| Reforços por andar / intervalo / vivos | 5 / 15 s / 18 | **6 / 12 s / 24** |
| Dano base zumbi / slime | 10 / 6 | **16 / 10** |
| Dano por andar | +10%, teto ×2 | **+15%, teto ×2,5** |
| Velocidade por andar | +4%, teto ×1,3 | **+10%, teto ×1,8**, aplicado também ao giro e à frequência de ataque |

- **Rapidez por andar** (`scaledProfile`): o multiplicador de velocidade também acelera o giro e divide o cooldown, então o inimigo ataca mais vezes. **A preparação do golpe não encurta**, preservando a janela para o Player reagir ou interromper.
- **No teto, o slime anda a 3,96 u/s**, ainda abaixo da caminhada do Player (4 u/s), e o Player sempre consegue fugir correndo.
- **Andar 1:** zumbi continua com 60 de HP. O dano do primeiro golpe fere sem matar o Guerreiro (120) nem o Mago (80), restrições do teste de combate real.
- **Capacidade:** 300 seeds com 12, 16, 20 e 24 inimigos receberam sempre a quantidade pedida (spawn mais lento: 52 ms, uma vez por andar).
- **Custo da IA:** com 24 inimigos perseguindo pelo andar inteiro, média de 0,08 ms por frame, p95 de 0,13 ms e pico isolado de 9,7 ms quando todos calculam caminho ao mesmo tempo (orçamento de 16,7 ms a 60 FPS).
- **Testes:** valores fixos de dano e composição nos testes passaram a vir das constantes. Há um caso novo em `tests/combat-rules.test.mjs` para a rapidez por andar.

### Escudo mais recompensador e sinais para efeitos sonoros

Pedido após os ajustes de dificuldade, limitado ao Combat & Entities. O que depende de Player, World e Core/UI ficou como sugestão planejada (abaixo e em `.agent-local/notebook-pendencias-entrega-05.md`).

**Recuo no escudo** (`EnemyBrain.onBlocked`):
- Quando o golpe do inimigo acerta o Player e ele recebe **menos que o dano pedido sem morrer**, o golpe foi defendido. Hoje a única redução é o escudo do Guerreiro, que absorve 60%. Um golpe fatal nunca conta como defesa.
- O inimigo recua desequilibrado por `blockedStagger` e é empurrado `blockedKnockback` para longe, deslizando nas paredes. Nesse tempo não anda nem prepara outro golpe, o que abre a janela para o contra-ataque.
- Valores:

| | Zumbi | Slime |
|---|---|---|
| Atordoamento após bloqueio | 0,9 s | 1,1 s |
| Recuo após bloqueio | 0,9 u | 1,6 u |
| Atordoamento de golpe comum, para comparação | 0,3 s | 0,45 s |

- Não exige mudança no Player nem em contratos: o cérebro lê o `HitResult` que o `combat.attack()` já retorna.

**Eventos novos** (somente acréscimos em `contracts/events.ts`; posições copiadas):

| Evento | Quando | Uso sugerido |
|---|---|---|
| `enemy:attack { entityId, kind, phase, position }` | `phase: "windup"` ao começar a preparação; `"strike"` quando o golpe sai | Som de aviso (rosnado/compressão) e de golpe |
| `enemy:blocked { entityId, kind, targetId, position }` | Golpe defendido pelo escudo | Som metálico de defesa, tremor de tela |
| `enemy:reinforcement { entityId, kind, position }` | Reforço surgindo do chão | Som de terra/surgimento |

- O cérebro avisa o gerenciador por `AIContext.notify` (opcional).
- O gerenciador enfileira os avisos e publica depois que todos os cérebros atualizaram; nenhum ouvinte vê o andar no meio da atualização. `reset()` descarta a fila.

Testes: `tests/shield-and-signals.test.mjs` (5 casos):
- Bloqueio gera recuo mais longo e o evento.
- Sem escudo, não há recuo.
- Golpe fatal não conta como defesa.
- Preparação e golpe publicados uma vez cada, com posição copiada.
- Reforço publicado com o id do novo inimigo.

### Pendências fora do módulo (sugestões planejadas)

Resumo; o plano completo, com hipóteses, etapas e critérios, está em `.agent-local/notebook-pendencias-entrega-05.md`.

| Pendência | Dono | Resumo da proposta |
|---|---|---|
| Tranco da câmera ao virar perto da parede | Player | Hipótese principal: picos de `movementX` do mouse capturado no Chrome/Windows, somados sem filtro em `PointerInput`. Usar `unadjustedMovement` e filtrar valores fora da curva. Conferir também o vaivém da colisão por bisseção e a arma atravessando a parede |
| Escudo: defesa só de frente, defesa perfeita, stamina | Player | Complementa o recuo já feito no Entities |
| Efeitos sonoros | Core ou UI (dono a definir) + eventos novos do Player | `AudioManager` que só escuta o EventBus, com sons sintetizados por WebAudio, sem arquivos nem dependências |

### Ideias futuras (Entrega 05)

- **Chefe** no andar final: reaproveitar `EnemyBrain` com investida e golpe em área; sua morte como sinal de vitória.
- **Slime que cospe projétil**, reaproveitando `ProjectileVisuals` na cor laranja.
- **Spawn com papéis por sala:** sala de emboscada (inimigos parados até o Player entrar) e sala de guarda perto da saída.
- **Reforços com aviso sonoro** e partículas de terra no surgimento.
- **Morte com partículas e ossos/poça persistentes** por alguns segundos (com limite, por desempenho).
- **Pontos com multiplicador por andar e combo** de mortes rápidas, decididos por quem somar a pontuação.

## Entrega 04 — Combat, IA dos inimigos e texturas

**Branch:** `feat/entrega-04-enemy-ai-textures`. Foco pedido pelo PO: IA dos inimigos. A parte de texturas desta entrega que cabe ao módulo é a dos personagens inimigos. Texturas de cenário pertencem a World.

### Etapa 1 — CombatSystem (`src/combat/CombatManager.ts`)

`CombatManager` implementa `CombatSystem` sem alterar contratos. Ele é construído com `EventBus` e `CombatWorldQuery`; a composição oficial passa a usá-lo quando nenhuma fábrica `createCombat` é informada.

- **Registro:** `Map<id, Damageable>`. O atacante precisa estar registrado e vivo, senão `attacker-unavailable`. Alvos mortos são ignorados, então desregistrar mortos é opcional.
- **Validação:** origem e direção finitas; direção não nula, normalizada numa cópia, sem alterar a requisição; dano, alcance, velocidade, raio e distância maiores que 0; arco em (0, 2π]. Fora disso, `invalid-request`.
- **Melee:** setor horizontal no plano XZ. O alvo é atingido se a distância até a borda do cilindro for ≤ `range` e o ângulo até o centro for ≤ `arc/2`, com folga de `asin(raio/distância)`. A altura da origem precisa estar entre a base e o topo do alvo, com tolerância igual ao alcance. Todos os adversários válidos recebem dano uma vez. Na revisão de integração, foi acrescentada a consulta de obstrução entre os corpos para bloquear golpes através do cenário.
- **Projétil:** recebe o ID `projectile-N` e avança em `update(dt)`. A cada passo, compara o segmento inteiro com `sweepSphere` do World e com uma interseção analítica segmento × cilindro (círculo de raio `alvo + projétil` no plano XZ, intersectando o intervalo vertical para incluir entrada pelo topo/base). Vence o impacto mais próximo. Termina com `entity-hit`, `world-hit` ou `max-distance`. A facção é guardada no disparo: o projétil continua válido se o atacante morrer.
- **Eventos:** `combat:hit` e `combat:projectile-ended` vão para uma fila e são publicados depois que todos os danos da operação foram aplicados, com cópias de `Vector3`.
- **Ciclo de vida:** `reset()` limpa projéteis, registros e fila; `dispose()` faz o mesmo.
- **Desempenho:** o laço de projéteis reaproveita um `Vector3` de trabalho. Melee percorre os alvos uma vez.

Integração: `src/ui/composeApp.ts` usa `options.createCombat ?? new CombatManager(events, worldQuery)`. Foi a única mudança fora de `src/combat/` e `src/entities/` nesta etapa, no ponto de integração documentado no README. O teste de apresentação continua injetando seu substituto; `combat-browser.html` acrescenta a verificação com os sistemas reais.

Limitações conhecidas:
- Visual do projétil adicionado depois, na etapa 7.
- A limitação original de conferir altura apenas na entrada horizontal foi corrigida na revisão de integração: o teste agora intersecta intervalos horizontal e vertical. As bordas continuam conservadoras por expansão do raio.

Testes: `tests/combat.test.mjs` (8 casos: arco e alcance, facções, autoacerto, validações, imutabilidade da requisição, primeiro impacto, parede, distância máxima, atacante morto e reset).

### Etapa 2 — Navegação em grade (`src/entities/ai/GridPathfinder.ts`)

A* puro, sem Three.js, sobre a grade XZ do World (ARCHITECTURE §4). Recebe qualquer objeto com `width`, `height` e `isWalkable(x, z)`, e `WorldMap` já satisfaz isso. Portanto funciona com `FixedWorld` e com o World procedural sem conhecer suas classes.

- 8 direções (custos 1 e √2), heurística octil (admissível) e **sem cortar quinas**: uma diagonal exige as duas células ortogonais livres, para o colisor não raspar na quina da parede.
- `findPath(start, goal)` retorna as células de ponta a ponta, ou `null` se o destino for inalcançável ou estiver bloqueado.
- **Desempenho:**
  - A caminhabilidade é copiada uma vez para `Uint8Array`.
  - `gScore`, `fScore`, pais e heap binário ficam em typed arrays alocados no construtor.
  - Um contador de geração marca células abertas e fechadas, então não é preciso limpar buffers entre buscas.
  - Uma instância por andar, criada em `spawn(map)` e descartada no `reset()`; nenhuma referência ao mapa antigo sobrevive.

Testes: `tests/pathfinder.test.mjs` (6 casos: linha reta e diagonal, porta de corredor entre salas, quina diagonal proibida, destino inalcançável ou bloqueado, custo mínimo com buffers reaproveitados, e a sala fixa real do spawn até a saída).

### Etapa 3 — IA dos inimigos (`src/entities/ai/`)

```text
src/entities/ai/
├── EnemyAIProfile.ts   Parâmetros por tipo (percepção, velocidade, golpe, cooldown) e EnemyPose
├── EnemyBrain.ts       Máquina de estados por inimigo + seguimento de caminho
└── GridPathfinder.ts   A* (etapa 2)
```

**Máquina de estados** (`EnemyBrain`):

| De | Para | Condição |
|---|---|---|
| `idle` | `chase` | Player dentro de `perceptionRadius` **e** com linha de visão (`sweepSphere` na altura dos olhos, conferida a cada 0,25 s), **ou** o inimigo levou dano |
| `chase` | `attack` | Distância ≤ `attackRange + raio do Player` e cooldown zerado |
| `attack` | `chase` | Preparação (`windup`) → golpe via `combat.attack()` → recuperação de 0,25 s |
| `chase`/`attack` | `idle` | Player morto ou além de `loseRadius` (histerese: `loseRadius` > `perceptionRadius`) |
| qualquer | `dead` | HP = 0: sem movimento, sem novos ataques; uma preparação em curso é abortada |

**Perseguição:**
- O caminho é recalculado a cada 0,4 s, ou quando o Player troca de célula (mínimo de 0,15 s entre recálculos).
- Se há passagem livre para o colisor até o Player, vai direto, sem A*. Senão usa o A* da etapa 2 e suaviza o caminho, pulando waypoints com passagem livre (amostras de `canOccupy` com o raio do inimigo).
- O último ponto do caminho é a posição real do Player.
- Movimento com `canOccupy` e deslizamento por eixo ao bater em quinas. Se ficar preso, recalcula no frame seguinte.
- Giro limitado por `turnSpeed`. O golpe sai na direção em que o corpo terminou a preparação, então dá para esquivar para o lado durante a preparação.

**Golpe:** `MeleeAttack` com `attackerId` do inimigo, origem na base, `range = attackRange` e `arcRadians = attackArc`. O CombatManager decide acerto, facção e dano. O cooldown pertence ao próprio inimigo (fecha a pendência da seção 18.3) e é iniciado no golpe, aceito ou não, para que uma recusa não vire tentativa a cada frame.

**Valores provisórios**, definidos em `ZOMBIE_AI` e `SLIME_AI` (ajustáveis sem tocar na lógica):

| | Zumbi | Slime |
|---|---|---|
| Percepção / desistência | 8 / 12 | 6 / 12 |
| Linha de visão para perceber | sim | sim |
| Velocidade / giro | 1,6 u/s / 4 rad/s | 2,2 u/s / 6 rad/s |
| Alcance / arco | 1,2 / 90° | 0,9 / 90° |
| Dano / preparação / cooldown | 16 / 0,45 s / 1,2 s | 10 / 0,35 s / 1,0 s |

Referência: o Player anda a 4 u/s (6,4 u/s correndo), então consegue fugir dos dois.

**Ligação com o resto do jogo**, sem alteração de contratos:
- `EntitiesManagerOptions` ganhou `target?: AITarget` (`Pick<Damageable, "id" | "isAlive" | "collider" | "getPosition">`) e `combat?: CombatSystem`. O Player satisfaz `AITarget`, e Entities não importa sua classe.
- `src/ui/composeApp.ts` cria o Player antes do return e passa `target: player, combat` ao `EntitiesManager`.
- Por andar, `spawn(map)` cria um `GridPathfinder` e um `EnemyBrain` por inimigo. `reset()` descarta mapa, pathfinder e cérebros.
- Por frame, o gerenciador lê `target.getPosition()` uma única vez, monta o contexto compartilhado e chama `brain.update` antes de `enemy.update`. Inimigos mortos são removidos do Combat (`unregisterTarget`) junto com o `entity:died`.
- Pausa: o Core não chama `update` fora de `playing`. Na vista elevada os inimigos continuam ativos (ARCHITECTURE §17) e podem atacar o Player.
- `EnemyBody` é a interface que o cérebro controla, implementada por `Enemy` com `worldPosition` (referência interna), `heading` e `setPose`. Isso permite testar a IA com objetos simples.
- `EnemyModel.animate(time, pose)` recebe `gait` (0 parado … 1 andando) e `attack` (preparação 0..1, golpe 1):
  - **Zumbi:** passada proporcional, braços erguidos na preparação, tronco e braços descendo no golpe, boca aberta.
  - **Slime:** pulinhos curtos parado e completos perseguindo; comprime na preparação e dá um bote no golpe.

**Desempenho:**
- Recálculos escalonados entre inimigos (`stagger`).
- Linha de visão limitada a 4 vezes por segundo.
- Pose e vetores de trabalho reaproveitados.
- Uma cópia de posição do alvo por frame, compartilhada.
- Nenhum timer ou loop próprio.

**Teste de navegador:** o substituto de Combat em `tests/browser.html` passou a contar só ataques do Player, porque a IA também usa o Combat injetado. É uma mudança de uma linha em arquivo do Core, necessária para manter o critério "vista elevada bloqueia ataques do Player".

Testes: `tests/enemy-ai.test.mjs` (6 casos):
- Percepção e permanência parado.
- Linha de visão bloqueada e reação a dano.
- Navegação na sala fixa sem entrar no cenário até o alcance.
- Preparação, golpe pelo CombatManager e cooldown.
- Desistência por morte ou distância, e inimigo morto inerte.
- Integração no `EntitiesManager` com Combat real, desregistro e limpeza do andar.

### Etapa 4 — Texturas dos inimigos

**Imagens** (`public/textures/enemies/`, PNG 256 × 256, servidas pelo Vite e copiadas para `dist/` no build):

| Arquivo | Uso | Conteúdo |
|---|---|---|
| `zombie-skin.png` | Pele do zumbi (cor + relevo) | Verde doentio manchado, hematomas arroxeados, veias e poros |
| `zombie-cloth.png` | Camisa e calça do zumbi, tingidas pelo material | Trama de tecido clara com manchas de sujeira |
| `slime-gel.png` | Corpo do slime (cor + relevo) | Membranas celulares, bolhas e variação de densidade |
| `uv-checker.png` | Inspeção de UV (etapa 5) | Xadrez 8 × 8; vermelho cresce com U, verde com V; origem branca, canto U = 1 amarelo |

As imagens são **procedurais e reproduzíveis**: `node scripts/textures/generate-enemy-textures.mjs` as recria a partir de ruído de valor (fBm) e Worley **periódicos**, sem imagens de terceiros, sem dependências e sem problema de licença. O script usa um codificador PNG mínimo (`scripts/textures/png.mjs`, `zlib` nativo). Por serem periódicas, as bordas continuam umas nas outras, o que permite `RepeatWrapping` sem emenda.

**Código:**

```text
src/entities/models/
├── EnemyTextures.ts   EnemyTextureLibrary: carrega cada imagem uma vez, configura e libera
├── uvMapping.ts       applyWorldUVs: UV em escala de mundo para Box, Cylinder e Sphere
└── EnemyModel.ts      withTexture (aplica mapa, tinta e relevo) e prepareUVs (reescreve UVs)
```

- **Biblioteca** (`EnemyTextureLibrary`):
  - Criada pelo `EntitiesManager` e compartilhada por todos os inimigos e andares. Carrega sob demanda com `TextureLoader` e mantém um cache por arquivo e espaço de cor.
  - Configuração: mapas de cor em `SRGBColorSpace`, relevo em `NoColorSpace`, `RepeatWrapping` e anisotropia 4 (o renderer limita ao máximo da GPU).
  - Sem DOM (testes em Node), o carregador é `null` e os modelos ficam com as cores sólidas de antes.
- **Propriedade dos recursos:** materiais continuam por instância (o flash de dano altera `emissive`) e são descartados com o inimigo. Texturas são compartilhadas e `material.dispose()` não as libera. Por isso pertencem à biblioteca e saem só em `EntitiesManager.dispose()`, sem recarregar na troca de andar.
- **Mapeamento UV** (`applyWorldUVs`): as UVs padrão das primitivas são normalizadas em [0, 1] por face, então uma caixa de 0,1 × 0,45 esticaria a textura. As UVs são reescritas em **unidades de mundo × repetições por unidade**:
  - **Box:** projeção planar pelo eixo dominante da normal de cada face.
  - **Cylinder:** lateral com U = comprimento do arco e V = altura; tampas com projeção XZ.
  - **Sphere:** U = ângulo × raio e V = ângulo polar × raio. A convergência nos polos é inerente à parametrização e foi aceita no corpo do slime.
  
  Resultado: densidade de texels igual em todas as peças, sem distorção.
- **Materiais:**

  | Peça | Textura | Repetições/u | Tinta | Relevo |
  |---|---|---|---|---|
  | Pele | skin | 2 | `#ffffff` | 0,025 |
  | Pele escura (mãos, pés, mandíbula) | skin | 2 | `#a9b49a` | 0,025 |
  | Camisa | cloth | 3 | `#647896` | 0,012 |
  | Calça | cloth | 3 | `#58483a` | 0,012 |
  | Corpo do slime (`MeshPhysicalMaterial` translúcido com clearcoat) | gel | 1,5 | `#d4f5d8` | 0,025 |

  Olhos, ferida, cabelo, boca e núcleo permanecem sem textura (cor e emissivo).
- **Iluminação:** todos os materiais texturizados seguem PBR (`MeshStandardMaterial`/`MeshPhysicalMaterial`), então reagem às três luzes da entrega anterior. O relevo (`bumpMap` da própria imagem) evidencia a direção da luz. Os olhos emissivos continuam visíveis com as luzes apagadas.

Testes: `tests/enemy-textures.test.mjs` (8 casos):
- PNGs presentes e válidos.
- Densidade de UV em Box, Cylinder e Sphere.
- Cache, espaço de cor, repetição e liberação da biblioteca.
- Cores sólidas sem DOM.
- Três texturas diferentes compartilhadas entre instâncias, com materiais por instância.
- Modo xadrez sem relevo.
- Reaproveitamento entre andares sem recarregar.
- Materiais PBR.

Verificação visual (Chrome headless, capturas locais em `docs/entrega-04/img/`): com e sem textura, xadrez UV, cada luz isolada e a partida real. Na partida, o slime perseguiu e golpeou o Player (Vida 120 → 114) após o Player se aproximar.

### Etapa 5 — Demonstração das coordenadas UV

- **No jogo:** abrir a aplicação com `?uv-checker` na URL (ex.: `http://localhost:5173/?uv-checker`). `composeApp` repassa a flag ao `EntitiesManager` e todas as peças texturizadas passam a usar `uv-checker.png`, sem tinta e sem relevo.
  - Quadrados de mesmo tamanho em todas as peças comprovam a densidade uniforme.
  - O gradiente vermelho/verde mostra a orientação de U/V.
  - Sem a flag, a aplicação não muda.
  - A vista elevada (**C**) e o painel de luzes permitem observar o padrão sob cada luz.
- **Figuras para o relatório:** `node scripts/textures/export-uv-layouts.mjs [pasta]` gera, para peças reais (tronco e coxa do zumbi em Box, braço em Cylinder, corpo do slime em Sphere), uma imagem com as UVs padrão do Three.js à esquerda e as UVs em escala de mundo à direita.
  - Cada grupo de faces aparece lado a lado na mesma escala.
  - Linhas cinza marcam onde a textura recomeça.
  - Saída padrão: `docs/entrega-04/uv/`, local e ignorada pelo Git, como as capturas.

### Etapa 6 — Integração, verificação e pendências

Verificação final da branch (Node 24.14.1, Windows):

| Comando | Resultado |
|---|---|
| `npm test` | 57 testes passando (26 anteriores + 11 Combat + 6 pathfinder + 6 IA + 8 texturas) |
| `npm run typecheck` | sem erros |
| `npm run build` | ok, com os mesmos avisos de antes (`use client` do MUI e chunk > 500 kB) |
| `npm run test:browser` | PASS. Em uma das execuções, a limpeza do perfil temporário do Chrome falhou no Windows (`lockfile`) antes do teste começar, e a nova execução passou. Isso é do script do Core, não desta entrega |

Teste manual sugerido para a PR:
1. `npm run dev` e iniciar como Guerreiro. Andar em direção ao slime (à direita do spawn): ele acorda, pula até o Player, comprime (preparação) e dá o bote. A HUD perde 6 de vida por golpe.
2. Recuar correndo (Shift): o slime não acompanha a 6,4 u/s. Além de 12 u, desiste.
3. Atacar o zumbi com a espada: ele pisca, acorda mesmo de costas e persegue contornando caixotes. Morre no 3º golpe (25 de dano, 60 de HP) e some.
4. Mago: o projétil (esfera clara com halo azul) sai do cajado, acerta o inimigo ou a parede à frente e mostra um breve impacto.
5. **C** na vista elevada mostra os inimigos texturizados e o painel de luzes. Os inimigos continuam ativos nesse modo.
6. Abrir com `?uv-checker` para o xadrez UV.
7. **Esc** congela a IA. Trocar de andar ou reiniciar recria os inimigos sem recarregar texturas.

Fora do escopo desta entrega, deliberadamente:
- Texturas de cenário (World).
- Itens e progressão (Items & Progression, adiado pelo PO).
- Chefe.

Pontos para alinhamento com o Core:
- `composeApp.ts` recebeu três mudanças pequenas: Combat padrão; Player criado antes do retorno e injetado como alvo; flag `?uv-checker`.
- `tests/browser.html` recebeu um filtro de uma linha no contador de ataques.
- ARCHITECTURE §16/§18/§19 registra CombatSystem e IA como integrados, incluindo ciclo de vida e verificação com os sistemas reais.

### Etapa 7 — Visual do projétil (`src/combat/ProjectileVisuals.ts`)

O `CombatManager` é o único que conhece as posições dos projéteis, então ele também os desenha quando recebe `options.scene`. A composição oficial passa a cena; sem ela, como nos testes em Node, o Combat continua só lógico. Nenhum contrato muda.

- **Aparência:** esfera clara com halo aditivo pulsante (`MeshBasicMaterial`), visível mesmo com todas as luzes apagadas. Azul para projéteis do Player e laranja para inimigos (nenhum inimigo dispara ainda).
- **Nascimento:** o projétil sai dos olhos, então só fica visível após 0,6 u de trajeto, para não cobrir a câmera.
- **Fim:** `entity-hit` e `world-hit` mostram um impacto que cresce e some em 0,25 s; `max-distance` apenas some.
- **Ciclo de vida:** grupo `combat-projectiles` adicionado à cena no construtor. `reset()` limpa projéteis e impactos (troca de andar e reinício) e `dispose()` libera geometria e materiais e remove o grupo. Na pausa tudo congela, porque o Core não chama `update`.
- **Desempenho:** uma geometria compartilhada, materiais por facção compartilhados e malhas de projétil reaproveitadas num pool. Só o material do impacto (opacidade própria) é criado por impacto e liberado ao terminar.

Testes: 3 casos novos em `tests/combat.test.mjs` (visibilidade após sair da câmera, posição sincronizada, impacto e expiração, pool, reset, dispose, modo sem cena). Verificação visual no jogo real como Mago: `docs/entrega-04/img/10-mago-projetil.png`.

### Ideias futuras (para o notebook da equipe)

- **Projétil:** rastro (trail) e partículas no impacto; luz pontual opcional acompanhando o projétil (com limite de luzes simultâneas, por desempenho).
- **Feedback de dano no Player:** vinheta vermelha na HUD a partir de `player:health-changed`.
- **IA em grupo:** separação leve entre inimigos (boids) para não se sobreporem; "alerta" que acorda vizinhos ao ver o Player.
- **Variações por andar:** escalar velocidade, dano e percepção com o andar nos perfis de IA; slime que se divide ao morrer (spawn durante a partida, já previsto em `registerTarget`).
- **Chefe:** reaproveitar `EnemyBrain` com estados extras (investida, ataque em área) e um perfil próprio.
- **Texturas:** mapa de rugosidade e emissivo (olhos e núcleo do slime com textura), variações de pele por instância via `offset` da textura, normal map gerado pelo mesmo script.
- **Morte:** animação de queda do zumbi e poça que some no slime, em vez do encolhimento provisório.
- **Ferramentas:** página de pré-visualização dos inimigos (luzes, xadrez UV, poses) para capturas do relatório.

## Sinais usados por Items (testes de integração)

Items depende de três sinais produzidos por Combat & Entities (`docs/modules/items-design.md` §3, §7 e §8). `tests/combat-items-integration.test.mjs` (7 casos) garante:

- **Crítico:** o Combat não sorteia; repassa o `critical` da requisição a todos os alvos de um mesmo golpe em área, no resultado e em `combat:hit`.
- **Bloqueio:** o `blocked` devolvido por `takeDamage` chega ao acerto no melee e no projétil; redução passiva (armadura) não marca bloqueio. É o que separa desgaste de escudo e de armadura.
- **`enemy:defeated`:** uma vez por inimigo, inclusive reforços, com `killerId` do golpe fatal, `floor` do andar e cópia da `position`; morte fora do Combat publica `killerId: null`; o morto sai do Combat e não gera nova derrota.

## Estado da integração atual

A aplicação oficial usa `src/ui/composeApp.ts`, UI React/MUI, Player em primeira pessoa e `DungeonWorld` (dungeon procedural). Entities está integrado sem quantidades fixas: `spawn(map, floor)` escala zumbis e slimes com o andar, recriados no reinício e na troca de andar. A tecla K não está habilitada na composição oficial. Desde a Entrega 04, CombatManager, IA e texturas estão integrados (ver acima). Os arquivos `composeDemo.ts`, `DemoWorld.ts` e `DemoUI.ts` foram removidos. `FixedWorld` permanece apenas como cenário previsível de testes (`tests/fixed-world.test.mjs`); o teste de navegador cobre o fluxo oficial com Player real e React.

As seções abaixo registram a entrega histórica da Fase 1. Referências à demonstração orbital, à tecla K e aos testes antigos não descrevem a aplicação atual. Os contratos, modelos e APIs de Entities continuam disponíveis; a composição oficial usa o gerenciador com quantidades escaladas pelo andar.

## 1. Status histórico da Fase 1

| Item | Status |
|---|---|
| Modelo 3D do zumbi (hierarquia de primitivas + animação procedural) | ✅ Fase 1 |
| Modelo 3D do slime (corpo translúcido + squash & stretch) | ✅ Fase 1 |
| `Enemy` base implementando `Damageable` (HP, dano, morte) | ✅ Fase 1 |
| `EntitiesManager` implementando `EntitiesModule` (spawn, update, reset, dispose) | ✅ Fase 1 |
| Feedback visual de dano (flash vermelho) e animação de morte provisória | ✅ Fase 1 |
| Integração na cena de demonstração (`src/demo/composeDemo.ts`) | ✅ Fase 1 |
| Paredes, obstáculos e consultas de colisão no stub `DemoWorld` | ✅ Fase 1 (apoio ao Core) |
| Câmera orbital de inspeção no demo | ✅ Fase 1 (apoio ao Core) |
| Teste de navegador funcionando no Windows e cobrindo inimigos | ✅ Fase 1 (apoio ao Core) |
| Capturas de tela e rascunho do relatório da Entrega 02 | ✅ [docs/entrega-02/](../entrega-02/relatorio.md) |
| Vídeo curto da Entrega 02 | ⏳ gravação manual |
| `CombatSystem` (melee, projéteis, sweep, eventos `combat:*`) | ⏳ Fase 2 |
| IA (perseguir/atacar) e ataques dos inimigos via `combat.attack()` | ⏳ Fase 3 |
| Chefe | ⏳ Fase 4 |

Nenhum contrato compartilhado foi alterado.

## 2. Integração com o Core

`EntitiesManager` recebe pelo construtor as dependências que o contrato `EntitiesModule` não fornece:

```ts
import { EntitiesManager } from "../entities/EntitiesManager.ts";

// dentro de ComposeModules
enemies: new EntitiesManager(scene, events, { debugInput: input }),
```

| Parâmetro | Tipo | Uso |
|---|---|---|
| `scene` | `Object3D` | Onde o grupo `entities` é adicionado em `initialize()` e de onde é removido em `dispose()` |
| `events` | `EventBus` (contrato) | Emissão de `entity:died` |
| `options.debugInput` | `InputSource` (opcional) | **Temporário.** A tecla `K` aplica 20 de dano a todos os inimigos vivos. Remover quando o CombatSystem existir |

Ciclo de vida, na ordem em que a `GameSession` chama:

1. `initialize()`: adiciona o grupo raiz `entities` à cena, uma única vez.
2. `spawn(map, floor)`: limpa o andar anterior e cria os inimigos do andar.
3. `getTargets()`: inimigos **vivos**. O Core registra cada um no CombatSystem logo após o spawn.
4. `update(dt)`: anima, detecta mortes, emite `entity:died` (uma vez por inimigo) e remove os que terminaram a animação de morte. Só roda no estado `playing`.
5. `reset()`: descarta todos os inimigos e libera geometrias e materiais. Chamado na troca de andar, **depois** de `combat.reset()`.
6. `dispose()`: `reset()` mais remoção do grupo da cena.

Para o Combat (Fase 2), quando um inimigo morre o módulo ainda não chama `combat.unregisterTarget()`, porque ainda não há CombatSystem injetado. Isso não causa erro, porque o CombatSystem da Fase 2 deverá ignorar alvos com `isAlive === false`. A Fase 3 injetará o `CombatSystem` para desregistrar e para os spawns posteriores (ARCHITECTURE §16).

## 3. Regras de spawn

- Candidatos: centros das células com `map.isWalkable(x, z)`, convertidos por `((i + 0.5) * cellSize, 0, (j + 0.5) * cellSize)` (ARCHITECTURE §4).
- Excluídas as células a até **2 células** (distância de Chebyshev) do spawn do jogador e a até 1 célula da saída.
- Cada posição é confirmada com `map.canOccupy(posição, collider.radius)`.
- A ordem é embaralhada com um PRNG determinístico (mulberry32) cuja semente depende do andar, então o mesmo andar gera sempre o mesmo layout, o que é útil para testes e capturas.
- Quantidade provisória: `1 + floor` zumbis e `2 + floor` slimes.
- Cada inimigo é girado para encarar o spawn do jogador.

Com o layout atual do `DemoWorld`, os andares 1 a 3 foram conferidos: nenhum inimigo nasce em parede ou obstáculo, e todos ficam fora da área do spawn.

## 4. Estrutura interna

```text
src/entities/
├── EntitiesManager.ts      EntitiesModule: spawn, update, mortes, limpeza
├── Enemy.ts                Base abstrata: Damageable + Updatable + Disposable
├── catalog.ts              Definições imutáveis e validadas de cada inimigo (ENEMY_CATALOG)
├── EnemyFactory.ts         createEnemy(kind, id, textures, floor)
├── Slime.ts                Liga ENEMY_CATALOG.slime ao modelo
├── Zombie.ts               Liga ENEMY_CATALOG.zombie ao modelo
└── models/
    ├── EnemyModel.ts       Interface do modelo, flash de dano, dispose recursivo
    ├── createZombieModel.ts
    └── createSlimeModel.ts
```

Separação de responsabilidades:

- **Modelo** (`EnemyModel`): só aparência. Expõe `root`, `animate(time)` e `setHitFlash(k)` e não conhece HP.
- **Enemy**: regras da entidade (HP, dano efetivo, morte, posição). Usa o modelo, mas não conhece o mapa nem o EventBus.
- **EntitiesManager**: coleção do andar, ligação com mapa, cena e eventos.

Assim, trocar um modelo procedural por um GLTF no futuro mexe só em `models/`.

### Catálogo de inimigos (`catalog.ts`)

Mesmo padrão do catálogo de itens: os números de cada inimigo ficam em dados, e o código só implementa comportamentos.

- `EnemyDefinition`: `kind`, `name`, `points`, `baseHp`, `collider` e `ai` (perfil completo de IA), sempre com valores do andar 1.
- `ENEMY_CATALOG` é um `Record<EnemyKind, EnemyDefinition>`: um tipo novo em `contracts/entities.ts` sem entrada no catálogo (e em `EnemyFactory`) não compila.
- Cada definição é validada ao carregar o módulo (HP e pontos inteiros, colisor e tempos positivos, empurrões não negativos, `loseRadius > perceptionRadius`, arco em (0, 2π]) e congelada com `Object.freeze`.
- `enemyStats(definição, andar)` aplica a dificuldade por andar (`difficulty.ts`) e devolve os stats que o `Enemy` recebe.
- `Zombie`/`Slime` continuam existindo, só ligando a definição ao modelo 3D. `ZOMBIE_AI`, `SLIME_POINTS` etc. são atalhos para o catálogo.
- O `EntitiesManager` cria inimigos com `createEnemy` e lê o raio de spawn do catálogo.

**Como adicionar um inimigo:** incluir o tipo em `EnemyKind` (contrato do Core), a definição em `catalog.ts`, o modelo em `models/`, uma classe de uma linha como `Slime.ts` e a entrada em `EnemyFactory.ts`. O spawn comum e os reforços ainda são fixos em zumbi/slime. O roteiro completo para agentes, com modelos, animação, texturas e testes, está em `.agents/skills/dungeon-enemy-creation/SKILL.md`.

| Inimigo | HP | Collider (raio × altura) | Pontos |
|---|---|---|---|
| Slime | 30 | 0,45 × 0,7 | 10 |
| Zumbi | 60 | 0,35 × 1,9 | 25 |

Valores provisórios de balanceamento (ARCHITECTURE §14), ajustáveis no catálogo. Testes: `tests/enemy-catalog.test.mjs` (6 casos: valores preservados, atalhos, imutabilidade, dificuldade por andar, fábrica e validação).

### `takeDamage(amount)`

- Valor não finito ou ≤ 0, ou entidade já morta: `applied: 0`, e nada muda.
- Caso contrário: `applied = min(amount, hp)`, e `killed` é `true` apenas no golpe que zera o HP.
- Cada golpe aceito dispara um flash vermelho de 0,18 s.

## 5. Modelos 3D

Convenções de todos os modelos:
- A origem do `root` fica na base do cilindro de colisão, em **y = 0**, como no ARCHITECTURE §16.
- A frente do modelo aponta para **+Z**.
- A unidade é a mesma do mundo (`cellSize` do demo = 2).
- Animações são procedurais (funções de seno sobre o tempo) e alteram apenas **grupos internos**, nunca `root.position`, que pertence à entidade.

### Zumbi (~1,9 de altura, 34 malhas)

```text
root
└── body (balanço vertical da caminhada)
    ├── pelvis (Box)
    ├── hip L/R (pivô) → thigh (Box) + knee (pivô) → shin (Box) + foot (Box)
    └── torso (pivô na cintura, inclinado 0,22 rad para frente)
        ├── peito (Box), camisa rasgada (2 Box), ferida (Box), pescoço (Cylinder)
        ├── shoulder L/R (pivô, braço girado −1,35 rad para frente)
        │   └── upperArm (Cylinder) + sleeve (Cylinder) + elbow (pivô)
        │       └── forearm (Cylinder) + hand (Box) + 3 dedos (Box)
        └── head (pivô) → crânio (Box), ferida (Box), olhos (Sphere emissiva),
                         cabelo (3 Box), jaw (pivô) → mandíbula (Box)
```

- Primitivas: `BoxGeometry`, `CylinderGeometry`, `SphereGeometry`.
- Materiais: `MeshStandardMaterial` (PBR). Os olhos usam `emissive`, o que os faz brilhar sem depender da luz.
- Animação: pernas em oposição de fase (`sin(t·2,4)`), joelhos que só dobram para trás (`max(0, …)`), braços oscilando, cabeça pendendo e mandíbula abrindo.

### Slime (~0,68 de altura em repouso, 12 malhas)

```text
root
├── puddle (Circle deitado no chão, encolhe quando o slime pula)
└── jelly (altura do pulo)
    ├── squash (escala de deformação)
    │   └── corpo (Sphere achatada), núcleo (Sphere), 3 bolhas, brilho
    └── face (fora de squash para não deformar) → olhos, pupilas, boca (Torus em meio arco)
```

- Primitivas: `SphereGeometry`, `CircleGeometry`, `TorusGeometry`.
- Materiais: `MeshPhysicalMaterial` translúcido no corpo, com `transparent`, `opacity` e `clearcoat`. Como objetos opacos são desenhados antes dos transparentes, o núcleo aparece através do gel.
- Animação (squash & stretch): `escalaY = 1 + 0,15·ar − 0,22·chão` e `escalaXZ = 1/√escalaY`, o que preserva o volume aparente. O centro desce junto com a escala para a base continuar tocando o chão.

### Liberação de recursos

`disposeObject3D(root)` percorre a hierarquia e chama `dispose()` uma vez por geometria e por material. A GPU não libera esses buffers sozinha: remover da cena não basta.

## 6. Eventos

| Evento | Quando | Payload |
|---|---|---|
| `entity:died` | Primeiro `update` após o HP de um inimigo chegar a 0, uma única vez | `{ entityId }` |

`combat:hit` e `combat:projectile-ended` serão emitidos pelo CombatSystem (Fase 2).

## 7. Como testar

```bash
cd dungeon-crawler
npm install
npm run dev        # abre a cena
npm test           # inclui tests/entities.test.mjs e tests/demo-world.test.mjs
npm run typecheck
npm run build
npm run test:browser   # Chrome headless; no Windows encontra o Chrome sozinho (ou use CHROME_PATH)
```

Teste manual:
1. Clique em **Iniciar**. Aparecem 2 zumbis e 3 slimes animados, virados para o ponto de spawn do jogador. Arraste para girar a câmera e use a roda do mouse para aproximar do ponto onde o mouse aponta.
2. Pressione **K**. Todos piscam em vermelho (20 de dano). Slimes morrem no 2º toque e zumbis no 3º, encolhendo até sumir.
3. **Próximo andar** gera outro layout com mais inimigos. **Reiniciar** volta ao andar 1.
4. **Esc** pausa e a animação congela, porque `update` só roda em `playing`.

Testes automatizados:
- `tests/entities.test.mjs`: semântica de `takeDamage`, cópia em `getPosition`, quantidade de malhas por modelo, regras de spawn, `entity:died` único e liberação de recursos no `reset`.
- `tests/demo-world.test.mjs`: liberação de recursos compartilhados, paredes e obstáculos bloqueados, spawn e saída caminháveis, e `sweepSphere` parando na parede.
- `tests/browser.html` (via `npm run test:browser`): na cena real, os inimigos estão na cena, a troca de andar remove os antigos e cria mais, e três toques em `K` matam todos com um `entity:died` por inimigo, sem encerrar a partida.

## 8. Alterações de apoio ao Core (`src/demo/`, `scripts/`, `tests/`)

Ficam fora de `entities/`, precisam da revisão do responsável pelo Core e não alteram contratos nem `src/core/`.

- **`DemoWorld`** (stub provisório, não é o módulo World):
  - Layout fixo de 10 × 10 células com paredes de perímetro, dois pilares, quatro caixotes e marcador de saída.
  - `isWalkable`, `canOccupy` (círculo contra quadrados das células bloqueadas) e `sweepSphere` (amostragem ao longo do segmento) passam a ser coerentes com o cenário, o que permite testar spawn e, na Fase 2, projéteis contra paredes.
  - Spawn e saída foram movidos para centros de célula, (11, 15) e (11, 5).
  - Geometrias e materiais são compartilhados entre células e liberados uma única vez.
- **`composeDemo`**:
  - Inclui `enemies`.
  - Adiciona uma câmera orbital (`OrbitControls`, que já vem no pacote `three`, sem nova dependência), liberada junto com o painel do demo.
  - Será substituída quando o Player assumir a câmera em primeira pessoa.
- **`scripts/check-browser.mjs`**:
  - Localiza o Chrome no Windows e no macOS (ou pela variável `CHROME_PATH`).
  - Remove códigos de cor ANSI antes de ler a URL do Vite. Antes, o teste não iniciava neste ambiente.
- **`tests/browser.html`**: a contagem de geometrias liberadas passou a considerar geometrias compartilhadas, e foram adicionadas as verificações de inimigos.

## 9. Decisões locais e pendências

- A tecla `K` é exclusivamente de depuração e deve sair na Fase 2.
- Cada inimigo cria seus próprios materiais. Isso é necessário enquanto o flash de dano altera `emissive` por instância. Otimização possível na Fase 5: compartilhar geometrias.
- O personagem do jogador (primeira pessoa) é da frente Player. Confirmar com o grupo se a entrega exige um modelo dele.


## Revisão de integração pelo Core

A consulta do World fixo passou a considerar altura, rotação e primeiro impacto
contra volumes 3D. Golpes verificam obstrução entre os corpos; projéteis verticais
ou inclinados também detectam entrada pelo topo/base dos alvos. As expansões por
raio são conservadoras nas quinas e bordas, conforme ARCHITECTURE §19.

O teste `tests/combat-browser.html` usa Combat, Player, Entities e UI reais,
complementando o teste de apresentação que injeta um substituto. A captura de
Pointer Lock continua simulada. Evidências de entrega ficam locais em
`docs/entrega-04/`; o antigo `docs/modules/img/entrega-04/` não existe mais no
repositório.


Verificação desta revisão: `npm run typecheck`, `npm test` (61 testes),
`npm run build` e as duas páginas de `npm run test:browser` aprovados. O build
mantém os avisos de diretivas do MUI e tamanho do bundle.


Na finalização da entrega de texturas, World recebeu mapas de pedra e madeira
com UVs proporcionais; o mesmo modo checker inspeciona personagens e cenário.
O relevo dos personagens foi reduzido para melhorar a leitura sob as luzes.
`tests/textures-browser.html` oferece capturas controladas e verificação HTTP;
`--texture-screenshots` exporta as evidências locais para o relatório.
