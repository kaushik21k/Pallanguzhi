"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";
import { GLTFLoader, type GLTF } from "three/addons/loaders/GLTFLoader.js";
import * as SkeletonUtils from "three/addons/utils/SkeletonUtils.js";
import type { AnimationAction, AnimationMixer, Group, Object3D } from "three";
import {
  createCourtyardFloorTexture,
  createPallanguzhiBoardGeometry,
  createPitBowlGeometry,
  createSeedGeometryAndMaterial,
  createTeakWoodTextures,
  type SeedStyle,
} from "@/components/three/wood-materials";

export type CharacterRole = "male" | "female" | "ammachi";
export type CameraPreset = "overview" | "overhead" | "player";

type Props = {
  pits: number[];
  closed?: boolean[];
  playable?: boolean[];
  captured?: [number, number];
  leftRole: CharacterRole;
  rightRole: CharacterRole;
  activePit: number | null;
  handCount: number;
  moveStep: "pickup" | "sow" | "relay" | "pasu" | "capture" | "limit" | null;
  pasuPit?: number | null;
  capturePit?: number | null;
  recommendedPit?: number | null;
  seedType?: SeedStyle;
  cameraPreset?: CameraPreset;
  turn?: 0 | 1;
  winner?: 0 | 1 | null;
  status?: "waiting" | "playing" | "finished";
  seat?: 0 | 1;
  showCharacters?: boolean;
  reducedMotion: boolean;
  onSelectPit?: (pit: number) => void;
};

const MODEL_URL: Record<CharacterRole, string> = {
  male: "/characters/male.glb",
  female: "/characters/female.glb",
  ammachi: "/characters/ammachi.glb",
};

const gltfCache = new Map<CharacterRole, Promise<GLTF>>();
const sharedLoader = new GLTFLoader();

function loadCachedCharacter(role: CharacterRole): Promise<GLTF> {
  const existing = gltfCache.get(role);
  if (existing) return existing;
  const promise = sharedLoader.loadAsync(MODEL_URL[role]).catch((err) => {
    gltfCache.delete(role);
    throw err;
  });
  gltfCache.set(role, promise);
  return promise;
}

const roleColor: Record<CharacterRole, number> = {
  male: 0x7a5138,
  female: 0x1e5c55,
  ammachi: 0x9c3f28,
};

function pitWorldPosition(index: number): THREE.Vector3 {
  const isTop = index >= 7;
  const col = isTop ? 13 - index : index;
  const x = (col - 3) * 0.67;
  const z = isTop ? -0.49 : 0.49;
  return new THREE.Vector3(x, 0.25, z);
}

function makePlaceholder(role: CharacterRole) {
  const person = new THREE.Group();
  const cloth = new THREE.MeshStandardMaterial({ color: roleColor[role], roughness: 0.85 });
  const skin = new THREE.MeshStandardMaterial({
    color: role === "male" ? 0x9b6242 : 0xb57754,
    roughness: 0.82,
  });
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.27, 0.56, 5, 10), cloth);
  torso.position.y = 0.88;
  torso.castShadow = true;
  person.add(torso);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.19, 16, 12), skin);
  head.position.y = 1.48;
  head.castShadow = true;
  person.add(head);
  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.198, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
    new THREE.MeshStandardMaterial({ color: role === "ammachi" ? 0xd9d4cb : 0x1e1613, roughness: 0.95 })
  );
  hair.position.y = 1.51;
  person.add(hair);

  const armGeometry = new THREE.CapsuleGeometry(0.07, 0.5, 4, 8);
  const arms: THREE.Group[] = [];
  for (const sign of [-1, 1]) {
    const armRoot = new THREE.Group();
    armRoot.position.set(sign * 0.28, 1.12, 0.04);
    const arm = new THREE.Mesh(armGeometry, cloth);
    arm.position.set(sign * 0.07, -0.27, 0);
    arm.rotation.z = sign * -0.24;
    armRoot.add(arm);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.082, 10, 8), skin);
    hand.position.set(sign * 0.09, -0.55, 0.03);
    armRoot.add(hand);
    person.add(armRoot);
    arms.push(armRoot);
  }
  person.userData.reachingArm = arms[0];
  return person;
}

function configureModel(model: Object3D, role: CharacterRole) {
  const bounds = new THREE.Box3().setFromObject(model);
  const size = bounds.getSize(new THREE.Vector3());
  const scale = 1.72 / Math.max(size.y, 0.01);
  model.scale.setScalar(scale);
  const center = bounds.getCenter(new THREE.Vector3());
  model.position.set(-center.x * scale, -bounds.min.y * scale, -center.z * scale);
  model.name = `character-${role}`;
}

const CAMERA_TARGETS: Record<CameraPreset, { pos: [number, number, number]; look: [number, number, number] }> = {
  overview: { pos: [0, 5.4, 6.9], look: [0, 0.35, 0] },
  overhead: { pos: [0, 7.6, 1.85], look: [0, 0.15, 0] },
  player: { pos: [0, 4.15, 5.25], look: [0, 0.25, -0.15] },
};

export function Pallanguzhi3DScene({
  pits,
  closed = Array(14).fill(false),
  playable = Array(14).fill(false),
  captured = [0, 0],
  leftRole,
  rightRole,
  activePit,
  handCount,
  moveStep,
  pasuPit = null,
  capturePit = null,
  recommendedPit = null,
  seedType = "manjadi",
  cameraPreset = "overview",
  turn = 0,
  winner = null,
  status = "playing",
  seat = 0,
  showCharacters = false,
  reducedMotion,
  onSelectPit,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pitSeedGroupsRef = useRef<THREE.Group[]>([]);
  const pitRingsRef = useRef<THREE.Mesh[]>([]);
  const pitHitMeshesRef = useRef<THREE.Mesh[]>([]);
  const pitClosedCapsRef = useRef<THREE.Mesh[]>([]);
  const captureStoreGroupsRef = useRef<THREE.Group[]>([]);
  const seedMaterialRef = useRef<THREE.MeshPhysicalMaterial | null>(null);
  const initialSeedTypeRef = useRef(seedType);
  const flyingSeedRef = useRef<{
    mesh: THREE.Mesh;
    from: THREE.Vector3;
    to: THREE.Vector3;
    start: number;
    duration: number;
    active: boolean;
  } | null>(null);
  const mixersRef = useRef<
    { mixer: AnimationMixer; actions: Map<string, AnimationAction>; idle?: AnimationAction }[]
  >([]);
  const actorRefs = useRef<Group[]>([]);
  const handOrbRef = useRef<THREE.Group | null>(null);
  const cameraGoalRef = useRef<{ pos: THREE.Vector3; look: THREE.Vector3 }>({
    pos: new THREE.Vector3(...CAMERA_TARGETS.overview.pos),
    look: new THREE.Vector3(...CAMERA_TARGETS.overview.look),
  });
  const currentLookRef = useRef<THREE.Vector3>(new THREE.Vector3(0, 0.35, 0));
  const hoverPitRef = useRef<number | null>(null);

  const propsRef = useRef({
    pits,
    closed,
    playable,
    activePit,
    pasuPit,
    capturePit,
    recommendedPit,
    reducedMotion,
    onSelectPit,
    turn,
    status,
    winner,
  });
  propsRef.current = {
    pits,
    closed,
    playable,
    activePit,
    pasuPit,
    capturePit,
    recommendedPit,
    reducedMotion,
    onSelectPit,
    turn,
    status,
    winner,
  };

  // Camera framing updates smoothly on preset or seat change
  useEffect(() => {
    const preset = CAMERA_TARGETS[cameraPreset] || CAMERA_TARGETS.overview;
    const zScale = showCharacters ? 1 : 0.72;
    const yScale = showCharacters ? 1 : 0.82;
    const zMirror = seat === 1 && cameraPreset === "player" ? -1 : 1;
    cameraGoalRef.current = {
      pos: new THREE.Vector3(preset.pos[0], preset.pos[1] * yScale, preset.pos[2] * zScale * zMirror),
      look: new THREE.Vector3(preset.look[0], preset.look[1] * yScale, preset.look[2] * zMirror),
    };
  }, [cameraPreset, seat, showCharacters]);

  // Build scene, board, pits, seed pool, and characters
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#1a0f0a");
    scene.fog = new THREE.Fog("#1a0f0a", 10, 22);

    const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 45);
    camera.position.copy(cameraGoalRef.current.pos);
    camera.lookAt(cameraGoalRef.current.look);

    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;

    // Warm Tamil courtyard / lamp lighting
    scene.add(new THREE.HemisphereLight(0xffe7c2, 0x2f1a11, 1.85));

    const keyLight = new THREE.DirectionalLight(0xffe1ad, 2.75);
    keyLight.position.set(-3.4, 7.2, 4.6);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 18;
    keyLight.shadow.camera.left = -4.5;
    keyLight.shadow.camera.right = 4.5;
    keyLight.shadow.camera.top = 4.5;
    keyLight.shadow.camera.bottom = -4.5;
    keyLight.shadow.bias = -0.0008;
    scene.add(keyLight);

    const lampFill = new THREE.PointLight(0xefa24d, 38, 12, 1.7);
    lampFill.position.set(3.8, 2.4, -1.6);
    scene.add(lampFill);

    const rimLight = new THREE.PointLight(0xffe0b2, 16, 12, 1.8);
    rimLight.position.set(-3.5, 2.8, -3.2);
    scene.add(rimLight);

    // Courtyard mat & floor
    const floorTex = createCourtyardFloorTexture();
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(12, 56),
      new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.94 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.04;
    floor.receiveShadow = true;
    scene.add(floor);

    // Woven sitting mats (paai) for both players
    const matMaterial = new THREE.MeshStandardMaterial({ color: 0x6b4b32, roughness: 0.95 });
    for (const zSign of [1, -1]) {
      const mat = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.025, 1.5), matMaterial);
      mat.position.set(0, -0.02, zSign * 2.05);
      mat.receiveShadow = true;
      scene.add(mat);
    }

    // Handcrafted sculpted teakwood Pallanguzhi board
    const { map: woodMap, bumpMap: woodBump } = createTeakWoodTextures();
    const tableGroup = new THREE.Group();
    tableGroup.position.y = 0.14;

    const teakMaterial = new THREE.MeshPhysicalMaterial({
      map: woodMap,
      bumpMap: woodBump,
      bumpScale: 0.012,
      roughness: 0.42,
      metalness: 0.04,
      clearcoat: 0.32,
      clearcoatRoughness: 0.28,
    });
    const brassMaterial = new THREE.MeshStandardMaterial({
      color: 0xd4a149,
      metalness: 0.82,
      roughness: 0.26,
    });
    const bowlMaterial = new THREE.MeshStandardMaterial({
      color: 0x26120b,
      roughness: 0.86,
      metalness: 0.02,
    });
    const closedLidMaterial = new THREE.MeshStandardMaterial({
      color: 0x633722,
      roughness: 0.55,
      metalness: 0.08,
    });

    const boardMesh = new THREE.Mesh(createPallanguzhiBoardGeometry(5.55, 2.08, 0.25), teakMaterial);
    boardMesh.castShadow = true;
    boardMesh.receiveShadow = true;
    tableGroup.add(boardMesh);

    // Center brass hinge seam & kolam medallion
    const seam = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.02, 1.98), brassMaterial);
    seam.position.y = 0.165;
    tableGroup.add(seam);

    const centerRing = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.012, 10, 28), brassMaterial);
    centerRing.rotation.x = Math.PI / 2;
    centerRing.position.y = 0.168;
    tableGroup.add(centerRing);

    const railLine = new THREE.Mesh(new THREE.BoxGeometry(4.55, 0.012, 0.024), brassMaterial);
    railLine.position.y = 0.165;
    tableGroup.add(railLine);

    // Brass hinge clasps on front and back edges
    for (const zEdge of [-1.05, 1.05]) {
      const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.09, 0.04), brassMaterial);
      clasp.position.set(0, 0.03, zEdge);
      tableGroup.add(clasp);
    }

    // 14 concave pits + selection glow rings + closed pit wooden caps + hitboxes + seed pools
    const bowlGeo = createPitBowlGeometry(0.255, 0.082);
    const ringGeo = new THREE.RingGeometry(0.255, 0.295, 28);
    const hitGeo = new THREE.CylinderGeometry(0.29, 0.29, 0.14, 18);
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });
    const lidGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.025, 24);
    const { geometry: seedGeo, material: seedMat } = createSeedGeometryAndMaterial(initialSeedTypeRef.current);
    seedMaterialRef.current = seedMat;

    const seedGroups: THREE.Group[] = [];
    const rings: THREE.Mesh[] = [];
    const hits: THREE.Mesh[] = [];
    const closedCaps: THREE.Mesh[] = [];

    for (let i = 0; i < 14; i++) {
      const worldPos = pitWorldPosition(i);
      const pitNode = new THREE.Group();
      pitNode.position.set(worldPos.x, 0.165, worldPos.z);

      const bowl = new THREE.Mesh(bowlGeo, bowlMaterial);
      bowl.receiveShadow = true;
      pitNode.add(bowl);

      const rim = new THREE.Mesh(
        new THREE.TorusGeometry(0.256, 0.012, 8, 28),
        new THREE.MeshStandardMaterial({ color: 0x8e5735, roughness: 0.45 })
      );
      rim.rotation.x = Math.PI / 2;
      rim.position.y = 0.005;
      pitNode.add(rim);

      const glowMat = new THREE.MeshBasicMaterial({
        color: 0xf2c66d,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0,
      });
      const glowRing = new THREE.Mesh(ringGeo, glowMat);
      glowRing.rotation.x = -Math.PI / 2;
      glowRing.position.y = 0.012;
      pitNode.add(glowRing);
      rings.push(glowRing);

      const lid = new THREE.Mesh(lidGeo, closedLidMaterial);
      lid.position.y = -0.01;
      lid.visible = false;
      pitNode.add(lid);
      closedCaps.push(lid);

      const hit = new THREE.Mesh(hitGeo, hitMat);
      hit.position.y = 0.03;
      hit.userData.pitIndex = i;
      pitNode.add(hit);
      hits.push(hit);

      // Up to 24 visible 3D seeds arranged naturally inside the concave pit bowl
      const seeds = new THREE.Group();
      for (let s = 0; s < 24; s++) {
        const seedMesh = new THREE.Mesh(seedGeo, seedMat);
        seedMesh.castShadow = true;
        const layer = Math.floor(s / 8);
        const slot = s % 8;
        const angle = slot * 2.39996 + layer * 0.8 + i * 0.5;
        const maxR = Math.max(0.05, 0.145 - layer * 0.03);
        const r = slot === 0 && layer === 0 ? 0 : Math.min(maxR, 0.045 + Math.sqrt(slot) * 0.042);
        seedMesh.position.set(
          Math.cos(angle) * r,
          -0.052 + layer * 0.034 + (slot % 2) * 0.006,
          Math.sin(angle) * r
        );
        seedMesh.rotation.set((s % 3) * 0.25, angle, ((s + i) % 3) * 0.2);
        seedMesh.visible = false;
        seeds.add(seedMesh);
      }
      pitNode.add(seeds);
      seedGroups.push(seeds);
      tableGroup.add(pitNode);
    }

    // Two brass capture bowls at the ends of the board (Store 0 & Store 1)
    const storeGroups: THREE.Group[] = [];
    for (const [sideIdx, xPos] of [
      [0, 3.25],
      [1, -3.25],
    ] as const) {
      const store = new THREE.Group();
      store.position.set(xPos, 0.06, sideIdx === 0 ? 0.35 : -0.35);
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.22, 0.14, 24), brassMaterial);
      cup.castShadow = true;
      cup.receiveShadow = true;
      store.add(cup);
      const cupInner = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.19, 0.02, 20), bowlMaterial);
      cupInner.position.y = 0.065;
      store.add(cupInner);

      const seeds = new THREE.Group();
      for (let s = 0; s < 35; s++) {
        const seedMesh = new THREE.Mesh(seedGeo, seedMat);
        const layer = Math.floor(s / 10);
        const angle = s * 2.39996;
        const r = (s % 10 === 0 ? 0 : 0.04 + Math.sqrt(s % 10) * 0.05) * (1 - layer * 0.12);
        seedMesh.position.set(Math.cos(angle) * r, 0.085 + layer * 0.028, Math.sin(angle) * r);
        seedMesh.visible = false;
        seeds.add(seedMesh);
      }
      store.add(seeds);
      storeGroups.push(seeds);
      tableGroup.add(store);
    }

    scene.add(tableGroup);
    pitSeedGroupsRef.current = seedGroups;
    pitRingsRef.current = rings;
    pitHitMeshesRef.current = hits;
    pitClosedCapsRef.current = closedCaps;
    captureStoreGroupsRef.current = storeGroups;

    // Animated hand-held seed cluster indicator + flying seed for arc transitions
    const handOrb = new THREE.Group();
    const orbRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.11, 0.015, 8, 24),
      new THREE.MeshBasicMaterial({ color: 0xf7d383, transparent: true, opacity: 0.85 })
    );
    orbRing.rotation.x = Math.PI / 2;
    handOrb.add(orbRing);
    for (let k = 0; k < 5; k++) {
      const m = new THREE.Mesh(seedGeo, seedMat);
      const a = (k * Math.PI * 2) / 5;
      m.position.set(Math.cos(a) * 0.045, 0.02, Math.sin(a) * 0.045);
      handOrb.add(m);
    }
    handOrb.visible = false;
    scene.add(handOrb);
    handOrbRef.current = handOrb;

    const flyingSeed = new THREE.Mesh(seedGeo, seedMat);
    flyingSeed.castShadow = true;
    flyingSeed.visible = false;
    scene.add(flyingSeed);
    flyingSeedRef.current = {
      mesh: flyingSeed,
      from: new THREE.Vector3(),
      to: new THREE.Vector3(),
      start: 0,
      duration: 240,
      active: false,
    };

    // Load 3D characters seated opposite each other (cached across mounts)
    const actors: Group[] = [];
    const mixers: { mixer: AnimationMixer; actions: Map<string, AnimationAction>; idle?: AnimationAction }[] = [];
    let disposed = false;

    const loadActor = (role: CharacterRole, side: 0 | 1) => {
      const actor = new THREE.Group();
      actor.position.set(0, 0, side === 0 ? 1.98 : -1.98);
      actor.rotation.y = side === 0 ? Math.PI : 0;
      scene.add(actor);
      actors[side] = actor;

      const fallback = makePlaceholder(role);
      actor.add(fallback);
      actor.userData.placeholderArm = fallback.userData.reachingArm;

      void loadCachedCharacter(role)
        .then((gltf) => {
          if (disposed || !actor.parent) return;
          actor.remove(fallback);
          const model = SkeletonUtils.clone(gltf.scene);
          configureModel(model, role);
          model.traverse((node) => {
            if ((node as THREE.Mesh).isMesh) {
              const mesh = node as THREE.Mesh;
              mesh.castShadow = true;
              mesh.receiveShadow = true;
            }
          });
          actor.add(model);

          const mixer = new THREE.AnimationMixer(model);
          const actions = new Map(gltf.animations.map((clip) => [clip.name, mixer.clipAction(clip)]));
          const idleClip =
            gltf.animations.find((clip) => clip.name === "Idle_Seated") ??
            gltf.animations.find((clip) => clip.name === "Idle_Standing") ??
            gltf.animations[0];
          const idle = idleClip ? mixer.clipAction(idleClip) : undefined;
          idle?.play();
          mixers[side] = { mixer, actions, idle };
        })
        .catch(() => {
          // Keep stylized placeholder if GLB fails to load
        });
    };

    if (showCharacters) {
      loadActor(leftRole, 0);
      loadActor(rightRole, 1);
    }
    mixersRef.current = mixers;
    actorRefs.current = actors;

    // Raycast interaction for clicking/tapping 3D pits directly
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();

    const pickPit = (clientX: number, clientY: number): number | null => {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return null;
      pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const intersects = raycaster.intersectObjects(pitHitMeshesRef.current, false);
      if (!intersects.length) return null;
      const idx = intersects[0].object.userData.pitIndex;
      return typeof idx === "number" ? idx : null;
    };

    const onPointerMove = (e: PointerEvent) => {
      const idx = pickPit(e.clientX, e.clientY);
      hoverPitRef.current = idx;
      const isPlayable = idx !== null && Boolean(propsRef.current.playable[idx]);
      canvas.style.cursor = isPlayable ? "pointer" : "default";
    };

    const onPointerDown = (e: PointerEvent) => {
      const idx = pickPit(e.clientX, e.clientY);
      if (idx !== null && propsRef.current.playable[idx]) {
        propsRef.current.onSelectPit?.(idx);
      }
    };

    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerdown", onPointerDown);

    const observer = new ResizeObserver(() => {
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    });
    observer.observe(canvas);

    let frame = 0;
    let previous = 0;

    const renderLoop = (time: number) => {
      frame = requestAnimationFrame(renderLoop);
      const delta = Math.min((time - previous) / 1000 || 0, 0.05);
      previous = time;

      for (const item of mixers) item?.mixer.update(delta);

      // Smooth camera interpolation
      const lerpAmt = propsRef.current.reducedMotion ? 1 : 0.08;
      camera.position.lerp(cameraGoalRef.current.pos, lerpAmt);
      currentLookRef.current.lerp(cameraGoalRef.current.look, lerpAmt);
      camera.lookAt(currentLookRef.current);

      // Update pit highlight rings (playable, hovered, active, pasu, capture, coach)
      const pulse = 0.55 + 0.35 * Math.sin(time * 0.005);
      pitRingsRef.current.forEach((ring, idx) => {
        const mat = ring.material as THREE.MeshBasicMaterial;
        const {
          playable: curPlay,
          activePit: curActive,
          pasuPit: curPasu,
          capturePit: curCap,
          recommendedPit: curRec,
        } = propsRef.current;

        if (curPasu === idx) {
          mat.color.setHex(0xffd166);
          mat.opacity = 0.95;
        } else if (curCap === idx) {
          mat.color.setHex(0x88b882);
          mat.opacity = 0.95;
        } else if (curActive === idx) {
          mat.color.setHex(0xffe7b3);
          mat.opacity = 0.9;
        } else if (curRec === idx) {
          mat.color.setHex(0xffe17d);
          mat.opacity = 0.6 + pulse * 0.4;
        } else if (curPlay[idx]) {
          mat.color.setHex(hoverPitRef.current === idx ? 0xfff0c2 : 0xdcb36e);
          mat.opacity = hoverPitRef.current === idx ? 0.92 : 0.45 + pulse * 0.35;
        } else {
          mat.opacity = 0;
        }
      });

      // Flying seed parabolic arc animation
      const fly = flyingSeedRef.current;
      if (fly && fly.active) {
        const tNorm = Math.min(1, (time - fly.start) / fly.duration);
        fly.mesh.position.lerpVectors(fly.from, fly.to, tNorm);
        fly.mesh.position.y += Math.sin(tNorm * Math.PI) * 0.42;
        if (tNorm >= 1) {
          fly.active = false;
          fly.mesh.visible = false;
        }
      }

      // Gentle breathing / fallback arm reach when not reduced-motion
      if (!propsRef.current.reducedMotion) {
        actors.forEach((actor, index) => {
          if (!actor) return;
          actor.position.y = Math.sin(time / 1100 + index * 2.1) * 0.012;
          const arm = actor.userData.placeholderArm as THREE.Group | undefined;
          const reachStarted = actor.userData.reachStarted as number | undefined;
          if (arm && reachStarted) {
            const progress = Math.min((time - reachStarted) / 260, 1);
            const eased = progress < 0.5 ? progress * 2 : (1 - progress) * 2;
            arm.rotation.x = THREE.MathUtils.lerp(-0.55, 0.85, eased);
            if (progress === 1) actor.userData.reachStarted = undefined;
          }
        });
      }

      renderer.render(scene, camera);
    };

    frame = requestAnimationFrame(renderLoop);

    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerdown", onPointerDown);
      observer.disconnect();
      for (const item of mixers) item?.mixer.stopAllAction();
      renderer.dispose();
      woodMap.dispose();
      woodBump.dispose();
      floorTex.dispose();
      scene.traverse((object) => {
        const mesh = object as THREE.Mesh;
        mesh.geometry?.dispose?.();
        if (Array.isArray(mesh.material)) mesh.material.forEach((m) => m.dispose());
        else mesh.material?.dispose?.();
      });
      pitSeedGroupsRef.current = [];
      pitRingsRef.current = [];
      pitHitMeshesRef.current = [];
      pitClosedCapsRef.current = [];
      captureStoreGroupsRef.current = [];
      seedMaterialRef.current = null;
      mixersRef.current = [];
      actorRefs.current = [];
    };
  }, [leftRole, rightRole, showCharacters]);

  // Update seed material instantaneously without reloading GLBs
  useEffect(() => {
    const mat = seedMaterialRef.current;
    if (!mat) return;
    if (seedType === "manjadi") {
      mat.color.setHex(0xc2201d);
      mat.roughness = 0.22;
      mat.clearcoat = 0.72;
    } else if (seedType === "cowrie") {
      mat.color.setHex(0xf4e4c4);
      mat.roughness = 0.3;
      mat.clearcoat = 0.5;
    } else {
      mat.color.setHex(0x4d2212);
      mat.roughness = 0.34;
      mat.clearcoat = 0.42;
    }
    mat.needsUpdate = true;
  }, [seedType]);

  // Update pit seed counts & closed caps
  useEffect(() => {
    pitSeedGroupsRef.current.forEach((group, index) => {
      const isClosed = Boolean(closed[index]);
      const count = isClosed ? 0 : Math.max(0, Math.min(24, pits[index] ?? 0));
      group.children.forEach((seed, seedIndex) => {
        seed.visible = seedIndex < count;
      });
    });
    pitClosedCapsRef.current.forEach((cap, index) => {
      cap.visible = Boolean(closed[index]);
    });
  }, [pits, closed]);

  // Update brass capture bowls
  useEffect(() => {
    captureStoreGroupsRef.current.forEach((group, sideIdx) => {
      const count = Math.max(0, Math.min(35, captured[sideIdx] ?? 0));
      group.children.forEach((seed, seedIndex) => {
        seed.visible = seedIndex < count;
      });
    });
  }, [captured]);

  // Trigger hand orb, flying seed arc, and character clip sequence per move step
  const prevActivePitRef = useRef<number | null>(null);
  useEffect(() => {
    const handOrb = handOrbRef.current;
    if (activePit === null || moveStep === null || moveStep === "limit") {
      if (handOrb) handOrb.visible = false;
      prevActivePitRef.current = null;
      return;
    }

    const pos = pitWorldPosition(activePit);
    if (handOrb && !reducedMotion) {
      handOrb.visible = handCount > 0;
      handOrb.position.set(pos.x, 0.72, pos.z);
    }

    // Launch parabolic seed drop arc from previous pit to current pit during sow
    if (moveStep === "sow" && !reducedMotion && prevActivePitRef.current !== null && flyingSeedRef.current) {
      const fromPos = pitWorldPosition(prevActivePitRef.current);
      fromPos.y = 0.68;
      const toPos = pos.clone();
      toPos.y = 0.25;
      flyingSeedRef.current.from.copy(fromPos);
      flyingSeedRef.current.to.copy(toPos);
      flyingSeedRef.current.start = performance.now();
      flyingSeedRef.current.duration = 145;
      flyingSeedRef.current.active = true;
      flyingSeedRef.current.mesh.visible = true;
    }
    prevActivePitRef.current = activePit;

    const actorSide: 0 | 1 = activePit < 7 ? 0 : 1;
    const actor = actorRefs.current[actorSide];
    const item = mixersRef.current[actorSide];
    if (!actor) return;
    actor.userData.reachStarted = performance.now();
    if (!item) return;

    const sequence =
      moveStep === "sow"
        ? ["SowSeed"]
        : moveStep === "pasu" || moveStep === "capture"
        ? ["PickSeed", "ReturnToRest"]
        : ["ReachToPit", "PickSeed"];
    let index = 0;
    let cancelled = false;
    let current: AnimationAction | undefined;

    const finishAction = (event: { action: AnimationAction }) => {
      if (!current || event.action !== current || cancelled) return;
      current.fadeOut(0.035);
      index += 1;
      playNext();
    };

    const playNext = () => {
      if (cancelled) return;
      const name = sequence[index];
      const next = name ? item.actions.get(name) : undefined;
      if (!next) {
        item.idle?.reset().fadeIn(0.06).play();
        return;
      }
      current = next;
      item.idle?.fadeOut(0.04);
      next.reset();
      next.timeScale = 3.2;
      next.setLoop(THREE.LoopOnce, 1);
      next.clampWhenFinished = true;
      next.fadeIn(0.04).play();
    };

    item.mixer.addEventListener("finished", finishAction);
    playNext();

    return () => {
      cancelled = true;
      item.mixer.removeEventListener("finished", finishAction);
      current?.stop();
    };
  }, [activePit, handCount, moveStep, reducedMotion]);

  // Victory / Defeat / WaitOpponent character poses
  useEffect(() => {
    if (status === "finished") {
      mixersRef.current.forEach((item, sideIdx) => {
        if (!item) return;
        const clipName = winner === null ? "WaitOpponent" : winner === sideIdx ? "Win_Seated" : "Loss_Seated";
        const action = item.actions.get(clipName);
        if (action) {
          item.idle?.fadeOut(0.15);
          action.reset().setLoop(THREE.LoopOnce, 1);
          action.clampWhenFinished = true;
          action.fadeIn(0.15).play();
        }
      });
      return;
    }

    if (status === "playing" && activePit === null) {
      mixersRef.current.forEach((item, sideIdx) => {
        if (!item) return;
        const waiting = sideIdx !== turn;
        const waitClip = item.actions.get("WaitOpponent");
        if (waiting && waitClip) {
          item.idle?.fadeOut(0.2);
          waitClip.reset().fadeIn(0.2).play();
        } else if (item.idle) {
          waitClip?.fadeOut(0.2);
          item.idle.reset().fadeIn(0.2).play();
        }
      });
    }
  }, [status, winner, turn, activePit]);

  return (
    <canvas
      ref={canvasRef}
      className="character-table-canvas"
      aria-label="Interactive 3D Pallanguzhi teakwood board with animated traditional players"
    />
  );
}
