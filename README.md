# Dungeon Crawler 3D

Infraestrutura compartilhada em TypeScript, Three.js e Vite. A referência técnica é [ARCHITECTURE.md](ARCHITECTURE.md); [AGENTS.md](AGENTS.md) registra o contexto e a divisão da equipe.

## Executar

```bash
cd dungeon-crawler
npm install
npm run dev
```

Abra o endereço exibido pelo Vite. O painel oficial é a UI React/MUI, com menu, seleção de classe, HUD, pausa, derrota e vitória. Escape pausa/retoma; perder o foco ou ocultar a aba pausa a partida.

A aplicação instancia o Player real. Durante a partida, a câmera é em primeira pessoa: clique na cena para capturar o mouse, use WASD/setas para mover, Shift para correr, botão esquerdo para atacar e botão direito para usar o escudo do Guerreiro. A HUD recebe vida, recurso e equipamento do Player. Os ataques são resolvidos pelo `CombatManager` (`src/combat/`): a espada do Guerreiro causa dano em todos os inimigos no arco e o projétil do Mago (esfera brilhante com halo) acerta o primeiro alvo ou parede e mostra um breve impacto. Detalhes em [docs/PLAYER.md](docs/PLAYER.md).

Na vista elevada, `PlayerAvatar` mostra o corpo da classe selecionada: Guerreiro
com elmo, peitoral, calça, botas, espada e escudo; Mago com túnica, chapéu,
botas, cajado e colar. Os modelos em `src/player/models/` usam geometria simples
e texturas existentes, com peças separadas e marcador de direção acima do corpo.
As peças acompanham equipamento, alcance das armas e estado de quebra.
Inventário, atributos, durabilidade, reparo, críticos e loot estão integrados.
As regras estão na seção 21 de `ARCHITECTURE.md`.

O cenário é uma dungeon procedural gerada por algoritmo genético, com salas, corredores, spawn, saída e colisões exatas, implementada em `src/world/DungeonWorld.ts`. A geração é reproduzível por seed: o Core cria a seed da partida, deriva a seed de cada andar e a publica em `game:floor-changed`; a HUD mostra a seed atual. O andar contém inimigos escalados pelo número do andar (12 no andar 1, 20 no andar 3, até 24; distribuídos em salas fora da sala inicial, longe do Player e da saída; até 6 reforços por andar surgem fora da visão do Player; ficam mais rápidos e fortes a cada andar) e poções de cura posicionadas em células válidas. Ao alcançar o marcador de saída, o Core solicita automaticamente a troca de andar. A sala fixa de `src/world/FixedWorld.ts` permanece apenas como cenário previsível de testes. Pressione **C** para observar a dungeon em uma segunda câmera perspectiva oblíqua elevada. Nesse modo, movimento, olhar e ataques ficam bloqueados, a arma é ocultada e o mouse fica livre para usar o painel de luzes. Pressione **C** ou o botão do painel para voltar; se necessário, clique na cena para recapturar o mouse.

## Etapas entregues

1. **Análise:** aplicação Vite existente, Three.js instalado, contratos antigos e `core/game.ts` vazio. Sem infraestrutura de testes anterior.
2. **Contratos:** entidades, dano, facções, colisões, ataques, eventos, entrada e interfaces mínimas dos módulos.
3. **EventBus:** publicação síncrona tipada, ordem de inscrição e função de desinscrição por listener.
4. **Core:** uma cena, duas câmeras com uma vista ativa, um renderer, loop único, teclado central e gerenciamento dos cinco estados.
5. **Integração:** composição por fábrica, ciclo de vida e troca de andar coordenada pelo Core.
6. **Cena inicial:** World procedural (`DungeonWorld`), Player em primeira pessoa e UI React, compostos em `src/ui/composeApp.ts`.
7. **Validação:** testes de comportamento, testes de tipos, build e verificação automatizada no Chrome.
8. **Documentação:** decisões de integração registradas nas seções 16 a 20 da arquitetura e guia abaixo.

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

`Damageable.faction` identifica jogador e inimigos, conforme escolha confirmada. Atacantes precisam estar registrados. `CombatManager` valida autoria, impede autoacertos e ataques à mesma facção, resolve todos os alvos melee válidos e usa sweep no trajeto dos projéteis. Golpes também consultam obstruções do cenário.

## Integrar um módulo

`Game` recebe uma função `ComposeModules`, definida em `src/core/GameModules.ts`. Ela recebe cena, câmera, renderer, EventBus, entrada e os serviços `requestNextFloor()` e `finishRun(outcome)`; retorna os módulos disponíveis. A composição oficial está em `src/ui/composeApp.ts` e também é usada pelo teste `tests/browser.html`, com Player real e UI React.

**`src/main.ts` usa `src/ui/composeApp.ts`** — essa composição instancia `DungeonWorld`, Player, Combat (`CombatManager`), Entities (inimigos escalados por andar, com IA e texturas), Items (poções de cura), UI React e progression. A integração de novos itens deve ser feita nela, mantendo as consultas ao mapa atual. Dentro da função de composição:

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

3. Injete Combat e os demais serviços nos módulos que os utilizam. Items recebe o coletor de cura e a leitura da posição do Player. A saída é detectada pelo Core.
4. Retorne os módulos. A fábrica apenas constrói/injeta; o Core chama `initialize()`. Não consulte `getMap()` antes da geração nem crie loops ou renderers próprios.

World deve preparar um grupo estável em `initialize()`; pode manter o mapa indisponível até `generate()`. O Core adiciona esse grupo à cena. Em cada início de partida, cria a seed da partida, deriva a seed do andar, gera o mapa, posiciona Player, chama o spawn de inimigos, registra jogador/inimigos no Combat e popula os itens. Inimigos que surgirem depois devem ser registrados pelo módulo responsável.

A ordem por frame é: entrada → Player → inimigos → Combat → Items/coletas → transição pendente → HUD/UI → renderização. O delta está em segundos, limitado a 0,1 s. Fora de `playing`, a simulação fica parada; HUD, UI e renderização continuam. Uma mudança síncrona de estado interrompe as etapas restantes da simulação.

`requestNextFloor()` consolida solicitações até o final das coletas. O Core também detecta a chegada do Player à saída (`GameSession`) e solicita a transição sem esperar uma ação da UI. A transição limpa Combat, inimigos, Items e World, avança Progression, gera o novo andar com a seed derivada e publica `game:floor-changed { floor, seed }`. O Player é reposicionado e preserva seu estado. Reinício limpa também Player e Progression, mantendo a classe selecionada; as regras internas do reset pertencem aos módulos.

Nos andares 2 a 4, o Core pausa imediatamente após a publicação do novo andar; a UI mostra o resumo e o botão Continuar publica `ui:resume`. Ao alcançar o quinto andar, o Core encerra com vitória, sem pausa intermediária. Basta chegar à saída, sem exigir eliminar os inimigos. Não há timer da UI controlando a transição.

A composição deriva seeds independentes para itens e inimigos a partir de `DungeonWorld.getSeed()` (`deriveContentSeed`). Repetir a seed e a configuração reproduz mapa e distribuição inicial; reforços usam um fluxo derivado do mesmo conteúdo, mas suas posições também dependem das ações do jogador.

A UI emite `ui:*` e assina mudanças de estado/andar. `player:health-changed`, `combat:*`, `entity:died`, `enemy:defeated`, `enemies:floor-cleared`, `enemy:attack`, `enemy:blocked` e `enemy:reinforcement` são emitidos pelos módulos responsáveis. Cada assinatura deve guardar e chamar a função de desinscrição no descarte. O Core reage à morte do ID do Player com `game-over`; Progression/chefes podem solicitar vitória por `finishRun("victory")`.

Módulos liberam os recursos que criaram em `dispose()`. World e sistemas do andar também fazem a limpeza em `reset()`. O Player remove e descarta o marcador da vista elevada; o callback opcional `GameModules.dispose` libera os recursos exclusivos da composição, incluindo a textura do céu, após os módulos. O Core encerra o loop, remove listeners/observadores, descarta os módulos e o renderer, limpa a cena e remove o canvas. `main.ts` faz o descarte em `pagehide` e na substituição de módulos pelo Vite.

## Verificação

Execute na pasta `dungeon-crawler`:

```bash
npm run typecheck
npm test
npm run build
npm run test:browser
```

Os testes usam `node:test` e a leitura nativa de TypeScript pelo Node; foram executados com Node **26.13.1** (npm 11.20.0). A infraestrutura de testes não adiciona dependências próprias; a aplicação usa as dependências declaradas em `package.json`. O teste de navegador procura o Chrome em `CHROME_PATH`, nos caminhos padrão do Windows e do macOS e, por fim, em `google-chrome` no PATH: inicia Vite em `127.0.0.1:5174`, usa Chrome headless/DevTools e encerra ambos no final. A porta precisa estar disponível. Alternativamente, com `npm run dev`, abra `/tests/browser.html` (apresentação) e `/tests/combat-browser.html` (combate real), conferindo `PASS` em ambas. Para texturas, abra também `/tests/textures-browser.html` e `/tests/textures-browser.html?uv-checker`.

Os testes automatizados cobrem EventBus, loop, estados, entrada, sessão, entidades, combate, navegação, texturas e o World procedural e fixo. O comando de navegador executa seis verificações: `browser.html` verifica apresentação/injeção; `combat-browser.html` usa Player, CombatManager, IA, World e UI reais para testar espada, magia, ataques inimigos, derrota, HUD, pausa, transição, reinício e descarte. `inventory-browser.html` verifica inventário, coleta por mira, troca, pilhas, reparo, crítico, desgaste, persistência, mana e colar. `progression-browser.html?fast-reinforcements` verifica seeds de conteúdo, coleta/cura, reforço registrado no Combat, pontuação, saída até o quinto andar, resumo/retomada, vitória e descarte do marcador/céu. Essas duas páginas de gameplay usam um relógio controlado no GameLoop para independer do FPS. `textures-browser.html` verifica texturas de personagens/cenário por HTTP, com e sem `?uv-checker`.

Para executar somente a progressão: `npm run test:browser -- --page=progression-browser.html`. Com o Vite aberto, a página equivalente é `/tests/progression-browser.html?fast-reinforcements`.

Na revisão de texturas de personagens e cenário, `npm test` passou com 90 testes; `npm run typecheck`, `npm run build` e `npm run test:browser` também passaram. O build emitiu avisos de diretivas `use client` do MUI e de chunk acima de 500 kB.

O Pointer Lock real e a sensação do mouse exigem teste manual. A captura é simulada nos testes de navegador, mas a segunda página usa as regras reais de dano e IA e carrega as texturas por HTTP.

Os arquivos antigos `src/demo/composeDemo.ts`, `DemoWorld.ts` e `DemoUI.ts` foram removidos. A aplicação oficial usa `DungeonWorld`; `FixedWorld` permanece apenas como cenário previsível de testes, e a única UI da aplicação é React/MUI.

## UI

Implementação oficial em `src/ui/`, a partir dos wireframes do grupo: menu inicial, seleção de classe, HUD, pausa, derrota e vitória. `src/main.ts` usa `src/ui/composeApp.ts`, que injeta essa UI junto com `DungeonWorld`, Player, Combat, Entities e Items. O Core chama `updateHUD()` com os dados reais do Player a cada atualização de apresentação. A HUD mostra andar, vida, recurso e a seed do andar atual. A HUD permite cliques na cena; menus e botões recebem suas próprias interações.

**Dependências novas: React + MUI.** `react`/`react-dom` (19.x) e `@mui/material`/`@emotion/react`/`@emotion/styled` (9.x/11.x) foram adicionados só para `src/ui/`; nenhum outro módulo precisa deles. Motivo do React: a UI tem bastante estado próprio por tela (seleção de classe, abas do menu) e isso fica mais simples de manter compondo componentes do que manipulando `innerHTML`/`querySelector` à mão. Motivo do MUI: componentes prontos (`Button`, `Dialog`, `LinearProgress`, `Card`) cobrem a maior parte do que a UI precisa, então **não existe mais nenhum arquivo `.css` em `src/ui/`** — todo o visual vem do tema (`src/ui/theme.ts`) e do prop `sx` em cada componente. `GameUI.tsx` é a única peça que conversa com o resto do jogo — implementa `UIModule` normalmente, guarda o estado num `Store` próprio (`src/ui/store.ts`, sem dependência extra) e monta a árvore React (envolvida no `ThemeProvider`) dentro dele com `createRoot`. Pra quem for mexer: os métodos do contrato (`setGameState`, `updateHUD`, etc.) só atualizam o `Store`; quem decide o que aparece na tela são os componentes em `src/ui/components/`, lendo esse `Store` com `useSyncExternalStore`. Animações (fade de tela, pulso de vida crítica) usam `keyframes` do Emotion em `src/ui/motion.ts`, não CSS solto.

O `Dialog` do MUI (usado em `PauseOverlay`/`EndScreen`) intercepta a tecla Esc e interrompe a propagação do evento, então o `InputManager` do Core (que escuta Esc em `window`) não a recebe enquanto o modal estiver aberto. Como esta versão do MUI não tem mais o prop `disableEscapeKeyDown`, o Esc é tratado pelo próprio `onClose` do `Dialog` em `PauseOverlay.tsx`, chamando a mesma ação de "Continuar".

Essa versão do MUI (`@mui/material` 9.x) também tirou os atalhos de estilo direto do `Box`/`Typography`/`Stack` (`mb`, `fontSize`, `color="primary.main"` como prop solta, etc.) — só sobrou `sx`. Quem for adicionar uma tela nova: não existem mais esses atalhos, tudo que não é prop "própria" do componente (`variant`, `color` restrito, `direction`/`spacing` do Stack) vai dentro de `sx={{ ... }}`.

Não foi adicionado `@vitejs/plugin-react` — o Vite já transforma `.tsx` via esbuild lendo o `"jsx": "react-jsx"` do `tsconfig.json`, então não precisou de mais nada no `vite.config`. Isso abre mão do Fast Refresh (hot-reload troca a tela toda em vez de preservar estado), mas evita mais uma dependência.

Registro histórico da adoção da UI: o bundle de produção foi de ~547 kB (antes de qualquer UI nova) para ~946 kB (gzip ~137 kB → ~263 kB) por causa de React+ReactDOM+MUI+Emotion — o aviso de chunk grande do Vite já existia antes por causa do Three.js, mas cresceu mais.

Botões/cards importantes mantêm atributos `data-action`/`data-select-class` (ex.: `data-action="play"`), seguindo uma convenção compartilhada de seletores — ajuda tanto em testes automatizados quanto em debug manual pelo DevTools.

Vida, recurso e equipamento vêm do Player integrado. O inventário tem somente
os equipamentos em uso e dois espaços livres de consumíveis, com até cinco por
pilha. Guerreiro começa com duas curas e um kit; Mago, com duas curas e duas
poções de mana. Não há mochila para peças extras.

O painel usa ícones SVG de cada peça, organizados pela posição no corpo, e
mostra os atributos em tooltips ao passar o mouse ou focar com Tab (no toque,
manter pressionado). Barras indicam durabilidade; consumíveis exibem a quantidade.
Os mesmos ícones aparecem nos atalhos da HUD, na comparação e no reparo.

| Comando | Ação |
|---|---|
| I | Inventário pausado; fechar preserva pausa anterior |
| E | Coletar/comparar item na mira, até 2 unidades, sem atravessar parede |
| 1 / 2 | Usar o respectivo consumível; kit abre seleção de reparo |
| F | Ativar habilidade do colar equipado no Mago |

Comparação de equipamento exige confirmação e deixa a peça anterior no chão com
sua durabilidade/recarga. Pilhas podem ser deixadas inteiras no chão pelo painel.
Consumíveis são guardados ao coletar. Cura restaura até 25 HP; mana até 40; kit
repara um equipamento a 100%. A poção de velocidade concede +30% de movimento
por 10 s, sem consumir outra enquanto o efeito estiver ativo. Sem efeito ou alvo
válido, não há consumo.

Armaduras/acessórios combinam proteção multiplicativamente, até 75%; escudo age
sobre o restante. Precisão é a chance de crítico, limitada a 50%, com dano 2× e
um sorteio por ataque. A arma quebrada conserva metade do dano, velocidade e
Precisão, com o custo original. Recargas e efeitos são atualizados pelo loop e
congelam na pausa. Troca de andar preserva inventário; nova partida restaura o
conjunto inicial e remove o loot anterior. Anéis não sofrem desgaste.

O catálogo tipado em `src/items/catalog.ts` inclui alternativas de armas,
armaduras reforçadas, anéis, dois colares e consumíveis. Cada andar jogável tem
suprimentos e equipamento garantidos, mais drops extras limitados de inimigos.
O Guerreiro encontra espada curta, espada pesada, lança e machado de batalha
nos andares 1, 2, 3 e 4, respectivamente.
Os modelos em `src/shared/models/` são usados pelos itens no chão, pelas armas
em primeira pessoa e pelos equipamentos do corpo. Malhas, UVs, texturas,
proporções das variantes e aparência de quebra são compartilhados; o chão
apenas reposiciona a peça e a mão aplica o tratamento de sobreposição da câmera.
Regras e valores completos em [docs/modules/items-design.md](docs/modules/items-design.md).
Guia do módulo em [docs/modules/items.md](docs/modules/items.md).

A UI exibe score, durabilidade, consumíveis, recarga e avisos. Score soma pontos
somente por inimigos derrotados pelo Player, preserva entre andares e zera em
reinício. Há sons sintéticos para ataques do Player, impactos, derrotas, coleta e
transições de interface. O áudio é ativado após interação e falhas de dispositivo
não interrompem o jogo; os nós sonoros são liberados ao terminar cada nota.

## Pendências dos módulos

- **World / Combat & Entities:** chefe e conteúdo adicional; balanceamento com
  partidas reais. Procedural, navegação, IA, reforços e combate já estão integrados.
- **Items / Player / UI:** validar os valores iniciais e a economia do catálogo
  em partidas completas. Inventário, coleta, equipamento, crítico, reparo,
  proteção e habilidades já estão implementados.
- **Acabamento:** expandir o áudio e implementar tochas interativas.

## Preparação da integração de Combat

`composeApp(uiHost, { createCombat })` aceita uma fábrica opcional de `CombatSystem`.
A fábrica recebe `GameServices` e `CombatWorldQuery`; a consulta delega ao mapa atual,
inclusive após troca de andar. A fábrica deve apenas construir o sistema, sem consultar
o mapa antes de sua geração. A mesma instância é injetada no Player e retornada ao Core,
que registra Player/inimigos, atualiza, pausa, reinicia e descarta Combat.

Sem fábrica, a composição usa `CombatManager` (`src/combat/`).
O teste de apresentação injeta um substituto para verificar composição e registros.
O teste adicional de combate usa a implementação padrão e valida dano, projéteis,
IA, HUD, transição e descarte.
Entities recebe o mesmo Combat e o Player (como leitura `Damageable`) para a IA.

## Entrega 03 — Câmeras, perspectiva e iluminação

- **C** alterna entre primeira pessoa (FOV 60°) e vista oblíqua elevada (FOV 50°), ambas em perspectiva.
- A vista elevada é apenas para observação. Inimigos continuam ativos e podem atacar/matar o Player; seus controles de movimento, olhar e ataque ficam desativados.
- Salas ainda não exploradas ficam encobertas por fumaça volumétrica animada na vista elevada. Entrar numa sala a revela até o fim do andar; cada novo andar reinicia a exploração.
- O painel da vista elevada liga/desliga as luzes hemisférica, direcional e pontual individualmente; **Restaurar iluminação** liga todas.
- Pausa/retomada preserva a vista; nova partida/reinício restaura primeira pessoa e luzes ligadas.
- No cenário fixo de testes (`FixedWorld`), dois caixotes iguais em `(9, 0.45, 9)` e `(9, 0.45, 3)` permitem comparar tamanho aparente com distância.
- A projeção é configurada em `src/core/game.ts` e `src/core/CameraViews.ts`; o Core usa a câmera selecionada em `renderer.render()`.

Para executar a verificação no Chrome e regenerar as capturas da aplicação real:

```bash
cd dungeon-crawler
npm run test:browser -- --screenshots
```

Na entrega 03, combate e IA ainda não estavam integrados; passaram a funcionar na entrega 04. Tochas interativas continuam pendentes; a vista elevada já registra as salas exploradas no andar atual.

## Entrega 04 — IA dos inimigos e texturas (Combat & Entities)

Detalhes internos em [docs/modules/combat-entities.md](docs/modules/combat-entities.md).

- **Combat:** `CombatManager` implementa o contrato `CombatSystem` sem alterá-lo (melee em arco, projétil com sweep, facções, eventos `combat:*`). É o padrão em `composeApp` quando nenhuma fábrica é injetada e desenha os projéteis (`ProjectileVisuals`) na cena recebida.
- **IA:** cada inimigo tem um `EnemyBrain` (parado → perseguindo → atacando → morto) com A* na grade do World (`GridPathfinder`), deslizamento nas paredes, recálculo escalonado e cooldown próprio. Valores provisórios em `ZOMBIE_AI`/`SLIME_AI`. Na vista elevada os inimigos continuam ativos e podem atacar.
- **Texturas:** pele e roupa do zumbi e gel do slime (`public/textures/enemies/`, procedurais e periódicas, recriadas por `node scripts/textures/generate-enemy-textures.mjs`), com UVs em escala de mundo e relevo, reagindo às três luzes da entrega anterior. Texturas de cenário pertencem a World.
- **Demonstração UV:** abra a aplicação com `?uv-checker` para ver o padrão xadrez nos inimigos e no cenário; `node scripts/textures/export-uv-layouts.mjs` gera as figuras das UVs em `docs/entrega-04/uv/` (local).
- **Contratos:** nenhum alterado. `composeApp.ts` passou a criar o Player antes do retorno e a injetar `target`/`combat`/`uvChecker` no `EntitiesManager`; o substituto de Combat de `tests/browser.html` conta só ataques do Player.

No registro original da entrega 04 (Node 24.14.1, anterior à revisão do Core e às texturas de cenário), `npm test` passou com 57 testes; `npm run typecheck`, `npm run build` e `npm run test:browser` também passaram.


## Revisão de integração pelo Core

- O sweep da sala fixa considera chão, altura das paredes e altura/rotação dos caixotes. Projéteis podem passar sobre obstáculos baixos. A consulta é contínua contra caixas expandidas pelo raio e conservadora nas quinas.
- Golpes corpo a corpo verificam obstrução pelo cenário. Magia inclinada/vertical também detecta entrada pelo topo/base dos alvos.
- O teste de combate real comprova golpes das duas classes, IA perseguindo e causando derrota, HUD/contagem, pausa, preservação de HP entre andares e limpeza de projéteis, registros e mapas antigos.
- World procedural, itens/cura, gatilho da saída, pontuação e vitória ao alcançar o quinto andar estão implementados. `progression-browser.html?fast-reinforcements` verifica esse fluxo com os módulos reais.
- Relatórios e evidências de entrega ficam locais em `docs/entrega-*/`, ignorados pelo Git. O antigo diretório `docs/modules/img/entrega-*/` não existe mais no repositório. Texturas usadas pelo jogo continuam em `public/textures/` e são versionadas.


## Texturas do cenário e entrega de mapeamento UV

`DungeonWorld` aplica pedra ao piso e alvenaria às paredes; `FixedWorld` usa a mesma biblioteca no cenário de testes, incluindo madeira dos caixotes. Há três mapas de cor e três mapas de altura em `public/textures/world/`. O `DungeonWorld` possui a `WorldTextureLibrary` usada pela geometria procedural e a mantém entre andares. `worldUVs.ts` projeta UVs em escala proporcional à geometria. O mesmo `?uv-checker` inspeciona personagens e cenário. As três luzes e as duas câmeras foram mantidas.

```bash
node scripts/textures/generate-world-textures.mjs
node scripts/textures/export-uv-layouts.mjs
npm run test:browser -- --texture-screenshots
```

As figuras, coordenadas UV e o relatório ficam em `docs/entrega-04/`, local e
ignorado pelo Git. O modo de evidências usa a composição oficial com tempo e
enquadramentos controlados para comparação; o teste de combate verifica o jogo
em execução. Os PNGs de runtime acompanham os fontes.

## Entrega 05 — Spawn, regras de combate e animações (Combat & Entities)

Foco pedido pelo PM: spawn dos inimigos, dentro da entrega "Jogabilidade, interação e pontuação". Detalhes internos em [docs/modules/combat-entities.md](docs/modules/combat-entities.md).

- **Spawn por andar** (`src/entities/spawn/`):
  - Inimigos em salas, nunca na sala inicial, longe do Player (raio e caminho) e da saída, espalhados (2,5 u entre si) e com teto de 24 (12 no andar 1, 20 no andar 3).
  - Corredores só como último recurso.
  - Em 80 andares procedurais: corredores de 12% para 0%, sala inicial de 24% dos andares para 0, pares a menos de 3 u de 45 para 0.
- **Reforços:** até 6 por andar, a cada 12 s de jogo, fora da visão do Player, crescendo do chão; registrados no Combat pelo Entities. `?fast-reinforcements` encurta o intervalo para 5 s (demonstração).
- **Regras de combate:**
  - O golpe do Player atordoa o inimigo, **cancela a preparação do ataque dele** e o empurra — distância cheia só no golpe crítico; golpes comuns empurram metade. O crítico também acende o inimigo em dourado e, na magia, gera um impacto dourado maior.
  - Inimigos não se sobrepõem.
  - Quem vê o Player alerta vizinhos.
  - Dano base maior (zumbi 16, slime 10). Por andar: dano +15% (teto ×2,5), velocidade, giro e frequência de ataque +10% (teto ×1,8, ainda abaixo da caminhada do Player), HP +15% e percepção +5%. A preparação do golpe não encurta.
- **Animações corrigidas:** pulo do slime contínuo, passos pela distância, transições de ataque suaves, recuo ao levar dano, morte própria (zumbi cai, slime derrete) e zumbi parado sem "andar no lugar".
- **Sinais para pontuação e conclusão** (acréscimos em `contracts/events.ts`):
  - `enemy:defeated { entityId, kind, points, killerId, floor, position }`: slime 10, zumbi 25.
  - `enemies:floor-cleared { floor, defeated }`.
  - Core soma os pontos das derrotas causadas pelo Player; UI exibe os totais e as eliminações. Alcançar o quinto andar dispara a vitória. Limpar o andar interrompe reforços e publica um aviso, sem bloquear a saída.
- **Escudo:** golpe inimigo que bate no escudo erguido deixa o inimigo atordoado por mais tempo (zumbi 0,9 s, slime 1,1 s) e o empurra para trás (0,9 u e 1,6 u), abrindo espaço para o contra-ataque.
- **Sinais para sons:** `enemy:attack` (preparação e golpe), `enemy:blocked` e `enemy:reinforcement`, além de `enemy:defeated` e `combat:hit`. O `SoundManager` já observa ataques do Player, impactos e coleta; os sinais
  específicos de preparação, bloqueio e reforço permitem expandir os sons depois.
- **Ferramenta:** `node --experimental-strip-types scripts/spawn/export-spawn-maps.mjs` gera mapas do spawn antes/depois em `docs/entrega-05/spawn/` (local).

Na verificação desta entrega, `npm test` passou com 121 testes; `npm run typecheck`, `npm run build` e `npm run test:browser` também passaram.
