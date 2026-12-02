import * as THREE from "three";

export type SeedStyle = "manjadi" | "cowrie" | "tamarind";

/**
 * Generates procedural teakwood grain diffuse and bump textures on an offscreen canvas.
 * Avoids external texture requests and loads instantaneously on mobile and desktop.
 */
export function createTeakWoodTextures(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const width = 512;
  const height = 256;

  const colorCanvas = document.createElement("canvas");
  colorCanvas.width = width;
  colorCanvas.height = height;
  const cctx = colorCanvas.getContext("2d")!;

  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = width;
  bumpCanvas.height = height;
  const bctx = bumpCanvas.getContext("2d")!;

  // Rich dark teak base
  const grad = cctx.createLinearGradient(0, 0, width, height);
  grad.addColorStop(0, "#4c2716");
  grad.addColorStop(0.45, "#5e321d");
  grad.addColorStop(1, "#391b0e");
  cctx.fillStyle = grad;
  cctx.fillRect(0, 0, width, height);

  bctx.fillStyle = "#808080";
  bctx.fillRect(0, 0, width, height);

  // Longitudinal wood grain waves
  for (let y = 0; y < height; y += 2) {
    const wave = Math.sin(y * 0.09) * 14 + Math.cos(y * 0.21) * 5;
    const tone = (Math.sin(y * 0.14) + 1) * 0.5;
    cctx.strokeStyle =
      tone > 0.55
        ? `rgba(116, 65, 36, ${0.18 + tone * 0.12})`
        : `rgba(28, 12, 7, ${0.22 + (1 - tone) * 0.14})`;
    cctx.lineWidth = 1.2 + (y % 3) * 0.4;
    cctx.beginPath();
    cctx.moveTo(0, y);
    cctx.bezierCurveTo(
      width * 0.33,
      y + wave * 0.4,
      width * 0.66,
      y - wave * 0.4,
      width,
      y + Math.sin(y * 0.05) * 4
    );
    cctx.stroke();

    bctx.strokeStyle = tone > 0.5 ? "rgba(185,185,185,0.22)" : "rgba(70,70,70,0.24)";
    bctx.lineWidth = 1;
    bctx.beginPath();
    bctx.moveTo(0, y);
    bctx.lineTo(width, y);
    bctx.stroke();
  }

  // Subtle fine timber pores
  for (let i = 0; i < 480; i++) {
    const x = (i * 97) % width;
    const y = (i * 53) % height;
    const len = 8 + (i % 18);
    cctx.fillStyle = "rgba(22, 10, 6, 0.25)";
    cctx.fillRect(x, y, len, 1);
    bctx.fillStyle = "rgba(45, 45, 45, 0.4)";
    bctx.fillRect(x, y, len, 1);
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;

  return { map, bumpMap };
}

/**
 * Generates a subtle woven reed mat (paai) & kolam border texture for the floor plane.
 */
export function createCourtyardFloorTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = "#261610";
  ctx.fillRect(0, 0, size, size);

  // Subtle woven mat lines
  ctx.strokeStyle = "rgba(195, 146, 85, 0.06)";
  ctx.lineWidth = 1;
  for (let i = 0; i < size; i += 8) {
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }

  // Soft kolam dot motif in center
  ctx.strokeStyle = "rgba(232, 196, 128, 0.16)";
  ctx.lineWidth = 1.5;
  const cx = size / 2;
  const cy = size / 2;
  for (const r of [140, 185, 228]) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = "rgba(232, 196, 128, 0.24)";
  for (let a = 0; a < 16; a++) {
    const rad = (a * Math.PI * 2) / 16;
    ctx.beginPath();
    ctx.arc(cx + Math.cos(rad) * 206, cy + Math.sin(rad) * 206, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Creates a realistic sculpted wooden board silhouette with rounded traditional ends. */
export function createPallanguzhiBoardGeometry(length = 5.4, width = 2.05, depth = 0.26): THREE.ExtrudeGeometry {
  const halfL = length / 2;
  const halfW = width / 2;
  const radius = halfW * 0.92;
  const straightHalf = halfL - radius;

  const shape = new THREE.Shape();
  shape.moveTo(-straightHalf, -halfW);
  shape.lineTo(straightHalf, -halfW);
  shape.absarc(straightHalf, 0, halfW, -Math.PI / 2, Math.PI / 2, false);
  shape.lineTo(-straightHalf, halfW);
  shape.absarc(-straightHalf, 0, halfW, Math.PI / 2, (3 * Math.PI) / 2, false);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.045,
    bevelSize: 0.045,
    bevelSegments: 4,
    curveSegments: 28,
  });
  geo.rotateX(-Math.PI / 2);
  geo.center();
  return geo;
}

/** Creates a realistic concave carved pit bowl geometry using LatheGeometry. */
export function createPitBowlGeometry(outerRadius = 0.265, depth = 0.085): THREE.LatheGeometry {
  const points: THREE.Vector2[] = [];
  const steps = 10;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const r = t * outerRadius;
    const y = -depth * (1 - t * t);
    points.push(new THREE.Vector2(r, y));
  }
  // Subtle rounded rim lip
  points.push(new THREE.Vector2(outerRadius + 0.018, 0.006));
  points.push(new THREE.Vector2(outerRadius + 0.03, -0.01));
  return new THREE.LatheGeometry(points, 28);
}

/** Creates a 3D seed mesh tailored to Manjadi, Sozhi (cowrie), or Puli Kottai (tamarind). */
export function createSeedGeometryAndMaterial(style: SeedStyle): {
  geometry: THREE.BufferGeometry;
  material: THREE.MeshPhysicalMaterial;
} {
  if (style === "manjadi") {
    const geometry = new THREE.SphereGeometry(0.042, 12, 10);
    geometry.scale(1.05, 0.62, 0.92);
    const material = new THREE.MeshPhysicalMaterial({
      color: 0xc2201d,
      roughness: 0.22,
      metalness: 0.02,
      clearcoat: 0.72,
      clearcoatRoughness: 0.16,
    });
    return { geometry, material };
  }

  if (style === "cowrie") {
    const geometry = new THREE.SphereGeometry(0.044, 12, 10);
    geometry.scale(1.18, 0.68, 0.85);
    const material = new THREE.MeshPhysicalMaterial({
      color: 0xf4e4c4,
      roughness: 0.3,
      metalness: 0.03,
      clearcoat: 0.5,
      clearcoatRoughness: 0.22,
    });
    return { geometry, material };
  }

  // Tamarind (Puli Kottai)
  const geometry = new THREE.DodecahedronGeometry(0.042, 1);
  geometry.scale(1.05, 0.66, 0.94);
  const material = new THREE.MeshPhysicalMaterial({
    color: 0x4d2212,
    roughness: 0.34,
    metalness: 0.02,
    clearcoat: 0.42,
    clearcoatRoughness: 0.26,
  });
  return { geometry, material };
}
