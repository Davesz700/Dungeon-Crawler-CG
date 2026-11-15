# Módulo Player

Documento do que foi implementado em `dungeon-crawler/src/player/`. As decisões gerais continuam em [ARCHITECTURE.md](../ARCHITECTURE.md).

## Resumo

- Jogador em primeira pessoa com Pointer Lock e mouse para olhar.
- Movimento WASD (ou setas), Shift para correr, com colisão contra as paredes via `WorldCollision.canOccupy`.
- Classes Guerreiro e Mago com HP, recurso (stamina/mana), regeneração, ataque e cooldown próprios.
- O ataque é só uma **solicitação** ao `CombatSystem` (`attack()`); acertos e dano são responsabilidade do Combat.
- Escudo do Guerreiro: segurar o botão direito reduz o dano recebido.
- Modelo simples em primeira pessoa: espada e escudo (Guerreiro) ou cajado com orbe (Mago), com animação de ataque, bloqueio e balanço ao andar.
- Implementa o contrato `PlayerModule` (`contracts/player.ts`) sem alterar nenhum contrato.

## Controles

| Ação | Entrada |
|---|---|
| Travar o mouse | Clique na cena (também tenta travar ao iniciar/retomar) |
| Olhar | Mouse |
| Mover | W A S D ou setas |
| Correr | Shift |
| Atacar | Botão esquerdo |
| Escudo (Guerreiro) | Segurar botão direito |
| Pausar | Esc |

## Arquivos

| Arquivo | Responsabilidade |
|---|---|
| `Player.ts` | Classe `Player` (`PlayerModule`). Junta as peças abaixo, emite eventos e trata dano. |
| `PlayerClass.ts` | Medidas do corpo (`PLAYER_BODY`) e atributos por classe (`CLASS_STATS`). Todo o balanceamento fica aqui. |
| `PlayerVitals.ts` | HP e recurso: dano, morte, gasto e regeneração. Sem DOM nem Three.js. |
| `PlayerController.ts` | Posição, yaw/pitch, movimento e colisão com deslizamento nas paredes; posiciona a câmera. |
| `PointerInput.ts` | Pointer Lock e mouse (movimento, clique de ataque, botão direito). O teclado continua no `InputManager` do Core. |
| `PlayerAttack.ts` | Monta o `AttackRequest` do contrato e controla o cooldown. |
| `PlayerViewModel.ts` | Malhas da arma em primeira pessoa e animações. |

## Valores atuais

| | Guerreiro | Mago |
|---|---|---|
| HP | 120 | 80 |
| Recurso | 100 de stamina, +20/s | 100 de mana, +5/s |
| Ataque | Espada melee: dano 25, alcance 2, arco de 90°, custo 15, cooldown 0,6 s | Projétil: dano 30, velocidade 15, raio 0,25, distância 25, custo 20, cooldown 0,5 s |
| Defesa | Escudo: absorve 60% do dano e gasta 15 de stamina/s; a stamina não regenera enquanto ele está erguido | — |
| Item no HUD | "Espada e escudo" | "Cajado" |

Corpo: raio 0,3, altura 1,8, olhos a 1,6, velocidade 4 u/s (×1,6 correndo). Sem pulo e sem agachar.

## Integração com os outros módulos

O Player recebe tudo por injeção (`PlayerOptions`):

```ts
new Player({
  camera, scene, input, events,
  pointerElement: renderer.domElement,
  collision: { canOccupy: (p, r) => world.getMap().canOccupy(p, r) }, // mapa atual
  combat, // opcional; sem ele o ataque é só visual
});
```

- **World:** usa somente `canOccupy(position, radius)`. A posição é a base do cilindro.
- **Combat:** quando existir, basta passar `combat` no construtor. O Core já registra o Player como alvo em cada andar.
  - Melee: `origin` = base do jogador (y do chão), `direction` = frente horizontal. Assim também alcança alvos baixos, como slimes.
  - Projétil: `origin` = olhos, `direction` = mira da câmera, incluindo o pitch.
  - Se `attack()` devolver `accepted: false`, o recurso não é gasto e o cooldown não começa.
- **Eventos emitidos:**
  - `player:health-changed` sempre que o HP muda, incluindo troca de classe e reset.
  - `entity:died` uma única vez, na morte. O Core reage com `game-over`.
  - `ui:pause` quando o navegador solta o Pointer Lock durante o jogo (ver abaixo).
- **Eventos observados:** `game:state-changed`. O mouse fica travado só em `playing`, e a arma fica escondida no menu.
- **HUD:** `getHUDData()` devolve HP arredondado para cima e recurso arredondado para baixo.
- **Andares:** `setPosition()` só reposiciona; HP, recurso e classe são mantidos. `reset()` (reinício) enche HP e recurso e zera o olhar.

## Decisões e pontos para a equipe validar

1. **Esc com Pointer Lock:** o navegador usa o Esc para soltar o mouse e geralmente não repassa a tecla para a página. Para o jogo pausar mesmo assim, o Player emite `ui:pause` quando perde o lock em `playing`. Se a equipe preferir outro evento (por exemplo `player:pointer-unlocked`), a mudança fica só em `Player.update()`.
2. **Escudo sem direção:** `takeDamage(amount)` não informa de onde veio o golpe, então o escudo reduz o dano de qualquer direção. Bloqueio só frontal exige incluir a origem do ataque no contrato.
3. **Combat opcional:** sem dependência injetada, ataques são apenas visuais. Na composição oficial, CombatManager já é injetado e resolve golpes e projéteis.
4. **Arma sempre visível:** a arma é desenhada com `depthTest` desligado, por cima do cenário, para não atravessar paredes visualmente.

## Integração atual

- `src/ui/composeApp.ts` instancia o Player real com câmera, cena, entrada central, eventos, canvas e um adaptador de colisões que consulta o mapa atual do `DungeonWorld` a cada chamada.
- `src/world/DungeonWorld.ts` oferece a dungeon procedural com paredes e obstáculos; `FixedWorld` permanece como cenário fixo de testes.
- A UI oficial é React/MUI. A HUD recebe os dados do Player e permite cliques na cena para Pointer Lock.
- A câmera de gameplay é em primeira pessoa, controlada pelo Player. A tecla C seleciona uma segunda câmera perspectiva oblíqua elevada, controlada pelo Core; nesse modo o Player bloqueia movimento, olhar, escudo e ataques e oculta a arma. O mouse é liberado intencionalmente sem pausar a cena.
- Os arquivos antigos de demonstração foram removidos. Um zumbi e um slime estão integrados via EntitiesManager, com CombatManager real e IA de perseguição/ataque. Na vista elevada o Player pode receber dano e morrer; apenas seus controles ficam suspensos.

## Verificação histórica do módulo

O registro abaixo descreve o ambiente da entrega original. Para a integração atual, executar os scripts do README; o teste de navegador agora usa Player real e UI React, sem solicitar Pointer Lock automaticamente.


O ambiente usado na implementação não tinha acesso ao npm, então `npm install` não rodou. A verificação usou o TypeScript 5.9 global e um substituto mínimo do Three.js, ambos fora do repositório:

- `npm test`: os 13 testes existentes passam com as paredes novas.
- Verificação de tipos de todo o `src/` com tipos simplificados do Three.js.
- Teste de fumaça temporário, com stub de Combat e DOM falso, cobriu:
  - atributos e HUD por classe;
  - Pointer Lock;
  - parada e deslizamento nas paredes;
  - giro do olhar;
  - requisições melee/projétil, custo e cooldown;
  - ataque rejeitado;
  - escudo;
  - morte emitida uma vez e reset;
  - pausa ao perder o lock;
  - `dispose`.

**Pendente:** rodar `npm run typecheck`, `npm run build` e `npm run test:browser` com as dependências reais. Testar manualmente no navegador o Pointer Lock real, o visual da arma e a sensação de movimento.

## Verificação da integração atual

- `npm test`: 21 testes aprovados.
- `npm run typecheck`: aprovado com as dependências reais.
- `npm run build`: aprovado; avisos de diretivas do MUI e tamanho do bundle.
- `npm run test:browser`: aprovado no Chrome com UI React e Player real; cobre classes, câmera nos olhos do jogador, movimento WASD, HUD, pausa, andares, HP, estados finais, resize e descarte.
- Pointer Lock real, visual da arma e sensação de movimento continuam sujeitos à verificação manual. O teste automático substitui somente a solicitação de Pointer Lock para não exigir gesto humano.


## Verificação com combate real

`tests/combat-browser.html` usa a composição oficial para verificar espada, magia,
IA causando dano e derrota, atualização da HUD, contagem nas telas finais, pausa,
transição e reinício. O tempo é controlado pelo GameLoop e o Pointer Lock é
simulado; os módulos de gameplay são reais. Executar com `npm run test:browser`.
