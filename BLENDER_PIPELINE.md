# Web build → Blender: the extraction pipeline

Instead of rebuilding the scene by hand (which is what went wrong with the Unity attempt), this
lifts the **exact** scene out of the running app and rebuilds it in Blender. Same geometry, same
transforms, same colours, same proportions — because they are read from the app that already
looks right, not re-guessed.

## Status: working, and it has been run

The pipeline was executed end to end against the live build and produced:

| Artifact | Contents |
|---|---|
| `tools/scene-dump.json` | 2.4 MB export: 95 meshes, 5 lights, camera, 9 screen textures |
| `tools/scene-dump.blend` | 3.9 MB Blender scene: 95 mesh objects, 5 lights, 1 camera, 28 materials, 8 unique screen images (packed into the file), 20,133 vertices |
| `tools/scene-dump.png` | 1280×720 Cycles render from the recreated camera |
| `tools/scene-textures/` | The captured screens as PNG files (monitor, tablet page, procedure panel, icons) |

Measured scene bounds in Blender: **8.84 m × 7.44 m × 3.15 m** — which matches the room in the
app exactly (x ±4.42, z 0 → 3.15 m).

## Files

| File | Role |
|---|---|
| `tools/dump-scene.js` | Runs in the browser. Walks the live three.js scene and downloads `scene-dump.json` |
| `tools/scene-dump.json` | The exported scene |
| `tools/blender_import.py` | Rebuilds the scene inside Blender from that JSON, saves the `.blend`, renders a check image |
| `tools/scene-textures/` | Created on import: the captured tablet/panel/monitor screens as PNGs |

## 1. Dump the scene

1. Open the simulation in Chrome — `run-local.cmd`, the published site, or any served copy.
2. Press **F12** → **Console**.
3. Paste the whole of `tools/dump-scene.js` and press Enter.
4. `scene-dump.json` downloads. Move it next to `blender_import.py`.

The script applies the layout overrides (world-fixed tablet, lowered instruction panel) before
exporting, so the Blender scene always matches what you see even if the page predates a layout
change. Console summary:

```
[dump] wrote scene-dump.json {meshes: 95, parametric: 65, rawGeometry: 30,
                             texturedScreens: 9, lights: 5, bytes: 2453400}
```

## 2. Import into Blender

**Inside Blender:** Scripting tab → open `blender_import.py` → *Run Script*.
Reads `scene-dump.json` from the same folder, builds everything, saves `scene-dump.blend` and
renders `scene-dump.png`.

**Headless:**

```bash
blender --background --factory-startup --python blender_import.py -- scene-dump.json
```

Options: `--save path.blend`, `--render path.png`, `--no-save`, `--no-render`.

**Validate without Blender:**

```bash
python3 blender_import.py scene-dump.json --dry-run
```

Everything lands in one collection, `MedSim (from web build)`. The scene starts empty — Blender's
default cube, lamp and camera are deleted first so they cannot contaminate the import.

## 3. What comes across, and how

| Data | Handling |
|---|---|
| **Box, plane, sphere, cylinder, cone, torus, circle, ico-sphere** | Rebuilt as real parametric meshes from their constructor arguments — editable, with sane topology |
| **Rounded boxes** | Rebuilt as beveled cubes using the original width/height/depth/radius/segments |
| **Raw buffer geometry** | Rebuilt from vertex + index data, so nothing is dropped |
| **World transforms** | Baked per object exactly. three.js Y-up → Blender Z-up, so the room stands upright with the floor at Z ≈ 0 |
| **Materials** | Principled BSDF per distinct colour, sRGB → linear so colours do not wash out; roughness, metalness, opacity, emission carried over |
| **Screens** | Canvas textures saved as PNGs (named by content hash, so identical material names cannot overwrite each other) and applied as base colour *and* emission, since they are backlit UI |
| **Lights** | Hemisphere → wide soft sun; directional → sun aimed at the room; point → point lamp; spot → spot with cone angle, penumbra and cutoff |
| **Camera** | The app's camera: 65° vertical FOV, 0.05 / 60 m clip |

## 4. What does not come across

- **Behaviour.** No scoring, timers, interaction or scenario logic — geometry and materials only.
- **Dynamic screens.** Captured PNGs are a snapshot of that moment.
- **Vertex colours** are recorded in the dump but not yet wired into Blender materials.
- **UVs on parametric meshes** are Blender's defaults, not three.js's. Only matters if you
  re-texture them.
- **Lighting is approximate.** three.js tone-maps with its own exposure; Blender renders with
  Cycles and a Standard view transform. Position, colour and relative intensity are right; a
  perfectly identical exposure is not achievable, and the scene skews bluer than the app.
- **Hidden overlays are included but hidden.** 25 of the 95 meshes are switched off in the app
  (debrief screen, controller beams, scenario-specific props). They keep their exact transform but
  are imported with `hide_render` set, so they do not appear in renders — `DebriefScreen` and
  `ControllerBeam` are why the raw bounds dip to Z = −0.72.

## 5. Checking parity

| Object | Bounding box in the app (x, y, z metres) |
|---|---|
| Room | −4.42 … 4.42, −0.08 … 3.15, −5.92 … 1.52 |
| Patient | −0.39 … 0.38, 0.61 … 1.47, −3.20 … −1.12 |
| Procedure tray | 0.97 … 2.02, 0 … 1.38, −1.84 … −1.18 |
| Vitals monitor | −1.82 … 0.42, 0 … 2.01, −3.42 … −2.88 |

In Blender these become X, Z, −Y. The authoritative check is the printed report:

```
[blender] scene report {"meshObjects": 95, "lightObjects": 5, "cameras": 1, "materials": 28,
  "images": 10, "bounds": {"x": [-4.42, 4.42], "y": [-1.52, 5.92], "z": [-0.72, 3.15]},
  "sizeMeters": [8.84, 7.44, 3.87], "vertexTotal": 20133, ...}
```

A render from the recreated camera should put the tablet menu in front, the vitals monitor on the
wall behind, and the instruction panel to the left — the same composition as the browser.

## 6. Running headless on a bare Linux box

Blender needs a GPU/EGL context for EEVEE and Workbench, which a container usually lacks, so the
importer renders with **Cycles on the CPU** (32 samples, OIDN denoise, ~2 minutes at 1280×720).
If the binary cannot start at all, the missing X libraries can be unpacked locally without root:

```bash
# Debian/Ubuntu; package names from the distro's own index
apt-get download libxrender1 libxi6 libxfixes3 libsm6 libice6 libxkbcommon0   # or pull the .debs
for d in *.deb; do dpkg-deb -x "$d" ./prefix; done
export LD_LIBRARY_PATH=$PWD/prefix/usr/lib/x86_64-linux-gnu:$LD_LIBRARY_PATH
```

## 7. Using this as the asset-generation record

The point for the portfolio is showing *how* assets were made. With the scene in Blender:

1. Keep the extracted room, tray and panel; replace the hero props — injector, tourniquet,
   dressing, patient torso — with modelled versions.
2. Capture clay renders, wireframes and a before/after sheet (primitive → authored).
3. Record poly counts and the material sheet from Blender's statistics (the importer prints them).
4. Save the `.blend`; it is the artifact that documents the process, not just the result.

## 8. Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| `window.sim.app.scene not found` | Pasted before the app initialised, or wrong page | Wait for the room to render, paste again |
| `scene-dump.json` never downloads | Browser blocked the download | Allow downloads, or copy the JSON out of the console |
| Imported scene lies on its side | Transform applied outside the importer | Use the importer's matrix conversion; do not rotate manually |
| Colours washed out | sRGB treated as linear | The importer converts already — check nothing re-edited the material |
| A mesh is missing | Geometry type unknown **and** no vertex data | Re-dump with the current `dump-scene.js`, which always includes vertices |
| Render fails with `libEGL` | No GPU context for EEVEE/Workbench | The importer already uses Cycles CPU; do not force EEVEE |
