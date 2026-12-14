---
title: Dungeon Crawler 3D
description: Jogo acadêmico de exploração, combate e geração procedural em primeira pessoa.
---

# Dungeon Crawler 3D

**Quatro andares. Uma saída por andar.** Escolha entre Guerreiro e Mago, enfrente slimes e zumbis e reúna suprimentos para chegar à última saída. Um jogo acadêmico em primeira pessoa, feito para navegador.

[Como jogar](#como-jogar) · [Código-fonte no GitHub](https://github.com/Davesz700/Dungeon-Crawler-CG)

![Guerreiro em primeira pessoa, com espada e escudo, diante de dois zumbis](pr-assets/procedural-world/02-primeira-pessoa.jpg)

## Escolha sua classe

- **Guerreiro** — Lute de perto. Um golpe de espada pode atingir vários inimigos no mesmo arco, e o escudo ajuda a segurar o avanço deles.
- **Mago** — Mantenha distância e lance projéteis com o cajado. Reserve mana para os encontros seguintes e procure poções pelo caminho.

Armas e armaduras se desgastam durante a partida. O equipamento que você coleta e os consumíveis que guarda seguem com você para o próximo andar.

## Como a masmorra é gerada

Um algoritmo genético cria as salas e os corredores a partir de uma *seed*, o número mostrado na interface. A mesma seed, com a mesma configuração, reproduz o mapa. Durante a partida, pressione **C** para ver o andar de cima.

![Vista elevada de um andar, mostrando salas, corredores e o marcador amarelo de saída](pr-assets/procedural-world/01-visao-elevada.jpg)

## Como jogar

Com o [repositório](https://github.com/Davesz700/Dungeon-Crawler-CG) clonado e o Node.js instalado, execute os comandos abaixo na raiz do projeto. Abra o endereço exibido no terminal.

```bash
cd dungeon-crawler
npm ci
npm run dev
```

| Controle | Ação |
| --- | --- |
| **WASD** e mouse | Mover e olhar |
| **Clique esquerdo** | Atacar |
| **Clique direito** | Erguer o escudo do Guerreiro |
| **E** e **I** | Coletar itens e abrir o inventário |
| **Esc** | Pausar ou retomar a partida |

## Como o projeto foi construído

O jogo usa **TypeScript**, **Three.js** para a cena 3D, **Vite** para desenvolvimento e build, e **React** para a interface. O Core mantém um único loop para coordenar movimento, IA, combate e transição de andares. Os módulos se comunicam por contratos tipados.

[Arquitetura técnica do projeto](https://github.com/Davesz700/Dungeon-Crawler-CG/blob/main/ARCHITECTURE.md)
