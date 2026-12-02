"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";
import {
  createPallanguzhiBoardGeometry,
  createPitBowlGeometry,
  createSeedGeometryAndMaterial,
  createTeakWoodTextures,
} from "@/components/three/wood-materials";

/** Lightweight, lazy-loaded 3D Pallanguzhi board centerpiece for the Landing Hero. */
export function HeroBoardShowcase() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const scene = new THREE.Scene();

    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 30);
    camera.position.set(0, 3.85, 4.95);
    camera.lookAt(0, 0, 0);

    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;

    scene.add(new THREE.HemisphereLight(0xffe9c7, 0x2d1810, 1.9));
    const key = new THREE.DirectionalLight(0xffdca3, 2.8);
    key.position.set(-3, 6, 4);
    scene.add(key);
    const warmRim = new THREE.PointLight(0xe59b43, 24, 12);
    warmRim.position.set(3.5, 2.5, -2.5);
    scene.add(warmRim);

    const { map: woodMap, bumpMap: woodBump } = createTeakWoodTextures();
    const teakMat = new THREE.MeshPhysicalMaterial({
      map: woodMap,
      bumpMap: woodBump,
      bumpScale: 0.012,
      roughness: 0.4,
      clearcoat: 0.36,
      clearcoatRoughness: 0.24,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xd9a74e,
      metalness: 0.84,
      roughness: 0.24,
    });
    const bowlMat = new THREE.MeshStandardMaterial({ color: 0x24110b, roughness: 0.88 });
    const { geometry: seedGeo, material: seedMat } = createSeedGeometryAndMaterial("manjadi");

    const boardGroup = new THREE.Group();
    const board = new THREE.Mesh(createPallanguzhiBoardGeometry(5.3, 1.98, 0.24), teakMat);
    boardGroup.add(board);

    const seam = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.02, 1.88), brassMat);
    seam.position.y = 0.155;
    boardGroup.add(seam);

    const rail = new THREE.Mesh(new THREE.BoxGeometry(4.35, 0.012, 0.022), brassMat);
    rail.position.y = 0.155;
    boardGroup.add(rail);

    const medallion = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.012, 10, 28), brassMat);
    medallion.rotation.x = Math.PI / 2;
    medallion.position.y = 0.158;
    boardGroup.add(medallion);

    const bowlGeo = createPitBowlGeometry(0.245, 0.08);
    for (let row = 0; row < 2; row++) {
      for (let col = 0; col < 7; col++) {
        const pit = new THREE.Group();
        pit.position.set((col - 3) * 0.65, 0.155, row === 0 ? 0.47 : -0.47);
        pit.add(new THREE.Mesh(bowlGeo, bowlMat));

        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.246, 0.01, 8, 24), brassMat);
        rim.rotation.x = Math.PI / 2;
        rim.position.y = 0.004;
        pit.add(rim);

        for (let s = 0; s < 5; s++) {
          const seed = new THREE.Mesh(seedGeo, seedMat);
          const angle = s * 2.399 + col * 0.5;
          const r = s === 0 ? 0 : 0.068;
          seed.position.set(Math.cos(angle) * r, -0.045 + (s % 2) * 0.012, Math.sin(angle) * r);
          pit.add(seed);
        }
        boardGroup.add(pit);
      }
    }

    boardGroup.rotation.set(0.16, -0.26, 0.04);
    scene.add(boardGroup);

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
    const animate = (t: number) => {
      frame = requestAnimationFrame(animate);
      if (!reduce) {
        boardGroup.rotation.y = -0.26 + Math.sin(t * 0.00055) * 0.18;
        boardGroup.position.y = Math.sin(t * 0.0012) * 0.06;
      }
      renderer.render(scene, camera);
    };
    frame = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      renderer.dispose();
      woodMap.dispose();
      woodBump.dispose();
      scene.traverse((obj) => {
        const m = obj as THREE.Mesh;
        m.geometry?.dispose?.();
        if (Array.isArray(m.material)) m.material.forEach((mat) => mat.dispose());
        else m.material?.dispose?.();
      });
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="w-full h-[280px] sm:h-[360px] lg:h-[410px] block"
      aria-label="3D carved teakwood Pallanguzhi board showcase"
    />
  );
}
