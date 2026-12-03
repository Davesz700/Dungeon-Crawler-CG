# Dungeon Crawler 3D — Arquitetura Técnica

**Status:** decisões arquiteturais aprovadas para a primeira implementação (v1); integração do ciclo jogável registrada nas seções 16 a 20.

**Escopo:** jogo single-player em primeira pessoa, desenvolvido em equipe, com prazo aproximado de oito semanas.

**Stack:** TypeScript, Three.js, Vite, HTML5 e CSS3.

> Este documento registra a arquitetura acordada e o estado da implementação. As seções 1 a 15 descrevem decisões e contratos-alvo; as seções 16 a 20 registram o que já está integrado. Mudanças incompatíveis em contratos compartilhados devem ser discutidas com os responsáveis pelos módulos.

## 1. Objetivo e princípios

O jogo terá dungeons geradas proceduralmente, exploração em primeira pessoa, classes Guerreiro e Mago, inimigos (incluindo slimes, zumbis e chefe), armas, poções, loot, progressão por andares, menus e HUD.

- **Modularidade:** cada área implementa sua lógica sem conhecer detalhes internos das outras.
- **Contratos compartilhados:** APIs e tipos entre módulos ficam em `src/contracts/`.
- **Core como ponto de composição:** cria, conecta, atualiza e coordena módulos concretos.
- **Um renderer e um loop principal:** módulos especializados não criam seus próprios loops ou renderers.
- **Desenvolvimento paralelo:** implementações falsas (*mocks/stubs*) podem substituir módulos ainda não entregues.
- **Simplicidade:** evitar engine de física ou infraestrutura excessiva para o prazo.
- **Branch principal executável:** alterações devem preservar compilação e integração.

## 2. Módulos e responsabilidades

| Módulo | Responsabilidade | Limites |
|---|---|---|
| `core/` | Inicialização, composição, loop, estados, entrada central, EventBus, transição de andares e integração | Não implementa geração procedural, IA, itens ou gameplay especializado |
| `world/` | Grade da dungeon, geração, geometria, consultas de ocupação, spawn/saída e colisão com cenário | Não controla Player, UI ou loop |
| `player/` | Movimento em primeira pessoa, câmera/controlador, classe, HP e recursos, intenção de ataque | Não resolve colisões de ataques nem altera HUD diretamente |
| `combat/` | Validação e resolução de ataques, detecção de acertos, dano, trajetória e colisões de projéteis | Não mantém a lógica interna de HP das entidades |
| `entities/` | Inimigos, chefe, IA, estado e reação a dano | Não cria renderer ou loop próprio |
| `items/` | Armas, poções, coleta e efeitos | Não modifica propriedades internas de Player nem manipula UI |
| `progression/` ou parte de `items/` | Número do andar e regras de progressão | Não coordena sozinho a troca de todos os sistemas |
| `ui/` | Menus, HUD, pausa, game over, vitória e apresentação de estado | Publica ações e observa eventos; não controla a lógica interna do jogo |
| `contracts/` | Tipos, interfaces e payloads de eventos | Não importa implementações concretas |

A divisão exata de pastas pode seguir a estrutura já existente no repositório; evitar renomeações desnecessárias.

## 3. Dependências e comunicação

- `core/Game` é o **composition root**: conhece as implementações concretas e injeta dependências.
- Módulos especializados dependem de **interfaces**, não de classes concretas de outros módulos.
- Chamadas síncronas com retorno (por exemplo, `world.canOccupy()` e `combat.attack()`) usam métodos tipados.
- **UI comunica ações por eventos** (`ui:*`); o Core escuta e responde.
- Mudanças de estado e impactos podem ser publicados pelo EventBus para consumidores interessados.
- EventBus inicial será **síncrono e tipado**; `on()` retorna uma função de desinscrição.
- Eventos não substituem chamadas diretas quando um resultado imediato é necessário.
- `getPosition()` retorna **cópia** de `Vector3`, evitando alteração externa do estado da entidade.

## 4. Espaço, grade e movimentação

- Coordenadas 3D usam `THREE.Vector3`.
- Plano do chão: **XZ**; altura: **Y**.
- Dungeon representada por grade bidimensional de células quadradas no plano XZ; cada célula corresponde a um volume cúbico de aresta fixa `CELL_SIZE = s`, volume `s³`.
- **Grade → mundo:** multiplicar índices por `s`; para o **centro** da célula, usar `(index + 0.5) * s` em X e Z.
- **Mundo → grade:** `floor(worldX / s)` e `floor(worldZ / s)`; esta convenção pressupõe origem da grade em `(0,0)` no mundo e coordenadas sem deslocamento adicional.
- A dimensão `s` será configurável/compartilhada, e as funções de conversão pertencem ao World ou a utilitários compartilhados do domínio de World.
- Jogador move-se **livremente com WASD** em corredores construídos sobre a grade; não se desloca de célula em célula.
- Para paredes/obstáculos da grade, World oferece consulta de ocupação, por exemplo `canOccupy(position: Vector3, radius: number): boolean`, considerando o raio do personagem.
- **Personagens não bloqueiam fisicamente uns aos outros**: jogador e inimigos podem se atravessar. Seus volumes continuam válidos para detecção de acertos.
- Começar com chão plano e colisão simples com paredes, sem motor de física completo.

## 5. Colisores e entidades

- Jogador e inimigos usam **volumes cilíndricos verticais** simples (`radius`, `height`) para hit detection.
- Projéteis usam **esferas** com raio.
- Colisões de movimento contra cenário são consultadas no World; colisões de ataques contra entidades são resolvidas no CombatSystem.
- Uma entidade expõe `id` e `getPosition(): Vector3` (cópia).
- Entidades que recebem dano expõem `hp`, `maxHp`, `isAlive`, `collider` e `takeDamage(amount)`; o retorno deve informar dano efetivo, HP restante e se morreu.
- O CombatSystem determina o acerto e **invoca `takeDamage()`**; a entidade preserva as próprias regras de HP e morte.
- Apenas um jogador humano; **não existem aliados** nem sistema de friendly fire. Ataques do jogador atingem inimigos; ataques de inimigos atingem o jogador. O atacante nunca atinge a si mesmo.

## 6. Combate — regras definitivas de gameplay

### 6.1 Ataques corpo a corpo (espada)

1. Player (ou inimigo, se tiver ataque melee) solicita ataque com `attackerId`, origem, direção, dano, alcance e arco em radianos.
2. CombatSystem valida e resolve imediatamente o ataque.
3. **Todos os alvos adversários válidos dentro do alcance e do arco recebem dano**, uma vez por ataque, desde que não haja obstrução pelo cenário. Não interromper no primeiro alvo. A consulta entre os corpos usa uma altura comum dentro dos colisores e um sweep de raio 0,01; não parte do chão.
4. `attack()` retorna imediatamente os impactos e danos efetivamente aplicados.
5. Publicar `combat:hit` por alvo atingido.

### 6.2 Ataques de projétil (magia)

1. Player/Enemy solicita ataque com origem, direção, dano, velocidade, raio e distância máxima.
2. `attack()` valida e **retorna imediatamente confirmação de disparo e `projectileId`**, não confirmação de acerto.
3. CombatSystem mantém e atualiza o projétil em `update(deltaTime)`.
4. Verificar a **trajetória entre a posição anterior e a nova**, não só a posição final, para evitar atravessar paredes/inimigos em frames longos.
5. **O projétil desaparece no primeiro impacto**: seja parede/cenário, seja primeiro alvo adversário atingido. Em colisões concorrentes, escolher o impacto mais próximo ao longo do segmento.
6. Ao acertar entidade, aplicar dano, emitir `combat:hit` e `combat:projectile-ended` (`entity-hit`).
7. Ao acertar cenário, emitir `combat:projectile-ended` (`world-hit`) sem dano a entidade.
8. Ao alcançar a distância máxima sem impacto, emitir `combat:projectile-ended` (`max-distance`).
9. Cada projétil aplica dano no máximo uma vez e é removido do estado ativo após terminar.
10. Direções recebidas devem ser normalizadas pelo CombatSystem; entradas inválidas devem ser rejeitadas.

### 6.3 Respostas e tipos recomendados

Os contratos abaixo são **especificação da API-alvo**; o Codex deve ajustá-los à organização existente sem criar duplicações.

```ts
// contracts/entity.ts
import type { Vector3 } from 'three';

export interface Entity {
  readonly id: string;
  getPosition(): Vector3; // retorna cópia
}
export interface Collider {
  readonly radius: number;
  readonly height: number;
}
export interface DamageResult {
  requested: number;
  applied: number;
  remainingHp: number;
  killed: boolean;
}
export interface Damageable extends Entity {
  readonly faction: 'player' | 'enemy';
  readonly hp: number;
  readonly maxHp: number;
  readonly isAlive: boolean;
  readonly collider: Collider;
  takeDamage(amount: number): DamageResult;
}
```

```ts
// contracts/combat.ts
import type { Vector3 } from 'three';
import type { Damageable } from './entity';

export interface AttackBase {
  attackerId: string;
  origin: Vector3;
  direction: Vector3;
  damage: number;
}
export interface MeleeAttack extends AttackBase {
  kind: 'melee';
  range: number;
  arcRadians: number;
}
export interface ProjectileAttack extends AttackBase {
  kind: 'projectile';
  speed: number;
  radius: number;
  maxDistance: number;
}
export type AttackRequest = MeleeAttack | ProjectileAttack;
export interface HitResult {
  targetId: string;
  damageDealt: number;
  killed: boolean;
}
export type AttackResult =
  | { accepted: false; reason: 'invalid-request' | 'attacker-unavailable' }
  | { accepted: true; kind: 'melee'; hits: HitResult[] }
  | { accepted: true; kind: 'projectile'; projectileId: string };
export interface CombatSystem {
  attack(request: AttackRequest): AttackResult;
  registerTarget(target: Damageable): void;
  unregisterTarget(id: string): void;
  update(deltaTime: number): void;
  reset(): void;
  dispose(): void;
}
```

**Validação de autoria:** decisão de integração confirmada: `Damageable` expõe `readonly faction: 'player' | 'enemy'`. Jogador e inimigos são registrados por `registerTarget()`, incluindo quem pode atacar. CombatSystem deve procurar o atacante no registro, validar que está vivo e consultar as facções dos objetos registrados. Rejeitar atacante desconhecido e excluir o próprio ID e alvos da mesma facção; não confiar apenas em IDs arbitrários fornecidos por chamadas externas. Não há registro separado de atacantes.

## 7. Consultas de colisão ao World

Combat não deve importar `DungeonMap` concreto. World fornece interface de consulta de colisão para projéteis:

```ts
// contracts/world.ts (trecho)
import type { Vector3 } from 'three';
export interface WorldHit {
  position: Vector3;
  distance: number;
}
export interface CombatWorldQuery {
  sweepSphere(from: Vector3, to: Vector3, radius: number): WorldHit | null;
}
export interface WorldCollision {
  canOccupy(position: Vector3, radius: number): boolean;
}
```

`WorldHit.distance` é medida desde `from` ao longo do segmento; o CombatSystem compara com impactos contra entidades e escolhe o mais próximo. A implementação de sweep e da geometria fica com World; mocks simples podem ser usados até sua entrega.

## 8. Eventos e EventBus

Eventos têm nomes e payloads tipados. A UI **emite** `ui:*`; Core os consome. Core e sistemas **emitem** mudanças de estado; UI pode observá-las. Combat publica impactos e fim de projéteis.

```ts
// contracts/events.ts
import type { Vector3 } from 'three';
import type { HitResult } from './combat';
import type { GameState, PlayerClass } from './game';
export type ProjectileEndReason = 'entity-hit' | 'world-hit' | 'max-distance';
export interface GameEvents {
  'ui:start-game': { playerClass: PlayerClass };
  'ui:pause': undefined;
  'ui:resume': undefined;
  'ui:restart': undefined;
  'combat:hit': {
    attackerId: string;
    projectileId?: string;
    hit: HitResult;
    position: Vector3;
  };
  'combat:projectile-ended': {
    projectileId: string;
    reason: ProjectileEndReason;
    position: Vector3;
    targetId?: string;
  };
  'entity:died': { entityId: string };
  'player:health-changed': { hp: number; maxHp: number };
  'game:state-changed': { state: GameState };
  'game:floor-changed': { floor: number; seed: number | null };
}
```

```ts
// contracts/event-bus.ts
import type { GameEvents } from './events';
export type EventHandler<T> = (payload: T) => void;
export interface EventBus {
  emit<K extends keyof GameEvents>(event: K, payload: GameEvents[K]): void;
  on<K extends keyof GameEvents>(
    event: K,
    handler: EventHandler<GameEvents[K]>
  ): () => void;
}
```

- O barramento inicial é síncrono, tipado, e preserva ordem de inscrição dos listeners.
- Listeners devem ser removidos no `dispose()`; não deixar inscrições duplicadas após reiniciar/trocar andar.
- Eventos de dano e morte devem ser emitidos apenas uma vez por ocorrência/transição.
- Para evitar mutação de coleções durante iteração, o sistema pode enfileirar eventos para publicação ao final da etapa de combate, preservando a semântica síncrona da publicação.
- `Vector3` em payloads deve ser copiado antes da emissão para não expor estado mutável interno.

## 9. Loop, tempo e ciclo de vida

Core mantém **um único loop**, mede `deltaTime` em segundos, limita saltos excessivos (por exemplo após retorno de aba inativa) e atualiza sistemas em ordem determinística:

1. Ler entrada e atualizar intenção de movimento.
2. Atualizar Player e movimentação contra World.
3. Atualizar IA e movimentação de inimigos.
4. Resolver combate, projéteis e colisões de ataques.
5. Processar coletas e transições de andar.
6. Atualizar HUD/câmera e renderizar.

Interfaces pequenas, implementadas quando pertinentes:

```ts
export interface Initializable { initialize(): void; }
export interface Updatable { update(deltaTime: number): void; }
export interface Resettable { reset(): void; }
export interface Disposable { dispose(): void; }
```

- `initialize`: preparar recursos.
- `update`: lógica por frame.
- `reset`: limpar estado transitório para recomeçar, conforme responsabilidade.
- `dispose`: remover listeners, recursos e referências; para recursos Three.js, liberar geometrias/materiais/texturas quando forem propriedade do módulo.
- Pausa deve interromper a simulação do gameplay, sem impedir UI/menu de funcionar.

## 10. Troca de andares

**Core coordena toda a transição.** A detecção de chegada à saída solicita a transição; World não chama diretamente Player, Combat, Items ou UI.

Sequência lógica:
1. Sinalizar/iniciar transição e impedir atualizações conflitantes.
2. Limpar projéteis, inimigos, itens e recursos temporários do andar anterior.
3. Atualizar contador de andar no sistema de Progression.
4. Gerar dungeon do novo andar via World.
5. Posicionar jogador no novo spawn.
6. Criar inimigos e itens do novo andar.
7. Publicar `game:floor-changed`, atualizar HUD e retomar jogo.

O jogador pode preservar classe, HP, recursos e equipamentos conforme regras de gameplay; não persistir inimigos/projéteis/itens no chão do andar anterior.

## 11. UI e estados do jogo

- UI envia `ui:start-game`, `ui:pause`, `ui:resume`, `ui:restart` via EventBus.
- Core controla estados `menu`, `playing`, `paused`, `game-over`, `victory` e publica `game:state-changed`.
- UI observa eventos e exibe HUD/menus; não importa implementações concretas de Player/Combat.
- O estado visual inicial pode usar UI de teste ou logs até a implementação real do módulo UI.

## 12. Estrutura sugerida

```text
src/
├── core/
│   ├── game.ts
│   ├── GameSession.ts
│   ├── GameModules.ts
│   ├── GameLoop.ts
│   ├── GameState.ts
│   ├── CameraViews.ts
│   ├── seeds.ts
│   ├── InputManager.ts
│   └── EventBus.ts
├── contracts/
│   ├── game.ts
│   ├── world.ts
│   ├── entity.ts
│   ├── combat.ts
│   ├── items.ts
│   ├── ui.ts
│   ├── events.ts
│   └── event-bus.ts
├── world/
├── player/
├── combat/
├── entities/
├── items/
├── ui/
└── main.ts
```

Não criar arquivos vazios ou estruturas redundantes apenas para espelhar esta árvore. Ajustar ao estado real do repositório.

## 13. Integração e testes de aceitação

**Core e contratos (responsabilidade inicial da liderança técnica):**
- Aplicação inicia com Vite/Three.js, uma cena, uma câmera ativa por renderização, um renderer e um loop.
- Contratos compartilhados compilam e não importam implementações concretas.
- EventBus tipado publica, escuta e desinscreve corretamente.
- `Game` conecta implementações ou stubs por contratos; a cena de demonstração funciona sem os módulos finais.
- `deltaTime` é expresso em segundos, limitado e distribuído em ordem explícita.
- Estados e ações básicas de UI são recebidos via eventos.
- Há pontos de extensão claros para troca de andar e limpeza, sem assumir módulos ainda não implementados.
- Build e verificação de tipos passam.

**Combate (implementado; manter estes critérios na integração):**
- Melee acerta **todos** os inimigos válidos no arco e no alcance.
- Personagens não bloqueiam deslocamento entre si.
- Projétil recebe ID, percorre trajetória e acerta apenas o **primeiro** alvo/parede.
- Detecção contínua impede atravessar objetos em frames longos.
- Eventos de impacto/fim e danos efetivos são consistentes.
- `reset()`/`dispose()` removem projéteis e inscrições temporárias.

## 14. Pontos ainda abertos (não presumir decisões)

- Valor numérico de `CELL_SIZE`, dimensões de corredores e altura do jogador.
- Cooldowns, mana, custos de ataque, valores de dano e balanceamento.
- Identificação de facção e registro de atacantes: **resolvidos na integração v1**, conforme seção 6.3.
- Persistência exata de HP/inventário entre andares.
- Formato de entrada/teclas e detalhes de Pointer Lock.
- Detalhes de colisão com portas, obstáculos especiais e chefes.

As diretrizes da próxima etapa e os detalhes que devem ser fechados antes da distribuição das tarefas estão na seção 18. Valores e regras ainda não definidos nessa seção continuam pendentes; não presumir uma implementação existente.

Em caso de lacunas, implementar a menor infraestrutura reversível e registrar a decisão antes de torná-la contrato público.

## 15. Fluxo de trabalho da equipe

- Cada módulo tem responsável, API pública e critérios de aceitação.
- Alterações nos contratos compartilhados exigem comunicação e revisão.
- Preferir PRs pequenos, integração frequente e `main` executável.
- O Core pode usar implementações falsas para demonstrar integração sem antecipar o trabalho de World, Player, Combat, Items ou UI.
- `AGENTS.md` orienta agentes de IA; **este `ARCHITECTURE.md` é a fonte de verdade para decisões técnicas**.

## 16. Detalhes de integração implementados na v1

- `GameState`, `PlayerClass` e interfaces de ciclo de vida têm uma única definição em `contracts/game.ts`.
- `WorldMap` reúne `WorldCollision` e `CombatWorldQuery`, além de expor `cellSize` e `exitRadius`. O `DungeonWorld` usa `cellSize = 2` por padrão, configurável em `WorldConfig`; `FixedWorld` mantém o mesmo valor no cenário de teste.
- Posições de personagens representam a base do cilindro; a altura do colisor cresce em +Y. `getPosition()` e os pontos de spawn/saída retornam cópias.
- `WorldModule.getRoot()` mantém o mesmo grupo entre andares. `reset()` libera recursos do andar e permite nova geração; `dispose()` encerra o módulo. `CombatSystem.reset()` limpa projéteis **e registros**, que o Core refaz após os spawns.
- `PlayerModule`, `EntitiesModule` e `ItemsModule` expõem somente os pontos necessários para integração. A primeira versão captura os inimigos iniciais por `getTargets()`; inimigos criados posteriormente devem ser registrados pelo módulo responsável usando o CombatSystem injetado.
- `Game` recebe uma função `ComposeModules`, executada uma vez. Ela constrói os módulos e injeta interfaces e serviços; `GameSession` coordena a ordem das atualizações e as transições de andar. Módulos ausentes permitem demonstração incremental; gameplay requer World.
- A solicitação de andar é consolidada e executada depois de coletas, somente em `playing`. A troca preserva o Player; o reinício chama `reset()` do Player e de Progression, reutilizando a classe selecionada.
- O teclado central usa `KeyboardEvent.code`, com consulta de tecla mantida e pressão no frame. Escape controla pausa/retomada; perda de foco ou aba oculta pausa automaticamente. Pointer Lock, movimento e mouse ficam para o módulo Player.
- O EventBus ignora, na emissão atual, listeners removidos antes de sua vez; novos listeners participam da próxima emissão. Cada inscrição tem desinscrição própria. Exceções dos listeners propagam ao emissor.
- A composição oficial `src/ui/composeApp.ts` instancia `DungeonWorld`, Player, CombatManager, EntitiesManager (inimigos escalados por andar), ItemsManager (poções de cura) e UI React/MUI. A câmera de primeira pessoa pertence ao Player. O Core seleciona entre ela e uma câmera perspectiva oblíqua elevada; não há controle orbital concorrente. A HUD mostra andar e seed atual.
- `src/world/DungeonWorld.ts` integra geração genética, mapa de colisão, geometria e iluminação. `src/world/FixedWorld.ts` permanece como cenário fixo previsível para testes; ambos usam sweep contínuo contra os volumes do cenário, conforme seção 19.2.
- `src/demo/composeDemo.ts`, `DemoWorld.ts` e `DemoUI.ts` foram removidos. `tests/browser.html` usa a composição oficial com UI React e Player real.
- EntitiesManager aceita quantidades fixas opcionais em `counts`; sem configuração, escala a quantidade por andar. O Core gerencia spawn, atualização, reinício e descarte dos inimigos integrados. Combat, IA, Items, pontuação e vitória ao alcançar o quinto andar estão implementados. A transição preserva o estado do Player e a chegada à saída a solicita automaticamente.


## 17. Entrega de câmeras e iluminação

- `CameraViews`, no Core, mantém a seleção entre a câmera do Player (perspectiva, FOV 60°) e uma câmera de observação oblíqua elevada (perspectiva, FOV 50°). Apenas o renderer existente desenha a vista ativa. Resize atualiza ambas as matrizes e reenquadra a sala.
- `KeyC` é lida pelo InputManager e tratada pelo Core; `ui:toggle-camera` oferece a mesma ação pelo painel. A troca só é permitida em `playing` e publica `view:camera-changed` com `CameraMode`.
- A vista elevada representa a exploração por sala. `RoomFog`, pertencente ao World, desenha fumaça volumétrica com ruído 3D, bordas difusas e movimento por tempo simulado. Uma caixa serve somente de limite do cálculo do shader; suas faces não são desenhadas. O núcleo denso e a margem além da sala encobrem inimigos e itens. Core informa a posição do Player ao World; entrar numa sala remove sua fumaça pelo restante do andar. A sala inicial começa revelada, e gerar outro andar reinicia a exploração. A camada elevada isola o efeito da primeira pessoa. Geometria, shader e textura de densidade são compartilhados entre nuvens do mesmo andar e liberados no reset, inclusive depois de explorar todas as salas. O cenário fixo de testes não precisa implementar exploração.
- Player observa a mudança de vista e suspende movimento, olhar, escudo e ataques na inspeção, oculta a arma e desabilita PointerInput. A liberação intencional do lock não publica pausa; Escape/perda real do lock em primeira pessoa mantém o comportamento de pausa.
- Inspeção não é GameState e não pausa inimigos. Pausa/retomada preserva a vista; início/reinício e retorno ao menu restauram primeira pessoa.
- `contracts/presentation.ts` acrescenta os tipos CameraMode, LightId, LightingState e LightingControls, sem modificar assinaturas dos módulos existentes. `GameModules.lighting` é opcional; `DungeonWorld` o implementa e continua proprietário das luzes e de sua limpeza.
- UI publica `ui:set-light`/`ui:reset-lights`; Core valida estado/vista e chama LightingControls. UI observa `world:lighting-changed`, sem importar World concreto.
- Geração de andar mantém os estados das luzes; GameSession restaura todos no começo de uma partida. O painel de iluminação é temporário para esta entrega e fica na vista elevada.
- A composição escala os inimigos pelo andar e inclui poções de cura. Tochas interativas seguem pendentes; exploração de salas está implementada na visão elevada.

## 18. Itens, IA, combate e conclusão — estado e pendências

**Status:** World procedural, Combat, IA dos inimigos, poções de cura, pontuação e vitória ao alcançar o quinto andar estão integrados ao `composeApp`. Inventário, equipamentos, proteção, críticos, reparo e loot também foram integrados na seção 21; chefe e balanceamento definitivo continuam pendentes. Esta seção registra decisões de escopo e integração, não aprova novas assinaturas de contratos nem fixa valores de balanceamento.


### 18.1 Meta de integração e sequência

O ciclo mínimo demonstrável já permite gerar andares navegáveis, posicionar Player e inimigos, enfrentar inimigos, coletar uma poção de cura e alcançar a saída. Avançar para o quinto andar conclui a partida com vitória; score é acumulado por inimigos derrotados pelo Player.

Sequência de integração (estado atual):

1. Espada do Guerreiro causa dano no zumbi, via CombatSystem. **Implementado.**
2. Zumbi persegue o Player e solicita ataques pelo mesmo CombatSystem. **Implementado.**
3. Projétil do Mago é resolvido conforme as regras da seção 6. **Implementado.**
4. Uma poção de cura aplica efeito por uma operação pública do Player. **Implementado.**
5. Saída solicita a troca de andar coordenada pelo Core. **Implementado.**
6. As implementações são verificadas em conjunto no mapa procedural e em um fluxo com conclusão. **Implementado:** alcançar o quinto andar pela saída encerra a partida com vitória.

O mapa procedural já está disponível para integrar e depurar os demais módulos; a sala fixa continua disponível como cenário previsível. Chefe, inventário completo, novas armas, tochas interativas e exploração persistente de salas não são pré-requisitos desse primeiro ciclo.

### 18.2 World e posicionamento

- A geração procedural usa salas retangulares conectadas por corredores, sobre a grade XZ já definida. Todas as salas e a saída são alcançáveis a partir do spawn.
- A geração é reproduzível por seed e configuração. A seed da partida é criada pelo Core (`createRunSeed`); a de cada andar é derivada deterministicamente (`deriveFloorSeed`, splitmix32) e passada a `DungeonWorld.generate(seed)`. O evento `game:floor-changed` publica `{ floor, seed }` e a HUD exibe a seed atual.
- A composição injeta callbacks `seedForFloor` em ItemsManager e EntitiesManager usando `deriveContentSeed(world.getSeed(), "items" | "enemies")`. Os fluxos de conteúdo são independentes da geração geométrica. Sem injeção, os módulos preservam seus fallbacks; reforços também dependem da trajetória do Player e do tempo simulado para serem reproduzidos.
- Player nasce em uma sala inicial segura; a saída fica em outra sala alcançável. A área de segurança e as distâncias mínimas são configuráveis em `WorldConfig` e ainda precisam de valores acordados.
- Inimigos e itens são posicionados somente após o mapa estar pronto. As posições devem ser válidas para seu volume; quantidades começam pequenas e configuráveis por andar. A composição atual escala inimigos com o andar e limita as poções a 6.
- World fornece as consultas de navegação e colisão pelos contratos. Adaptadores devem consultar o mapa atual após cada transição, sem manter referências ao mapa descartado.
- A exploração visual usa internamente as salas do layout procedural. O contrato opcional `WorldModule.updateExploration(position, deltaTime)` permite ao Core informar posição/tempo sem expor o genoma nem acoplar World a Player.

Antes da tarefa de geração: fechar dimensões, quantidade e tamanho das salas, largura dos corredores, limites de tentativas e comportamento quando uma configuração não permitir gerar um mapa válido.

### 18.3 IA e integração com Combat

- A primeira IA terá estados simples: parado, perseguindo, atacando e morto. A implementação pertence a Entities, não ao Core.
- A perseguição deve usar caminhos pela grade e respeitar o cenário, inclusive ao atravessar corredores e contornar obstáculos. Movimento direto na direção do Player, sozinho, não atende à navegação entre salas.
- Core injeta acesso de leitura à posição do Player, consultas do mapa e CombatSystem. Entities não deve importar a implementação concreta do Player nem alterar seus atributos.
- Ataques dos inimigos passam por `combat.attack()`. Combat determina autoria, facções, acertos e dano; a entidade mantém suas regras internas de HP e morte.
- Morte interrompe perseguição e novas solicitações de ataque. Entities deve remover o registro do alvo no Combat quando apropriado e registrar inimigos criados durante a partida; o Core continua registrando os participantes iniciais de cada andar.
- IA usa o loop existente e fica suspensa na pausa. Não introduzir timers ou loops globais independentes. A inspeção elevada mantém a atualização dos inimigos, conforme a seção 17.

A IA atual define percepção, perda de alvo, velocidade, alcance, dano, preparação e cooldown nos perfis `ZOMBIE_AI`/`SLIME_AI`. O cooldown pertence ao EnemyBrain. Há linha de visão via World, A* com 8 vizinhos sem corte de quinas e recálculo periódico/escalonado. Valores são provisórios e devem ser balanceados, sem rediscutir a propriedade do cooldown. Os cooldowns do Player continuam independentes.

### 18.4 Itens e efeitos no Player

- Poção de cura foi o primeiro item funcional. Inventário e equipamentos foram integrados posteriormente; regras atuais e catálogo estão na seção 21 e em `docs/modules/items-design.md`.
- Items cuida do objeto no cenário, detecção de coleta e consumo aceito. Player valida e aplica efeitos por uma operação pública; Items não escreve no HP interno.
- A operação de efeito informa aceitação: `PlayerModule.heal(amount)` retorna o HP restaurado. Cura aplica até 25 HP ao usar a poção; mana aplica até 40 ao Mago. Sem efeito, o consumível não é gasto. HP cheio não impede guardar uma poção se houver espaço.
- Implementação atual: E coleta por mira, proximidade de duas unidades e oclusão. Consumíveis são guardados em duas pilhas de até cinco e usados por 1/2; equipamento exige confirmação. Garantias por andar e loot seguem o catálogo; `item:collected` informa a coleta aceita.
- Itens no chão pertencem ao andar e são limpos na transição, reinício e descarte.

### 18.5 Saída, persistência e conclusão

- A detecção da saída solicita `requestNextFloor()`; somente o Core executa a transição após a etapa de coletas. World não reposiciona Player nem reinicia os demais módulos diretamente.
- O Core é o único responsável pela detecção: `GameSession.update` compara a posição XZ do Player com `WorldMap.getExitPoint()`, usando `exitRadius + player.collider.radius`. Basta alcançar a saída; inimigos não precisam ser eliminados.
- A infraestrutura atual preserva o estado do Player entre andares. Antes de implementar as regras definitivas, especificar separadamente a persistência de classe, HP, mana/stamina, equipamentos e eventual inventário, além do que muda no reinício.
- Inimigos, projéteis e itens no chão não persistem de um andar para outro. O Core mantém a sequência de limpeza, geração, reposicionamento, spawn, registros e publicação de eventos.
- Ao avançar para o quinto andar, `GameSession` constrói e publica o andar final e chama `finishRun("victory")`; não há chefe como requisito. A tela final informa que o jogador alcançou o quinto andar.
- Nos andares intermediários (2 a 4), GameSession chama `pauseForFloor` após construir/publicar o andar; Game realiza a transição síncrona para `paused`. UI apresenta o resumo e publica `ui:resume` no botão Continuar. Início/reinício não pausam; vitória tem precedência sobre o resumo. Não há timer da UI alterando o estado global.
- O score da partida soma `points` de `enemy:defeated` somente quando `killerId` corresponde ao Player. A UI exibe pontuação durante a partida e nas telas finais; score e eliminações zeram em nova partida/reinício.

### 18.6 Eventos, responsabilidades e critérios de tarefa

Preservar eventos existentes e seus emissores: Player publica alterações de vida, Combat publica impactos/fim de projéteis, Entities publica mortes de inimigos e Core publica estado/andar. Novos dados de coleta, poções e inventário devem ter payload e emissor definidos antes da integração com UI, sem eventos duplicados para a mesma ocorrência.

| Frente | Entrega esperada | Critério mínimo de aceitação |
|---|---|---|
| World | Mapa procedural e consultas coerentes | Implementado: seed reproduzível, salas conectadas, spawn/saída válidos e ausência de spawn em paredes |
| Combat & Entities | Resolução de ataques e IA básica | Implementado: Guerreiro atinge zumbi; zumbi navega e ataca; Mago dispara; facções, morte, pausa e limpeza respeitadas |
| Items & Progression | Poção, gatilho de saída e conclusão | Implementado: poção coletada sem consumo duplicado, recusa tratada, saída solicita transição e vitória ocorre no quinto andar |
| Player | Operação pública de efeitos e adaptação ao Combat | Implementado: cura respeita limite de HP e retorna o valor aplicado; ataques usam Combat injetado |
| UI | Dados reais de coleta/progressão quando disponíveis | Andar, seed, score, eliminações, inventário e telas finais acompanham eventos; apresentação do chefe ainda pendente |
| Core / Integração | Composição, ciclo de vida e verificação conjunta | Implementado: dependências injetadas; início, pausa, transição, reinício e descarte com módulos reais |

Cada tarefa distribuída deve registrar resultado observável, responsável, dependências/contratos recebidos, limites de escopo, critério de aceitação e ponto de integração. Detalhes pendentes nas seções anteriores devem ser fechados pelos responsáveis antes das tarefas que deles dependem; mudanças incompatíveis continuam sujeitas ao alinhamento da equipe.

### 18.7 Verificação pelo Core

Com a composição fechada, o Core valida o ciclo de início/troca/reinício e mantém a verificação do ciclo jogável com implementações reais. Verificar especialmente referências ao mapa atual, registros do Combat após cada spawn, solicitações repetidas de transição, liberação dos recursos do andar anterior e sincronização da HUD.

Os testes de infraestrutura, combate, navegação e IA são complementados pelo teste de navegador com sistemas reais descrito na seção 19. `world-generation`, `world-map`, `world-lifecycle`, `items` e `session` comprovam geração procedural determinística, colisões/spawn/saída, ciclo de vida, coleta, transição automática, score e vitória ao alcançar o quinto andar.


## 19. Integração de Combat, Entities, Player e UI

### 19.1 Composição e ciclo de vida

- A composição oficial cria `CombatManager(events, worldQuery, { scene })`, depois Player, e injeta a mesma instância de Combat em Player e EntitiesManager. A fábrica opcional `createCombat` continua disponível para testes e alternativas.
- Entities recebe apenas a leitura necessária do Player como alvo, recria o GridPathfinder a cada `spawn(map, floor)`, desregistra mortos e publica `entity:died` uma vez por inimigo. Core registra os participantes iniciais após cada spawn.
- GameSession mantém Player → Entities → Combat → Items; fora de `playing` não atualiza gameplay. Morte do Player via Combat publica `entity:died` e aciona `game-over` pelo Core.
- Antes de trocar/reiniciar, Core limpa Combat (registros, projéteis e impactos), depois inimigos, itens e cenário. Novo andar recebe os novos registros e preserva HP do Player. Reinício restaura atributos/classe, andar e apresentação. Texturas são reutilizadas entre andares e liberadas no descarte do gerenciador.
- Player remove e descarta a geometria/material do marcador de inspeção no descarte. `GameModules.dispose`, callback opcional e aditivo, libera recursos exclusivos da composição após os módulos; `composeApp` o usa para desconectar e descartar a textura de fundo do céu.
- UI observa eventos de coleta, bloqueio, reforço e andar limpo e apresenta avisos breves. A duração de 3 segundos usa `UIModule.update(deltaTime)` e para na pausa. Troca de andar, reinício, menu, telas finais e descarte limpam o aviso. `SoundManager`, no Core, já implementa áudio sintético por eventos; detalhes na seção 22.
- A vista elevada desativa somente os controles do Player. Inimigos continuam percebendo, perseguindo e atacando, inclusive podendo causar derrota. A UI comunica esse comportamento; inspeção não equivale a pausa.

### 19.2 Colisões e limitações

- World mantém `canOccupy` conservador por células para movimento. Para visão, golpes e projéteis, `sweepSphere` considera os volumes 3D dos objetos, permitindo passar acima de caixotes e detectando chão/parede no primeiro contato do trajeto, sem amostragem.
- As caixas dos sólidos são transformadas para seu espaço local, incluindo rotação dos caixotes. O raio expande cada eixo da caixa; há margem conservadora em quinas. Essa implementação assume sólidos estáticos com escala unitária e a origem do mapa definida na seção 4.
- Melee verifica obstrução em uma altura comum aos corpos, além de alcance, arco e facção. Isso bloqueia golpes através de paredes; não simula o volume completo de uma espada animada.
- Projéteis com trajetória inclinada ou vertical intersectam os intervalos horizontal e vertical dos cilindros. Entrada pelo topo/base também conta; a expansão dos cilindros é conservadora nas bordas.
- O World procedural mantém essas semânticas de consulta e substituiu a sala fixa na composição oficial. Mudanças dinâmicas de cenário exigirão reconstruir/atualizar os volumes e a navegação.

### 19.3 Verificação integrada

- `tests/browser.html` mantém o teste de apresentação e injeção com Combat substituto.
- `tests/combat-browser.html`/`combat-browser.mjs` usam a composição oficial com Player, CombatManager, EntitiesManager, World e UI reais. O relógio é injetado pelo FrameScheduler do GameLoop; não há substituição das regras de dano/IA. Pointer Lock é simulado para dispensar gesto humano.
- O teste cobre espada e magia, perseguição, dano inimigo e derrota na inspeção, eventos de vida/morte, contagem e pontuação nas telas finais, texturas carregadas por HTTP, pausa de IA/projéteis, mudança de mapa sem consultas ao anterior, rejeição de atacantes antigos, limpeza de projéteis no reinício/transição e descarte de recursos.
- `progression-browser.html?fast-reinforcements` verifica os callbacks reais de seed da composição, poção recusada com HP cheio e aceita após dano, registro de reforço no Combat, score e saída real até o quinto andar. Verifica também pausa síncrona para o resumo, retomada, vitória sem pausa atrasada, avisos, reinício e descarte do marcador/céu. Não substitui balanceamento nem teste manual do mouse.
- `npm run test:browser` executa apresentação, inventário, combate, progressão e texturas com e sem checker (seis verificações). `npm run typecheck`, `npm test` e `npm run build` continuam os demais critérios. Captura real do mouse requer teste manual.
- Evidências e relatórios em `docs/entrega-*/` permanecem locais e ignorados pelo Git; o antigo `docs/modules/img/entrega-*/` não existe mais. Os arquivos de textura de runtime em `public/textures/` continuam versionados.


## 20. Texturas de personagens e cenário

- O `DungeonWorld` possui a `WorldTextureLibrary` usada pela geometria procedural, com mapas de cor sRGB e mapas de altura lineares para piso e paredes; o `FixedWorld` usa a mesma classe no cenário de testes, incluindo a madeira dos caixotes. Os materiais PBR continuam reagindo às três fontes existentes, sem alterar seus parâmetros.
- `worldUVs.ts` usa projeção planar por normal, em repetições por unidade: piso e paredes 0,5; caixotes 1. Cada face recebe UVs proporcionais às dimensões da geometria. RepeatWrapping aceita coordenadas fora de [0, 1].
- `?uv-checker` é lido uma vez na composição, passado ao World (`DungeonWorld({ uvChecker })`) e ao Entities. Ambos usam o padrão de inspeção e desativam relevo nesse modo.
- As texturas são compartilhadas entre malhas e andares; materiais/geometrias saem no reset e texturas no dispose do World. O `DungeonWorld` pode funcionar sem DOM nos testes com carregamento desativado/injetado.
- Geradores determinísticos em `scripts/textures/` produzem os PNGs de runtime. O exportador de UVs inclui peças dos personagens e do cenário, além de JSON com os atributos de vértices; esses artefatos de relatório permanecem locais.
- O relevo do zumbi e do slime foi reduzido para preservar a legibilidade sob iluminação próxima. A parametrização esférica mantém a convergência nos polos e a deformação intencional do slime.
- `textures-browser.html` usa a composição real e tempo parado para inspeção e capturas reproduzíveis. O runner verifica carga HTTP normal e checker; `--texture-screenshots` exporta evidências locais. Não substitui o teste de gameplay com tempo avançando.

## 21. Inventário, equipamentos e combate — ponto de retomada

**Consolidado em 21/11/2026; atualizado em 23/11/2026.** Esta seção separa decisões do usuário, propostas
em discussão e implementação existente. Registrar uma ideia aqui não autoriza
tratá-la como regra aprovada nem como funcionalidade já implementada.

### 21.1 Decisões definidas

- **Inventário pausado:** abrir o inventário pausa a partida e libera o mouse.
- **Sem mochila:** o jogador carrega somente equipamentos em uso; não armazena
  peças de equipamento sobressalentes.
- **Consumíveis:** dois espaços livres, cada um com uma pilha de até cinco
  unidades do mesmo tipo. Cada espaço pode receber cura, recuperação de recurso
  (mana/stamina conforme a classe) ou kit de reparo. É permitido dedicar ambos
  os espaços ao mesmo tipo, carregando até dez unidades no total desse tipo.
  Não há espaço reservado obrigatoriamente para cura, recurso ou reparo.
- **Coleta e troca:** E, mirando no item e estando próximo, inicia a interação.
  Consumíveis completam pilhas existentes e usam espaços livres; o excedente
  permanece no chão. Equipamentos mostram comparação com a peça atual antes
  da confirmação. Confirmar equipa o novo e deixa o anterior no chão,
  preservando a durabilidade e a recarga do exemplar anterior.
- **Uso de consumíveis:** teclas 1 e 2 usam os respectivos espaços. Se o item
  for um kit de reparo, abrir o inventário pausado para escolher o equipamento
  alvo; consumir o kit somente depois de um reparo válido. Cancelar a seleção
  não consome o kit. A integração substitui a coleta automática com cura imediata
  da versão anterior.
- **Persistência da partida:** na troca de andar, preservar equipamentos,
  consumíveis, durabilidade, recargas e efeitos temporários com seu tempo
  restante. Itens deixados no chão pertencem ao andar anterior e são descartados
  na transição. Não reiniciar recargas ou durações ao gerar outro andar.
- **Morte e nova partida:** morte encerra a partida. Reiniciar restaura o
  equipamento inicial, com durabilidade cheia, e descarta o loot coletado.
  Nova partida não herda bônus, itens ou efeitos temporários da anterior;
  a progressão é somente dentro de cada partida, sem progressão permanente.
- **Equipamento inicial:** Guerreiro começa com espada, escudo, elmo, peitoral,
  calça e botas básicos; Mago começa com cajado, túnica, chapéu e botas básicos.
  Todos os equipamentos iniciais têm durabilidade cheia. Anel e colar começam
  vazios. Guerreiro começa com duas poções de cura em um espaço e um kit de
  reparo no outro. Mago começa com duas poções de cura em um espaço e duas
  poções de mana no outro, substituindo o kit de reparo inicialmente proposto
  para essa classe. Valores dos equipamentos básicos serão definidos no catálogo e
  balanceados. Loot pode oferecer alternativas de atributos, sem que toda peça
  encontrada seja superior em todos os atributos.
- **Poção de mana:** restaura **40 de mana**, limitada ao máximo do personagem.
  Só pode ser usada pelo Mago. Com mana cheia, não é consumida. Ocupa um dos
  dois espaços livres e segue o limite de cinco unidades por pilha. Mago começa
  com duas unidades, conforme o conjunto inicial acima. O loot é filtrado pela classe; o Guerreiro não coleta poções de mana.
  Distribuição e valores iniciais estão definidos em `docs/modules/items-design.md`.
- **Arquitetura orientada a dados (data driven design):** itens devem ser
  descritos por definições de dados; o código implementa os comportamentos
  disponíveis, sem exigir lógica exclusiva para cada item novo.
- **Acessórios:** anéis e colares concedem bônus percentuais de atributos.
  Exemplos discutidos: velocidade de ataque, vida máxima, redução de dano,
  dano causado e chance de crítico. As regras de proteção e crítico estão
  definidas nesta seção; soma de bônus e catálogo inicial foram fechados em
  `docs/modules/items-design.md` para a primeira implementação.
- **Colares:** são acessórios mais poderosos, podendo oferecer habilidades
  ativas. Exemplo desejado: ativar um bônus de 50% na velocidade de movimento.
  Ativação com F; duração, recarga, passivos e potência inicial estão definidos
  no catálogo em `docs/modules/items-design.md`.
- **Armadura:** reduz uma porcentagem do dano recebido, em vez de aumentar a
  vida máxima. Esta decisão substitui a ideia anterior de armaduras concederem
  vida/atributos brutos como sua função defensiva.
- **Composição da proteção:** cada redução de dano de armaduras e acessórios
  atua sobre o dano restante. A redução passiva conjunta é
  `min(0.75, 1 - produto(1 - redução de cada fonte))`, limitada a **75%**.
  O escudo, quando erguido e com recurso disponível, reduz o dano restante após
  essa proteção passiva. Com os 60% de bloqueio atuais, o limite combinado é
  90%: `dano recebido = dano bruto × (1 - redução passiva) × (1 - bloqueio)`.
  Exemplo: duas fontes passivas de 20% e 10% resultam em 28%; um golpe de
  100 causa 72 sem escudo ou 28,8 com bloqueio de 60%.
- **Vida atual absoluta:** aumentar a vida máxima não aumenta a vida atual
  proporcionalmente nem cura automaticamente. Exemplo: 70/100 HP passa a
  70/120 HP ao equipar um bônus de vida máxima.
- **Precisão e crítico:** o atributo se chama **Precisão** e representa
  diretamente a chance de crítico. Críticos causam **2× o dano** e a chance
  final é limitada a **50%**. Bônus de acessórios são percentuais relativos:
  precisão de 10% com bônus de +20% resulta em 12%, não 30%.
  Há um sorteio por ataque; todos os alvos de um mesmo golpe em área
  compartilham o resultado. Magia preserva o resultado e o dano definidos no
  disparo, mesmo após trocar equipamentos. A arma quebrada tem sua precisão
  reduzida pela metade: sem outros modificadores, 10% passa a 5%.
- **Recargas inerentes aos itens:** a recarga faz parte do item. Os detalhes de
  persistência seguem o exemplar ao trocar, derrubar ou recolher; pausa congela
  recargas e efeitos. Trocar a arma não reinicia o intervalo de ataque pendente.
  Restrições adicionais das habilidades de colar constam no documento de design.
- **Arma quebrada:** ao chegar a zero de durabilidade, a arma permanece no
  equipamento e continua utilizável com **50% do dano, da velocidade de ataque
  e da precisão**, mantendo o **custo de stamina original**. Metade da velocidade
  de ataque significa dobrar o intervalo entre ataques, não reduzi-lo. Ela não
  desaparece nem deixa seu espaço vazio. Esta regra substitui a decisão anterior
  de quebra com desaparecimento.
- **Desgaste da proteção:** golpe efetivamente recebido sem bloqueio desgasta
  uma peça de armadura, alternando entre as peças equipadas. Não desgastar todas
  as peças pelo mesmo golpe nem exigir localização corporal do impacto.
  Golpe bloqueado desgasta o escudo, sem também desgastar armadura nesse golpe,
  mesmo que parte do dano atravesse o bloqueio. O desgaste inicial é uma unidade por evento; os máximos estão no catálogo
  inicial e devem ser verificados em partidas.
- **Colares:** a ativação da habilidade provoca desgaste; o bônus passivo não
  consome durabilidade continuamente. O valor inicial é uma unidade por ativação
  aceita, com durabilidade máxima de seis. Anéis não possuem desgaste.
- **Outros equipamentos quebrados:** armadura mantém metade da redução de dano;
  escudo mantém metade da eficiência de bloqueio, com o custo de stamina original;
  colar mantém metade dos bônus passivos e da potência da habilidade, sem reduzir
  custos ou recarga. Exemplo: bônus de movimento de +50% vira +25%, sem alterar
  a velocidade base. O catálogo inicial usa amplitude do bônus como potência,
  mantendo duração e recarga da habilidade.
- **Kit universal de reparo:** consumível encontrado na dungeon, utilizável
  para reparar um equipamento escolhido por uso, incluindo armas, armaduras,
  escudos e colares. Usar uma unidade restaura a durabilidade a **100% do máximo**
  e remove a penalidade de quebra, recuperando os atributos normais. O kit disputa
  os dois espaços de consumíveis com as poções e segue o limite de cinco por
  pilha. Pode ser usado antes da quebra; se a durabilidade já estiver cheia,
  não consome o kit. Há um kit garantido por andar jogável, com extras possíveis
  no loot, conforme `docs/modules/items-design.md`.
- **Equipamentos visíveis:** armaduras, armas, escudos e colares devem aparecer
  no personagem. Anéis precisam de representação na interface, sem modelo
  equipado visível. Espada e cajado continuam visíveis em primeira pessoa.

| Classe | Espaços de equipamento | Consumíveis |
|---|---|---|
| Guerreiro | Elmo, peitoral, calça, botas, espada, escudo e anel | Dois espaços, até cinco unidades por pilha |
| Mago | Túnica, chapéu, botas, cajado, colar e anel | Dois espaços, até cinco unidades por pilha |

### 21.2 Direção desejada para armas, críticos e durabilidade

O usuário propôs que espadas tenham **dano, velocidade de ataque, custo de
stamina, durabilidade e um atributo ligado à chance de crítico**, agora
denominado Precisão. A intenção da durabilidade é incentivar a busca por novos itens.
Também foi proposta sua extensão aos equipamentos que executam ações, além de
bônus de chance de crítico em acessórios.

A denominação **Precisão**, a chance máxima de 50%, o multiplicador de 2×,
os bônus relativos dos acessórios e o sorteio por ataque foram aprovados em
23/11/2026, conforme §21.1. Também foram aprovados desgaste de uma peça de
armadura por golpe não bloqueado, desgaste de escudo por bloqueio e de colar
por ativação, penalidades de quebra e kit universal, conforme §21.1.
Os gatilhos, quantidades de desgaste e valores por equipamento foram fechados
por delegação do usuário em 23/11/2026, no documento de design vinculado abaixo.
Os números de catálogo permanecem ajustáveis após testes de jogabilidade.

**Decisões complementares por delegação:** espada desgasta uma unidade por
ataque que acerta ao menos um alvo; cajado desgasta uma por disparo aceito,
mesmo errando. Ativações recusadas não desgastam. Recargas do exemplar não
reiniciam ao retirar/recolocar; pausa congela o tempo. Se a vida máxima cair
abaixo da atual, limitar ao novo máximo sem conceder cura.

**Decisão revisada em 23/11/2026:** durabilidade zero deixa a arma quebrada e
utilizável, mas bem mais fraca que a arma íntegra; um consumível encontrado na
dungeon restaura 100% da durabilidade máxima e os atributos normais, conforme
§21.1. Foi aprovada a redução de 50% no dano, na velocidade de ataque e na precisão,
preservando o custo de stamina; o intervalo entre ataques é dobrado. Precisão
representa diretamente a chance de crítico, conforme §21.1. A penalidade representa
um estado do exemplar, sem reduzir repetidamente os atributos-base a cada ataque.
O reparo restaura os atributos íntegros. Não aplicar o fator à durabilidade máxima,
a identificadores ou às recargas de habilidades distintas do intervalo de ataque.

### 21.3 Organização arquitetural para a implementação

A implementação deve preservar a divisão dos módulos existente. A direção
abaixo foi escolhida para a primeira versão; examinar consumidores antes de
criar ou alterar contratos compartilhados:

| Responsabilidade | Proposta |
|---|---|
| Catálogo | Definição do item: identificador, nome, categoria, espaço, classe permitida, modificadores, habilidade, visual, durabilidade máxima, gatilho de desgaste e efeito da quebra |
| Estado por exemplar | Identificação própria, referência à definição, quantidade quando aplicável, durabilidade e recarga variáveis |
| Representação no chão | Objeto visual que referencia o exemplar; separado do estado dos equipamentos do jogador |
| Items | Administrar equipamento, consumíveis, coleta, troca e loot |
| Player | Manter vida/recurso e executar as ações com os atributos efetivos |
| Combat | Resolver impactos e dano; mudanças para críticos e proteção exigem examinar os consumidores atuais |
| UI | Mostrar espaços, comparar equipamentos e emitir intenções de coletar, equipar ou usar |
| Core | Conectar os módulos, coordenar pausa e ciclo de vida da partida |

O catálogo inicial usará objetos TypeScript tipados, com definições imutáveis e
efeitos conhecidos implementados no código. Bônus devem ser recalculados a
partir da classe e dos equipamentos, sem acumular modificadores antigos ao
substituir uma peça. Coleta e uso devem ser operações completas: retirar o
objeto do chão somente depois de aceitar a coleta e consumir uma unidade
somente depois de aceitar seu efeito.

### 21.4 Ideias para dinamizar o combate — brainstorming

Estas possibilidades foram sugeridas, mas **não foram aprovadas para implementação**:

- Ataque leve e pesado, com preparação, impacto e recuperação reconhecíveis.
- Guerreiro com ataque pesado que interrompe inimigos; Mago com disparo carregado.
- Bloqueio preciso que abre oportunidade de contra-ataque.
- Esquiva ou avanço curto com custo de recurso; eventual invulnerabilidade precisa
  ser decidida separadamente.

### 21.5 O que está implementado e ponto de continuação

- **Branch de trabalho:** `feat/player-class-models`. Modelos e documentação
  estão locais, sem commit ou push nesta etapa.
- `PlayerAvatar` representa as duas classes na vista elevada, com modelos
  geométricos, texturas existentes e peças nomeadas. Guerreiro: elmo, peitoral,
  calça, botas, espada e escudo. Mago: túnica, chapéu, botas, cajado e colar.
- Primeira pessoa continua usando `PlayerViewModel`; o corpo não invade a câmera.
  O marcador de direção foi reduzido e elevado para não cobrir o modelo.
- Recursos dos modelos são liberados na troca de classe e no descarte. Foram
  executados typecheck, 26 arquivos de testes, build e a verificação de
  apresentação/câmeras no navegador durante a criação dos modelos, com sucesso.
- Inventário, troca, pilhas, loot, proteção, crítico, desgaste/reparo e habilidades
  estão integrados. PlayerAvatar acompanha equipamento e quebra; a primeira
  pessoa acompanha alcance da arma. Poções são coletadas por E e guardadas.
  O estado antigo de equipamento fixo e cura na coleta foi substituído.

### 21.6 Decisões finais por delegação e próximos passos

Em 23/11/2026, o usuário delegou as escolhas restantes para priorizar equilíbrio
e diversão. O detalhamento está em
[Itens e inventário — regras e catálogo inicial](docs/modules/items-design.md).
Esse documento fecha catálogo TypeScript, soma dos bônus não defensivos,
gatilhos e quantidades de desgaste, anéis sem durabilidade, descarte manual de
pilhas, compatibilidade de classe, colares iniciais e distribuição do loot.

Direção escolhida:

- Uma arma de cada classe é inicial; alternativas por classe oferecem escolhas
  de alcance, ritmo, custo e durabilidade, sem afixos aleatórios (Guerreiro com
  três alternativas, incluindo a lança, e Mago com duas).
- Duas curas e um kit são garantidos em cada andar jogável; Mago também encontra
  duas poções de mana. Equipamentos e acessórios ficam em pontos de exploração.
- Derrotas concedem pontos e podem gerar consumíveis extras: chance de 20%,
  até seis drops aleatórios por andar. As garantias não dependem desse sorteio.
- Catálogo define atributos, máximo de durabilidade, gatilho e penalidade.
  Cada exemplar mantém seu estado; reparo restaura sem reiniciar recargas.
- Inventário em I, coleta com E até duas unidades sem atravessar paredes,
  consumíveis em 1/2 e habilidade do colar em F. Comparação de equipamento pausa.
- Pilhas podem ser deixadas inteiras no chão para liberar espaço. Item
  incompatível com a classe permanece no chão com indicação do motivo.
- Os números iniciais deverão ser verificados com partidas completas das duas
  classes. Não declarar equilíbrio comprovado somente por registrar o catálogo.

O usuário autorizou implementar todos os módulos necessários. Foram adicionados
`contracts/equipment.ts`, Inventory e catálogo tipado; ItemsManager foi adaptado
para coleta manual e loot, e Core coordena os painéis de pausa. Combat carrega
a indicação de crítico e de bloqueio ativo; Player calcula atributos e desgaste
a partir dos resultados, preservando ataques em voo. UI recebe snapshots e
emite intenções. Critérios e casos de validação estão no documento de design.
Ataque pesado como ação separada, esquiva e outras ideias de §21.4 continuam
fora desta implementação. Balanceamento final depende de partidas reais.


### 21.7 Verificação da implementação

Typecheck, 28 arquivos de testes de lógica e build foram executados com sucesso.
As seis verificações de navegador passaram: apresentação/câmeras, inventário,
combate real, progressão até o quinto andar e texturas normal/checker. O teste
integrado de inventário usa teclado/mouse e verifica coleta por mira, comparação,
descarte, reparo/cancelamento, crítico em área, desgaste, persistência, reinício,
mana e colar. Pointer Lock é simulado; balanceamento final e sensação dos
controles exigem partidas manuais. Alterações permanecem locais nesta branch,
sem commit/push automático.

### 21.8 Modelos compartilhados de itens

`src/shared/models/` concentra a construção de equipamentos e consumíveis.
ItemsManager e Player usam os mesmos construtores, sem dependência de uma
implementação concreta do outro módulo. O pickup centraliza a peça e posiciona
sua base no chão; a mão mantém pose/animação e sobreposição próprias. O corpo
usa os mesmos modelos em seus encaixes. As proporções das variantes, UVs,
texturas, reforço e escurecimento por quebra são comuns às representações.

Cada modelo é dono de suas geometrias, materiais e texturas; recursos podem
ser compartilhados entre malhas desse modelo, nunca entre exemplares que serão
descartados separadamente. Coleta, troca, transição e encerramento fazem a
limpeza correspondente. O volume visual do pickup, com tolerância de 0,15,
orienta a seleção por mira, preservando alcance de duas unidades e oclusão.
Os construtores antigos de personagem permanecem como pontos de composição;
não criam renderer nem loop próprios.

O catálogo seleciona as variantes por `visual.modelStyle`; `VariantModels.ts`
implementa cajados alternativos, detalhes das sete armaduras reforçadas, colares
e frascos de cura/mana. PlayerAvatar substitui o modelo da peça quando muda a
definição equipada, descarta os recursos antigos e reaplica a camada elevada.
As mesmas variantes são usadas no chão e na mão. A troca entre variantes e o
retorno à peça básica têm verificação automatizada no mesmo corpo.

A verificação desta alteração passou em TypeScript/build, 29 arquivos de testes
de lógica e nas seis verificações de navegador. Os testes de modelos comparam
malhas, UVs e materiais, verificam quebra/reparo e descarte de recursos; a coleta
também é verificada mirando o topo do cajado e com obstrução por parede.


## 22. Integração dos merges de conteúdo e áudio — 03/12/2026

- Os PRs #11–#18 acrescentaram feedback de críticos, catálogo/fábrica de inimigos,
  testes de combate com itens, skill de criação de inimigos, lança, poção de
  velocidade e sons sintéticos, além de ajustes de interface. O machado de batalha
  também está no catálogo integrado.
- A rotação de armas do Guerreiro cobre os quatro andares jogáveis: curta,
  pesada, lança e machado. A poção segue o design de +30% de movimento por 10 s;
  efeito e tooltip usam `SPEED_POTION_EFFECT`, com duração por tempo simulado.
- `SoundManager` pertence ao `Game`, observa o EventBus e não cria outro loop.
  Interações da UI desbloqueiam o AudioContext; transições aceitas de estado
  produzem feedback tanto para teclado quanto para botões. Dano nulo não toca
  som de ferimento. Notas encerradas são desconectadas; mudanças de estado
  interrompem notas anteriores. `dispose` remove inscrições, encerra notas e
  fecha o contexto uma única vez. Falha de criação, retomada ou fechamento do
  dispositivo de áudio não deve interromper o jogo.
- Na revisão foram corrigidos o fechamento ausente do construtor do machado,
  o tipo de ícone da lança, sua ausência no loot e a divergência do bônus de
  velocidade. Os catálogos e a lógica de críticos dos inimigos foram preservados.
- Verificação: TypeScript, build, 187 testes de lógica e oito cenários de
  navegador aprovados. O cenário de áudio usa nós Web Audio reais em
  OfflineAudioContext para verificar o sinal gerado, sua duração e o descarte,
  sem depender de alto-falantes ou da política de autoplay.
