import {
  BoxGeometry, type BufferGeometry, CylinderGeometry, Group, type Material,
  Mesh, MeshStandardMaterial, type Object3D, SphereGeometry,
} from "three";
import { createHitFlash, type EnemyModel, prepareUVs, withTexture } from "./EnemyModel.ts";
import type { EnemyTextures } from "./EnemyTextures.ts";

/** Altura total aproximada do zumbi, em unidades de mundo. */
export const ZOMBIE_HEIGHT = 1.9;

const ARM_FORWARD = -1.35; // braços estendidos para frente (+Z), ombro girando em X
const HIP_HEIGHT = 0.9;

function part(geometry: BufferGeometry, material: Material, x = 0, y = 0, z = 0): Mesh {
  const mesh = new Mesh(prepareUVs(geometry, material), material);
  mesh.position.set(x, y, z);
  return mesh;
}

/** Pivô vazio: girar o Group gira tudo o que está pendurado nele (ombro, joelho...). */
function pivot(x: number, y: number, z: number, ...children: Object3D[]): Group {
  const group = new Group();
  group.position.set(x, y, z);
  group.add(...children);
  return group;
}

/**
 * Zumbi montado só com primitivas em hierarquia:
 * root → body → { pelvis, legs[hip → knee], torso[waist → shoulders → elbows, neck → head → jaw] }.
 *
 * Com `textures`, pele usa zombie-skin (cor + relevo) e roupas usam zombie-cloth tingido
 * pela cor do material; sem elas (testes em Node), mantém as cores sólidas.
 */
export function createZombieModel(textures?: EnemyTextures): EnemyModel {
  const skin = withTexture(new MeshStandardMaterial({ color: "#7d9a5c", roughness: 0.85 }), textures, "zombieSkin",
    { tint: "#ffffff", repeatsPerUnit: 2, bumpScale: 0.025 });
  const darkSkin = withTexture(new MeshStandardMaterial({ color: "#5d7a45", roughness: 0.9 }), textures, "zombieSkin",
    { tint: "#a9b49a", repeatsPerUnit: 2, bumpScale: 0.025 });
  const shirt = withTexture(new MeshStandardMaterial({ color: "#4d5c70", roughness: 0.95 }), textures, "zombieCloth",
    { tint: "#647896", repeatsPerUnit: 3, bumpScale: 0.012 });
  const pants = withTexture(new MeshStandardMaterial({ color: "#3d3327", roughness: 1 }), textures, "zombieCloth",
    { tint: "#58483a", repeatsPerUnit: 3, bumpScale: 0.012 });
  const wound = new MeshStandardMaterial({ color: "#5c1515", roughness: 0.6 });
  const hair = new MeshStandardMaterial({ color: "#1f1c18", roughness: 1 });
  const eye = new MeshStandardMaterial({ color: "#e6ff6a", emissive: "#c8ff3a", emissiveIntensity: 1.2 });

  // Pernas: quadril → coxa → joelho → canela → pé. A sola fica exatamente em y = 0.
  const createLeg = (side: number) => {
    const shin = part(new BoxGeometry(0.19, 0.39, 0.21), pants, 0, -0.195, 0);
    const foot = part(new BoxGeometry(0.22, 0.06, 0.32), darkSkin, 0, -0.42, 0.06);
    const knee = pivot(0, -0.45, 0, shin, foot);
    const thigh = part(new BoxGeometry(0.22, 0.45, 0.24), pants, 0, -0.225, 0);
    const hip = pivot(side * 0.13, HIP_HEIGHT, 0, thigh, knee);
    hip.name = side < 0 ? "zombie-hip-left" : "zombie-hip-right";
    return { hip, knee };
  };

  // Braços: ombro → braço → cotovelo → antebraço → mão com dedos.
  const createArm = (side: number) => {
    const fingers = [-0.03, 0, 0.03].map((x) => part(new BoxGeometry(0.022, 0.08, 0.03), darkSkin, x, -0.42, 0));
    const hand = part(new BoxGeometry(0.1, 0.11, 0.055), darkSkin, 0, -0.34, 0);
    const forearm = part(new CylinderGeometry(0.055, 0.048, 0.3, 10), skin, 0, -0.15, 0);
    const elbow = pivot(0, -0.32, 0, forearm, hand, ...fingers);
    elbow.rotation.x = -0.25;
    const sleeve = part(new CylinderGeometry(0.08, 0.075, 0.18, 10), shirt, 0, -0.08, 0);
    const upperArm = part(new CylinderGeometry(0.065, 0.06, 0.32, 10), skin, 0, -0.16, 0);
    const shoulder = pivot(side * 0.31, 0.46, 0, upperArm, sleeve, elbow);
    shoulder.rotation.set(ARM_FORWARD, 0, side * 0.08);
    return { shoulder, elbow };
  };

  // Cabeça: crânio, mandíbula articulada, olhos emissivos e tufos de cabelo.
  const jaw = pivot(0, 0.05, 0.02, part(new BoxGeometry(0.25, 0.07, 0.25), darkSkin, 0, -0.035, 0.01));
  const eyes = [-1, 1].map((side) => part(new SphereGeometry(0.035, 12, 8), eye, side * 0.075, 0.18, 0.15));
  const tufts = [[-0.08, 0.04], [0.05, -0.06], [0.09, 0.07]].map(([x, z]) =>
    part(new BoxGeometry(0.07, 0.05, 0.07), hair, x, 0.3, z));
  const head = pivot(0, 0.58, 0.02,
    part(new BoxGeometry(0.3, 0.28, 0.3), skin, 0, 0.15, 0),
    part(new BoxGeometry(0.1, 0.06, 0.02), wound, 0.06, 0.24, 0.151),
    jaw, ...eyes, ...tufts);
  head.rotation.z = 0.12;

  const leftArm = createArm(-1);
  const rightArm = createArm(1);
  const torso = pivot(0, 1.0, 0,
    part(new BoxGeometry(0.48, 0.5, 0.27), skin, 0, 0.27, 0),
    // Camisa rasgada: cobre parte do peito, deixando pele e ferida aparentes.
    part(new BoxGeometry(0.5, 0.36, 0.29), shirt, 0, 0.34, 0),
    part(new BoxGeometry(0.16, 0.12, 0.29), shirt, -0.17, 0.15, 0),
    part(new BoxGeometry(0.14, 0.1, 0.02), wound, 0.1, 0.13, 0.136),
    part(new CylinderGeometry(0.07, 0.08, 0.1, 10), darkSkin, 0, 0.55, 0),
    leftArm.shoulder, rightArm.shoulder, head);
  torso.rotation.x = 0.22; // postura curvada para frente
  torso.name = "zombie-torso";

  const leftLeg = createLeg(-1);
  const rightLeg = createLeg(1);
  const body = new Group();
  body.name = "zombie-body";
  body.add(part(new BoxGeometry(0.46, 0.18, 0.26), pants, 0, 0.95, 0), leftLeg.hip, rightLeg.hip, torso);

  const root = new Group();
  root.name = "zombie";
  root.add(body);

  return {
    root,
    setHitFlash: createHitFlash(root),
    // Um ciclo completo (dois passos) a cada 1,4 u: pés acompanham a velocidade real.
    strideLength: 1.4,
    animate({ time, stride, gait, windup, strike, hurt, death }) {
      // Passada só quando anda; parado, pernas retas (sem "andar no lugar").
      const step = Math.sin(stride) * gait;
      leftLeg.hip.rotation.x = step * 0.4;
      rightLeg.hip.rotation.x = -step * 0.4;
      leftLeg.knee.rotation.x = Math.max(0, -step) * 0.55;
      rightLeg.knee.rotation.x = Math.max(0, step) * 0.55;
      // Respiração/balanço parado (usa o tempo) + balanço dos braços na passada.
      const breath = Math.sin(time * 1.8);
      const swing = Math.sin(stride + 0.6) * 0.12 * gait + breath * 0.03;
      // Ataque: ergue os braços na preparação e os desce com o tronco no golpe.
      const raise = windup * 1.1 - strike * 1.6;
      // Ao morrer, os braços amolecem e vão para junto do corpo (rotação 0 = ao longo do tronco).
      const alive = 1 - death;
      leftArm.shoulder.rotation.x = (ARM_FORWARD - raise + swing) * alive;
      rightArm.shoulder.rotation.x = (ARM_FORWARD - raise - swing) * alive;
      // Tronco: curvado, recua na preparação, avança no golpe e é empurrado para trás pelo dano.
      torso.rotation.x = 0.22 - windup * 0.12 + strike * 0.28 - hurt * 0.35 + breath * 0.02;
      torso.rotation.z = step * 0.05;
      head.rotation.z = 0.12 + Math.sin(time * 0.8) * 0.15 * (1 - death);
      head.rotation.x = -hurt * 0.3;
      jaw.rotation.x = Math.max(windup, strike) > 0.05 ? 0.32 : (Math.sin(time * 3) + 1) * 0.14 * (1 - death);
      // Morte: cai para trás girando nos pés (0–60%) e afunda no chão (60–100%).
      const fall = Math.min(1, death / 0.6);
      const fallEased = fall * fall * (3 - 2 * fall);
      body.rotation.x = -fallEased * Math.PI * 0.48;
      const sink = Math.max(0, (death - 0.6) / 0.4);
      body.position.y = Math.abs(step) * 0.03 + breath * 0.008 - sink * 0.45;
    },
  };
}
