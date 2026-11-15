import type { BufferGeometry } from "three";

/** Projeção planar por face, em repetições por unidade; atende Plane e BoxGeometry. */
export function applyPlanarWorldUVs(geometry: BufferGeometry, repeatsPerUnit: number): BufferGeometry {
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
    if (nx >= ny && nx >= nz) uv.setXY(i, z * repeatsPerUnit, y * repeatsPerUnit);
    else if (ny >= nz) uv.setXY(i, x * repeatsPerUnit, z * repeatsPerUnit);
    else uv.setXY(i, x * repeatsPerUnit, y * repeatsPerUnit);
  }
  uv.needsUpdate = true;
  return geometry;
}
