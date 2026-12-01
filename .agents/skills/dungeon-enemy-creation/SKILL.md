---
name: dungeon-enemy-creation
description: Create or update data-driven enemies, their stats, AI profile, 3D model, animation, textures, spawn and documentation in the Dungeon Crawler repository. Use when a request adds an enemy or boss, changes enemy balance or behavior, or changes how an enemy looks, moves, attacks, spawns or dies.
---

# Criação de inimigos do Dungeon Crawler

Use esta skill para levar um pedido de inimigo até uma integração coerente com o jogo. Preserve as decisões da equipe, o estilo procedural dos modelos e o comportamento já testado de zumbi e slime.

## Antes de editar

1. Leia `AGENTS.md`, `ARCHITECTURE.md` (§4–§6, §16, §18.3 e §19) e `docs/modules/combat-entities.md` (seções do catálogo, regras de combate e modelos). A documentação do repositório prevalece sobre este resumo quando houver diferença.
2. Confira `.agent-local/assignment.md` e respeite o procedimento local de módulo. Inimigos pertencem a `combat-entities`; mudanças em `contracts/`, `core/`, `ui/` ou `items/` são de outros módulos e pedem alinhamento.
3. Inspecione o estado real dos arquivos (caminhos relativos a `dungeon-crawler/`): `src/entities/catalog.ts`, `EnemyFactory.ts`, `Enemy.ts`, `Zombie.ts`, `Slime.ts`, `EntitiesManager.ts`, `ai/EnemyAIProfile.ts`, `ai/EnemyBrain.ts`, `ai/difficulty.ts`, `models/EnemyModel.ts`, `models/createZombieModel.ts`, `models/createSlimeModel.ts`, `models/EnemyTextures.ts`, `spawn/EnemySpawner.ts`, `spawn/Reinforcements.ts`, `src/contracts/entities.ts` e os testes existentes.
4. Descubra os scripts disponíveis em `dungeon-crawler/package.json`. Não presuma comandos.

Se o usuário estiver descrevendo uma ideia ou pedindo brainstorming, não altere arquivos. Se pedir implementação, determine papel no combate, HP, dano, alcance, ritmo (preparação e recarga), percepção, empurrões, pontos, colisor, aparência, animações, textura e se ele entra no spawn comum, em reforços ou só em um evento próprio (como o chefe). Faça perguntas apenas quando faltar uma decisão que não possa ser inferida com segurança das regras aprovadas.

## Fonte de dados e regras

- Os números de cada inimigo ficam em `ENEMY_CATALOG` (`src/entities/catalog.ts`), como `EnemyDefinition` com valores do **andar 1**. Não espalhe stats em classes, no gerenciador ou em condicionais.
- A dificuldade por andar é aplicada só por `enemyStats` usando `ai/difficulty.ts`. Não pré-escale valores no catálogo e não crie curvas por inimigo sem decisão da equipe. O andar 1 deve usar exatamente os valores do catálogo.
- A definição é validada ao carregar (`validateEnemyDefinition`). Se um inimigo exigir uma regra nova (por exemplo, empurrão nulo para o chefe), amplie a validação e os testes em vez de contorná-la.
- Use somente campos existentes de `EnemyAIProfile`. Campo novo exige mudar o perfil, a validação, `scaledProfile` (se escalar por andar), os consumidores em `EnemyBrain` e os testes na mesma mudança.
- Preserve as regras de combate já aprovadas (ARCHITECTURE §6 e `combat-entities.md`):
  - golpe recebido atordoa por `staggerDuration` e cancela a preparação ainda não desferida;
  - golpe comum empurra metade de `knockback`; só o crítico empurra a distância cheia;
  - golpe bloqueado pelo escudo usa `blockedStagger` e `blockedKnockback`, sempre maiores que o atordoamento comum;
  - a preparação (`windup`) é a janela de reação do Player e não encurta com o andar;
  - inimigos não se sobrepõem; o Player atravessa inimigos.
- Ataques saem pelo `CombatSystem` (`attack`), nunca aplicando dano diretamente no Player. O inimigo não sorteia crítico; crítico é do Player (Items/Player).
- Não altere `points` de inimigos existentes nem o que `enemy:defeated` publica como efeito colateral: pontuação (Core) e loot (Items) dependem desses sinais. `tests/combat-items-integration.test.mjs` e `tests/score-signals.test.mjs` cobrem esse acordo.
- Não introduza dependências para criar um inimigo.

## Adicionar um tipo de inimigo

1. **Contrato (Core):** incluir o tipo em `EnemyKind` (`src/contracts/entities.ts`). É uma mudança em área compartilhada: avise e combine com a equipe antes. Ela afeta os eventos `enemy:*` e `enemy:defeated`.
2. **Catálogo:** adicionar a entrada em `ENEMY_CATALOG`. O `Record<EnemyKind, …>` faz o TypeScript apontar a falta da entrada.
3. **Modelo:** criar `src/entities/models/create<Nome>Model.ts` (ver seção seguinte).
4. **Classe:** criar `src/entities/<Nome>.ts` no padrão de `Slime.ts`: só `super(id, enemyStats(ENEMY_CATALOG.<tipo>, floor), create<Nome>Model(textures))`, sem números próprios.
5. **Fábrica:** registrar a classe em `ENEMY_CLASSES` (`EnemyFactory.ts`); o `Record` também obriga essa entrada.
6. **Spawn:** atenção, `floorComposition` (`spawn/EnemySpawner.ts`), `pickReinforcementKind` (`spawn/Reinforcements.ts`), a opção `counts` e `EntitiesManager.spawn` ainda são fixos em `zombies`/`slimes`. Um tipo novo **não aparece no andar** só por estar no catálogo. Para inimigos comuns, generalize a composição por tipo com testes de proporção, determinismo e teto (`enemy-spawn.test.mjs`, `reinforcements.test.mjs`). Para um chefe, prefira um ponto de spawn próprio e explícito, sem entrar nos reforços, e combine com a equipe quando ele aparece e se encerra o andar.
7. **Testes e documentação** (ver seção final).

## Modelos, animação e texturas

- Modelos são geometria Three.js procedural em `src/entities/models/`, retornando `EnemyModel`: `root`, `strideLength`, `animate(state)` e `setHitFlash(intensity, critical?)`.
- A origem de `root` fica na base do cilindro de colisão (y = 0) e o modelo olha para +Z. `animate` altera só grupos internos, nunca `root.position` (que pertence à entidade e ao `EnemyBrain`). A altura do colisor no catálogo deve bater com a altura do modelo; exporte uma constante do modelo, como `ZOMBIE_HEIGHT`, em vez de repetir o número.
- Use todos os canais de `AnimationState`, já suavizados pelo `Enemy`: `time` (respiração parado), `stride` (passada pela distância percorrida, não pelo tempo), `gait`, `windup` (preparação legível como aviso), `strike`, `hurt` (recuo que some em menos de 0,4 s) e `death` (queda/derretimento até `DEATH_DURATION`, sem congelar a última pose). O surgimento de reforços escala `root` em Y: o modelo não deve depender dessa escala.
- Ligue o brilho de dano com `createHitFlash(root)`: ele cobre todos os `MeshStandardMaterial` do modelo (vermelho no golpe comum, dourado no crítico). Materiais que não sejam padrão não piscam; use-os só em detalhes.
- Cada inimigo é dono de suas geometrias e materiais; não compartilhe malhas ou materiais descartáveis entre instâncias. As texturas, ao contrário, são compartilhadas pela `EnemyTextureLibrary` e liberadas só por ela. `disposeObject3D` limpa o modelo.
- Texturas são PNGs gerados por `scripts/textures/generate-enemy-textures.mjs` em `public/textures/`. Para uma nova, adicione o gerador, o `EnemyTextureId` e o arquivo em `EnemyTextures.ts`, aplique com `withTexture` + `prepareUVs` (UV em escala de mundo) e mantenha cores sólidas como fallback sem DOM ou carregador. Respeite o modo de inspeção UV (`?uv-checker`).
- Mantenha a construção low-poly das peças atuais e um modelo legível de longe, sob a iluminação do jogo e com as luzes apagadas. A preparação do golpe deve ser visível o bastante para o Player reagir.

## Testes e documentação

- Estenda `tests/enemy-catalog.test.mjs`: valores do novo tipo, imutabilidade, `createEnemy` criando a classe certa e casos de validação para qualquer regra nova. Não enfraqueça a asserção de que os valores existentes foram preservados.
- Cubra o modelo e a animação no estilo de `tests/enemy-animation.test.mjs` (passada contínua, parado sem passos, preparação sem saltos, recuo, morte sem pose congelada, surgimento) e de `tests/entities.test.mjs` (hierarquia de primitivas, posição na base, `dispose` liberando recursos).
- Com textura nova, atualize `tests/enemy-textures.test.mjs`. Com mudança de spawn, atualize os testes de spawn e reforços. Com mudança em regras de combate, atualize `tests/combat-rules.test.mjs`.
- Execute as verificações disponíveis no `package.json` (por exemplo `npm test`, `npm run typecheck`, `npm run build` e `npm run test:browser` quando a integração visual ou jogável mudar). Informe exatamente o que executou e o resultado; não alegue verificações não executadas.
- Atualize `docs/modules/combat-entities.md` (tabela do catálogo, regras e modelos) e o `README.md` quando o comportamento visível mudar. Atualize `ARCHITECTURE.md` só quando responsabilidades ou contratos mudarem de fato.
- Mantenha relatórios e entregas em `docs/entrega-*` fora dos commits, conforme `.gitignore` e a preferência do usuário.

## Conclusão da tarefa

Resuma o inimigo e suas integrações (catálogo, classe, fábrica, modelo, texturas, spawn), liste os arquivos alterados, registre os testes executados e aponte decisões ainda dependentes da equipe, especialmente mudanças em `EnemyKind` e no spawn. Não faça commit ou push a menos que isso seja solicitado.
