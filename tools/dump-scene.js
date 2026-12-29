/**
 * Scene dumper — exports the live simulation scene to `scene-dump.json`.
 *
 * WHY THIS EXISTS
 * ---------------
 * The build in dist/ is minified and has no exporter bundled, so nothing can be
 * "saved as glTF" from inside it. But the app exposes its objects on
 * `window.sim`, so the whole scene graph can be walked at runtime and written
 * out losslessly: geometry, world transforms, materials, lights and the canvas
 * textures behind the tablet, instruction panel and monitor.
 *
 * The result is fed to tools/blender_import.py, which rebuilds the scene in
 * Blender with the same proportions, positions and colours as the running app.
 *
 * HOW TO RUN
 *   1. Open the simulation in Chrome (locally: run-local.cmd).
 *   2. Open DevTools (F12) -> Console, paste this whole file, press Enter.
 *   3. `scene-dump.json` downloads. Put it next to blender_import.py.
 *
 * Nothing here modifies the app: it only reads and writes a file.
 */
(function dumpScene() {
  const sim = window.sim;
  if (!sim || !sim.app || !sim.app.scene) {
    console.error('[dump] window.sim.app.scene not found — open the simulation first.');
    return null;
  }

  const scene = sim.app.scene;
  scene.updateMatrixWorld(true);

  // Apply the layout overrides first so the export always matches what the player
  // actually sees (world-fixed tablet, lowered instruction panel), even if this
  // page was loaded before a layout change.
  const layoutShim = window.__medsimLayout;
  if (layoutShim && typeof layoutShim.apply === 'function') {
    try {
      layoutShim.apply();
      scene.updateMatrixWorld(true);
    } catch (err) {
      console.warn('[dump] layout override failed, exporting current positions', err);
    }
  }

  const r4 = (v) => Math.round(v * 1e4) / 1e4;
  const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? r4(v) : null);
  const hexOf = (c) => (c && typeof c.getHexString === 'function' ? '#' + c.getHexString() : null);

  /** Slash path from the scene root, so identical mesh names stay distinguishable. */
  function pathOf(object) {
    const parts = [];
    let node = object;
    while (node && node !== scene) {
      parts.unshift(node.name || node.type);
      node = node.parent;
    }
    return parts.join('/');
  }

  function materialData(material) {
    if (!material) return null;
    const data = {
      name: material.name || '',
      type: material.type,
      color: hexOf(material.color),
      emissive: hexOf(material.emissive),
      emissiveIntensity: num(material.emissiveIntensity),
      opacity: num(material.opacity),
      transparent: !!material.transparent,
      roughness: num(material.roughness),
      metalness: num(material.metalness),
      flatShading: !!material.flatShading,
      side: material.side,
      vertexColors: !!material.vertexColors,
      texture: null,
    };

    // The screens are CanvasTextures drawn at runtime; capture the pixels so the
    // tablet, instruction panel and monitor keep their artwork in Blender.
    const image = material.map && material.map.image;
    if (image && typeof image.toDataURL === 'function') {
      try {
        data.texture = {
          width: image.width,
          height: image.height,
          png: image.toDataURL('image/png'),
        };
      } catch (err) {
        data.texture = { error: String((err && err.message) || err) };
      }
    }
    return data;
  }

  const meshes = [];
  const lights = [];

  scene.traverse((object) => {
    if (object.isLight) {
      const e = object.matrixWorld.elements;
      lights.push({
        name: object.name || object.type,
        type: object.type,
        color: hexOf(object.color),
        intensity: num(object.intensity),
        position: [r4(e[12]), r4(e[13]), r4(e[14])],
        distance: num(object.distance),
        angle: num(object.angle),
        penumbra: num(object.penumbra),
        decay: num(object.decay),
        groundColor: object.groundColor ? hexOf(object.groundColor) : null,
        castShadow: !!object.castShadow,
      });
      return;
    }

    if (!object.isMesh) return;

    const geometry = object.geometry;
    const entry = {
      name: object.name || '',
      path: pathOf(object),
      visible: object.visible,
      matrixWorld: object.matrixWorld.elements.map(r4),
      material: Array.isArray(object.material)
        ? object.material.map(materialData)
        : materialData(object.material),
      geometry: {
        type: geometry.type,
        // Primitives keep their constructor arguments, which lets Blender build
        // real parametric meshes rather than frozen vertex soup.
        parameters: geometry.parameters ? JSON.parse(JSON.stringify(geometry.parameters)) : null,
      },
    };

    // Always include the raw vertices, even when constructor parameters exist:
    // a geometry type the importer has no builder for (e.g. RoundedBoxGeometry)
    // can then still be rebuilt exactly instead of being dropped.
    if (geometry.attributes && geometry.attributes.position) {
      entry.geometry.position = Array.from(geometry.attributes.position.array, r4);
      entry.geometry.index = geometry.index ? Array.from(geometry.index.array) : null;
      if (geometry.attributes.uv) entry.geometry.uv = Array.from(geometry.attributes.uv.array, r4);
      if (geometry.attributes.color) {
        entry.geometry.vertexColors = true;
        entry.geometry.color = Array.from(geometry.attributes.color.array, r4);
      }
    }

    meshes.push(entry);
  });

  const camera = sim.app.camera;
  const dump = {
    meta: {
      app: 'VR Medical Simulation',
      generator: 'tools/dump-scene.js',
      exportedAt: new Date().toISOString(),
      layoutForced: !!(layoutShim && typeof layoutShim.apply === 'function'),
      units: 'metres',
      handedness: 'three.js Y-up, right-handed (importer converts to Blender Z-up)',
      note: 'Transforms are world-space; geometry is in local space.',
    },
    scene: {
      background: hexOf(scene.background),
      fog: scene.fog ? { type: scene.fog.type, color: hexOf(scene.fog.color), near: num(scene.fog.near), far: num(scene.fog.far) } : null,
    },
    camera: camera
      ? {
          fov: num(camera.fov),
          near: num(camera.near),
          far: num(camera.far),
          matrixWorld: camera.matrixWorld.elements.map(r4),
        }
      : null,
    lights,
    meshes,
  };

  const blob = new Blob([JSON.stringify(dump)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'scene-dump.json';
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);

  const textured = meshes.filter((m) => {
    const list = Array.isArray(m.material) ? m.material : [m.material];
    return list.some((x) => x && x.texture && x.texture.png);
  }).length;

  const summary = {
    meshes: meshes.length,
    parametric: meshes.filter((m) => m.geometry.parameters).length,
    rawGeometry: meshes.filter((m) => !m.geometry.parameters).length,
    texturedScreens: textured,
    lights: lights.length,
    bytes: blob.size,
  };
  console.log('[dump] wrote scene-dump.json', summary);
  return summary;
})();
