# Dungeon Crawler 3D

Infraestrutura compartilhada em TypeScript, Three.js e Vite. A referência técnica é [ARCHITECTURE.md](ARCHITECTURE.md); [AGENTS.md](AGENTS.md) registra o contexto e a divisão da equipe.

## Executar

```bash
cd dungeon-crawler
npm install
npm run dev
```

Abra o endereço exibido pelo Vite. O painel provisório permite selecionar classe, iniciar, pausar, retomar, reiniciar, solicitar outro andar e simular os estados de derrota e vitória. Escape pausa/retoma. Perder o foco ou ocultar a aba pausa a partida.

A cena contém uma sala fixa com paredes, pilares e iluminação. No menu, a câmera é externa. Ao iniciar, o Player assume a câmera em primeira pessoa: clique na cena para travar o mouse, use WASD para mover e o botão esquerdo para atacar. Detalhes em [docs/PLAYER.md](docs/PLAYER.md). Cada novo andar reconstrói a mesma demonstração, sem geração procedural.
A cena contém uma sala fixa com chão, paredes, obstáculos, iluminação e os inimigos do módulo Combat & Entities (zumbis e slimes). A câmera orbital de inspeção permite girar (arrastar) e aproximar (roda do mouse); ainda não há movimento em primeira pessoa. A tecla K aplica dano de teste aos inimigos. Cada novo andar reconstrói a mesma sala com mais inimigos, sem geração procedural.

## Etapas entregues

1. **Análise:** aplicação Vite existente, Three.js instalado, contratos antigos e `core/game.ts` vazio. Sem infraestrutura de testes anterior.
2. **Contratos:** entidades, dano, facções, colisões, ataques, eventos, entrada e interfaces mínimas dos módulos.
3. **EventBus:** publicação síncrona tipada, ordem de inscrição e função de desinscrição por listener.
4. **Core:** uma cena/câmera/renderer, loop único, teclado central e gerenciamento dos cinco estados.
5. **Integração:** composição por fábrica, ciclo de vida e troca de andar coordenada pelo Core.
6. **Demonstração:** World fixo, painel de teste e contador de andar, isolados em `src/demo/`.
7. **Validação:** testes de comportamento, testes de tipos, build e verificação automatizada no Chrome.
8. **Documentação:** decisões de integração registradas na seção 16 da arquitetura e guia abaixo.

## Contratos para a equipe

Todos estão em `dungeon-crawler/src/contracts/` e importam somente tipos e outros contratos.

| Arquivo | API compartilhada |
|---|---|
| `game.ts` | `GameState`, `PlayerClass`, `GameContext`, `Initializable`, `Updatable`, `Resettable`, `Disposable` |
| `entity.ts` | `Entity`, `Faction`, `Collider`, `Damageable`, `DamageResult` |
| `world.ts` | `WorldMap`, `WorldModule`, `WorldCollision`, `CombatWorldQuery`, `WorldHit` |
| `combat.ts` | `AttackRequest`, `MeleeAttack`, `ProjectileAttack`, `AttackResult`, `HitResult`, `CombatSystem` |
| `events.ts`, `event-bus.ts` | Catálogo `GameEvents`, `EventBus`, `EventHandler` |
| `input.ts` | `InputSource`, consultas de teclado sem acesso ao gerenciador concreto |
| `player.ts`, `entities.ts` | `PlayerModule`, `EntitiesModule` |
| `items.ts` | `Item`, `ItemType`, `ItemCollector`, `ItemsModule`, `Progression` |
| `ui.ts` | `HUDData`, `UIModule` |

`events.ts` ganhou `"ui:main-menu": undefined`, emitido pelos botões "Voltar ao menu"/"Menu principal" da UI real. `core/game.ts` escuta o evento e transiciona para `"menu"` (transição já prevista em `GameState`). Sem esse evento, não havia como sair de pausa/derrota/vitória para o menu sem reiniciar a partida.

Os contratos antigos foram atualizados: `takeDamage()` retorna dano efetivo, `attack()` retorna uma união discriminada e `Entity` não exige atualização própria. Comportamentos por frame usam `Updatable` nos módulos pertinentes. `GameState` continua em `game.ts`, sem definição duplicada em eventos.

`Damageable.faction` identifica jogador e inimigos, conforme escolha confirmada. Atacantes precisam estar registrados. A implementação futura do Combat deve validar autoria, impedir autoacertos e ataques à mesma facção, resolver todos os alvos melee e usar sweep no trajeto dos projéteis. Esses comportamentos estão contratados, ainda não implementados.

## Integrar um módulo

`Game` recebe uma função `ComposeModules`, definida em `src/core/GameModules.ts`. Ela recebe cena, câmera, renderer, EventBus, entrada e os serviços `requestNextFloor()` e `finishRun(outcome)`; retorna os módulos disponíveis. O exemplo isolado (sem UI real) está em `src/demo/composeDemo.ts`, usado só por `tests/browser.html`.

**`src/main.ts` usa `src/ui/composeApp.ts`** (não mais `composeDemo.ts` direto) — é esse arquivo que precisa ser editado pra trocar `DemoWorld` pelo World real, e adicionar Player/Combat/Items conforme forem ficando prontos; não mexer em `src/main.ts`. Dentro da função de composição:

1. Construa World.
2. Injete suas consultas nos construtores de Player e Combat, sem importar `DungeonMap` concreto. Use adaptadores que consultam o mapa **atual** a cada chamada, pois o mapa muda entre andares:

   ```ts
   const collision: WorldCollision = {
     canOccupy: (position, radius) => world.getMap().canOccupy(position, radius),
   };
   const projectileQuery: CombatWorldQuery = {
     sweepSphere: (from, to, radius) => world.getMap().sweepSphere(from, to, radius),
   };
   ```

3. Injete Combat e os demais serviços nos módulos que os utilizam. Items recebe um coletor, quando disponível, e o callback `requestNextFloor`.
4. Retorne os módulos. A fábrica apenas constrói/injeta; o Core chama `initialize()`. Não consulte `getMap()` antes da geração nem crie loops ou renderers próprios.

World deve preparar um grupo estável em `initialize()`; pode manter o mapa indisponível até `generate()`. O Core adiciona esse grupo à cena. Em cada início de partida, gera o mapa, posiciona Player, chama o spawn de inimigos, registra jogador/inimigos no Combat e popula os itens. Inimigos que surgirem depois devem ser registrados pelo módulo responsável.

A ordem por frame é: entrada → Player → inimigos → Combat → Items/coletas → transição pendente → HUD/UI → renderização. O delta está em segundos, limitado a 0,1 s. Fora de `playing`, a simulação fica parada; HUD, UI e renderização continuam. Uma mudança síncrona de estado interrompe as etapas restantes da simulação.

`requestNextFloor()` consolida solicitações até o final das coletas. A transição limpa Combat, inimigos, Items e World, avança Progression, gera o novo andar e publica `game:floor-changed`. O Player é reposicionado e preserva seu estado. Reinício limpa também Player e Progression, mantendo a classe selecionada; as regras internas do reset pertencem aos módulos.

A UI emite `ui:*` e assina mudanças de estado/andar. `player:health-changed`, `combat:*` e `entity:died` são emitidos pelos módulos responsáveis. Cada assinatura deve guardar e chamar a função de desinscrição no descarte. O Core reage à morte do ID do Player com `game-over`; Progression/chefes podem solicitar vitória por `finishRun("victory")`.

Módulos liberam os recursos que criaram em `dispose()`. World e sistemas do andar também fazem a limpeza em `reset()`. O Core encerra o loop, remove listeners/observadores, descarta os módulos e o renderer, limpa a cena e remove o canvas. `main.ts` faz o descarte em `pagehide` e na substituição de módulos pelo Vite.

## Verificação

Execute na pasta `dungeon-crawler`:

```bash
npm run typecheck
npm test
npm run build
npm run test:browser
```

Os testes usam `node:test` e a leitura nativa de TypeScript pelo Node; foram executados com Node **25.2.1**. Não foi adicionada nenhuma dependência. O teste de navegador requer o executável `google-chrome` no PATH: inicia Vite em `127.0.0.1:5174`, usa Chrome headless/DevTools e encerra ambos no final. A porta precisa estar disponível. Alternativamente, com `npm run dev`, abra `/tests/browser.html` e confira o resultado `PASS`.

Resultados da entrega:

- 13 testes automatizados passaram: EventBus, loop, estados, entrada, ordem de atualização, pausa, andares, reinício e liberação das geometrias/materiais de demonstração.
- Testes de tipos confirmam rejeição de nomes/payloads incorretos e distinguem disparo de impacto imediato.
- No Chrome passaram início/classe, pausa e UI responsiva, Escape, andares, preservação de HP, liberação do cenário, derrota, vitória, reinício, perda de foco, resize e descarte.
- Grafo local de imports, incluindo tipos, verificado sem ciclos; contratos não importam implementações.
- Build de produção aprovado. O Vite sinaliza o tamanho do bundle com Three.js (aproximadamente 540 kB antes de gzip); não impede a execução.

Esses testes comprovam a infraestrutura e os stubs. A aceitação do combate real depende da entrega do módulo correspondente.

## Arquivos da implementação

- **Criados:** contratos `events.ts`, `event-bus.ts`, `input.ts`, `player.ts` e `entities.ts`; Core `EventBus.ts`, `GameLoop.ts`, `GameState.ts`, `InputManager.ts`, `GameModules.ts`, `GameSession.ts`; `src/demo/{DemoWorld,DemoUI,composeDemo}.ts`; seis arquivos `tests/*.test.mjs`, `tests/contracts.typecheck.ts`, `tests/browser.html`, `scripts/check-browser.mjs`, `tsconfig.checks.json` e este README.
- **Modificados:** os seis contratos iniciais, `src/core/game.ts`, `src/main.ts`, `src/style.css`, `index.html`, `package.json` e `ARCHITECTURE.md`.
- O nome existente `core/game.ts` foi preservado. Os arquivos e assets antigos do template continuam disponíveis, sem importação pelo novo ponto de entrada.

## UI

Implementação real em `src/ui/`, a partir dos wireframes do grupo: menu inicial, seleção de classe, HUD, pausa, derrota e vitória. `src/main.ts` usa `src/ui/composeApp.ts`, que injeta essa UI junto com o `DemoWorld` (o World real ainda não foi entregue). Sem módulo de Player, `updateHUD()` nunca é chamado — a HUD mostra "—" em vida/mana/item equipado honestamente, até o Player real existir. `src/demo/composeDemo.ts` e `DemoUI` **não foram alterados** — continuam como o painel de depuração usado por `tests/browser.html`.

**Dependências novas: React + MUI.** `react`/`react-dom` (19.x) e `@mui/material`/`@emotion/react`/`@emotion/styled` (9.x/11.x) foram adicionados só para `src/ui/`; nenhum outro módulo precisa deles. Motivo do React: a UI tem bastante estado próprio por tela (seleção de classe, abas do menu) e isso fica mais simples de manter compondo componentes do que manipulando `innerHTML`/`querySelector` à mão. Motivo do MUI: componentes prontos (`Button`, `Dialog`, `LinearProgress`, `Card`) cobrem a maior parte do que a UI precisa, então **não existe mais nenhum arquivo `.css` em `src/ui/`** — todo o visual vem do tema (`src/ui/theme.ts`) e do prop `sx` em cada componente. `GameUI.tsx` é a única peça que conversa com o resto do jogo — implementa `UIModule` normalmente, guarda o estado num `Store` próprio (`src/ui/store.ts`, sem dependência extra) e monta a árvore React (envolvida no `ThemeProvider`) dentro dele com `createRoot`. Pra quem for mexer: os métodos do contrato (`setGameState`, `updateHUD`, etc.) só atualizam o `Store`; quem decide o que aparece na tela são os componentes em `src/ui/components/`, lendo esse `Store` com `useSyncExternalStore`. Animações (fade de tela, pulso de vida crítica) usam `keyframes` do Emotion em `src/ui/motion.ts`, não CSS solto.

O `Dialog` do MUI (usado em `PauseOverlay`/`EndScreen`) intercepta a tecla Esc e interrompe a propagação do evento, então o `InputManager` do Core (que escuta Esc em `window`) não a recebe enquanto o modal estiver aberto. Como esta versão do MUI não tem mais o prop `disableEscapeKeyDown`, o Esc é tratado pelo próprio `onClose` do `Dialog` em `PauseOverlay.tsx`, chamando a mesma ação de "Continuar".

Essa versão do MUI (`@mui/material` 9.x) também tirou os atalhos de estilo direto do `Box`/`Typography`/`Stack` (`mb`, `fontSize`, `color="primary.main"` como prop solta, etc.) — só sobrou `sx`. Quem for adicionar uma tela nova: não existem mais esses atalhos, tudo que não é prop "própria" do componente (`variant`, `color` restrito, `direction`/`spacing` do Stack) vai dentro de `sx={{ ... }}`.

Não foi adicionado `@vitejs/plugin-react` — o Vite já transforma `.tsx` via esbuild lendo o `"jsx": "react-jsx"` do `tsconfig.json`, então não precisou de mais nada no `vite.config`. Isso abre mão do Fast Refresh (hot-reload troca a tela toda em vez de preservar estado), mas evita mais uma dependência.

Custo: o bundle de produção foi de ~547 kB (antes de qualquer UI nova) para ~946 kB (gzip ~137 kB → ~263 kB) por causa de React+ReactDOM+MUI+Emotion — o aviso de chunk grande do Vite já existia antes por causa do Three.js, mas cresceu mais.

Botões/cards importantes mantêm atributos `data-action`/`data-select-class` (ex.: `data-action="play"`), copiando a convenção que já existia no `DemoUI` — ajuda tanto em testes automatizados quanto em debug manual pelo DevTools.

Dados que a UI ainda não tem de onde vir aparecem como "—" (vida/recurso antes do Player existir, contador de poções, toast de item coletado) — ficam para quando Player/Items forem entregues. "Inimigos derrotados" nas telas de derrota/vitória é inferido contando `entity:died` da partida (descontando a própria morte do jogador no game-over), já que não há um contador de abates em nenhum contrato ainda.

## Pendências dos módulos

World procedural/colisões reais, IA/inimigos, combate/projéteis, coleta/inventário, regras de progressão e UI final continuam sob responsabilidade dos respectivos integrantes. Tamanho real de célula, balanceamento e persistência de atributos entre andares ainda exigem decisões da equipe.
World procedural/colisões reais, Player em primeira pessoa e Pointer Lock, IA/inimigos, combate/projéteis e coleta/inventário continuam sob responsabilidade dos respectivos integrantes — a UI depende desses dados reais para HUD, poções e boss. Tamanho real de célula, balanceamento e persistência de atributos entre andares ainda exigem decisões da equipe.

