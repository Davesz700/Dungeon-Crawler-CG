# Entrega 02 — Modelagem 3D e construção inicial da cena

> **Rascunho** preparado pela frente Combat & Entities. Os demais integrantes podem complementar com as partes de seus módulos antes do envio.

## 1. Tecnologia

- **Three.js** (r186) sobre WebGL, com **TypeScript** e **Vite**.
- Nenhum modelo externo foi utilizado: todos os modelos foram construídos no código com primitivas geométricas do Three.js.

## 2. Personagens modelados

O jogo é em primeira pessoa, então os personagens visíveis em cena são os inimigos. Foram modelados dois: o **zumbi** e o **slime**.

### 2.1 Zumbi (personagem complexo principal)

Modelado como uma **hierarquia de 34 malhas** organizadas em grupos articulados (`THREE.Group`), como um esqueleto simples:

```text
zumbi
└── corpo
    ├── pélvis
    ├── quadril (E/D) → coxa → joelho → canela + pé
    └── tronco (inclinado para frente)
        ├── peito, camisa rasgada, ferida, pescoço
        ├── ombro (E/D) → braço + manga → cotovelo → antebraço + mão + 3 dedos
        └── cabeça → crânio, ferida, olhos, cabelo, mandíbula articulada
```

- **Primitivas:** `BoxGeometry` (tronco, cabeça, pernas, mãos, dedos, roupas), `CylinderGeometry` (braços, antebraços, pescoço, mangas) e `SphereGeometry` (olhos).
- **Materiais:** `MeshStandardMaterial` (PBR, com rugosidade). Os olhos usam emissão (`emissive`), o que os faz brilhar no escuro.
- **Articulações:** cada articulação (ombro, cotovelo, quadril, joelho, pescoço, mandíbula) é um grupo vazio posicionado no ponto de rotação. As peças ficam penduradas nele, então girar o ombro move o braço inteiro.
- **Animação procedural:** o caminhar arrastado é calculado por funções seno a cada quadro. As pernas ficam em fases opostas, os joelhos dobram só para trás, os braços balançam estendidos, a cabeça pende e a mandíbula abre e fecha.

### 2.2 Slime

**12 malhas** com corpo translúcido:

- **Corpo:** `SphereGeometry` achatada em Y com `MeshPhysicalMaterial` transparente com verniz (`clearcoat`), através do qual se vê um núcleo interno e bolhas (esferas menores).
- **Rosto:** olhos e pupilas (`SphereGeometry`) e boca (`TorusGeometry` em meio arco).
- **Poça no chão:** `CircleGeometry` translúcido, que encolhe quando o slime está no ar.
- **Animação squash & stretch:** ao pular o corpo estica e ao cair achata. A escala horizontal compensa a vertical (`1/√escalaY`) para manter o volume aparente.

## 3. Cena 3D

- **Chão:** plano de 20 × 20 unidades sobre uma grade de 10 × 10 células de 2 unidades.
- **Paredes:** perímetro e dois pilares, com 2,5 unidades de altura.
- **Obstáculos:** quatro caixotes baixos com leve rotação.
- **Marcador de saída:** placa dourada no chão.
- **Iluminação:** luz hemisférica (ambiente), luz direcional (sol) e uma luz pontual alaranjada (tocha) no centro.
- **Inimigos:** 2 zumbis e 3 slimes no primeiro andar, posicionados no centro de células livres e virados para o ponto de entrada do jogador. Cada andar seguinte adiciona mais inimigos.
- **Câmera:** câmera orbital de inspeção (arrastar gira, roda do mouse aproxima). A câmera em primeira pessoa será feita pelo módulo Player.

### Coerência de posição, escala e orientação

- Eixo **Y** é a altura e o chão é o plano **XZ**. A unidade de mundo é a mesma para todos os objetos.
- A origem de cada personagem fica **nos pés (y = 0)**. Isso foi verificado por teste: a sola do zumbi e a base do slime permanecem em y ≈ 0 durante a animação.
- **Escalas proporcionais:** zumbi com cerca de 1,9 de altura (humano), slime com cerca de 0,7, paredes com 2,5, células com 2.
- Todos os modelos olham para **+Z** e são girados em Y para encarar o jogador.

## 4. Demonstração

| Visão geral | Slimes |
|---|---|
| ![Visão geral](img/01-visao-geral.png) | ![Slimes](img/02-slimes.png) |

| Zumbi | Feedback de dano (tecla K) |
|---|---|
| ![Zumbi](img/04-zumbi.png) | ![Dano](img/03-feedback-dano.png) |

Para executar:

```bash
cd dungeon-crawler
npm install
npm run dev
```

Abra o endereço exibido e clique em **Iniciar**.
- Arraste para girar a câmera e use a roda do mouse para zoom.
- A tecla **K** aplica dano de teste: o inimigo pisca em vermelho e morre encolhendo.

## 5. Dificuldades encontradas

- **Pontos de articulação:** girar uma peça diretamente a faz rodar em torno do próprio centro. Foi necessário criar grupos-pivô nas articulações e deslocar as peças para dentro deles.
- **Proporções:** a primeira versão do zumbi passava de 2 unidades de altura. Medimos a caixa envolvente do modelo em vários quadros da animação e ajustamos pescoço e cabeça.
- **Deformação do slime:** escalar o corpo também deformava os olhos. O rosto foi separado do grupo que recebe a deformação.
- **Transparência:** objetos translúcidos são desenhados depois dos opacos, e foi preciso organizar os materiais para o núcleo aparecer através do gel.
- **Liberação de memória:** remover um objeto da cena não libera a GPU. Foi implementada a liberação de geometrias e materiais na morte de inimigos e na troca de andar.
- **Integração em equipe:** os inimigos foram construídos sobre contratos compartilhados (`Damageable`, `EntitiesModule`) para funcionar com os módulos dos outros integrantes sem depender deles.

## 6. O que ainda falta implementar

- Sistema de combate: ataques corpo a corpo, projéteis de magia e detecção de acertos.
- Inteligência artificial dos inimigos: perseguir e atacar o jogador.
- Chefe final.
- Jogador em primeira pessoa (movimento, câmera, classes Guerreiro e Mago), feito pelo módulo Player.
- Geração procedural da dungeon (módulo World), que substituirá a sala fixa de demonstração.
- Itens, poções, progressão e interface definitiva (HUD e menus).
