import assert from "node:assert/strict";
import test from "node:test";
import { Vector3 } from "three";
import { DEATH_DURATION } from "../src/entities/Enemy.ts";
import { Slime } from "../src/entities/Slime.ts";
import { Zombie } from "../src/entities/Zombie.ts";

const DT = 1 / 60;
const pose = (gait = 0, windup = 0, strike = 0) => ({ gait, windup, strike });
const part = (enemy, name) => enemy.object3D.getObjectByName(name);

/** Avança o inimigo andando em +X a `speed` u/s com a pose dada; chama `sample` a cada frame. */
function walk(enemy, seconds, speed, poseAt, sample = () => {}) {
  for (let t = 0; t < seconds; t += DT) {
    enemy.worldPosition.x += speed * DT;
    enemy.setPose(poseAt(t));
    enemy.update(DT);
    sample(t);
  }
}

test("A1: pulo do slime é contínuo quando ele começa e para de perseguir", () => {
  const slime = new Slime("s");
  slime.setPosition(new Vector3(0, 0, 0));
  const jelly = part(slime, "slime-jelly");
  let previous = jelly.position.y;
  let worst = 0;
  // gait sobe de 0 a 1 em 0,5 s e volta a 0, como o cérebro faz ao perceber/perder o alvo.
  const gaitAt = (t) => (t < 0.5 ? t / 0.5 : t < 2 ? 1 : Math.max(0, 1 - (t - 2) / 0.5));
  walk(slime, 3, 2.2, (t) => pose(gaitAt(t)), () => {
    worst = Math.max(worst, Math.abs(jelly.position.y - previous));
    previous = jelly.position.y;
  });
  assert.ok(worst < 0.06, `salto de ${worst.toFixed(3)} u num único frame`);
  slime.dispose();
});

test("A4: a passada acompanha a distância percorrida, não o tempo", () => {
  const zombie = new Zombie("z");
  zombie.setPosition(new Vector3());
  const hip = part(zombie, "zombie-hip-left");
  // Pose de andar, mas parado no lugar: as pernas não mudam.
  walk(zombie, 0.2, 0, () => pose(1));
  const still = hip.rotation.x;
  walk(zombie, 1, 0, () => pose(1));
  assert.ok(Math.abs(hip.rotation.x - still) < 1e-9, "sem deslocamento, sem passos");
  // Percorrer exatamente uma passada (1,4 u) devolve a perna à mesma fase.
  walk(zombie, 1.4 / 1.4, 1.4, () => pose(1));
  assert.ok(Math.abs(hip.rotation.x - still) < 0.05, "um ciclo por 1,4 u");
  zombie.dispose();
});

test("A5: zumbi parado não balança as pernas, mas respira", () => {
  const zombie = new Zombie("z");
  zombie.setPosition(new Vector3());
  const hip = part(zombie, "zombie-hip-left");
  const body = part(zombie, "zombie-body");
  const heights = new Set();
  walk(zombie, 2, 0, () => pose(0), () => {
    assert.ok(Math.abs(hip.rotation.x) < 1e-12);
    heights.add(body.position.y.toFixed(5));
  });
  assert.ok(heights.size > 10, "respiração mantém o corpo animado");
  zombie.dispose();
});

test("A2: preparação e golpe mudam a pose sem saltos bruscos", () => {
  const zombie = new Zombie("z");
  zombie.setPosition(new Vector3());
  const shoulder = part(zombie, "zombie-torso").children.find((child) => child.children.length >= 3 && child.position.x < 0);
  let previous = shoulder.rotation.x;
  let worst = 0;
  const sample = () => {
    worst = Math.max(worst, Math.abs(shoulder.rotation.x - previous));
    previous = shoulder.rotation.x;
  };
  walk(zombie, 0.45, 0, (t) => pose(0, t / 0.45, 0), sample); // preparação
  walk(zombie, 0.25, 0, () => pose(0, 0, 1), sample); // golpe: o cérebro troca de uma vez
  walk(zombie, 0.4, 0, () => pose(0, 0, 0), sample); // volta a perseguir
  // O golpe percorre 2,7 rad (de braços erguidos a abaixados). Antes, tudo num único frame;
  // agora nenhum frame pode levar mais de 25% da transição (golpe rápido, mas visível).
  assert.ok(worst < 2.7 * 0.25, `ombro girou ${worst.toFixed(2)} rad num frame`);
  slimeSanity();
  zombie.dispose();
});

function slimeSanity() {
  const slime = new Slime("s");
  const squash = part(slime, "slime-squash");
  let previous = squash.scale.y;
  let worst = 0;
  walk(slime, 0.3, 0, () => pose(0, 0, 1), () => {
    worst = Math.max(worst, Math.abs(squash.scale.y - previous));
    previous = squash.scale.y;
  });
  assert.ok(worst < 0.1, `bote do slime saltou ${worst.toFixed(2)} num frame`);
  slime.dispose();
}

test("A3: zumbi morto no meio da preparação cai e afunda; braços não ficam erguidos", () => {
  const zombie = new Zombie("z");
  zombie.setPosition(new Vector3());
  walk(zombie, 0.4, 0, (t) => pose(0, t / 0.45, 0));
  zombie.takeDamage(1000);
  walk(zombie, DEATH_DURATION, 0, () => pose(0, 0.9, 0)); // o cérebro morto não pede pose; ignorada
  const body = part(zombie, "zombie-body");
  assert.ok(Math.abs(body.rotation.x + Math.PI * 0.48) < 1e-6, "deitado para trás");
  const shoulder = part(zombie, "zombie-torso").children.find((child) => child.children.length >= 3 && child.position.x < 0);
  assert.ok(Math.abs(shoulder.rotation.x) < 0.05, "braços ao longo do corpo, não apontando para cima");
  assert.ok(body.position.y < -0.4, "afundou no chão");
  assert.ok(zombie.isRemovable);
  zombie.dispose();
});

test("A3: slime morto no ar derrete no chão em vez de encolher flutuando", () => {
  const slime = new Slime("s");
  slime.setPosition(new Vector3());
  walk(slime, 0.3, 0, () => pose(0, 0, 1)); // no ar, no meio do bote
  const jelly = part(slime, "slime-jelly");
  assert.ok(jelly.position.y > 0.4, "estava no ar");
  slime.takeDamage(1000);
  walk(slime, DEATH_DURATION, 0, () => pose(0, 0, 1));
  assert.ok(jelly.position.y < 0.06, `ficou a ${jelly.position.y.toFixed(2)} u do chão`);
  assert.ok(part(slime, "slime-squash").scale.y < 0.15, "achatado como poça");
  assert.equal(slime.object3D.scale.y, 1, "a escala da entidade não é usada pela morte");
  slime.dispose();
});

test("A6: levar dano provoca recuo visível que se desfaz em menos de 0,4 s", () => {
  const zombie = new Zombie("z");
  zombie.setPosition(new Vector3());
  const torso = part(zombie, "zombie-torso");
  walk(zombie, 0.5, 0, () => pose(0));
  const rest = torso.rotation.x;
  zombie.takeDamage(5);
  walk(zombie, DT, 0, () => pose(0));
  assert.ok(rest - torso.rotation.x > 0.25, "tronco jogado para trás");
  walk(zombie, 0.4, 0, () => pose(0));
  assert.ok(Math.abs(torso.rotation.x - rest) < 0.05, "volta à postura");
  const slime = new Slime("s");
  const squash = part(slime, "slime-squash");
  walk(slime, 0.5, 0, () => pose(0));
  const before = squash.scale.y;
  slime.takeDamage(5);
  walk(slime, DT, 0, () => pose(0));
  assert.ok(squash.scale.y < before - 0.1, "slime achata com o golpe");
  zombie.dispose();
  slime.dispose();
});

test("surgimento continua funcionando com a nova animação", () => {
  const zombie = new Zombie("z");
  zombie.emerge(0.8);
  assert.ok(zombie.object3D.scale.y < 0.05);
  walk(zombie, 0.4, 0, () => pose(0));
  const half = zombie.object3D.scale.y;
  assert.ok(half > 0.35 && half < 0.7, `na metade do tempo, ${half.toFixed(2)} da altura`);
  walk(zombie, 0.5, 0, () => pose(0));
  assert.ok(Math.abs(zombie.object3D.scale.y - 1) < 1e-6);
  zombie.dispose();
});
