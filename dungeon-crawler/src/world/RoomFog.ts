import {
  BackSide, BoxGeometry, Data3DTexture, GLSL3, Group, LinearFilter, Mesh,
  RedFormat, RepeatWrapping, ShaderMaterial, Vector3,
} from "three";
import { OVERVIEW_LAYER } from "../contracts/presentation.ts";
import type { RoomGene } from "./genome.ts";

/** A caixa delimita o cálculo; somente a densidade de fumaça é desenhada. */
export class RoomFog {
  readonly root = new Group();
  private readonly geometry = new BoxGeometry(1, 1, 1);
  private readonly noise = createNoiseVolume();
  private readonly material = new ShaderMaterial({
    glslVersion: GLSL3,
    side: BackSide,
    transparent: true,
    depthWrite: false,
    // A névoa é uma cobertura de exploração, inclusive sobre inimigos e itens.
    depthTest: false,
    uniforms: { noiseVolume: { value: this.noise }, time: { value: 0 } },
    vertexShader: `
      out vec3 rayOrigin;
      out vec3 rayDirection;
      out vec3 extent;
      out vec3 center;
      void main() {
        center = modelMatrix[3].xyz;
        extent = vec3(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz), length(modelMatrix[2].xyz));
        vec3 offset = cameraPosition - center;
        rayOrigin = vec3(dot(offset, modelMatrix[0].xyz), dot(offset, modelMatrix[1].xyz), dot(offset, modelMatrix[2].xyz)) / (extent * extent);
        rayDirection = position - rayOrigin;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform highp sampler3D noiseVolume;
      uniform float time;
      in vec3 rayOrigin;
      in vec3 rayDirection;
      in vec3 extent;
      in vec3 center;
      out vec4 fogColor;
      #define gl_FragColor fogColor

      void main() {
        vec3 direction = normalize(rayDirection);
        // Interseção com o volume, sem renderizar suas faces ou arestas.
        vec3 safeDirection = sign(direction + vec3(0.000001)) * max(abs(direction), vec3(0.000001));
        vec3 a = (-0.5 - rayOrigin) / safeDirection;
        vec3 b = (0.5 - rayOrigin) / safeDirection;
        vec3 nearPlane = min(a, b), farPlane = max(a, b);
        float start = max(max(nearPlane.x, nearPlane.y), max(nearPlane.z, 0.0));
        float end = min(min(farPlane.x, farPlane.y), farPlane.z);
        if (start >= end) discard;
        float stepSize = (end - start) / 40.0;
        float worldStep = length(direction * extent) * stepSize;
        vec4 smoke = vec4(0.0);
        vec3 wind = vec3(time * 0.018, -time * 0.009, time * 0.011);
        for (int i = 0; i < 40; i++) {
          vec3 p = rayOrigin + direction * (start + (float(i) + 0.5) * stepSize);
          vec3 world = center + p * extent;
          float broad = texture(noiseVolume, world * 0.065 + wind).r;
          float detail = texture(noiseVolume, world * 0.19 - wind * 0.7 + broad * 0.12).r;
          float cloud = broad * 0.7 + detail * 0.3;
          // Bordas onduladas, com densidade que chega suavemente a zero.
          vec3 edge = abs(p * extent) - max(extent * 0.5 - vec3(1.8), vec3(0.01));
          float distanceToEdge = 1.8 - length(max(edge, vec3(0.0))) - min(max(edge.x, max(edge.y, edge.z)), 0.0);
          float shape = smoothstep(0.15, 1.5, distanceToEdge + (cloud - 0.55) * 2.0);
          float density = shape * (0.65 + cloud * 0.8);
          float alpha = 1.0 - exp(-density * worldStep * 4.5);
          float light = clamp(cloud * 0.65 + (p.y + 0.5) * 0.35, 0.0, 1.0);
          vec3 color = mix(vec3(0.035, 0.047, 0.065), vec3(0.26, 0.30, 0.34), light);
          smoke.rgb += (1.0 - smoke.a) * alpha * color;
          smoke.a += (1.0 - smoke.a) * alpha;
          if (smoke.a > 0.9995) break;
        }
        if (smoke.a < 0.005) discard;
        fogColor = vec4(smoke.rgb / max(smoke.a, 0.0001), smoke.a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  private readonly unexplored = new Map<number, { room: Readonly<RoomGene>; cloud: Mesh }>();
  private readonly cellSize: number;

  constructor(rooms: readonly RoomGene[], cellSize: number, wallHeight: number) {
    this.cellSize = cellSize;
    this.root.name = "room-fog";
    this.material.name = "volumetric-room-smoke";
    for (const room of rooms) {
      const cloud = new Mesh(this.geometry, this.material);
      cloud.name = `unexplored-room-${room.id}`;
      // A faixa difusa fica além da sala para manter os objetos no núcleo denso.
      const margin = cellSize * 0.8 + 0.6;
      const height = Math.max(wallHeight + 3, 6);
      cloud.scale.set(room.w * cellSize + margin * 2, height, room.h * cellSize + margin * 2);
      cloud.position.set((room.x + room.w / 2) * cellSize, height / 2 - 1.5, (room.y + room.h / 2) * cellSize);
      cloud.layers.set(OVERVIEW_LAYER);
      cloud.renderOrder = 900;
      this.root.add(cloud);
      this.unexplored.set(room.id, { room: { ...room }, cloud });
    }
  }

  update(position: Vector3, deltaTime: number): void {
    if (Number.isFinite(deltaTime) && deltaTime > 0) this.material.uniforms.time.value += deltaTime;
    const x = Math.floor(position.x / this.cellSize), z = Math.floor(position.z / this.cellSize);
    for (const [id, { room, cloud }] of this.unexplored) {
      if (x < room.x || x >= room.x + room.w || z < room.y || z >= room.y + room.h) continue;
      cloud.removeFromParent();
      this.unexplored.delete(id);
    }
  }

  dispose(): void {
    this.root.removeFromParent();
    this.root.clear();
    this.unexplored.clear();
    this.geometry.dispose();
    this.material.dispose();
    this.noise.dispose();
  }
}

/** Ruído periódico tridimensional, sem imagens externas e sem depender do DOM. */
function createNoiseVolume(): Data3DTexture {
  const size = 32, cells = 8;
  const data = new Uint8Array(size ** 3);
  const hash = (x: number, y: number, z: number) => {
    const n = Math.sin((x % cells) * 127.1 + (y % cells) * 311.7 + (z % cells) * 74.7) * 43758.5453;
    return n - Math.floor(n);
  };
  const smooth = (v: number) => v * v * (3 - 2 * v);
  for (let z = 0; z < size; z++) for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const gx = x / size * cells, gy = y / size * cells, gz = z / size * cells;
    const ix = Math.floor(gx), iy = Math.floor(gy), iz = Math.floor(gz);
    const fx = smooth(gx - ix), fy = smooth(gy - iy), fz = smooth(gz - iz);
    let value = 0;
    for (let dz = 0; dz <= 1; dz++) for (let dy = 0; dy <= 1; dy++) for (let dx = 0; dx <= 1; dx++) {
      value += hash(ix + dx, iy + dy, iz + dz) * (dx ? fx : 1 - fx) * (dy ? fy : 1 - fy) * (dz ? fz : 1 - fz);
    }
    data[x + size * (y + size * z)] = Math.round(value * 255);
  }
  const texture = new Data3DTexture(data, size, size, size);
  texture.name = "room-smoke-density";
  texture.format = RedFormat;
  texture.minFilter = texture.magFilter = LinearFilter;
  texture.wrapS = texture.wrapT = texture.wrapR = RepeatWrapping;
  texture.unpackAlignment = 1;
  texture.needsUpdate = true;
  return texture;
}
