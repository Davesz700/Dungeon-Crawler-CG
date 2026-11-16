import {
  CircleGeometry, Group, Mesh, MeshBasicMaterial, MeshPhysicalMaterial,
  MeshStandardMaterial, SphereGeometry, TorusGeometry,
} from "three";
import { createHitFlash, type EnemyModel, prepareUVs, withTexture } from "./EnemyModel.ts";
import type { EnemyTextures } from "./EnemyTextures.ts";

const RADIUS = 0.45;
const FLATTEN = 0.75; // elipsoide: achata a esfera em Y
const CENTER_Y = RADIUS * FLATTEN; // apoia a base do corpo no chão
const HOP_PERIOD = 1.2; // segundos por pulo

/**
 * Slime com corpo translúcido. Hierarquia:
 * root → { puddle, jelly → { squash → [body, core, bubbles, shine], face → [eyes, pupils, mouth] } }.
 * `squash` recebe a escala (deformação); `face` fica fora dela para os olhos não distorcerem.
 * Com `textures`, o corpo usa slime-gel (cor + relevo das membranas) sob o verniz translúcido.
 */
export function createSlimeModel(textures?: EnemyTextures): EnemyModel {
  const gel = withTexture(new MeshPhysicalMaterial({
    color: "#4fd16a", roughness: 0.15, clearcoat: 1, transparent: true, opacity: 0.72,
    emissive: "#0f3d18", emissiveIntensity: 0.4,
  }), textures, "slimeGel", { tint: "#d4f5d8", repeatsPerUnit: 1.5, bumpScale: 0.025 });
  const coreMaterial = new MeshStandardMaterial({ color: "#1f6b2e", emissive: "#2aff5c", emissiveIntensity: 0.35 });
  const bubbleMaterial = new MeshStandardMaterial({ color: "#d8ffe0", transparent: true, opacity: 0.5 });
  const white = new MeshStandardMaterial({ color: "#f4fff4", roughness: 0.3 });
  const black = new MeshStandardMaterial({ color: "#0b120c", roughness: 0.2 });
  const shineMaterial = new MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.6 });
  const puddleMaterial = new MeshBasicMaterial({ color: "#3fae57", transparent: true, opacity: 0.35, depthWrite: false });

  const body = new Mesh(prepareUVs(new SphereGeometry(RADIUS, 32, 24), gel), gel);
  body.scale.y = FLATTEN;
  const core = new Mesh(new SphereGeometry(0.13, 16, 12), coreMaterial);
  core.position.y = -0.03;
  const bubbles = [[0.18, 0.08, 0.1, 0.04], [-0.15, -0.05, -0.12, 0.03], [0.05, 0.14, -0.2, 0.025]]
    .map(([x, y, z, r]) => {
      const bubble = new Mesh(new SphereGeometry(r, 10, 8), bubbleMaterial);
      bubble.position.set(x, y, z);
      return bubble;
    });
  const shine = new Mesh(new SphereGeometry(0.07, 12, 8), shineMaterial);
  shine.position.set(-0.17, 0.2, 0.24);
  shine.scale.set(1.4, 0.6, 0.6);

  const squash = new Group();
  squash.name = "slime-squash";
  squash.add(body, core, shine, ...bubbles);

  // Olhos e boca na superfície frontal (+Z) do elipsoide.
  const face = new Group();
  for (const side of [-1, 1]) {
    const eye = new Mesh(new SphereGeometry(0.08, 16, 12), white);
    eye.position.set(side * 0.14, 0.08, 0.38);
    const pupil = new Mesh(new SphereGeometry(0.04, 12, 8), black);
    pupil.position.set(side * 0.13, 0.08, 0.45);
    face.add(eye, pupil);
  }
  const mouth = new Mesh(new TorusGeometry(0.07, 0.015, 8, 16, Math.PI), black);
  mouth.position.set(0, -0.05, 0.42);
  mouth.rotation.z = Math.PI; // meia-volta para baixo vira um sorriso
  face.add(mouth);

  const jelly = new Group();
  jelly.name = "slime-jelly";
  jelly.add(squash, face);

  const puddle = new Mesh(new CircleGeometry(RADIUS * 1.1, 32), puddleMaterial);
  puddle.rotation.x = -Math.PI / 2; // CircleGeometry nasce no plano XY; deitamos no XZ
  puddle.position.y = 0.01;

  const root = new Group();
  root.name = "slime";
  root.add(puddle, jelly);

  return {
    root,
    setHitFlash: createHitFlash(root),
    // Um pulo a cada 1,5 u percorridos: o slime avança no ritmo dos pulos.
    strideLength: 1.5,
    animate({ time, stride, gait, windup, strike, hurt, death }) {
      // Andando, a fase vem da distância (contínua mesmo quando a velocidade muda);
      // parado, um balanço baixo pelo tempo. A mistura usa gait, já suavizado.
      const idle = Math.sin((time / HOP_PERIOD) * Math.PI * 2) * 0.35;
      const wave = Math.sin(stride) * gait + idle * (1 - gait);
      let air = Math.max(0, wave); // metade do ciclo no ar
      let ground = Math.max(0, -wave) * (0.5 + 0.5 * gait); // outra metade achatando no chão
      // Ataque: comprime na preparação e estica num bote no golpe (canais suavizados).
      ground = Math.max(ground, windup) * (1 - strike);
      air = Math.max(air * (1 - windup), strike * 0.9);
      // Dano achata; morte derrete até uma poça.
      let stretchY = 1 + 0.15 * air - 0.22 * ground - 0.2 * hurt;
      stretchY = stretchY + (0.12 - stretchY) * death;
      const stretchXZ = Math.min(1.8, 1 / Math.sqrt(stretchY)); // conserva o volume aparente
      squash.scale.set(stretchXZ, stretchY, stretchXZ);
      // A base continua tocando o chão quando achata: centro desce junto com a escala.
      jelly.position.y = CENTER_Y * stretchY + air * 0.25 * (1 - death);
      face.position.y = (stretchY - 1) * 0.1;
      face.position.z = (stretchXZ - 1) * RADIUS;
      face.scale.setScalar(1 - 0.7 * death);
      puddle.scale.setScalar((1 - air * 0.45) * (1 + 0.8 * death));
    },
  };
}
