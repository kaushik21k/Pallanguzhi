# Pallanguzhi character assets

## Character files in the game

The game now has three skinned GLB character prototypes in `public/characters/`:

- `male.glb`: adult man in a veshti, shirt and angavastram
- `female.glb`: adult woman in a silk sari, blouse, pallu and temple jewellery
- `ammachi.glb`: older woman in a traditional sari, with silver hair, glasses and jewellery

The robot opponent is named Ammachi. The profile gender selects the human character; the three models appear in the optional **View 3D players** scene. The 3D scene is an optional presentation layer: the existing Pixi board still handles input and the server remains authoritative for online moves.

These are custom, source-generated real-time prototypes, not photogrammetry scans or final photorealistic game characters. They have stylized smooth geometry, facial features, cloth layers, jewelry, articulated hands, a seated humanoid rig and authored animation clips. They provide working model files now and a base that an artist can refine. A high-end realistic likeness still needs a character artist to sculpt and retopologize the anatomy, create skin and woven-fabric texture sets, improve deformation weights, and review the regional clothing references.

## Editable source and rebuilding

The editable Blender scene is `artifacts/character-source/pallanguzhi_character_studio.blend`. The reproducible generator is `scripts/generate-pallanguzhi-characters.py`. Blender 5.3 or later is required. From the project folder, run:

```powershell
& "C:\Program Files\Blender Foundation\Blender 5.3\blender.exe" -b --factory-startup --python scripts/generate-pallanguzhi-characters.py
```

The script writes the three GLBs into `public/characters/` and saves the source scene. It uses no paid asset pack or external service. Do not replace the source scene with an Unreal project; the current game is a Next.js browser app and loads glTF/GLB through Three.js. To author higher-detail versions in Unreal, export one optimized glTF 2.0 binary per character using the same filenames.

## Scale, axes and rig

- Source characters are seated at a shared floor/support origin and modeled around 1.7–1.8 m standing scale before the seated pose. The browser loader normalizes the imported height to about 1.75 m and grounds the model.
- GLB output uses glTF's Y-up axis with the face pointing toward local +Z. The near player and far player are rotated to face each other across the board.
- Each file has one skinned mesh with separate material primitives and a humanoid skeleton for pelvis, spine, neck, head, upper/lower arms, hands, fingers, thighs and shins.
- Materials use embedded PBR colors. The procedural prototype does not yet include photoreal skin pore maps, scanned cloth weave, facial capture or simulated sari cloth.

## Included animation clips

Each character file contains these named 30 fps clips:

| Clip | Current prototype action |
| --- | --- |
| `Idle_Seated` | Small breathing and head movement loop |
| `WaitOpponent` | Small attentive head movement |
| `ReachToPit` | Hand reaches toward the board |
| `PickSeed` | Thumb and index fingers close around a seed |
| `SowSeed` | Hand moves forward and releases a seed |
| `ReturnToRest` | Arm returns to the resting pose |
| `Win_Seated` | Small seated celebration |
| `Loss_Seated` | Gentle head acknowledgement |

When the optional 3D scene is open, pickup and relay events play `ReachToPit` then `PickSeed`; sow events play `SowSeed`. The seed display reads the same move-animation state as the existing board. These clips are procedural rig keyframes, not motion-capture performances. The existing game skips move animations when reduced motion is enabled or animation speed is set to skip.

## Art refinement checklist

1. Confirm Tamil Nadu and household-specific veshti, sari, blouse, border, jewelry and hair references with a regional art reviewer.
2. Refine anatomy and facial proportions; use consenting actors or properly licensed references if a scanned likeness is desired.
3. Sculpt folds and facial detail, retopologize for a web/mobile budget, bake normal/roughness/color maps and preserve clear palms and individual fingers.
4. Improve skinning around shoulders, elbows, wrists, thumb-index pinch, sari drape and seated legs; add LODs and texture compression.
5. Replace the generated clips with reviewed animation or cleaned motion capture for reaching, pinching one seed, sowing, return-to-rest, waiting and reactions.
6. Export each rig with its animation clips embedded in the matching `.glb`, test both seats and narrow screens, and keep each character below about 8 MB where quality allows.

## Local and Vercel setup

The three GLBs are already in `public/characters/`, so Next.js serves them as static files; no Supabase schema change or separate Unreal runtime is needed. Run `npm run typecheck` and `npm run build`, then start the game, start a local/AI match and enable **View 3D players**. Check each role, face direction, scale, fingers, seed display and the browser console. Commit the GLBs with the web source and deploy the same Next.js app to Vercel.
