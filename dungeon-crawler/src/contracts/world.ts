import type { Group, Vector3 } from "three";
import type { Disposable, Initializable, Resettable } from "./game";

export interface WorldHit {
  position: Vector3;
  /** Distância desde from ao longo do segmento, em unidades de mundo. */
  distance: number;
}

export interface CombatWorldQuery {
  /** Primeiro impacto da esfera em todo o segmento; null se não houver. */
  sweepSphere(from: Vector3, to: Vector3, radius: number): WorldHit | null;
}

export interface WorldCollision {
  /** Consulta cenário, nunca outros personagens. Posição em unidades de mundo. */
  canOccupy(position: Vector3, radius: number): boolean;
}

export interface WorldMap extends WorldCollision, CombatWorldQuery {
  readonly width: number;
  readonly height: number;
  readonly cellSize: number;
  /** Raio horizontal, em unidades de mundo, que conta como chegada à saída. */
  readonly exitRadius: number;

  /** Índices da grade XZ, não coordenadas de mundo. */
  isWalkable(x: number, z: number): boolean;
  /** Retornam cópias em coordenadas de mundo. */
  getSpawnPoint(): Vector3;
  getExitPoint(): Vector3;
}

export interface WorldModule extends Initializable, Resettable, Disposable {
  generate(seed?: number): void;
  /** Disponível depois de generate(). */
  getMap(): WorldMap;
  /** Grupo estável durante a vida do módulo, inclusive entre andares. */
  getRoot(): Group;
  /** Marca como explorada a sala que contém a posição do jogador, se houver. */
  updateExploration?(position: Vector3, deltaTime?: number): void;
  /** Libera recursos do andar; permite generate() novamente. */
  reset(): void;
}
