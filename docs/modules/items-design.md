# Itens e inventário — regras e catálogo inicial

**Decisões consolidadas em 23/11/2026.** O usuário delegou as escolhas restantes
para priorizar equilíbrio e diversão. Este documento complementa a seção 21 de
[ARCHITECTURE.md](../../ARCHITECTURE.md). A implementação está em
`src/items/`, integrada a Player, Combat, Core e UI; o estado do módulo está em
[items.md](items.md). Valores são um ponto de partida para testes, não um
balanceamento já comprovado em partidas.

## 1. Direção da experiência

- O jogador deve encontrar alternativas de estilo, não apenas números maiores.
- Desgaste incentiva exploração; não deve exigir abrir o inventário a cada combate.
- Suprimentos essenciais têm uma parcela garantida; sorte influencia extras.
- O planejamento atual considera quatro andares jogáveis e vitória ao entrar no
  quinto, como no jogo existente. Um futuro encontro com chefe exige revisão
  dessa economia, sem alterar silenciosamente a condição de vitória atual.
- Preservar os conjuntos iniciais, espaços, pilhas, proteção, críticos, quebra
  e reparo já aprovados na arquitetura.

## 2. Catálogo e cálculo de atributos

- Usar **objetos TypeScript tipados**, com definições imutáveis e efeitos de um
  conjunto conhecido. Não executar código fornecido por uma definição de item.
- Separar definição, exemplar, estado equipado e representação no chão.
  Um exemplar mantém seu identificador, durabilidade e recarga ao ser derrubado.
- Arma determina dano, intervalo de ataque, custo, alcance ou projétil e Precisão.
  A classe determina HP, recurso e regeneração. Equipar não deve reabastecer HP
  ou recurso. Valores atuais da classe são a base inicial.
- Para dano, vida máxima, recurso máximo, movimento e velocidade de ataque,
  somar bônus percentuais do mesmo atributo e aplicar uma vez à respectiva base.
  Dois bônus de +10% representam +20%, sem multiplicação entre esses bônus.
- Proteção é a exceção já aprovada: fontes passivas se combinam
  multiplicativamente, com teto de 75%; bloqueio atua sobre o dano restante.
- Precisão segue bônus relativos somados e teto final de 50%. Multiplicador de
  crítico é 2×, com um sorteio por ataque e resultado preservado no projétil.
- Quebra é um modificador calculado sobre os atributos originais, nunca uma
  alteração destrutiva da definição. Aplicar metade de dano, velocidade e
  Precisão da arma antes do teto final de crítico. Não reduzir custos de stamina
  **nem de mana**. Ataques já iniciados preservam os atributos daquele ataque.
- Intervalo efetivo = intervalo original dividido pelo multiplicador de
  velocidade de ataque. Arma quebrada aplica fator 0,5 nesse multiplicador.
  Limites iniciais: intervalo mínimo de 0,25 s e movimento até 2,5× a velocidade
  de caminhada base, incluindo corrida e efeitos. São tetos de balanceamento.
- Vida/recurso atuais são valores absolutos. Se o máximo diminuir abaixo do
  atual, limitar ao novo máximo. Trocar repetidamente não concede cura ou mana.
- Não arredondar atributos e dano a cada etapa; arredondamento é de apresentação.
  Quantidade e durabilidade usam unidades inteiras.

## 3. Durabilidade e manutenção

| Categoria | Gatilho | Desgaste por evento | Durabilidade inicial |
|---|---|---|---|
| Espada | Ataque aceito que acerta ao menos um adversário | 1, mesmo atingindo vários alvos | Conforme tabela de armas |
| Lança | Ataque aceito que acerta ao menos um adversário | 1, mesmo atingindo vários alvos | Conforme tabela de armas |
| Cajado | Disparo aceito | 1, mesmo errando ou atingindo parede | Conforme tabela de armas |
| Escudo | Golpe realmente bloqueado | 1 | 30 |
| Armadura | Golpe sem bloqueio que causa dano ao jogador | 1 em uma peça | 12 por peça |
| Colar | Ativação aceita da habilidade | 1 | 6 |
| Anel | Sem desgaste | — | Não possui durabilidade |

Ataques recusados e ativações em recarga não gastam recurso ou durabilidade.
Segurar escudo sem receber golpes não o desgasta. Colares não desgastam por
tempo de uso ou por bônus passivos. Kits e poções são controlados por quantidade.

Armaduras alternam deterministicamente entre os espaços equipados, na ordem da
classe registrada em ARCHITECTURE.md, ignorando peças ausentes ou já quebradas.
Um bloqueio eficaz desgasta somente o escudo, mesmo com dano residual. Sem
stamina para bloquear, o golpe segue a regra de armadura. Golpe sem dano e sem
bloqueio não desgasta proteção. Sem peças íntegras, não há desgaste adicional.

O evento que usa a última unidade ainda emprega os atributos anteriores à quebra.
A penalidade vale para as próximas ações/impactos. Durabilidade nunca fica
negativa; quebra é comunicada uma vez. Equipamentos quebrados permanecem
visíveis e utilizáveis com as penalidades aprovadas. Mostrá-los claramente na UI.

Avisar ao atingir 20% da durabilidade e ao quebrar, sem repetir o aviso a cada
frame. Reparo restaura um exemplar a 100%, remove a penalidade e não zera recarga.
Pode ocorrer antes da quebra; alvo cheio/inválido ou seleção cancelada não
consomem kit. Mostrar custo e resultado antes de confirmar o alvo.

## 4. Armas iniciais e alternativas

Valores íntegros, antes de acessórios e efeitos. Precisão é a chance base de
crítico. As armas básicas preservam o dano, custo e ritmo do gameplay atual.

| Arma | Dano | Intervalo | Custo | Precisão | Durabilidade | Diferença |
|---|---|---|---|---|---|---|
| Espada básica | 25 | 0,60 s | 15 stamina | 10% | 40 | Alcance 2,0; arma inicial |
| Espada curta | 18 | 0,40 s | 10 stamina | 12% | 32 | Alcance 1,4; rápida, menor alcance e vida útil |
| Espada pesada | 36 | 0,95 s | 24 stamina | 8% | 50 | Alcance 2,4; golpe forte e recuperação longa |
| Machado de batalha | 32 | 0,75 s | 20 stamina | 9% | 44 | Alcance 2,2; dano alto com recuperação intermediária |
| Lança | 30 | 0,90 s | 18 stamina | 12% | 34 | Alcance 3,0; estocada longa, mais lenta que a espada básica |
| Cajado básico | 30 | 0,50 s | 20 mana | 10% | 32 | Projétil a 15 u/s; arma inicial |
| Cajado ágil | 22 | 0,38 s | 12 mana | 10% | 28 | Projétil a 18 u/s; dano menor e desgaste frequente |
| Cajado de impacto | 42 | 0,80 s | 28 mana | 8% | 40 | Projétil a 12 u/s; forte, caro e mais fácil de errar |

Espadas mantêm arco de 90°; a lança usa o mesmo arco com alcance 3,0 e animação
de estocada em primeira pessoa; cajados mantêm raio de projétil 0,25 e distância
máxima 25. Ataque pesado/carregado como ação separada não faz parte desta etapa:
as diferenças acima usam os ataques já existentes.

Visual aprovado das espadas: as três possuem lâmina pontiaguda. A espada curta
usa a básica como base, com lâmina 30% menor e cabo verde, mantendo o tamanho
original do cabo e da guarda. Esses detalhes ficam em `visual` no catálogo e
são aplicados no chão, na mão, no corpo e na cor do cabo do ícone. A espada
pesada conserva o restante do visual atual até ser detalhada separadamente.
Os cabos identificam as versões: básica amarelo, curta verde e pesada vermelho.
A lança tem haste de madeira longa com empunhadura de couro, conto metálico e
ponta de folha, selecionada por `visual.modelStyle: 'spear'`; o comprimento
acompanha o alcance e é compartilhado entre chão, mão e corpo.
O kit universal de reparo é uma caixa de ferramentas com alça, fecho, martelo e
serrote cruzados, incluindo cabeça metálica e dentes na lâmina do serrote.
O Anel de Vitalidade possui aro dourado com uma faixa verde-esmeralda contínua
ao redor do centro da face externa. O estilo é selecionado por `visual.ringStyle`.
O Anel de Força segue o mesmo aro dourado, com faixa vermelha contínua e uma
cabeça de touro preta em relevo na frente, com chifres, orelhas e focinho.
O Anel de Celeridade segue o aro dourado com faixa roxa contínua e estrela rosa
frontal em relevo, com quatro pontas e lados curvos, inspirada no símbolo do Gemini.
O Anel de Precisão mantém o aro dourado, com faixa vermelha contínua e retícula
preta frontal de luneta: círculo, linhas cruzadas e pequenas marcas de graduação.
O Anel de Proteção tem aro dourado, faixa verde contínua e escudo frontal em
relevo de cor verde sólida, sem borda ou detalhes internos de outras cores.

Os demais visuais seguem a mesma direção simples: cajado ágil com haste fina,
cristais verdes e folhas facetadas; cajado de impacto com haste grossa, cristal
laranja e armação dourada. As sete armaduras reforçadas possuem detalhes de
geometria próprios: crista/placas no guerreiro, cristais e bordados no mago,
joelheiras, biqueiras e reforços nos canos das botas. O Colar do Vento possui
asas douradas junto ao cristal azul; o Colar do Poder tem cristal facetado
laranja e moldura em losango. A cura usa frasco arredondado vermelho com cruz
clara; a mana usa frasco azul facetado com raio dourado. As peças básicas e os
modelos já aprovados são preservados. `visual.modelStyle` seleciona as variantes
de equipamentos; as poções usam o efeito tipado do catálogo.

## 5. Proteção e acessórios iniciais

| Classe | Proteção íntegra por peça | Proteção passiva conjunta aproximada |
|---|---|---|
| Guerreiro | Elmo 6%, peitoral 12%, calça 8%, botas 5% | 27,7% |
| Mago | Chapéu 5%, túnica 14%, botas 5% | 22,4% |

Escudo básico bloqueia 60% e custa 15 stamina/s, como no gameplay atual.
Nenhuma armadura aumenta HP ou adiciona penalidade de movimento nesta versão.
Peças reforçadas, disponíveis a partir do andar 2, têm 20% mais proteção
**relativa** e durabilidade máxima 15, mantendo espaço e classe. Exemplo: proteção
de 10% passa a 12%. Equipamentos encontrados têm durabilidade cheia; os
derrubados preservam o estado real. A quebra aplica metade da proteção da peça.

Catálogo pequeno de anéis, permitido para ambas as classes; cada personagem
equipa somente um. Começam vazios no conjunto inicial.

| Anel | Bônus |
|---|---|
| Vitalidade | +15% de vida máxima, sem cura ao equipar |
| Força | +15% de dano |
| Celeridade | +12% de velocidade de ataque |
| Precisão | +30% de Precisão relativa; 10% vira 13% |
| Proteção | Fonte passiva adicional de redução de dano de 8% |

Colares são exclusivos do Mago e o espaço começa vazio. Ativar com **F** em
gameplay; recarga e duração contam apenas tempo simulado. Não acumular ativações
do mesmo efeito. Exemplares distintos da mesma habilidade compartilham a
restrição de reutilização durante a partida para evitar encadear ativações por
troca; cada exemplar também conserva sua própria recarga. Usar o maior tempo
restante entre a habilidade e o exemplar; não reiniciar ao equipar/reparar.

| Colar | Passivo íntegro | Ativo íntegro | Duração | Recarga | Durabilidade |
|---|---|---|---|---|---|
| Vento | +20% de mana máxima | +50% de movimento | 5 s | 30 s | 6 |
| Poder | +20% de dano | +40% de dano | 4 s | 35 s | 6 |

Ao quebrar, metade dos bônus passivos e da amplitude do ativo: +50% vira +25%,
não 50% da velocidade base. Duração, custo e recarga ficam iguais. Um ativo já
iniciado preserva a potência daquela ativação; retirar o colar não cancela nem
reinicia o efeito e não oferece outra ativação enquanto a restrição estiver
vigente. Passivos são removidos imediatamente ao retirar a peça.

## 6. Consumíveis e controles

- Cura: 25 HP, limitado ao máximo. Mana: 40, somente para Mago, limitada ao
  máximo. Com o atributo cheio, não consumir. Velocidade: +30% de movimento
  por 10 s para ambas as classes, sem consumir se o efeito da poção já estiver
  ativo. Kit universal: um alvo a 100%.
- Dois espaços livres, pilhas de cinco, uso por 1/2. Não adicionar espaço
  separado para kit. A escolha entre cura, mana e manutenção é parte do jogo.
- Inventário em **I**; I ou Esc fecha e restaura o estado anterior. Abrir sobre
  uma pausa existente não retoma a partida ao fechar. Na seleção de reparo,
  Esc cancela primeiro a seleção sem consumir. Continuam permitidas operações
  de inventário enquanto o gameplay está pausado por esse painel.
- Coleta por **E**, a até 2 unidades, mirando no objeto e sem parede entre
  jogador e alvo. Comparação de equipamento pausa para permitir uma escolha
  legível; cancelar preserva a peça no chão. Retomar o estado anterior ao fechar.
- Completar pilhas existentes antes de abrir outra. Quantidade que não couber
  permanece no chão. Não usar automaticamente uma poção ao coletar.
- Permitir **deixar a pilha inteira no chão**, com confirmação no inventário,
  para liberar um espaço. Preservar a quantidade e colocar em posição válida
  próxima aos pés. Sem destruição automática e sem venda nesta etapa.
- Loot oficial é compatível com a classe selecionada. Se um item incompatível
  aparecer por testes ou conteúdo futuro, informar a restrição e mantê-lo no
  chão; não coletar poção de mana com o Guerreiro.
- Ao trocar equipamento, devolver o anterior ao chão e preservar seu exemplar.
  Recalcular atributos sem conceder HP/mana. Não reiniciar a recarga de ataque
  pendente ao trocar a arma; o próximo ataque respeita o tempo restante.

## 7. Distribuição de loot

Usar fluxos de RNG próprios derivados da seed do andar, separados de geração,
IA, críticos e efeitos visuais. Mesma seed, configuração, classe e sequência de
ações produzem os mesmos resultados. Decidir o resultado de cada derrota uma
única vez pelo identificador do inimigo, sem rolar novamente ao tentar coletar.

Nos andares jogáveis 1 a 4, garantir em salas alcançáveis, fora da área de spawn
e da saída, sem exigir derrotar todos os inimigos:

- **Ambas as classes:** duas poções de cura, uma poção de velocidade e um kit universal por andar.
- **Mago:** também duas poções de mana por andar.
- **Uma arma compatível por andar**, alternando entre as alternativas da classe
  (Guerreiro: andar 1, espada curta; andar 2, espada pesada; andar 3, lança;
  andar 4, machado de batalha. Mago: alternar cajado ágil e cajado de impacto).
  Colocar em sala opcional quando possível para recompensar exploração.
- Andar 2: um anel; andar 3: um colar para Mago ou um anel para Guerreiro;
  andar 4: um anel. Escolher a definição por seed, sem repetir o acessório
  equipado quando houver outra opção válida.
- Andares 2 a 4: uma peça de armadura reforçada compatível por andar, priorizando
  um espaço ainda básico quando existir. Não inventar raridades aleatórias.

Inimigos derrotados pelo Player, incluindo reforços, têm **20% de chance de
deixar um consumível**, uma unidade, com máximo de seis drops aleatórios por
andar. Garantias de cenário não contam nesse teto. Não substituir pontos por
loot; recompensas são independentes.

| Classe | Cura | Mana | Kit universal |
|---|---|---|---|
| Guerreiro | 90% | 0% | 10% |
| Mago | 45% | 45% | 10% |

Os percentuais da tabela são condicionais à ocorrência do drop, não chances
independentes. São sorteados antes do limite; não criar múltiplos consumíveis
pela mesma derrota. Equipamentos são encontrados no cenário nesta etapa,
evitando excesso de comparação no meio de um combate.

Se a sala opcional não existir, usar outra célula válida e alcançável fora da
área segura. Cada garantia ocupa posição válida; é permitido agrupar unidades
do mesmo consumível numa pilha. Não colocar loot em paredes ou sob outro objeto
que impeça interação. O quinto andar, enquanto encerrar imediatamente a partida,
não deve ser usado como fonte de recursos necessária para chegar até ele.

## 8. Critérios para ajustar o balanceamento

Preservar números centrais já aprovados (pilhas, reparo total, penalidade da arma,
proteção e crítico) e ajustar primeiro os valores de catálogo e a economia.

- Comparar as duas classes em partidas com as mesmas seeds, sem teleporte,
  recurso infinito ou invulnerabilidade. Verificar coleta manual e Pointer Lock.
- Registrar tempo por andar, dano recebido, causa de morte, ataques por inimigo,
  munição mágica em forma de mana, equipamentos quebrados, reparos e itens
  deixados por falta de espaço. Garantir que a classe possa recuperar-se de
  azar nos drops com os suprimentos fixos.
- Uma arma inicial íntegra deve comportar o primeiro andar com alguma margem;
  manutenção deve se tornar relevante nos seguintes. Não deixar o jogador
  dependente de sorte para encontrar seu primeiro kit.
- Testar armas quebradas, grupos atingidos por um golpe, projétil em voo durante
  troca/quebra, recargas após derrubar/recolher e reparo sem efeito.
- Verificar reduções com peças quebradas, teto de 75%, escudo e modificadores;
  não cobrar desgaste de escudo e armadura pelo mesmo impacto bloqueado.
- Verificar soma dos bônus, crítico limitado, remoção de acessórios sem cura,
  cópia/quantidade das pilhas, transição e reinício sem duplicação de itens.
- Garantir que uma sala não exija parar repetidamente para lidar com desgaste;
  se manutenção dominar as decisões de combate, aumentar durabilidade antes
  de inundar o mapa com kits.

## 9. Organização da implementação

Primeiro criar contratos mínimos e catálogo com validação de dados; depois
estado de equipamento/inventário e atributos; em seguida coleta/troca/UI;
por último integrar desgaste, crítico, habilidades e loot com testes conjuntos.
O Core coordena, mas não deve absorver as regras internas de Items ou Combat.
Manter modelos visuais separados dos exemplares e adaptar peças existentes.
Não implementar simultaneamente árvore de habilidades, crafting, economia,
afixos aleatórios, salvamento permanente ou novas ações de combate nesta etapa.
