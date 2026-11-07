import type { BoxGeometry, BufferGeometry, CylinderGeometry, SphereGeometry } from "three";

/**
 * Coordenadas UV em escala de mundo para as primitivas dos inimigos.
 *
 * As primitivas do Three.js já vêm com UV, mas sempre normalizadas em [0, 1] por face:
 * uma caixa fina de 0,1 × 0,45 recebe a textura inteira em cada face, esticando-a em
 * proporções diferentes. Aqui as UVs são reescritas em unidades de mundo × `repeatsPerUnit`.
 * Com `RepeatWrapping` e texturas periódicas, a densidade de texels fica igual em todas
 * as peças, sem distorção nem emenda visível.
 *
 * - Box: projeção planar por face (eixo dominante da normal). U/V = as duas coordenadas
 *   do vértice no plano da face.
 * - Cylinder: lateral com U = ângulo × raio médio (comprimento do arco), V = altura;
 *   tampas com projeção planar XZ.
 * - Sphere: U = ângulo × raio (equador), V = ângulo polar × raio. A convergência nos polos
 *   é inerente à parametrização esférica e foi aceita nas peças pequenas.
 */
export function applyWorldUVs(geometry: BufferGeometry, repeatsPerUnit: number): BufferGeometry {
  switch (geometry.type) {
    case "BoxGeometry":
      return planarByNormal(geometry as BoxGeometry, repeatsPerUnit);
    case "CylinderGeometry":
      return cylinder(geometry as CylinderGeometry, repeatsPerUnit);
    case "SphereGeometry":
      return sphere(geometry as SphereGeometry, repeatsPerUnit);
    default:
      return geometry;
  }
}

function planarByNormal(geometry: BufferGeometry, k: number): BufferGeometry {
  const position = geometry.getAttribute("position");
  const normal = geometry.getAttribute("normal");
  const uv = geometry.getAttribute("uv");
  for (let i = 0; i < uv.count; i++) {
    const nx = Math.abs(normal.getX(i));
    const ny = Math.abs(normal.getY(i));
    const nz = Math.abs(normal.getZ(i));
    const x = position.getX(i);
    const y = position.getY(i);
    const z = position.getZ(i);
    if (nx >= ny && nx >= nz) uv.setXY(i, z * k, y * k);
    else if (ny >= nz) uv.setXY(i, x * k, z * k);
    else uv.setXY(i, x * k, y * k);
  }
  uv.needsUpdate = true;
  return geometry;
}

function cylinder(geometry: CylinderGeometry, k: number): BufferGeometry {
  const { radiusTop, radiusBottom, height, radialSegments, heightSegments } = geometry.parameters;
  const uv = geometry.getAttribute("uv");
  const position = geometry.getAttribute("position");
  // CylinderGeometry gera primeiro os vértices da lateral, depois as tampas.
  const sideCount = (radialSegments + 1) * (heightSegments + 1);
  const circumference = Math.PI * (radiusTop + radiusBottom);
  for (let i = 0; i < uv.count; i++) {
    if (i < sideCount) uv.setXY(i, uv.getX(i) * circumference * k, uv.getY(i) * height * k);
    else uv.setXY(i, position.getX(i) * k, position.getZ(i) * k);
  }
  uv.needsUpdate = true;
  return geometry;
}

function sphere(geometry: SphereGeometry, k: number): BufferGeometry {
  const { radius, phiLength, thetaLength } = geometry.parameters;
  const uv = geometry.getAttribute("uv");
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) * phiLength * radius * k, uv.getY(i) * thetaLength * radius * k);
  }
  uv.needsUpdate = true;
  return geometry;
}
