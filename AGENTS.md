# AGENTS.md — Dungeon Crawler 3D

## Propósito

Este arquivo fornece contexto e diretrizes comuns para agentes de IA utilizados por qualquer integrante da equipe. As instruções se aplicam a todo o repositório. O objetivo é facilitar desenvolvimento paralelo, integração frequente e manutenção de um jogo funcional.

## Contexto do projeto

- **Produto:** jogo acadêmico Dungeon Crawler 3D, em primeira pessoa.
- **Stack principal:** TypeScript, Three.js, Vite, HTML5 e CSS3.
- **Equipe:** seis integrantes.
- **Prazo estimado:** oito semanas.
- **Escopo planejado:** dungeons procedurais, exploração, classes Guerreiro e Mago, combate, inimigos (incluindo slime e zumbi), chefe, itens/poções/loot, progressão por andares e interface de jogo.
- **Estratégia:** priorizar primeiro um ciclo de jogo completo e simples (*vertical slice*), depois expandir conteúdo e acabamento.

O escopo acima descreve o planejamento, **não** garante que essas funcionalidades já estejam implementadas.

## Organização arquitetural proposta

| Área | Responsabilidade principal |
| --- | --- |
| `core/` | Inicialização, ciclo de atualização, estado global e composição dos módulos |
| `contracts/` | Interfaces e tipos compartilhados entre módulos |
| `world/` | Dungeon procedural, geometria, mapa navegável, entrada e saída |
| `player/` | Controle em primeira pessoa, movimento, atributos e classes |
| `combat/` | Ataques, dano, projéteis e resolução de combate |
| `entities/` | Inimigos, comportamento, IA e chefe |
| `items/` | Armas, poções, coleta e progressão |
| `ui/` | Menus, HUD, pausa, derrota, vitória e seleção de classe |

Estrutura de referência (pode mudar conforme decisões registradas pela equipe):

```text
src/
├── core/
├── contracts/
├── world/
├── player/
├── combat/
├── entities/
├── items/
├── ui/
└── main.ts
```

## Identificação do módulo de trabalho (obrigatória para cada agente)

Antes de iniciar qualquer tarefa de implementação, siga este procedimento:

1. Leia `ARCHITECTURE.md`, se existir, e inspecione o estado real do repositório. Esse documento contém as decisões técnicas da equipe e prevalece sobre propostas antigas deste arquivo.
2. Procure o arquivo local `.agent-local/assignment.md`.
3. Se o arquivo existir e contiver um módulo válido, use essa escolha como **contexto padrão de trabalho** e informe brevemente qual módulo está selecionado. Não pergunte novamente a cada sessão.
4. Se o arquivo não existir, estiver vazio ou for ambíguo, **pergunte antes de implementar**: "Qual módulo você vai desenvolver neste projeto? Core/Arquitetura, World, Player, Combat & Entities, Items & Progression ou UI?" Aguarde a resposta.
5. Após a resposta, crie ou atualize `.agent-local/assignment.md` com o módulo selecionado. Use o formato abaixo. Só afirme que salvou depois de confirmar a escrita no sistema de arquivos.
6. Se a pessoa pedir para mudar de módulo, confirme o novo módulo e atualize o arquivo local. Não altere a atribuição de outros integrantes.
7. Se a pessoa solicitar uma tarefa explicitamente fora de seu módulo, esclareça o escopo quando necessário; a seleção é um padrão, **não** uma proibição absoluta de colaboração.

Módulos disponíveis:

| Identificador | Módulo | Diretórios principais |
| --- | --- | --- |
| `core` | Core / Arquitetura / Integração | `src/core/`, `src/contracts/`, `src/main.ts` |
| `world` | World | `src/world/` |
| `player` | Player | `src/player/` |
| `combat-entities` | Combat & Entities | `src/combat/`, `src/entities/` |
| `items-progression` | Items & Progression | `src/items/` |
| `ui` | UI | `src/ui/` |

Formato do arquivo local `.agent-local/assignment.md`:

```markdown
# Contexto local do agente

module: world

Este é o módulo padrão de trabalho nesta cópia do repositório.
Não representa uma atribuição oficial da equipe.
```

Substitua `world` pelo identificador escolhido. Não salve nomes, e-mails ou outras informações pessoais sem necessidade.

**Privacidade e Git:** `.agent-local/` é um diretório de preferências locais e não deve ser versionado. Ao criar o primeiro arquivo, assegure que `.agent-local/` esteja ignorado pelo Git (por exemplo, adicionando-o a `.gitignore`, caso ainda não exista uma regra equivalente). Não faça commit desse diretório. Se o ambiente for somente leitura ou não permitir persistência, informe isso e peça o módulo na sessão atual, sem alegar que a escolha ficou salva.

**Tarefas sem implementação:** para perguntas conceituais, leitura de documentação e esclarecimentos gerais, não é necessário interromper a resposta para perguntar o módulo. A identificação é obrigatória antes de iniciar alterações de código quando ainda não houver seleção local.

## Princípios de arquitetura

1. **Um único ponto de inicialização e loop principal.** Sistemas especializados não devem criar seus próprios `WebGLRenderer` nem loops globais concorrentes.
2. **Contratos antes de acoplamento.** Comunicação entre áreas deve usar interfaces e tipos compartilhados, evitando importar implementações concretas de outros módulos quando possível.
3. **Core compõe, módulos executam.** O Core coordena ciclo de vida, dependências e estado; cada área implementa sua lógica interna.
4. **Separação de responsabilidades.** Por exemplo, a UI exibe dados e emite intenções; não deve controlar diretamente regras de combate. World não deve depender da implementação concreta de Player.
5. **Evitar dependências circulares.** Tipos comuns pertencem a `contracts/` quando realmente são compartilhados.
6. **Atualização previsível.** Sistemas atualizáveis recebem `deltaTime` em segundos, salvo convenção diferente formalizada no código.
7. **Gerenciar recursos.** Objetos Three.js, listeners e outros recursos devem ser limpos quando deixam de ser usados; considerar métodos `dispose()` quando aplicável.
8. **Simplicidade proporcional ao prazo.** Evitar abstrações, bibliotecas ou padrões complexos sem necessidade concreta.

## Contratos e decisões pendentes

Há propostas iniciais de contratos para `game`, `world`, `entity`, `combat`, `items` e `ui`. **Não tratar interfaces descritas em conversas ou documentos de planejamento como código já existente ou aprovado.** O conteúdo real de `src/contracts/` e as decisões registradas no repositório são a referência de implementação.

Antes de alterar uma interface compartilhada:

- Inspecionar os consumidores e implementações existentes.
- Identificar impacto sobre outros módulos.
- Propor mudança pequena e explicar incompatibilidades.
- Atualizar usos, exemplos e testes afetados na mesma alteração, quando possível.
- Solicitar alinhamento da equipe para mudanças incompatíveis ou de grande alcance.

As decisões vigentes sobre eventos, colisões, coordenadas, ciclo de vida, transição entre andares e combate devem ser consultadas em `ARCHITECTURE.md`. Não trate decisões já documentadas como pendentes.

## Como agentes devem trabalhar neste repositório

1. **Inspecione antes de editar.** Leia `package.json`, `tsconfig`, estrutura de pastas, contratos e arquivos relevantes. Não presuma que o projeto está configurado ou que um módulo existe.
2. **Respeite o escopo da tarefa.** Evite reescrever módulos de outros integrantes ou alterar interfaces públicas sem necessidade.
3. **Mantenha o código integrável.** Prefira mudanças pequenas, coerentes e com responsabilidade bem definida.
4. **Preserve as convenções existentes.** Use o estilo, nomes, organização e ferramentas já adotados; quando não houver convenção, proponha uma simples e consistente.
5. **Evite dependências extras.** Justifique novas bibliotecas e peça confirmação antes de introduzir dependências significativas.
6. **Não invente APIs internas.** Verifique assinaturas e tipos reais antes de importar ou chamar métodos de outro módulo.
7. **Não silencie erros de TypeScript.** Evite `any`, `@ts-ignore` e casts inseguros como atalhos para integração.
8. **Não faça alterações destrutivas sem autorização.** Não descarte trabalho local, apague arquivos alheios nem reestruture amplamente o projeto sem pedido explícito.
9. **Explique o resultado.** Ao concluir, informe arquivos alterados, comportamento implementado, verificações executadas e limitações ou pendências.
10. **Não declare testes aprovados sem executá-los.** Se não for possível rodar um comando, explique por quê.

## Verificação e critérios de conclusão

Uma alteração deve, sempre que aplicável:

- Compilar com TypeScript e gerar o build (`npm run build`, se esse script existir).
- Não quebrar a inicialização do jogo nem o fluxo básico já implementado.
- Tratar resize da janela, limpeza de recursos e erros relevantes quando a mudança afetar esses pontos.
- Ter um caminho claro de teste manual ou automatizado.
- Manter as interfaces públicas consistentes com seus consumidores.

Use os scripts efetivamente disponíveis em `package.json`; não assuma a existência de comandos de teste, lint ou formatação.

## Fluxo de colaboração

- Cada funcionalidade deve ter escopo, responsável e critério de aceitação claros.
- Trabalhar preferencialmente em branches de tarefa e integrar por pull requests revisados.
- Manter `main` executável; integrar frequentemente para descobrir incompatibilidades cedo.
- Documentar decisões que afetem vários módulos, preferencialmente no repositório.
- Em caso de conflito entre este arquivo e uma decisão técnica mais recente registrada pela equipe, **sinalizar a divergência e seguir a decisão vigente**, atualizando este arquivo quando apropriado.

## Marcos de referência

| Período | Meta planejada |
| --- | --- |
| Semana 1 | Setup, arquitetura, contratos e Core mínimo |
| Semana 2 | Protótipo com mapa e movimentação |
| Semana 3 | Combate básico, classes, inimigos e itens |
| Semana 4 | Ciclo completo jogável (*vertical slice*) |
| Semana 5 | Expansão de conteúdo, chefe e progressão |
| Semana 6 | Integração e estabilização |
| Semana 7 | Testes, correções e documentação |
| Semana 8 | Build final e apresentação |

O cronograma é uma referência e pode ser revisado conforme o progresso real.

## Prioridades de produto

1. Jogo inicia e renderiza uma cena.
2. Jogador se move em um mapa navegável.
3. Existe interação/combate funcional com ao menos um inimigo.
4. Há condições claras de progresso, derrota e conclusão de um ciclo.
5. UI representa corretamente o estado do jogo.
6. Conteúdo adicional e polimento entram depois da base jogável.

**Regra central:** otimizar para um jogo pequeno, integrado e demonstrável, não para vários sistemas sofisticados que não funcionam juntos.
