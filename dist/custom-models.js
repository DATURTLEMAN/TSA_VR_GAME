/**
 * Custom 3D models for the simulation.
 *
 * The GLBs in ./models/ were converted from the supplied Gaussian-splat PLY files
 * (splat surface -> triangle mesh, per-vertex colour). This script loads them at
 * runtime and swaps them into the app without a rebuild:
 *
 *   - tray tools : the procedural tool mesh is hidden, the GLB mesh takes its place
 *                  inside the same tool.group, scaled/centred to the procedural size.
 *                  The EpiPen scan stands upright in its compartment (the app's
 *                  tray pose lays it flat): it rests on its orange needle-cap end,
 *                  blue release end up, and the placed pose on the thigh (built from
 *                  the tool's home rotation) stands with the needle end down.
 *   - tool tray  : the procedural ToolTray mesh is hidden and replaced, and a flat
 *                  liner with visible divider walls is added (tool compartments).
 *                  A solid white rim plate closes the gaps and holes of the scanned
 *                  tray top: the open channel around the compartments, the ragged
 *                  slots and the oval cut-outs in the rim and both handles.
 *   - hospital bed: models/hospital bed.glb (clean modern bed made by
 *                  tools/make_clean_bed.py: white head/foot boards with pale
 *                  blue-grey recessed panels and oval handle cut-outs, pale
 *                  mattress with a white sheet, raised head cushion, soft pillow,
 *                  wire side rails, slate deck, steel frame, base with corner
 *                  bumpers, casters with dark tyres and orange brake pedals) is
 *                  put back, in place of the room's built-in bed. It is stretched
 *                  to 2.21 m along its length (head end fixed at z=-3.23) so the
 *                  patient's feet lie fully on the mattress, clear of the footboard.
 *   - patient     : models/Body.glb + models/head.glb (two scans of the same
 *                  person, kept in proportion) replace the procedural patient.
 *                  The head is attached to the chin-lift pivot, so the airway
 *                  scenario tilt moves it; scenario targets move onto the body.
 *   - corner props: the back-right corner of the room gets the scanned models:
 *                  models/tv.glb (white rolling cabinet) with models/cabinet.glb
 *                  (screen on a stand) on top, models/oxygentubes.glb next to it,
 *                  models/chair thing.glb and models/stool.glb in the back. The
 *                  room's built-in corner cart, monitor, gas bottles, hose, chair
 *                  and stool are removed.
 *   - right wall: models/door.glb and models/vent.glb (vent above the door),
 *                  models/stand.glb (wire rack), models/cablinet.glb (wall cabinet)
 *                  replace the room's built-in door, open shelf with boxes and wall
 *                  cabinet.
 *   - left side and back wall: the scans replace the room's built-in props at the
 *                  same spots: models/clock.glb (wall clock), models/cabinet above
 *                  sink.glb (the scan is the sink counter with basin, tap and base
 *                  cabinet, not a wall cabinet), models/trashcan.glb,
 *                  models/rollingtray.glb (cart), models/object_0.glb (potted plant
 *                  in the back corner) and models/object_0 (4).glb (first-aid
 *                  cabinet on the back wall). The built-in clock, sink counter,
 *                  bin, cart, plant and first-aid sign are removed; the wall
 *                  cabinet above the sink has no scan and is modelled instead
 *                  (models/wall cabinet.glb, see walls below).
 *   - ceiling + infusion stand: models/main celing light.glb (jointed ceiling lamp)
 *                  replaces the built-in lamp above the bed and is the light source
 *                  now: its own glass diffuser glows, and the room's surgical
 *                  spotlight and a wide fill spot aimed straight down sit just
 *                  under that diffuser, so light leaves the lamp model only (the
 *                  old point light at the lamp head lit the ceiling right above
 *                  the lamp and is replaced by the downward fill spot);
 *                  models/other celing lights.glb (one rectangular light panel) is
 *                  placed at the room's four ceiling panel lights, and
 *                  models/puoch thing with water.glb (infusion stand with pumps)
 *                  replaces the built-in IV pole beside the bed. The IV line tube
 *                  to the patient stays; its free end is bent onto the scanned
 *                  patient's fore-arm.
 *   - light + shadows: the sun shines in through the window on the back wall (a
 *                  warm directional light with a shadow-only wall mask that keeps
 *                  the glazed opening, frame bars, mullion and transom open), the
 *                  ceiling lamp spot casts shadows as well, and the renderer's
 *                  shadow map is on: the bed, patient, tray, tools and props cast
 *                  real shadows and the room receives them. The old flat contact
 *                  shadow decals and the fake floor shadow ray are switched off.
 *   - screens      : the patient monitor (the vitals screen on the drip-stand arm)
 *                  is aligned right under the scenario panel that shows the next
 *                  steps: same centre x/z, same turn toward the player, housing
 *                  just below the panel mount (see alignMonitorUnderPanel).
 *   - walls       : the room's built-in flat-colour walls are replaced by painted
 *                  scan-style models (tools/make_scan_walls.py, one mesh + 1024
 *                  paint texture each, like the scans): models/walls back.glb,
 *                  walls left.glb, walls right.glb, walls front.glb (painted
 *                  upper wall with stains and grime, wipe-clean wainscot sheet
 *                  with seams, skirting and dado rail as real profiles, sockets,
 *                  light switch, hand-gel dispenser; the back wall carries the
 *                  white window frame and sill, the front wall a panel radiator,
 *                  a patient whiteboard and a paper notice), models/window view.glb
 *                  (window glass with a daylight view, glowing), models/bed head
 *                  unit.glb (service trunking over the bed: gas outlets, sockets,
 *                  status display, nurse call) and models/wall cabinet.glb (the
 *                  two-door wall cabinet above the sink). Their built-in
 *                  triangles are removed from the room mesh first.
 *
 * A small glTF-binary reader is included because the bundle has no GLTFLoader. It
 * creates three.js geometry using the classes the app itself already uses, and
 * reads embedded base-colour textures (UV + PNG/JPEG) for the patient scans.
 */
(function () {
  'use strict';

  // model file -> tray tool id (same base names the user supplied, plus .glb)
  var TOOL_MODELS = [
    // EpiPen: rotated 180deg about X so the upright pen stands on its orange needle
    // end (the raw scan has the orange end at +Y); see standUpEpipen
    { file: 'epipen.glb', id: 'epipen', rot: [Math.PI, 0, 0] },
    { file: 'tourniquet.glb', id: 'tourniquet', rot: [0, Math.PI / 2, 0] },
    { file: 'ET tube.glb', id: 'airway' },
    { file: 'chest needle.glb', id: 'chestNeedle' },
    { file: 'chest tube.glb', id: 'chestTube', rot: [0, Math.PI / 2, 0] },
    { file: 'suction.glb', id: 'suction', rot: [0, Math.PI / 2, 0] },
    { file: 'neck tube.glb', id: 'neckTube', rot: [Math.PI / 2, 0, 0] },
    { file: 'IV catheter.glb', id: 'ivCatheter' },
    { file: 'flush.glb', id: 'flush' },
    { file: 'dressing.glb', id: 'dressing', rot: [-Math.PI / 2, 0, 0] },
    { file: 'swab.glb', id: 'swab' },
    { file: 'anesthetic.glb', id: 'anesthetic', rot: [Math.PI / 2, 0, 0] },
    { file: 'scalpel.glb', id: 'scalpel' },
    { file: 'foreceps.glb', id: 'forceps' },
    { file: 'needle driver.glb', id: 'needleDriver', rot: [-Math.PI / 2, 0, 0] },
  ];
  var TRAY_FILE = 'tools tray.glb';
  var BED_FILE = 'hospital bed.glb';
  var BODY_FILE = 'Body.glb';
  var HEAD_FILE = 'head.glb';
  var MODEL_DIR = './models/';

  // Instrument tray insert (local to tray.group): flat liner + raised divider walls
  // that make a grid of compartments, one per tool. Offsets relative to tray centre.
  var TRAY_FLOOR = 0.922;   // top of the liner (world Y)
  var TRAY_TOP = 0.962;     // top of the divider walls (above the tray rim, 0.951)
  var TRAY_X0 = -0.50, TRAY_X1 = 0.50, TRAY_Z0 = -0.29, TRAY_Z1 = 0.41;
  var TRAY_HALF_X = 0.66, TRAY_HALF_Z = 0.47;   // whole tray footprint around tray.group origin
  var WALL_T = 0.006;       // half thickness of a divider wall
  var TRAY_ROWS = [
    { z0: -0.29, z1: -0.11, cols: [{ x0: -0.50, x1: -0.25, tool: 'chestNeedle' }, { x0: -0.25, x1: 0.09, tool: 'airway' }, { x0: 0.09, x1: 0.50, tool: 'epipen' }] },
    { z0: -0.11, z1: 0.10, cols: [{ x0: -0.50, x1: -0.24, tool: 'neckTube' }, { x0: -0.24, x1: 0.09, tool: 'anesthetic' }, { x0: 0.09, x1: 0.50, tool: 'needleDriver' }] },
    { z0: 0.10, z1: 0.26, cols: [{ x0: -0.50, x1: -0.24, tool: 'suction' }, { x0: -0.24, x1: 0.01, tool: 'chestTube' }, { x0: 0.01, x1: 0.22, tool: 'flush' }, { x0: 0.22, x1: 0.50, tool: 'ivCatheter' }] },
    { z0: 0.26, z1: 0.41, cols: [{ x0: -0.50, x1: -0.28, tool: 'scalpel' }, { x0: -0.28, x1: -0.08, tool: 'tourniquet' }, { x0: -0.08, x1: 0.10, tool: 'forceps' }, { x0: 0.10, x1: 0.27, tool: 'swab' }, { x0: 0.27, x1: 0.50, tool: 'dressing' }] },
  ];

  var status = { loaded: [], failed: [], notes: {} };
  window.__customModels = status;

  function report(text) {
    var el = document.getElementById('custom-models-status');
    if (!el) {
      el = document.createElement('pre');
      el.id = 'custom-models-status';
      el.style.display = 'none';
      document.body.appendChild(el);
    }
    el.textContent = text;
  }
  function flush() {
    var lines = ['loaded: ' + status.loaded.join(', '), 'failed: ' + status.failed.join(', '), JSON.stringify(status.notes)];
    report(lines.join('\n'));
  }

  function pickConstructors(scene) {
    var proto = {};
    scene.traverse(function (o) {
      if (o.geometry && o.geometry.index && !proto.IndexAttr) {
        // Plain BufferAttribute (keeps Uint32Array indices). A typed i.e. Float32BufferAttribute
        // would turn indices into floats and WebGL refuses to draw them.
        proto.IndexAttr = o.geometry.index.constructor;
      }
      if (!proto.Mesh && o.isMesh && o.geometry && o.geometry.attributes && o.geometry.attributes.position) {
        proto.Mesh = o.constructor;
        proto.Geo = o.geometry.constructor;
        proto.Attr = o.geometry.attributes.position.constructor;
      }
      if (!proto.Mat && o.isMesh && o.material && o.material.vertexColors && o.material.type !== 'MeshBasicMaterial') {
        proto.Mat = o.material.constructor;
      }
      if (!proto.BestMat && o.isMesh && o.material && (o.material.type === 'MeshPhongMaterial' || o.material.type === 'MeshStandardMaterial')) {
        // per-pixel lighting reads smoother than the flat Lambert material
        proto.BestMat = o.material.constructor;
        proto.BestMatType = o.material.type;
      }
      if (o.geometry && o.geometry.type === 'CylinderGeometry' && !proto.Cyl) proto.Cyl = o.geometry.constructor;
      if (o.geometry && o.geometry.type === 'RoundedBoxGeometry' && !proto.RBox) proto.RBox = o.geometry.constructor;
      if (o.geometry && o.geometry.type === 'BoxGeometry' && !proto.BoxGeo) proto.BoxGeo = o.geometry.constructor;
      if (!proto.Tex && o.material && o.material.map && o.material.map.constructor) proto.Tex = o.material.map.constructor;
      if (!proto.Vec3 && o.position) proto.Vec3 = o.position.constructor;
    });
    return proto;
  }

  function parseGLB(buffer) {
    var dv = new DataView(buffer);
    if (dv.getUint32(0, true) !== 0x46546c67) throw new Error('not a GLB file');
    if (dv.getUint32(8, true) !== buffer.byteLength) throw new Error('cut-off GLB (' + buffer.byteLength + ' of ' + dv.getUint32(8, true) + ' bytes)');
    var jsonLen = dv.getUint32(12, true);
    var jsonText = '';
    var bytes = new Uint8Array(buffer, 20, jsonLen);
    for (var i = 0; i < bytes.length; i++) jsonText += String.fromCharCode(bytes[i]);
    var json = JSON.parse(jsonText);
    var binStart = 20 + jsonLen + 8;
    var prim = json.meshes[0].primitives[0];
    var a = prim.attributes;

    function accessor(index, expectedType) {
      var acc = json.accessors[index];
      var bv = json.bufferViews[acc.bufferView];
      var comps = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[acc.type];
      var Ctor = acc.componentType === 5126 ? Float32Array : acc.componentType === 5125 ? Uint32Array : acc.componentType === 5123 ? Uint16Array : Uint8Array;
      var offset = binStart + (bv.byteOffset || 0) + (acc.byteOffset || 0);
      var arr = new Ctor(buffer, offset, acc.count * comps);
      var out = new Ctor(acc.count * comps);
      out.set(arr);
      return { array: out, comps: comps, count: acc.count, className: expectedType };
    }

    var position = accessor(a.POSITION, 'position');
    var normal = a.NORMAL !== undefined ? accessor(a.NORMAL, 'normal') : null;
    var uv = a.TEXCOORD_0 !== undefined ? accessor(a.TEXCOORD_0, 'uv') : null;
    var color = a.COLOR_0 !== undefined ? accessor(a.COLOR_0, 'color') : null;
    var indices = accessor(prim.indices, 'index');
    // embedded base-colour image (PNG/JPEG bytes) for textured models
    var image = null;
    if (uv && json.images && json.images.length) {
      var texDef = (json.textures && json.textures[0]) || { source: 0 };
      var imgDef = json.images[texDef.source || 0];
      if (imgDef && imgDef.bufferView !== undefined) {
        var ibv = json.bufferViews[imgDef.bufferView];
        var start = binStart + (ibv.byteOffset || 0);
        image = { bytes: new Uint8Array(buffer.slice(start, start + ibv.byteLength)), mime: imgDef.mimeType || 'image/png' };
      }
    }
    return { position: position, normal: normal, uv: uv, color: color, indices: indices, image: image };
  }

  function bboxOfPositions(array) {
    var min = [Infinity, Infinity, Infinity];
    var max = [-Infinity, -Infinity, -Infinity];
    for (var i = 0; i < array.length; i += 3) {
      for (var k = 0; k < 3; k++) {
        var v = array[i + k];
        if (v < min[k]) min[k] = v;
        if (v > max[k]) max[k] = v;
      }
    }
    return { min: min, max: max };
  }

  // Local-space bounding box of a group's direct procedural children.
  function bboxOfGroup(group, proto) {
    group.updateMatrixWorld(true);
    var box = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };
    group.children.forEach(function (child) {
      if (!child.isMesh && !child.geometry) return;
      var mesh = child.isMesh ? child : null;
      if (!mesh || !mesh.geometry || !mesh.geometry.attributes || !mesh.geometry.attributes.position) return;
      var g = mesh.geometry;
      if (!g.boundingBox) g.computeBoundingBox();
      var bb = g.boundingBox;
      if (!bb) return;
      mesh.updateMatrix();
      var m = mesh.matrix.elements;
      var corners = [
        [bb.min.x, bb.min.y, bb.min.z], [bb.max.x, bb.min.y, bb.min.z],
        [bb.min.x, bb.max.y, bb.min.z], [bb.max.x, bb.max.y, bb.min.z],
        [bb.min.x, bb.min.y, bb.max.z], [bb.max.x, bb.min.y, bb.max.z],
        [bb.min.x, bb.max.y, bb.max.z], [bb.max.x, bb.max.y, bb.max.z],
      ];
      corners.forEach(function (c) {
        var x = m[0] * c[0] + m[4] * c[1] + m[8] * c[2] + m[12];
        var y = m[1] * c[0] + m[5] * c[1] + m[9] * c[2] + m[13];
        var z = m[2] * c[0] + m[6] * c[1] + m[10] * c[2] + m[14];
        var p = [x, y, z];
        for (var k = 0; k < 3; k++) {
          if (p[k] < box.min[k]) box.min[k] = p[k];
          if (p[k] > box.max[k]) box.max[k] = p[k];
        }
      });
    });
    return box;
  }

  // Embedded image bytes -> canvas texture (flipY off: glTF UV origin is top-left).
  function makeImageTexture(image, proto) {
    return new Promise(function (resolve, reject) {
      if (!proto.Tex) { resolve(null); return; }
      var blob = new Blob([image.bytes], { type: image.mime });
      var url = URL.createObjectURL(blob);
      var img = new Image();
      img.onload = function () {
        try {
          var canvas = document.createElement('canvas');
          canvas.width = img.naturalWidth || img.width;
          canvas.height = img.naturalHeight || img.height;
          canvas.getContext('2d').drawImage(img, 0, 0);
          var tex = new proto.Tex(canvas);
          tex.flipY = false;
          if ('colorSpace' in tex) tex.colorSpace = 'srgb';
          tex.needsUpdate = true;
          URL.revokeObjectURL(url);
          resolve(tex);
        } catch (e) {
          URL.revokeObjectURL(url);
          reject(e);
        }
      };
      img.onerror = function () {
        URL.revokeObjectURL(url);
        reject(new Error('texture image failed'));
      };
      img.src = url;
    });
  }

  // Download a GLB, retrying a failed transfer (up to 3 tries, 250 ms apart). All
  // models load at once at boot, and an occasional transient network error must not
  // leave a model missing for the rest of the session.
  function fetchGLB(url, tries) {
    function retry(e) {
      if (tries <= 1) throw e;
      return new Promise(function (res) { setTimeout(res, 250); }).then(function () { return fetchGLB(url, tries - 1); });
    }
    return fetch(url).catch(retry).then(function (r) {
      if (!r.ok) throw new Error('http ' + r.status);
      return r.arrayBuffer().catch(retry);
    });
  }

  function loadGLB(url, proto, tries) {
    tries = tries || 3;
    return fetchGLB(url, 3).then(function (buffer) {
      var data;
      try { data = parseGLB(buffer); } catch (e) {
        // cut-off or damaged transfer: download again instead of losing the model
        if (tries <= 1) throw e;
        return new Promise(function (res) { setTimeout(res, 300); }).then(function () { return loadGLB(url, proto, tries - 1); });
      }
      return (data.image ? makeImageTexture(data.image, proto) : Promise.resolve(null)).then(function (tex) {
        var geo = new proto.Geo();
        geo.setAttribute('position', new proto.Attr(data.position.array, 3));
        if (data.normal) geo.setAttribute('normal', new proto.Attr(data.normal.array, 3));
        if (data.uv) geo.setAttribute('uv', new proto.Attr(data.uv.array, 2));
        if (data.color) {
          var colors = data.color.array;
          if (data.color.comps === 4) {
            var rgb = new Float32Array(data.color.count * 3);
            for (var i = 0; i < data.color.count; i++) {
              rgb[i * 3] = colors[i * 4];
              rgb[i * 3 + 1] = colors[i * 4 + 1];
              rgb[i * 3 + 2] = colors[i * 4 + 2];
            }
            colors = rgb;
          }
          geo.setAttribute('color', new proto.Attr(colors, 3));
        }
        geo.setIndex(new (proto.IndexAttr || proto.Attr)(data.indices.array, 1));
        if (!data.normal) geo.computeVertexNormals();
        geo.computeBoundingBox();
        geo.computeBoundingSphere();

        var anyMaterial = null;
        var mesh = new proto.Mesh(geo, null);
        var MatCtor = proto.BestMat || proto.Mat;
        if (MatCtor) {
          var textured = !!(tex && data.uv);
          anyMaterial = new MatCtor({ vertexColors: !textured, color: 0xffffff, flatShading: false, side: 2 });
          anyMaterial.vertexColors = !textured;
          anyMaterial.flatShading = false;
          anyMaterial.side = 2;
          if (textured) {
            anyMaterial.map = tex;
            anyMaterial.color.setHex(0xffffff);
          }
          if (proto.BestMatType === 'MeshPhongMaterial') {
            // soft, smooth plastic sheen
            anyMaterial.shininess = 34;
            if (anyMaterial.specular) anyMaterial.specular.setHex(0x2a2a2a);
          } else {
            anyMaterial.roughness = textured ? 0.72 : 0.5;
            anyMaterial.metalness = 0.0;
          }
          // bypass tone mapping so the baked colours stay saturated
          anyMaterial.toneMapped = false;
          anyMaterial.needsUpdate = true;
        }
        mesh.material = anyMaterial;
        mesh.castShadow = false;
        mesh.receiveShadow = false;
        mesh.frustumCulled = true;
        mesh.name = 'Model:' + url.split('/').pop().replace('.glb', '');
        var bb = bboxOfPositions(data.position.array);
        mesh.userData.modelBox = bb;
        mesh.userData.textured = !!(anyMaterial && anyMaterial.map);
        return mesh;
      });
    });
  }

  // Split an indexed mesh along the plane y = yCut (mesh local coords, standing
  // space). Triangles that cross the plane are clipped; the new cut vertices get
  // interpolated positions and UVs, so both parts share a clean edge and join
  // without a seam while the mesh is in its rest pose.
  function splitGeometryY(geo, yCut) {
    var pa = geo.attributes.position.array;
    var ua = geo.attributes.uv ? geo.attributes.uv.array : null;
    var ia = geo.index.array;
    var out = { above: { p: [], u: [], i: [] }, below: { p: [], u: [], i: [] } };
    var maps = { above: {}, below: {} };
    function addVert(side, pos, uv) {
      var o = out[side];
      o.p.push(pos[0], pos[1], pos[2]);
      if (ua) o.u.push(uv ? uv[0] : 0, uv ? uv[1] : 0);
      return o.p.length / 3 - 1;
    }
    function vert(side, idx) {
      var m = maps[side];
      if (m[idx] === undefined) {
        var uv = ua ? [ua[idx * 2], ua[idx * 2 + 1]] : null;
        m[idx] = addVert(side, [pa[idx * 3], pa[idx * 3 + 1], pa[idx * 3 + 2]], uv);
      }
      return m[idx];
    }
    function emitTri(side, A, B, C) {
      var ids = [A, B, C].map(function (v) {
        if (v.i !== undefined) return vert(side, v.i);
        return addVert(side, v.p, v.u);
      });
      out[side].i.push(ids[0], ids[1], ids[2]);
    }
    function clip(poly, keepAbove) {
      var res = [];
      for (var a = 0; a < poly.length; a++) {
        var A = poly[a], B = poly[(a + 1) % poly.length];
        var da = keepAbove ? A.p[1] - yCut : yCut - A.p[1];
        var db = keepAbove ? B.p[1] - yCut : yCut - B.p[1];
        if (da >= -1e-9) res.push(A);
        if ((da > 1e-9 && db < -1e-9) || (da < -1e-9 && db > 1e-9)) {
          var t = da / (da - db);
          res.push({
            p: [A.p[0] + (B.p[0] - A.p[0]) * t, yCut, A.p[2] + (B.p[2] - A.p[2]) * t],
            u: [A.u[0] + (B.u[0] - A.u[0]) * t, A.u[1] + (B.u[1] - A.u[1]) * t],
          });
        }
      }
      return res;
    }
    for (var t = 0; t < ia.length; t += 3) {
      var P = [ia[t], ia[t + 1], ia[t + 2]].map(function (k) {
        return { i: k, p: [pa[k * 3], pa[k * 3 + 1], pa[k * 3 + 2]], u: ua ? [ua[k * 2], ua[k * 2 + 1]] : [0, 0] };
      });
      var up = 0, dn = 0;
      for (var j = 0; j < 3; j++) { if (P[j].p[1] > yCut) up++; else dn++; }
      if (dn === 0) { emitTri('above', P[0], P[1], P[2]); continue; }
      if (up === 0) { emitTri('below', P[0], P[1], P[2]); continue; }
      ['above', 'below'].forEach(function (side) {
        var poly = clip(P, side === 'above');
        for (var k = 2; k < poly.length; k++) emitTri(side, poly[0], poly[k - 1], poly[k]);
      });
    }
    function build(side) {
      var o = out[side];
      var g = new protoGeo();
      g.setAttribute('position', new protoAttr(new Float32Array(o.p), 3));
      if (ua) g.setAttribute('uv', new protoAttr(new Float32Array(o.u), 2));
      g.setIndex(new protoIdx(new Uint32Array(o.i), 1));
      g.computeVertexNormals();
      g.computeBoundingBox();
      g.computeBoundingSphere();
      return g;
    }
    // constructors of the geometry/attributes this app already uses
    var protoGeo = geo.constructor;
    var protoAttr = geo.attributes.position.constructor;
    var protoIdx = geo.index.constructor;
    return { above: build('above'), below: build('below'), tris: [out.above.i.length / 3, out.below.i.length / 3] };
  }

  // Bounding box of the model after its rotation is applied (scale 1, no offset).
  function rotatedModelBox(mesh) {
    mesh.updateMatrix();
    var mb = mesh.userData.modelBox;
    var m = mesh.matrix.elements;
    var box = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };
    var corners = [
      [mb.min[0], mb.min[1], mb.min[2]], [mb.max[0], mb.min[1], mb.min[2]],
      [mb.min[0], mb.max[1], mb.min[2]], [mb.max[0], mb.max[1], mb.min[2]],
      [mb.min[0], mb.min[1], mb.max[2]], [mb.max[0], mb.min[1], mb.max[2]],
      [mb.min[0], mb.max[1], mb.max[2]], [mb.max[0], mb.max[1], mb.max[2]],
    ];
    corners.forEach(function (c) {
      var p = [
        m[0] * c[0] + m[4] * c[1] + m[8] * c[2] + m[12],
        m[1] * c[0] + m[5] * c[1] + m[9] * c[2] + m[13],
        m[2] * c[0] + m[6] * c[1] + m[10] * c[2] + m[14],
      ];
      for (var k = 0; k < 3; k++) {
        if (p[k] < box.min[k]) box.min[k] = p[k];
        if (p[k] > box.max[k]) box.max[k] = p[k];
      }
    });
    return box;
  }

  // Fit a loaded model (mesh whose geometry is in its own local space) into a target
  // local-space box: uniform scale from the largest dimension, centre aligned.
  function fitInto(mesh, targetBox, rot) {
    if (rot) mesh.rotation.set(rot[0], rot[1], rot[2]);
    var rb = rotatedModelBox(mesh);
    var msize = [rb.max[0] - rb.min[0], rb.max[1] - rb.min[1], rb.max[2] - rb.min[2]];
    var mctr = [(rb.max[0] + rb.min[0]) / 2, (rb.max[1] + rb.min[1]) / 2, (rb.max[2] + rb.min[2]) / 2];
    var tsize = [targetBox.max[0] - targetBox.min[0], targetBox.max[1] - targetBox.min[1], targetBox.max[2] - targetBox.min[2]];
    var tctr = [(targetBox.max[0] + targetBox.min[0]) / 2, (targetBox.max[1] + targetBox.min[1]) / 2, (targetBox.max[2] + targetBox.min[2]) / 2];
    var scale = Math.max(tsize[0], tsize[1], tsize[2]) / Math.max(msize[0], msize[1], msize[2]);
    mesh.scale.setScalar(scale);
    mesh.position.set(tctr[0] - mctr[0] * scale, tctr[1] - mctr[1] * scale, tctr[2] - mctr[2] * scale);
    return { scale: scale, size: msize.map(function (v) { return v * scale; }), target: tsize };
  }

  // Place a tool model so that, seen in the TRAY frame, it has orientation `rot`,
  // uniform scale `s`, is centred on the tool group's origin (X/Z) and its lowest
  // point sits at the group origin plane (y = 0). Tool groups carry their own
  // procedural rotation, so the model transform is converted into group space.
  function placeModelFlat(model, group, rot, s, proto) {
    var QC = group.quaternion.constructor;
    var VC = proto.Vec3 || group.position.constructor;
    var gq = new QC().copy(group.quaternion).invert();
    var r = rot || [0, 0, 0];
    // desired tray-frame orientation = extra rotation * the tool group's own rotation
    // (the raw GLB axes already match the procedural tool frame, e.g. long axis = Y)
    var qW = new QC().setFromAxisAngle(new VC(1, 0, 0), r[0]);
    qW.multiply(new QC().setFromAxisAngle(new VC(0, 1, 0), r[1]));
    qW.multiply(new QC().setFromAxisAngle(new VC(0, 0, 1), r[2]));
    var qd = qW.multiply(new QC().copy(group.quaternion));
    // tray-frame box of the rotated, scaled raw model around the origin
    var mb = model.userData.modelBox, v = new VC(), mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
    for (var i = 0; i < 8; i++) {
      v.set(i & 1 ? mb.max[0] : mb.min[0], i & 2 ? mb.max[1] : mb.min[1], i & 4 ? mb.max[2] : mb.min[2]);
      v.applyQuaternion(qd).multiplyScalar(s);
      if (v.x < mn[0]) mn[0] = v.x; if (v.x > mx[0]) mx[0] = v.x;
      if (v.y < mn[1]) mn[1] = v.y; if (v.y > mx[1]) mx[1] = v.y;
      if (v.z < mn[2]) mn[2] = v.z; if (v.z > mx[2]) mx[2] = v.z;
    }
    var p = new VC(-(mn[0] + mx[0]) / 2, -mn[1], -(mn[2] + mx[2]) / 2);
    p.applyQuaternion(gq);
    model.quaternion.copy(gq).multiply(qd);
    model.scale.setScalar(s);
    model.position.copy(p);
    model.updateMatrix();
    return { size: [mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]], min: mn, max: mx };
  }

  // The app's tray pose for the EpiPen lies flat (home rotation Z 90deg). Stand it
  // upright: clear the home rotation so the scan's long axis is vertical; with the
  // TOOL_MODELS flip (X 180deg) the pen rests on its orange needle-cap end, blue
  // release end up. The placed pose on the thigh is built from the same home
  // rotation (updateSites), so the pen also stands on the thigh with the needle end
  // down after the anaphylaxis injection hold. While the pen is held in the hand,
  // artifact-highlight.js stands it upright too (needle end down, and on the thigh
  // when it is held over the thigh target). Call before the tool GLBs load:
  // placeModelFlat fits the scan to the group rotation, and artifact-highlight.js
  // builds the hover ring and pad from homeQuaternion.
  function standUpEpipen(tray) {
    var tool = tray && tray.toolsById && tray.toolsById.get('epipen');
    if (!tool || !tool.homeQuaternion) return false;
    tool.homeQuaternion.set(0, 0, 0, 1);
    if (tool.group) tool.group.quaternion.copy(tool.homeQuaternion);
    return true;
  }

  // Put every tool in its own compartment (see TRAY_ROWS); its base rests on the liner.
  function respaceTools(tray) {
    if (!tray || !tray.toolsById) return;
    TRAY_ROWS.forEach(function (row) {
      row.cols.forEach(function (col) {
        var tool = tray.toolsById.get(col.tool);
        if (!tool || !tool.homePosition) return;
        var home = tool.homePosition;
        home.x = (col.x0 + col.x1) / 2;
        home.z = (row.z0 + row.z1) / 2;
        home.y = TRAY_FLOOR + 0.003;
        if (tool.group) tool.group.position.copy(home);
      });
    });
  }

  function srgbToLinear(hex) {
    function f(c) { return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }
    return [f(((hex >> 16) & 255) / 255), f(((hex >> 8) & 255) / 255), f((hex & 255) / 255)];
  }

  // Tray insert mesh: light liner plate, distinctly darker divider walls and a solid
  // white rim plate that fills the top of the scanned tray around the compartments.
  function makeTrayInsert(proto) {
    var pos = [], nrm = [], col = [], idx = [];
    function face(pts, c) {
      var u = [pts[1][0] - pts[0][0], pts[1][1] - pts[0][1], pts[1][2] - pts[0][2]];
      var v = [pts[2][0] - pts[0][0], pts[2][1] - pts[0][1], pts[2][2] - pts[0][2]];
      var n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      var l = Math.sqrt(n[0] * n[0] + n[1] * n[1] + n[2] * n[2]) || 1;
      n = [n[0] / l, n[1] / l, n[2] / l];
      var base = pos.length / 3;
      pts.forEach(function (p) { pos.push(p[0], p[1], p[2]); nrm.push(n[0], n[1], n[2]); col.push(c[0], c[1], c[2]); });
      for (var i = 1; i < pts.length - 1; i++) idx.push(base, base + i, base + i + 1);
    }
    function box(x0, x1, y0, y1, z0, z1, cTop, cSide) {
      face([[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], cTop);
      face([[x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [x0, y0, z0]], cSide);
      face([[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]], cSide);
      face([[x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [x1, y0, z0]], cSide);
      face([[x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [x0, y0, z1]], cSide);
    }
    var cLinerTop = srgbToLinear(0xf3f6f8), cLinerSide = srgbToLinear(0xedf1f4);
    var cWallTop = srgbToLinear(0x5d8aa3), cWallSide = srgbToLinear(0x48758d);
    // plain white outer rim/edges of the tray
    var cFrame = srgbToLinear(0xf7f9fa), cFrameSide = srgbToLinear(0xf1f4f6);
    // liner plate (top at TRAY_FLOOR, skirt down into the tray)
    box(TRAY_X0, TRAY_X1, TRAY_FLOOR - 0.10, TRAY_FLOOR, TRAY_Z0, TRAY_Z1, cLinerTop, cLinerSide);
    // outer border walls
    var bTop = 0.958;
    box(TRAY_X0, TRAY_X0 + 2 * WALL_T, TRAY_FLOOR - 0.01, bTop, TRAY_Z0, TRAY_Z1, cFrame, cFrameSide);
    box(TRAY_X1 - 2 * WALL_T, TRAY_X1, TRAY_FLOOR - 0.01, bTop, TRAY_Z0, TRAY_Z1, cFrame, cFrameSide);
    box(TRAY_X0, TRAY_X1, TRAY_FLOOR - 0.01, bTop, TRAY_Z0, TRAY_Z0 + 2 * WALL_T, cFrame, cFrameSide);
    box(TRAY_X0, TRAY_X1, TRAY_FLOOR - 0.01, bTop, TRAY_Z1 - 2 * WALL_T, TRAY_Z1, cFrame, cFrameSide);
    // divider walls between neighbouring compartments in each row
    TRAY_ROWS.forEach(function (row) {
      for (var i = 0; i < row.cols.length - 1; i++) {
        var x = row.cols[i].x1;
        box(x - WALL_T, x + WALL_T, TRAY_FLOOR - 0.002, TRAY_TOP, row.z0, row.z1, cWallTop, cWallSide);
      }
    });
    // divider walls between rows
    for (var r = 0; r < TRAY_ROWS.length - 1; r++) {
      var z = TRAY_ROWS[r].z1;
      box(TRAY_X0, TRAY_X1, TRAY_FLOOR - 0.002, TRAY_TOP, z - WALL_T, z + WALL_T, cWallTop, cWallSide);
    }
    // Solid white rim plate: the scanned tray (models/tools tray.glb) leaves an open
    // channel around the compartment box, ragged slots along the rim and oval
    // cut-outs in the rim and both handles, so the top shows see-through gaps. The
    // plate closes all of them: its top is flush with the outer border walls (bTop)
    // and its outline follows the scanned tray top - a rounded rectangle (corner
    // radii measured on the scan) plus the two side handle tabs. Its inner edge is
    // the outer face of the border walls, so it meets the compartment box without
    // a seam. Tray-local coordinates (the tray group sits at (1.5, 0, -1.5)).
    (function rimPlate() {
      var top = bTop, bot = 0.90;
      var ox0 = -0.585, ox1 = 0.567, oz0 = -0.372, oz1 = 0.470;
      var ix0 = TRAY_X0, ix1 = TRAY_X1, iz0 = TRAY_Z0, iz1 = TRAY_Z1;
      var icx = (ix0 + ix1) / 2, icz = (iz0 + iz1) / 2, hx = (ix1 - ix0) / 2, hz = (iz1 - iz0) / 2;
      function arc(cx, cz, r, a0, a1, n) {
        var pts = [];
        for (var i = 0; i <= n; i++) { var a = a0 + (a1 - a0) * i / n; pts.push([cx + r * Math.cos(a), cz + r * Math.sin(a)]); }
        return pts;
      }
      // inner point: where the ray from the inner rectangle centre through `p` meets
      // the inner rectangle (the outer face of the border walls)
      function inner(p) {
        var dx = p[0] - icx, dz = p[1] - icz;
        var s = 1 / Math.max(Math.abs(dx) / hx, Math.abs(dz) / hz);
        return [icx + dx * s, icz + dz * s];
      }
      // outer contour, counter-clockwise seen with +X right and +Z up: left edge ->
      // back-left corner -> back edge -> back-right corner -> right edge ->
      // front-right corner -> front edge -> front-left corner. Straight edges are
      // the spans between the corner arcs.
      var loop = []
        .concat(arc(ox0 + 0.09, oz0 + 0.09, 0.09, Math.PI, Math.PI * 1.5, 4))
        .concat(arc(ox1 - 0.10, oz0 + 0.10, 0.10, Math.PI * 1.5, Math.PI * 2, 4))
        .concat(arc(ox1 - 0.13, oz1 - 0.13, 0.13, 0, Math.PI * 0.5, 4))
        .concat(arc(ox0 + 0.11, oz1 - 0.11, 0.11, Math.PI * 0.5, Math.PI, 4));
      for (var i = 0; i < loop.length; i++) {
        var P = loop[i], Q = loop[(i + 1) % loop.length];
        var Pi = inner(P), Qi = inner(Q);
        face([[Pi[0], top, Pi[1]], [Qi[0], top, Qi[1]], [Q[0], top, Q[1]], [P[0], top, P[1]]], cFrame);
        face([[P[0], bot, P[1]], [P[0], top, P[1]], [Q[0], top, Q[1]], [Q[0], bot, Q[1]]], cFrameSide);
      }
      // side handle tabs: rounded on the outer side, the inner end runs into the
      // rim body. The points run counter-clockwise (seen with +Z up): the top face
      // is fanned in reverse order so its normal is +Y; side walls cover every
      // edge except the two hidden inner ones at the rim body.
      function tab(x0, x1, z0, z1, r, left) {
        var pts;
        if (left) {
          pts = arc(x0 + r, z1 - r, r, Math.PI * 0.5, Math.PI, 3)
            .concat(arc(x0 + r, z0 + r, r, Math.PI, Math.PI * 1.5, 3))
            .concat([[x1, z0], [x1, z1]]);
        } else {
          pts = arc(x1 - r, z0 + r, r, Math.PI * 1.5, Math.PI * 2, 3)
            .concat(arc(x1 - r, z1 - r, r, 0, Math.PI * 0.5, 3))
            .concat([[x0, z1], [x0, z0]]);
        }
        face(pts.slice().reverse().map(function (p) { return [p[0], top, p[1]]; }), cFrame);
        for (var i = 0; i < pts.length - 2; i++) {
          var P = pts[i], Q = pts[i + 1];
          face([[P[0], bot, P[1]], [P[0], top, P[1]], [Q[0], top, Q[1]], [Q[0], bot, Q[1]]], cFrameSide);
        }
      }
      tab(-0.662, -0.55, -0.158, 0.194, 0.045, true);
      tab(0.55, 0.662, -0.150, 0.182, 0.040, false);
    })();
    var geo = new proto.Geo();
    geo.setAttribute('position', new proto.Attr(new Float32Array(pos), 3));
    geo.setAttribute('normal', new proto.Attr(new Float32Array(nrm), 3));
    geo.setAttribute('color', new proto.Attr(new Float32Array(col), 3));
    geo.setIndex(new (proto.IndexAttr || proto.Attr)(new Uint32Array(idx), 1));
    geo.computeBoundingSphere();
    var mesh = new proto.Mesh(geo, null);
    var MatCtor = proto.BestMat || proto.Mat;
    if (MatCtor) {
      var mat = new MatCtor({ vertexColors: true, color: 0xffffff, flatShading: false, side: 2 });
      mat.vertexColors = true; mat.side = 2; mat.toneMapped = false;
      if (proto.BestMatType === 'MeshPhongMaterial') { mat.shininess = 22; if (mat.specular) mat.specular.setHex(0x202020); }
      else { mat.roughness = 0.55; mat.metalness = 0.0; }
      mat.needsUpdate = true;
      mesh.material = mat;
    }
    mesh.name = 'TrayInsert';
    mesh.frustumCulled = true;
    return mesh;
  }

  // Strip triangles from a merged room mesh: drop every triangle whose centroid lies
  // inside box [x0, x1, y0, y1, z0, z1] and, when a colour palette is given, whose
  // three vertex colours (linear-space hex, after rethemeRoom) are all in it.
  function stripRoomTris(app, proto, name, box, palette) {
    var mesh = app.scene.getObjectByName(name);
    if (!mesh || !mesh.geometry || !mesh.geometry.index) return 0;
    var g = mesh.geometry, pa = g.attributes.position.array, ca = g.attributes.color ? g.attributes.color.array : null, ia = g.index.array;
    function hx(k) {
      return ((Math.round(ca[k * 3] * 255) << 16) | (Math.round(ca[k * 3 + 1] * 255) << 8) | Math.round(ca[k * 3 + 2] * 255)).toString(16);
    }
    var kept = [], removed = 0;
    for (var i = 0; i < ia.length; i += 3) {
      var a = ia[i], b = ia[i + 1], c = ia[i + 2];
      var cx = (pa[a * 3] + pa[b * 3] + pa[c * 3]) / 3;
      var cy = (pa[a * 3 + 1] + pa[b * 3 + 1] + pa[c * 3 + 1]) / 3;
      var cz = (pa[a * 3 + 2] + pa[b * 3 + 2] + pa[c * 3 + 2]) / 3;
      var hit = cx > box[0] && cx < box[1] && cy > box[2] && cy < box[3] && cz > box[4] && cz < box[5];
      if (hit && palette) hit = !!ca && !!palette[hx(a)] && !!palette[hx(b)] && !!palette[hx(c)];
      if (hit) { removed++; continue; }
      kept.push(a, b, c);
    }
    if (removed) {
      g.setIndex(new (proto.IndexAttr || proto.Attr)(new Uint32Array(kept), 1));
      if (g.computeBoundingSphere) g.computeBoundingSphere();
      if (g.computeBoundingBox) g.computeBoundingBox();
    }
    return removed;
  }

  // Remove the room's built-in bed from the merged MedicalRoom:lit geometry: only the
  // triangles inside the old bed volume that use the old bed's vertex colours (metal,
  // darkMetal, bedFrame, mattress after rethemeRoom). No other colour is listed: the
  // IV line tube (rethemed 0xd3d2c4) also crosses this box and must stay.
  var BED_STRIP_BOX = [-0.68, 0.68, -0.03, 1.42, -3.45, -0.98];
  function stripOldBed(app, proto) {
    var mesh = app.scene.getObjectByName('MedicalRoom:lit');
    if (!mesh || !mesh.geometry || !mesh.geometry.index || !mesh.geometry.attributes.color) return null;
    var pal = {};
    ['626563', '282a2a', '191917', 'd9d5c7'].forEach(function (h) { pal[h] = 1; });
    var removed = stripRoomTris(app, proto, 'MedicalRoom:lit', BED_STRIP_BOX, pal);
    return { removed: removed, left: mesh.geometry.index.count / 3 };
  }

  // Room-mesh triangles cut where the scanned props take the place of the built-in
  // ones. One row per strip pass: [note key, mesh, box [x0, x1, y0, y1, z0, z1],
  // palette]. A null palette strips every triangle with its centroid in the box; a
  // palette strips only triangles whose three vertex colours (rethemed linear hex)
  // are all in it, so wall finish that shares the box stays (wainscot, trims, floor
  // border, ruler strips, light switch, poster board, wall strip behind the sign).
  //   corner: cart, monitor, gas bottles and hose start; rest of the O2 hose
  //           (0x98988f); built-in chair and rolling stool
  //   right wall: door (frame, leaf, glass, handle), open shelf with boxes, wall
  //           cabinet; glow glass of the door and of the wall cabinet
  //   left / back: clock, sink run (base cabinet, top, backsplash, doors, handles,
  //           basin, tap), bin, rolling cart with boxes, plant; first-aid sign
  //           (board, green cross) and its three text lines (kept apart so the
  //           wall trim strip at x = -3 behind the board is not touched). The wall
  //           cabinet above the sink is left for stripOldWalls (scanned-style
  //           walls), which removes it with the rest of the wall finish
  //   ceiling: lamp above the bed (arm, head; glow disc); the four light panels
  //           (frames, glow faces) - the ceiling vent grille is outside all boxes
  //   beside the bed: infusion stand (palette: base, casters, pole, hanger, bag,
  //           label); the IV line tube and drip chamber stay
  var STRIPS = [
    ['cornerLit', 'MedicalRoom:lit', [2.19, 3.09, 0.03, 1.46, -3.84, -3.04], null],
    ['cornerGlow', 'MedicalRoom:glow', [2.19, 3.09, 0.03, 1.46, -3.84, -3.04], null],
    ['hose', 'MedicalRoom:lit', [0.10, 2.50, 0.78, 1.15, -3.40, -2.78], { '98988f': 1 }],
    ['chairStool', 'MedicalRoom:lit', [2.14, 3.16, 0.02, 1.02, -5.28, -4.28], null],
    ['door', 'MedicalRoom:lit', [4.05, 4.33, -0.01, 2.30, -0.12, 1.05], { '191917': 1, '626563': 1, 'c7c5b9': 1, 'fff8e5': 1 }],
    ['doorGlow', 'MedicalRoom:glow', [4.05, 4.33, -0.01, 2.30, -0.12, 1.05], null],
    ['shelf', 'MedicalRoom:lit', [3.78, 4.32, -0.01, 1.95, -2.0, -0.72], { '626563': 1, 'c7c5b9': 1, 'ddd9cb': 1, 'fff8e5': 1 }],
    ['wallCab', 'MedicalRoom:lit', [3.90, 4.30, 1.50, 2.30, -3.86, -2.14], { '626563': 1, 'c7c5b9': 1 }],
    ['wallCabGlow', 'MedicalRoom:glow', [3.90, 4.30, 1.50, 2.30, -3.86, -2.14], null],
    ['clock', 'MedicalRoom:lit', [-4.28, -4.17, 2.02, 2.38, -0.88, -0.52], null],
    ['sink', 'MedicalRoom:lit', [-4.33, -3.60, -0.02, 1.26, -4.05, -1.35], { '626563': 1, 'c7c5b9': 1, 'ddd9cb': 1, '2d2f2d': 1 }],
    ['bin', 'MedicalRoom:lit', [-3.75, -3.25, -0.02, 0.52, 0.25, 0.75], null],
    ['cart', 'MedicalRoom:lit', [-3.15, -2.55, -0.02, 0.94, -1.30, -0.70], null],
    ['plant', 'MedicalRoom:lit', [-4.02, -3.43, -0.02, 0.95, -5.47, -4.86], null],
    ['firstAid', 'MedicalRoom:lit', [-3.08, -2.12, 1.76, 2.44, -5.78, -5.69], { 'fff8e5': 1, '486144': 1 }],
    ['firstAidText', 'MedicalRoom:lit', [-2.76, -2.40, 1.99, 2.29, -5.74, -5.70], { '5f625e': 1 }],
    ['mainLight', 'MedicalRoom:lit', [-0.46, 0.46, 2.40, 3.07, -2.92, -1.68], null],
    ['mainLightGlow', 'MedicalRoom:glow', [-0.46, 0.46, 2.40, 3.07, -2.92, -1.68], null],
    ['infusion', 'MedicalRoom:lit', [0.25, 1.42, 0.0, 1.90, -3.46, -1.98], { '12110e': 1, '191917': 1, '626563': 1, 'fff8e5': 1 }],
    ['infusionBag', 'MedicalRoom:glow', [0.25, 1.42, 0.0, 1.90, -3.46, -1.98], null],
  ];
  // Ceiling light panels: same four spots as the built-in panels (centre x / z).
  var PANEL_SPOTS = [{ x: -2.1, z: -4.4 }, { x: -2.1, z: -1.6 }, { x: 2.1, z: -4.4 }, { x: 2.1, z: -1.6 }];
  var PANEL_GLOW = 0.62;   // self-illumination of the panel diffuser texture (0..1)
  var LAMP_GLOW = 1.45;    // self-illumination of the ceiling lamp diffuser (scan texture, linear factor)
  PANEL_SPOTS.forEach(function (s, i) {
    var b = [s.x - 0.92, s.x + 0.92, 2.99, 3.09, s.z - 0.37, s.z + 0.37];
    STRIPS.push(['panel' + (i + 1), 'MedicalRoom:lit', b, null]);
    STRIPS.push(['panel' + (i + 1) + 'Glow', 'MedicalRoom:glow', b, null]);
  });
  function stripProps(app, proto) {
    var out = {};
    STRIPS.forEach(function (s) { out[s[0]] = stripRoomTris(app, proto, s[1], s[2], s[3]); });
    return out;
  }

  // ---------------------------------------------------------------------------
  // Scanned-style walls. The room's built-in walls were flat-colour boxes. They
  // are replaced by the models made by tools/make_scan_walls.py - one mesh with a
  // 1024x1024 paint texture each, like the scans:
  //   walls back/left/right/front.glb : wall finish of one side, in room
  //       coordinates (painted upper wall with stains and grime, wipe-clean
  //       wainscot sheet with panel seams and scuffs, skirting and dado rail as
  //       real profiles, sockets, light switch, hand-gel dispenser; the back wall
  //       carries the white uPVC window frame, mullions, transom and sill; the
  //       front wall carries a panel radiator, a patient whiteboard and a notice)
  //   window view.glb : the window glass (daylight view); it glows like the light
  //       panels, so it reads as a bright window
  //   bed head unit.glb : the service trunking above the bed (gas outlets,
  //       sockets, status display, nurse call plate)
  //   wall cabinet.glb : the two-door wall cabinet above the sink
  // All of them are already in room coordinates, so they are added at the origin.
  var WALL_MODELS = [
    { name: 'back', file: 'walls back.glb' },
    { name: 'left', file: 'walls left.glb' },
    { name: 'right', file: 'walls right.glb' },
    { name: 'front', file: 'walls front.glb' },
    { name: 'window', file: 'window view.glb', glow: 0.55 },
    { name: 'bedHead', file: 'bed head unit.glb' },
    { name: 'cabinet', file: 'wall cabinet.glb' },
  ];

  // Vertex-colour keys (linear-space hex, after rethemeRoom) of the triangles of a
  // room mesh whose centroid lies in box [x0, x1, y0, y1, z0, z1]. Each wall zone
  // probes its colours from the built-in geometry before that zone is stripped, so
  // the palettes always match the room's current colours.
  function colourKeysIn(mesh, box) {
    var keys = {};
    if (!mesh || !mesh.geometry || !mesh.geometry.index || !mesh.geometry.attributes.color) return keys;
    var g = mesh.geometry, pa = g.attributes.position.array, ca = g.attributes.color.array, ia = g.index.array;
    function hx(k) {
      return ((Math.round(ca[k * 3] * 255) << 16) | (Math.round(ca[k * 3 + 1] * 255) << 8) | Math.round(ca[k * 3 + 2] * 255)).toString(16);
    }
    for (var i = 0; i < ia.length; i += 3) {
      var a = ia[i], b = ia[i + 1], c = ia[i + 2];
      var cx = (pa[a * 3] + pa[b * 3] + pa[c * 3]) / 3;
      var cy = (pa[a * 3 + 1] + pa[b * 3 + 1] + pa[c * 3 + 1]) / 3;
      var cz = (pa[a * 3 + 2] + pa[b * 3 + 2] + pa[c * 3 + 2]) / 3;
      if (!(cx > box[0] && cx < box[1] && cy > box[2] && cy < box[3] && cz > box[4] && cz < box[5])) continue;
      keys[hx(a)] = 1; keys[hx(b)] = 1; keys[hx(c)] = 1;
    }
    return keys;
  }

  // Remove the room's built-in wall finish from MedicalRoom:lit / :glow / :accent:
  // wall slabs, wainscot sheet, skirting, dado rail and battens, window frame and
  // sill, the bed-head service panel (rails, display box, outlets, panel), the
  // accent light strips, the light switch, the poster and the wall cabinet above
  // the sink. Floor, ceiling, ceiling vent, IV line and tray shadows stay.
  function stripOldWalls(app, proto) {
    var lit = app.scene.getObjectByName('MedicalRoom:lit');
    var glow = app.scene.getObjectByName('MedicalRoom:glow');
    var accent = app.scene.getObjectByName('MedicalRoom:accent');
    if (!lit || !lit.geometry || !lit.geometry.index) return null;
    // learn each zone's colour keys from a probe box inside it
    var kWall = colourKeysIn(lit, [-4.30, 4.30, 0.20, 2.90, -5.92, -5.795]);
    var kWain = colourKeysIn(lit, [-4.30, 4.30, 0.05, 0.95, -5.80, -5.72]);
    var kTrim = colourKeysIn(lit, [-4.30, 4.30, 0.01, 0.11, -5.80, -5.72]);
    var kWin = colourKeysIn(lit, [0.60, 3.20, 1.45, 2.60, -5.80, -5.66]);
    var kPanel = colourKeysIn(lit, [-1.49, 1.49, 0.72, 2.25, -3.93, -3.68]);
    var kCab = colourKeysIn(lit, [-4.28, -3.90, 1.66, 2.24, -3.70, -1.90]);
    var kSwitch = colourKeysIn(lit, [4.10, 4.32, 1.28, 1.52, 1.08, 1.22]);
    var kPoster = colourKeysIn(lit, [4.16, 4.32, 1.82, 2.58, -0.88, -0.32]);
    function keys(o) { return Object.keys(o).sort().join(','); }
    var passes = [
      // wall slabs (one per side)
      ['wallBack', 'MedicalRoom:lit', [-4.31, 4.31, -0.01, 3.06, -5.95, -5.795], kWall],
      ['wallLeft', 'MedicalRoom:lit', [-4.45, -4.295, -0.01, 3.06, -5.95, 1.45], kWall],
      ['wallRight', 'MedicalRoom:lit', [4.295, 4.45, -0.01, 3.06, -5.95, 1.45], kWall],
      ['wallFront', 'MedicalRoom:lit', [-4.40, 4.40, -0.01, 3.06, 1.395, 1.60], kWall],
      // wainscot sheet on all walls + the bed-head backing panel (same colour).
      // The boxes reach below the floor line: the thin wall-base strips on the
      // floor (wainscot colour, y = 0.01) go with them.
      ['wainBack', 'MedicalRoom:lit', [-4.31, 4.31, -0.005, 1.03, -5.84, -5.70], kWain],
      ['wainLeft', 'MedicalRoom:lit', [-4.36, -4.17, -0.005, 1.03, -5.80, 1.41], kWain],
      ['wainRight', 'MedicalRoom:lit', [4.17, 4.36, -0.005, 1.03, -5.80, 1.41], kWain],
      ['wainFront', 'MedicalRoom:lit', [-4.31, 4.31, -0.005, 1.03, 1.31, 1.44], kWain],
      ['wainBedHead', 'MedicalRoom:lit', [-1.62, 1.62, 0.70, 2.02, -3.95, -3.74], kWain],
      // skirting, dado rail, battens, window sill
      ['trimBack', 'MedicalRoom:lit', [-4.31, 4.31, -0.01, 2.90, -5.84, -5.63], kTrim],
      ['trimLeft', 'MedicalRoom:lit', [-4.36, -4.17, -0.01, 2.90, -5.80, 1.41], kTrim],
      ['trimRight', 'MedicalRoom:lit', [4.17, 4.36, -0.01, 2.90, -5.80, 1.41], kTrim],
      ['trimFront', 'MedicalRoom:lit', [-4.31, 4.31, -0.01, 2.90, 1.31, 1.44], kTrim],
      // window frame, mullions, transom, sill and the glow pane
      ['windowFrame', 'MedicalRoom:lit', [0.48, 3.32, 1.36, 2.72, -5.84, -5.60], kWin],
      ['windowPane', 'MedicalRoom:glow', [0.48, 3.32, 1.36, 2.72, -5.84, -5.68], null],
      // bed-head service panel: rails, display box, outlets, glow strip
      ['bedHeadLit', 'MedicalRoom:lit', [-1.64, 1.64, 0.70, 2.26, -3.95, -3.66], kPanel],
      ['bedHeadGlow', 'MedicalRoom:glow', [-0.40, 0.40, 1.96, 2.14, -3.92, -3.66], null],
      // accent light strips high on the walls (floor ring of the accent mesh stays)
      ['accentBack', 'MedicalRoom:accent', [-4.26, 4.26, 2.78, 2.98, -5.88, -5.66], null],
      ['accentLeft', 'MedicalRoom:accent', [-4.38, -4.12, 2.78, 2.98, -5.80, 1.41], null],
      ['accentRight', 'MedicalRoom:accent', [4.12, 4.38, 2.78, 2.98, -5.80, 1.41], null],
      ['accentFront', 'MedicalRoom:accent', [-4.26, 4.26, 2.78, 2.98, 1.30, 1.44], null],
      // light switch, wall poster, wall cabinet above the sink
      ['switch', 'MedicalRoom:lit', [4.06, 4.34, 1.20, 1.60, 1.00, 1.30], kSwitch],
      ['poster', 'MedicalRoom:lit', [4.08, 4.35, 1.72, 2.68, -0.98, -0.22], kPoster],
      ['wallCabinet', 'MedicalRoom:lit', [-4.36, -3.86, 1.54, 2.36, -3.92, -1.68], kCab],
    ];
    var out = { keys: { wall: keys(kWall), wain: keys(kWain), trim: keys(kTrim), win: keys(kWin), panel: keys(kPanel), cab: keys(kCab), sw: keys(kSwitch), poster: keys(kPoster) } };
    passes.forEach(function (p) { out[p[0]] = stripRoomTris(app, proto, p[1], p[2], p[3]); });
    out.left = { lit: lit.geometry.index.count / 3, glow: glow ? glow.geometry.index.count / 3 : 0, accent: accent ? accent.geometry.index.count / 3 : 0 };
    return out;
  }

  // Load the scanned-style wall models (room coordinates: no transform, origin).
  // The window pane emits its map (glow) so it reads as a bright window; the wall
  // paints get a low, matte specular so they do not shine like plastic.
  function loadWalls(app, proto, status, jobs) {
    status.notes.walls = {};
    WALL_MODELS.forEach(function (c) {
      jobs.push(loadGLB(MODEL_DIR + encodeURIComponent(c.file), proto).then(function (model) {
        model.name = 'ScanWall:' + c.name;
        model.position.set(0, 0, 0);
        model.rotation.set(0, 0, 0);
        model.scale.setScalar(1);
        var mat = model.material;
        if (mat) {
          mat.shininess = 8;
          if (mat.specular) mat.specular.setHex(0x0a0a0a);
          if (c.glow && mat.map && mat.emissive) {
            mat.emissiveMap = mat.map;
            mat.emissive.setRGB(c.glow, c.glow, c.glow);
          }
          mat.needsUpdate = true;
        }
        app.scene.add(model);
        status.loaded.push(c.file);
        var bb = model.geometry.boundingBox;
        status.notes.walls[c.name] = {
          tris: model.geometry.index.count / 3,
          box: [bb.min.x, bb.min.y, bb.min.z, bb.max.x, bb.max.y, bb.max.z].map(function (v) { return +v.toFixed(3); }),
        };
      }).catch(function (e) { status.failed.push(c.file + ': ' + e.message); }));
    });
  }

  // Back-right corner furniture. The scans are normalised to height 1 with y up and
  // their front at +Z: scale = real height in metres, x/z = world centre of the
  // footprint, yaw = turn about the vertical axis. The screen (cabinet.glb) stands
  // on the cabinet (tv.glb) top (topFrac of the cabinet height) - the two file
  // names are swapped relative to the objects; the others stand on the floor.
  var CORNER = {
    cabinet: { name: 'Model:cornerCabinet', file: 'tv.glb', scale: 0.92, x: 2.50, z: -3.50, yaw: 0, topFrac: 0.96 },
    monitor: { name: 'Model:cornerMonitor', file: 'cabinet.glb', scale: 0.52, x: 2.50, z: -3.55, yaw: -0.40, on: 'cabinet' },
    oxygen: { name: 'Model:cornerOxygen', file: 'oxygentubes.glb', scale: 0.95, x: 3.22, z: -3.50, yaw: 0 },
    chair: { name: 'Model:cornerChair', file: 'chair thing.glb', scale: 0.87, x: 3.05, z: -5.32, yaw: -0.45 },
    stool: { name: 'Model:cornerStool', file: 'stool.glb', scale: 0.62, x: 2.40, z: -4.55, yaw: 0 },
  };
  var CORNER_WALK = { x0: 2.13, x1: 3.46, z0: -5.80, z1: -3.19 };   // footprint of the corner furniture (walk blocker)

  // Wall and floor props: right wall (door, vent, wire rack, wall cabinet), left
  // wall (clock, sink counter), front-left floor (bin, rolling cart) and back wall
  // (first-aid cabinet) + back corner (potted plant), ceiling (jointed lamp above
  // the bed; one light panel scan placed at the four PANEL_SPOTS) and beside the
  // bed (infusion stand). Same normalised scans as the
  // corner: scale = real size in metres, yaw turns the front (+Z) into the room,
  // baseY = height of the bottom edge (0 = floor). Wall-mounted props give the
  // plane their back sits on: wallX for the right wall (x = WALL_X) or the left
  // wall (x = -WALL_X), wallZ for the back wall (z = BACK_Z); their position is
  // then derived from the model depth and the scale. The other props sit at x/z.
  // Notes: cabinet above sink.glb is the sink counter (basin, tap, base cabinet);
  // object_0.glb is the plant; object_0 (4).glb is the first-aid cabinet;
  // 'main celing light.glb' is the jointed ceiling lamp; 'other celing lights.glb'
  // is one ceiling light panel; 'puoch thing with water.glb' is the infusion stand.
  var WALL_X = 4.30, BACK_Z = -5.80;
  var WALL_PROPS = {
    door: { name: 'Model:wallDoor', file: 'door.glb', scale: 2.02, z: 0.45, yaw: -Math.PI / 2, baseY: 0, wallX: WALL_X },
    vent: { name: 'Model:wallVent', file: 'vent.glb', scale: 0.55, z: 0.45, yaw: -Math.PI / 2, baseY: 2.40, wallX: WALL_X },
    stand: { name: 'Model:wallStand', file: 'stand.glb', scale: 1.80, z: -1.42, yaw: -Math.PI / 2, baseY: 0, wallX: WALL_X },
    wallCabinet: { name: 'Model:wallCabinet', file: 'cablinet.glb', scale: 0.92, z: -3.0, yaw: -Math.PI / 2, baseY: 1.40, wallX: WALL_X },
    clock: { name: 'Model:roomClock', file: 'clock.glb', scale: 0.37, z: -0.7, yaw: Math.PI / 2, baseY: 2.04, wallX: -WALL_X },
    sink: { name: 'Model:sinkCounter', file: 'cabinet above sink.glb', scale: 1.67, z: -2.80, yaw: Math.PI / 2, baseY: 0, wallX: -WALL_X },
    trashcan: { name: 'Model:trashCan', file: 'trashcan.glb', scale: 0.58, x: -3.5, z: 0.5, yaw: Math.PI / 2 },
    rollingTray: { name: 'Model:rollingTray', file: 'rollingtray.glb', scale: 0.92, x: -2.85, z: -1.0, yaw: 0 },
    plant: { name: 'Model:plant', file: 'object_0.glb', scale: 0.95, x: -3.75, z: -5.15, yaw: 0 },
    firstAid: { name: 'Model:firstAidKit', file: 'object_0 (4).glb', scale: 0.62, x: -2.6, yaw: 0, baseY: 1.80, wallZ: BACK_Z },
    mainLight: { name: 'Model:mainCeilingLight', file: 'main celing light.glb', scale: 1.05, x: 0, z: -2.557, yaw: 0, baseY: 2.438, lamp: true },
    ceilingPanels: { name: 'Model:ceilingPanel', file: 'other celing lights.glb', scale: 1.20, yaw: Math.PI / 2, baseY: 2.938, glow: true, spots: PANEL_SPOTS },
    infusionStand: { name: 'Model:infusionStand', file: 'puoch thing with water.glb', scale: 1.75, x: 1.15, z: -3.2, yaw: -Math.PI / 2 },
  };

  // Place one prop: uniform scale, yaw, bottom on y = baseY (floor when 0),
  // footprint centred on (x, z). Returns the world box it occupies.
  function placeProp(model, scale, x, z, yaw, baseY) {
    model.rotation.order = 'YXZ';
    model.rotation.set(0, yaw || 0, 0);
    model.scale.setScalar(scale);
    model.position.set(0, 0, 0);
    var rb = rotatedModelBox(model);
    var cx = (rb.max[0] + rb.min[0]) / 2, cz = (rb.max[2] + rb.min[2]) / 2;
    var y0 = baseY || 0;
    model.position.set(x - cx, y0 - rb.min[1], z - cz);
    model.updateMatrix();
    return {
      min: [x - (rb.max[0] - rb.min[0]) / 2, y0, z - (rb.max[2] - rb.min[2]) / 2],
      max: [x + (rb.max[0] - rb.min[0]) / 2, y0 + (rb.max[1] - rb.min[1]), z + (rb.max[2] - rb.min[2]) / 2],
    };
  }

  // Load every prop of a table (key -> { name, file, scale, x, z, yaw, baseY, on,
  // wallX, wallZ, spots, glow }), place it with placeProp, add it to the scene and
  // log its world box in status.notes[key]. baseY is the height of the bottom edge
  // (default 0); with 'on' the prop stands on top of another table entry (topFrac *
  // its scale). With wallX / wallZ (wall props) the prop is slid so its face next to
  // that wall plane lies on it, and the matching position coordinate is not used.
  // With 'spots' ([{ x, z }]) the model is placed once per spot (extra copies are
  // clones that share its geometry and material), e.g. the four light panels. With
  // 'glow' the textured material also emits its map (PANEL_GLOW), so the scan reads
  // as a switched-on light.
  function loadProps(app, proto, status, jobs, table) {
    Object.keys(table).forEach(function (key) {
      var c = table[key];
      jobs.push(loadGLB(MODEL_DIR + encodeURIComponent(c.file), proto).then(function (model) {
        var mat = model.material;
        if (c.glow && mat && mat.map && mat.emissive) {
          mat.emissiveMap = mat.map;
          mat.emissive.setRGB(PANEL_GLOW, PANEL_GLOW, PANEL_GLOW);
          mat.needsUpdate = true;
        }
        var baseY = c.on ? table[c.on].topFrac * table[c.on].scale : (c.baseY || 0);
        var spots = c.spots || [{ x: c.x, z: c.z }];
        var boxes = spots.map(function (s, i) {
          var m = i === 0 ? model : model.clone();
          m.name = spots.length > 1 ? c.name + '_' + (i + 1) : c.name;
          var box = placeProp(m, c.scale, c.wallX != null ? 0 : s.x, c.wallZ != null ? 0 : s.z, c.yaw, baseY);
          if (c.wallX != null) {
            var dx = c.wallX - (c.wallX > 0 ? box.max[0] : box.min[0]);
            m.position.x += dx;
            box.min[0] += dx; box.max[0] += dx;
          }
          if (c.wallZ != null) {
            var dz = c.wallZ - (c.wallZ > 0 ? box.max[2] : box.min[2]);
            m.position.z += dz;
            box.min[2] += dz; box.max[2] += dz;
          }
          app.scene.add(m);
          return box.min.concat(box.max).map(function (v) { return +v.toFixed(3); });
        });
        status.loaded.push(c.file);
        status.notes[key] = { box: boxes.length === 1 ? boxes[0] : boxes };
        if (c.lamp) {
          try {
            var nearLamp = tuneCeilingLamp(app, model, proto);
            status.notes[key].light = nearLamp;
            if (!nearLamp) status.failed.push('ceiling lamp light: diffuser not found');
          } catch (e) { status.failed.push('ceiling lamp light: ' + e.message); }
        }
      }).catch(function (e) { status.failed.push(c.file + ': ' + e.message); }));
    });
  }

  // ---------------------------------------------------------------------------
  // Tool sites on the patient (patient group local space, metres): supine with
  // the head toward -Z, face up (+Y), feet toward +Z and the patient's LEFT at
  // +X. Each site is where the tool is really used in real life; only x/z are
  // given here and the height comes from dropping a ray onto the real mesh:
  //   thigh       EpiPen: right thigh, outer-middle (vastus lateralis)
  //   arm         tourniquet: right upper arm, high and tight (above the wound)
  //   chestNeedle needle decompression: right 2nd intercostal space, midclavicular line
  //   chestTube   chest tube: right 4th-5th intercostal space, anterior axillary line
  //               (on the antero-lateral chest, clear of the arm)
  //   wound       surgical wound: abdomen, left of the midline, clear of the arm
  //   neck        cricothyroid membrane: midline of the neck, below the larynx
  //   airway      intubation: at the mouth (targets ride on the head pivot)
  //   ivArm       IV line: left forearm (above the wrist)
  //   armWound    bleeding wound: right forearm (distal to the tourniquet)
  // ---------------------------------------------------------------------------
  var SITES = {
    thigh: { x: -0.125, z: 0.50 },
    arm: { x: -0.265, z: -0.32 },
    chestNeedle: { x: -0.08, z: -0.37 },
    chestTube: { x: -0.155, z: -0.28, lift: 0.022 },
    wound: { x: 0.085, z: 0.02 },
    neck: { x: 0.0, z: -0.60 },
    airway: { x: 0.0, z: -0.66, dz: 0.19, dy: -0.045 },
    ivArm: { x: 0.255, z: 0.07 },
    armWound: { x: -0.245, z: 0.09 },
  };
  // ---------------------------------------------------------------------------
  // Split patient scans (models/Body.glb and models/head.glb): two meshes of the
  // same standing person (+Y up, +Z face, left side at +X). They are kept in
  // proportion: only one uniform scale, one supine rotation and a small head-up
  // pitch (head rests on the scanned bed's raised pillow section) are applied.
  // The head is seated on the neck with its V-neck base filling the scrub
  // neckline. The head scan is split at the top of the body's neck (P_COLLAR_CUT):
  // the part above (skull, face, jaw) is parented to the app's PatientHeadPivot so
  // the airway scenario's chin lift tilts it, and the part below (neck sleeve and
  // V-neck collar) stays on the body so the neck seam stays closed. The moving
  // head keeps a short hidden band (down to P_HEAD_CUT) tucked just inside the
  // collar, so the throat opening shows skin, not a hollow, while it tilts.
  // ---------------------------------------------------------------------------
  var P_HEAD_SCALE = 0.28;                         // head / body scale of the two scans
  var P_HEAD_OFF = [-0.002, 0.530, 0.016];         // head origin in body standing coords
  var P_TOTAL_LEN = 1.897;                         // head top to feet, lying on the bed (m)
  var P_SUPINE = { x: 0.015, y: 0.851, z: -2.0283 }; // world spot before the pitch (back on 0.69 m)
  var P_PITCH = 0.05236;                           // 3.0 deg head end up on the pillow
  var P_PITCH_DY = 0.012;
  var P_PIVOT = { x: 0.015, y: 0.69, z: -2.05 };   // world pitch pivot (hip line)
  var P_COLLAR_CUT = 0.50;                         // head scan split (standing y): above = moving head, below = collar on body
  var P_HEAD_CUT = 0.47;                           // lower cut of the moving head (hidden band tucked inside the collar)
  var P_NECK_TAPER = 0.07;                         // radial tuck of that hidden band
  var P_NECK_PIVOT = { x: 0.015 };                 // head pivot x in patient local space (pivot y = 0.17, z on the cut line)
  var P_AIRWAY_GUIDE = { x: 0.015, z: -0.865 };
  function rotX(v, ang) {
    var c = Math.cos(ang), s = Math.sin(ang);
    return [v[0], v[1] * c - v[2] * s, v[1] * s + v[2] * c];
  }
  // Yaw of the placed tool on the patient: 0 = lying flat across the body (long
  // axis along X), PI/2 = long axis along Z (along the limb / into the mouth).
  var PLACE_YAW = {
    thigh: Math.PI / 2, arm: Math.PI / 2, chestNeedle: 0, chestTube: Math.PI / 2,
    wound: 0, neck: Math.PI / 2, airway: Math.PI / 2, ivArm: Math.PI / 2,
  };
  var SITE_OPTS = {
    airway: { ringOff: 0.050, neonOff: 0.012 },
    neck: { ringOff: 0.026 },
    chest: { lift: 0.022 },
  };
  // Pitch of the placed tool about the patient's X axis (radians, positive lowers
  // the +Z / foot end): used by the ET tube so it slopes from the mouth to the chest.
  var PLACE_PITCH = { airway: 0.20 };

  // Place the two patient scans (body + head) on the hospital bed and put the
  // scenario targets (rings, neon highlights, drop boxes, placed-tool spots, wound,
  // drape, bleeding, airway guide) at the matching real-life sites on the new body.
  // The head is a child of the app's PatientHeadPivot, so the airway scenario's
  // chin lift tilts the head model (and the airway targets that ride with it).
  function placePatient(app, body, head, proto) {
    var pm = app.patientModel;
    if (!pm || !pm.group) return null;
    // remove the old procedural person from the scene (body, head, gown, skin, soft pad);
    // keep the wound, sutures, drape, targets, breathing group and the head pivot
    var old = [];
    pm.group.traverse(function (o) {
      if (/^(PatientRig:|PatientHead:)/.test(o.name || '')) old.push(o);
    });
    old.forEach(function (o) {
      if (o.parent) o.parent.remove(o);
      if (o.geometry && o.geometry.dispose) o.geometry.dispose();
    });
    var group = pm.group;
    var ub = pm.upperBody || group;
    var hp = pm.headPivot || null;
    group.updateMatrixWorld(true);

    // ---- placement: uniform scale only (no proportions change), supine rotation
    // and a 3 deg head-up pitch so the torso rests on the mattress and the head
    // rests on the scanned bed's raised pillow section.
    var gx = group.position.x, gy = group.position.y, gz = group.position.z;
    var bb = body.userData.modelBox, hb = head.userData.modelBox;
    var S = P_TOTAL_LEN / (P_HEAD_OFF[1] + P_HEAD_SCALE * hb.max[1] - bb.min[1]);
    var off0 = [P_SUPINE.x - gx, P_SUPINE.y - gy, P_SUPINE.z - gz];
    var piv = [P_PIVOT.x - gx, P_PIVOT.y - gy, P_PIVOT.z - gz];
    var rp = rotX([off0[0] - piv[0], off0[1] - piv[1], off0[2] - piv[2]], P_PITCH);
    var base = [piv[0] + rp[0], piv[1] + rp[1] + P_PITCH_DY, piv[2] + rp[2]];
    var rot = P_PITCH - Math.PI / 2;

    body.name = 'Model:patientBody';
    body.rotation.set(rot, 0, 0);
    body.scale.setScalar(S);
    body.position.set(base[0], base[1], base[2]);
    ub.add(body);

    var V3 = group.position.constructor;
    var hOff = rotX([S * P_HEAD_OFF[0], S * P_HEAD_OFF[1], S * P_HEAD_OFF[2]], rot);
    var headBase = [base[0] + hOff[0], base[1] + hOff[1], base[2] + hOff[2]];
    var hScale = S * P_HEAD_SCALE;
    // split the head scan at the top of the body's neck: the skull, face and jaw
    // above the cut ride on the head pivot; the neck sleeve and V-neck collar below
    // the cut stay on the body (same rest-pose transform, so there is no seam)
    var hCutCollar = (P_COLLAR_CUT - P_HEAD_OFF[1]) / P_HEAD_SCALE;
    var hCutHead = (P_HEAD_CUT - P_HEAD_OFF[1]) / P_HEAD_SCALE;
    var srcGeo = head.geometry;
    var splitHead = splitGeometryY(srcGeo, hCutHead);
    var splitCollar = splitGeometryY(srcGeo, hCutCollar);
    if (srcGeo.dispose) srcGeo.dispose();
    // tuck the hidden lower band of the moving head (P_HEAD_CUT..P_COLLAR_CUT) just
    // inside the collar: at rest the collar hides it, and when the head tilts the
    // band fills the throat opening with skin instead of the hollow shell
    (function taperBand(g) {
      var pa = g.attributes.position.array;
      var ax = (0 - P_HEAD_OFF[0]) / P_HEAD_SCALE;
      var az = (0.018 - P_HEAD_OFF[2]) / P_HEAD_SCALE;
      var span = hCutCollar - hCutHead;
      for (var i = 0; i < pa.length; i += 3) {
        if (pa[i + 1] >= hCutCollar) continue;
        var f = Math.min(1, Math.max(0, (hCutCollar - pa[i + 1]) / span));
        var k = 1 - P_NECK_TAPER * f;
        pa[i] = ax + (pa[i] - ax) * k;
        pa[i + 2] = az + (pa[i + 2] - az) * k;
      }
      g.computeVertexNormals();
      g.computeBoundingBox();
      g.computeBoundingSphere();
    })(splitHead.above);
    head.geometry = splitHead.above;
    var neckMesh = new head.constructor(splitCollar.below, head.material);
    neckMesh.name = 'Model:patientNeck';
    neckMesh.castShadow = false;
    neckMesh.receiveShadow = false;
    neckMesh.rotation.set(rot, 0, 0);
    neckMesh.scale.setScalar(hScale);
    neckMesh.position.set(headBase[0], headBase[1], headBase[2]);
    ub.add(neckMesh);

    head.name = 'Model:patientHead';
    head.rotation.set(rot, 0, 0);
    head.scale.setScalar(hScale);
    // pivot on the collar cut line (z from the cut plane, x on the patient midline)
    var cutZ = headBase[2] + rotX([0, hScale * hCutCollar, 0], rot)[2];
    if (hp) {
      hp.position.set(P_NECK_PIVOT.x, 0.17, cutZ);
      hp.rotation.x = 0;
      hp.add(head);
      group.updateWorldMatrix(true, true);
      head.position.set(headBase[0] - hp.position.x, headBase[1] - hp.position.y, headBase[2] - hp.position.z);
      hp.updateMatrixWorld(true);
    } else {
      ub.add(head);
      head.position.set(headBase[0], headBase[1], headBase[2]);
    }
    group.updateWorldMatrix(true, true);

    // ---- surface lookup: drop a vertical ray from above onto the body and the head
    var inter = window.sim && window.sim.interaction;
    var rc = inter && inter.raycaster && inter.raycaster.constructor ? new inter.raycaster.constructor() : null;
    var rayO = new V3(), rayD = new V3(), pA = new V3(), pB = new V3(), hitP = new V3();
    function surfY(x, z) {
      if (!rc) return -1e9;
      group.updateWorldMatrix(true, true);
      pA.set(x, 1.6, z); pB.set(x, 0.6, z);
      group.localToWorld(pA); group.localToWorld(pB);
      rayO.copy(pA); rayD.copy(pB).sub(pA).normalize();
      rc.set(rayO, rayD);
      rc.near = 0; rc.far = Infinity;
      var hits = rc.intersectObjects([body, head, neckMesh], false);
      if (!hits || !hits.length) return -1e9;
      hitP.copy(hits[0].point);
      group.worldToLocal(hitP);
      return hitP.y;
    }
    function findSurf(x, z) {
      var y = surfY(x, z);
      if (y > -1e8) return { x: x, z: z, y: y };
      for (var r = 0.015; r <= 0.12; r += 0.015) {
        for (var a = 0; a < 16; a++) {
          var xx = x + r * Math.cos(a * Math.PI / 8), zz = z + r * Math.sin(a * Math.PI / 8);
          var yy = surfY(xx, zz);
          if (yy > -1e8) return { x: xx, z: zz, y: yy };
        }
      }
      return null;
    }
    var tray = app && app.__sim ? null : (window.sim && window.sim.tray);
    group.updateWorldMatrix(true, true);
    // patient-group-local point -> local coords of `parent` (patient group, or the head pivot)
    function toParent(parent, x, y, z) {
      var v = new V3(x, y, z);
      if (parent && parent !== group) {
        group.updateWorldMatrix(true, true);
        group.localToWorld(v);
        parent.worldToLocal(v);
      }
      return v;
    }
    var notes = { sites: {} };
    // The airway targets (ring, neon, placed ET tube) stay under the head pivot so
    // they follow the head when the chin lift tilts it; applySite converts their
    // patient-local spots into head-pivot space.

    function applySite(id, site, opts) {
      opts = opts || {};
      var h = findSurf(site.x, site.z) || { x: site.x, z: site.z, y: 0.3 };
      var ring = group.getObjectByName('Target:' + id);
      var neon = group.getObjectByName('NeonTarget:' + id);
      var parent = ring ? ring.parent : (neon ? neon.parent : group);
      var ringOff = (opts.ringOff !== undefined ? opts.ringOff : 0.028) + (site.lift || 0);
      var neonOff = opts.neonOff !== undefined ? opts.neonOff : 0.010;
      if (ring) ring.position.copy(toParent(parent, h.x, h.y + ringOff, h.z));
      if (neon) neon.position.copy(toParent(parent, h.x, h.y + ringOff + neonOff, h.z));
      var entry = tray && tray.targets ? tray.targets.get(id) : null;
      if (entry) {
        var ep = entry.parent || ring && ring.parent || group;
        entry.placePosition.copy(toParent(ep, h.x, h.y + 0.004 + (site.dy || 0), h.z + (site.dz || 0)));
      }
      notes.sites[id] = [+h.x.toFixed(3), +h.y.toFixed(3), +h.z.toFixed(3)];
      return h;
    }

    ['thigh', 'arm', 'wound', 'neck', 'airway', 'ivArm'].forEach(function (id) {
      applySite(id, SITES[id], SITE_OPTS[id] || {});
    });
    // chest zone: needle decompression site for the chest needle, chest tube site
    // for the chest tube (the symbol, the drop box and the placed tool all move).
    var chestWhich = null;
    function setChestSite(which) {
      if (chestWhich === which) return;
      chestWhich = which;
      applySite('chest', which === 'tube' ? SITES.chestTube : SITES.chestNeedle, which === 'tube' ? SITE_OPTS.chest : {});
    }
    setChestSite('needle');
    window.__patientSites = { sites: notes.sites, setChestSite: setChestSite, chestWhich: function () { return chestWhich; } };

    function centerBox(o) {
      if (!o || !o.geometry) return null;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      var b = o.geometry.boundingBox;
      if (!b) return null;
      return { x: (b.min.x + b.max.x) / 2, y: (b.min.y + b.max.y) / 2, z: (b.min.z + b.max.z) / 2, min: b.min, max: b.max };
    }
    function placeByCenter(name, wx, wy, wz) {
      var o = group.getObjectByName(name);
      var c = centerBox(o);
      if (!c) return;
      o.position.set(wx - c.x, wy - c.y, wz - c.z);
    }
    // abdominal wound, sutures and sterile drape at the wound site
    var wh = findSurf(SITES.wound.x, SITES.wound.z) || { x: SITES.wound.x, y: 0.34, z: SITES.wound.z };
    placeByCenter('PatientWound:wound', wh.x, wh.y + 0.004, wh.z);
    placeByCenter('PatientSutures:sutures', wh.x, wh.y + 0.008, wh.z);
    var dc = centerBox(group.getObjectByName('SterileDrape:drape'));
    if (dc) {
      var drapeY = wh.y;
      var dx0 = SITES.wound.x - (dc.x - dc.min.x), dx1 = SITES.wound.x + (dc.max.x - dc.x);
      var dz0 = SITES.wound.z - (dc.z - dc.min.z), dz1 = SITES.wound.z + (dc.max.z - dc.z);
      for (var zz = dz0; zz <= dz1 + 1e-6; zz += 0.03) {
        for (var xx = dx0; xx <= dx1 + 1e-6; xx += 0.03) {
          var yy = surfY(xx, zz);
          if (yy > drapeY) drapeY = yy;
        }
      }
      placeByCenter('SterileDrape:drape', wh.x, drapeY + 0.010, wh.z);
      notes.drapeY = +drapeY.toFixed(3);
    }
    // bleeding wound on the right forearm (blood source)
    var aw = findSurf(SITES.armWound.x, SITES.armWound.z) || { x: SITES.armWound.x, y: 0.25, z: SITES.armWound.z };
    var bleed = group.getObjectByName('BleedEffect');
    if (bleed) bleed.position.set(aw.x, aw.y + 0.004, aw.z);
    notes.armWound = [+aw.x.toFixed(3), +aw.y.toFixed(3), +aw.z.toFixed(3)];
    // airway guide hologram above the face
    var ah = findSurf(SITES.airway.x, SITES.airway.z);
    var ag = group.getObjectByName('AirwayGuide');
    if (ag) ag.position.set(P_AIRWAY_GUIDE.x, (ah ? ah.y : 0.264) + 0.26, P_AIRWAY_GUIDE.z);
    notes.placement = { scale: +S.toFixed(4), headScale: P_HEAD_SCALE, pitchDeg: 3, collarCutStandY: P_COLLAR_CUT, headCutStandY: P_HEAD_CUT, neckPivot: [P_NECK_PIVOT.x, 0.17, +cutZ.toFixed(4)], headParent: hp ? 'patientHeadPivot' : 'patient', splitTris: [splitHead.tris[0], splitCollar.tris[1]] };
    return notes;
  }

  // Scanned hospital bed (models/hospital bed.glb) footprint, used by the walking
  // blockers. The bed's head end stays at the room's bed anchor head (-3.23) and it
  // is 2.21 m long (was 2.06 m): the extra 0.15 m moves the foot end toward the
  // player so the patient's feet lie fully on the mattress, clear of the footboard.
  var BED_HEAD_Z = -3.23, BED_LEN = 2.21;
  var BED_Z0 = BED_HEAD_Z, BED_Z1 = BED_HEAD_Z + BED_LEN, BED_CX = 0;

  // Walking blockers. The app constrains the rig origin, but the desktop camera sits
  // in front of that origin (camera.position has an offset), so its blocking was
  // shifted: the player could step into the bed from the left side and into the tool
  // tray from its right side. Desktop: constrain the camera's own world XZ position.
  // Headset: constrain the rig (floor) origin, so the player can still lean over the
  // bed physically. Both use the room walls, the bed box, the tray box and the floor
  // furniture boxes (corner set, bin, rolling cart, sink counter, infusion stand),
  // each grown by the player radius.
  var WALK_ROOM = { minX: -3.5, maxX: 3.5, minZ: -5.2, maxZ: 0.85 };
  var PLAYER_R = 0.26;
  // Footprints of the loose floor furniture (not grown here): left side (bin,
  // rolling cart, sink counter), beside the bed (infusion stand) and the vitals
  // screen column: the patient monitor hangs at 1.30..1.93 m right under the
  // steps panel at (-1.05, -3.05) over open floor, so the player must not walk
  // into it (the screen turns with the panel, its centre stays on that column).
  var FLOOR_WALK = [
    { x0: -3.70, x1: -3.30, z0: 0.30, z1: 0.70 },     // bin
    { x0: -3.10, x1: -2.60, z0: -1.28, z1: -0.72 },   // rolling cart
    { x0: -4.30, x1: -3.65, z0: -3.64, z1: -1.96 },   // sink counter
    { x0: 0.82, x1: 1.48, z0: -3.53, z1: -2.87 },     // infusion stand
    { x0: -1.50, x1: -0.60, z0: -3.10, z1: -3.00 },   // vitals screen (under the steps panel)
  ];
  function installWalkSolids(app) {
    var sim = window.sim, inter = sim && sim.interaction;
    if (!inter || !inter.rig || !app.camera || inter.__walkSolids) return;
    inter.__walkSolids = true;
    var rig = inter.rig, cam = app.camera;
    var wp = new (app.scene.position.constructor)();
    function inAny(x, z, boxes) {
      for (var i = 0; i < boxes.length; i++) {
        var b = boxes[i];
        if (x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1) return true;
      }
      return false;
    }
    // Move a point that is inside one or more solid boxes to the nearest position
    // outside all of them (the bed and tray boxes overlap between them, so pushing
    // out of each box in turn can bounce the point between the two).
    function pushOut(p, boxes) {
      for (var pass = 0; pass < 4 && inAny(p.x, p.z, boxes); pass++) {
        var best = null;
        for (var i = 0; i < boxes.length; i++) {
          var b = boxes[i];
          if (!(p.x > b.x0 && p.x < b.x1 && p.z > b.z0 && p.z < b.z1)) continue;
          var cands = [
            { x: b.x0, z: p.z, d: p.x - b.x0 }, { x: b.x1, z: p.z, d: b.x1 - p.x },
            { x: p.x, z: b.z0, d: p.z - b.z0 }, { x: p.x, z: b.z1, d: b.z1 - p.z },
          ];
          for (var j = 0; j < cands.length; j++) {
            var c = cands[j];
            if (!inAny(c.x, c.z, boxes) && (!best || c.d < best.d)) best = c;
          }
        }
        if (!best) break;
        p.x = best.x; p.z = best.z;
      }
    }
    inter._constrainRig = function () {
      var presenting = !!(app.renderer && app.renderer.xr && app.renderer.xr.isPresenting);
      var x0, z0;
      if (presenting) {
        x0 = rig.position.x; z0 = rig.position.z;
      } else {
        cam.getWorldPosition(wp);
        x0 = wp.x; z0 = wp.z;
      }
      var R = PLAYER_R;
      var tray = sim.tray && sim.tray.group;
      var tx = tray ? tray.position.x : 1.5, tz = tray ? tray.position.z : -1.5;
      var boxes = [
        { x0: BED_CX - 0.53 - R, x1: BED_CX + 0.53 + R, z0: BED_Z0 - R, z1: BED_Z1 + R },
        { x0: tx - TRAY_HALF_X - R, x1: tx + TRAY_HALF_X + R, z0: tz - TRAY_HALF_Z - R, z1: tz + TRAY_HALF_Z + R },
        { x0: CORNER_WALK.x0 - R, x1: CORNER_WALK.x1 + R, z0: CORNER_WALK.z0 - R, z1: CORNER_WALK.z1 + R },
      ];
      FLOOR_WALK.forEach(function (b) { boxes.push({ x0: b.x0 - R, x1: b.x1 + R, z0: b.z0 - R, z1: b.z1 + R }); });
      var p = { x: x0, z: z0 };
      p.x = Math.min(Math.max(p.x, WALK_ROOM.minX), WALK_ROOM.maxX);
      p.z = Math.min(Math.max(p.z, WALK_ROOM.minZ), WALK_ROOM.maxZ);
      pushOut(p, boxes);
      p.x = Math.min(Math.max(p.x, WALK_ROOM.minX), WALK_ROOM.maxX);
      p.z = Math.min(Math.max(p.z, WALK_ROOM.minZ), WALK_ROOM.maxZ);
      if (presenting) {
        rig.position.x = p.x; rig.position.z = p.z;
      } else {
        rig.position.x += p.x - x0;
        rig.position.z += p.z - z0;
      }
    };
  }

  // Picking occlusion: the tray, the bed and the patient block clicks, so a tool
  // behind them cannot be grabbed through them, and targets behind them cannot
  // be clicked through them.
  function installOcclusion(app, ctx) {
    var sim = window.sim, inter = sim && sim.interaction;
    if (!inter || inter.__occPick) return;
    inter.__occPick = true;
    var rc = inter.raycaster;
    if (!rc) return;
    function occluderList() {
      var list = [];
      var tray = sim.tray;
      if (tray && tray.insertMesh) list.push(tray.insertMesh);
      if (tray && tray.modelMesh) list.push(tray.modelMesh);
      if (ctx.bedGroup) list.push(ctx.bedGroup);
      var pmg = app.patientModel && app.patientModel.group;
      if (pmg && pmg.visible) {
        var pbody = pmg.getObjectByName('Model:patientBody');
        var phead = pmg.getObjectByName('Model:patientHead');
        var pneck = pmg.getObjectByName('Model:patientNeck');
        if (pbody) list.push(pbody);
        if (phead) list.push(phead);
        if (pneck) list.push(pneck);
      }
      return list;
    }
    function occluderDistance(origin, dir) {
      var list = occluderList();
      if (!list.length) return Infinity;
      var far0 = rc.far, near0 = rc.near;
      rc.set(origin, dir);
      rc.near = 0;
      rc.far = Infinity;
      var hits = rc.intersectObjects(list, true);
      rc.far = far0;
      rc.near = near0;
      return hits.length ? hits[0].distance : Infinity;
    }
    ctx.occluderDistance = occluderDistance;

    var origPick = inter._pickToolByRay;
    inter._pickToolByRay = function (origin, dir) {
      var tool = origPick.call(this, origin, dir);
      if (!tool || !tool.group) return tool;
      var occ = occluderDistance(origin, dir);
      if (occ === Infinity) return tool;
      var far0 = rc.far, near0 = rc.near;
      rc.set(origin, dir);
      rc.near = 0;
      rc.far = Infinity;
      var hits = rc.intersectObjects([tool.group], true);
      rc.far = far0;
      rc.near = near0;
      var td;
      if (hits.length) td = hits[0].distance;
      else {
        var wp = new (app.scene.position.constructor)();
        tool.group.getWorldPosition(wp);
        td = (wp.x - origin.x) * dir.x + (wp.y - origin.y) * dir.y + (wp.z - origin.z) * dir.z;
      }
      return td > occ + 0.02 ? null : tool;
    };

    // target rings: only clickable when visible and not behind an occluder
    var tray = sim.tray;
    if (tray && tray.targets) {
      tray.targets.forEach(function (t) {
        var ring = t.ring;
        if (!ring || ring.__occWrapped) return;
        ring.__occWrapped = true;
        var origRC = ring.raycast.bind(ring);
        ring.raycast = function (raycaster, intersects) {
          // shown rings only, or the target of the step that is running (hard / test
          // modes show no hints, but the target of the current step must stay usable)
          var sc = sim.scenario;
          var st = sc && sc.state === 'running' && sc.currentStep;
          if (!ring.visible && !(st && st.zone === t.id)) return;
          var start = intersects.length;
          origRC(raycaster, intersects);
          // artifact-highlight.js adds a hit box around the ring (ring.__padRaycast) that
          // only counts for the held tool; it runs before the occluder filter below so
          // the box hit gets the same rules as the ring itself.
          if (typeof ring.__padRaycast === 'function') ring.__padRaycast(raycaster, intersects);
          if (intersects.length === start) return;
          var r = raycaster.ray;
          var occ = occluderDistance(r.origin, r.direction);
          if (occ === Infinity) return;
          for (var i = intersects.length - 1; i >= start; i--) {
            if (intersects[i].distance > occ + 0.02) intersects.splice(i, 1);
          }
        };
      });
    }
  }

  function muteHex(hex) {
    var r = (hex >> 16) & 255, g = (hex >> 8) & 255, b = hex & 255;
    var l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    var f = 0.42;
    return (Math.round(l + (r - l) * f) << 16) | (Math.round(l + (g - l) * f) << 8) | Math.round(l + (b - l) * f);
  }

  // Restyle the procedural room to the models' warm neutral palette: desaturate the
  // cool blue vertex colours toward warm greys/whites and mute the cyan accent.
  function rethemeRoom(app) {
    var room = app.room;
    if (!room || !room.group || room.__rethemedByModels) return;
    room.__rethemedByModels = true;
    room.group.traverse(function (o) {
      if (!o.isMesh || !o.geometry || !o.geometry.attributes || !o.geometry.attributes.color) return;
      if (String(o.name).indexOf('MedicalRoom') !== 0) return;
      var attr = o.geometry.attributes.color;
      var a = attr.array;
      for (var i = 0; i < a.length; i += 3) {
        var r = a[i], g = a[i + 1], b = a[i + 2];
        var l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
        var nr = l + (r - l) * 0.40;
        var ng = l + (g - l) * 0.40;
        var nb = l + (b - l) * 0.40;
        a[i] = Math.min(1, nr * 1.07 + 0.035);
        a[i + 1] = Math.min(1, ng * 1.02 + 0.028);
        a[i + 2] = Math.min(1, nb * 0.94 + 0.016);
      }
      attr.needsUpdate = true;
    });
    if (typeof room.setAccent === 'function') {
      var original = room.setAccent.bind(room);
      room.setAccent = function (hex) { return original(muteHex(hex)); };
    }
    if (room.accentMaterial && room.accentMaterial.color) room.accentMaterial.color.setHex(0x86a8bd);
    if (room.accentLight && room.accentLight.color) room.accentLight.color.setHex(0x86a8bd);
  }

  // Real shadows: the renderer shadow map is on, the scanned ceiling lamp spot and
  // the sun through the back window cast shadows (tuneCeilingLamp, addSunlight),
  // and every matte solid mesh receives them. The old flat contact-shadow floor
  // decals (app.roomShadows, app.equipmentShadows) are hidden so they do not fight
  // the real shadows. Glowing, unlit and transparent helper meshes (target rings,
  // screens, embers, window glass, ceiling light panels, the lamp lens and the
  // scripted hand) stay out of the shadow pass.
  var NO_SHADOW_NAMES = {
    'HandModel': 1, 'ScanWall:window': 1, 'Model:mainCeilingLightLens': 1,
    'ContactShadows': 1, 'MedicalRoom:glow': 1, 'MedicalRoom:accent': 1
  };
  // Only these meshes can throw a shadow into the room: the lamp spot sees the
  // bed, patient, tray, tools and drip stand, and the sun patch sees the window
  // mask, the bed-head unit, the bed, patient, tray and the corner cabinet under
  // the window. All other matte meshes still RECEIVE shadows but do not cast, so
  // the shadow pass skips the other scanned props (walls, sink, carts, corner
  // chair/stool, plant, door, clock ...): about 250k fewer triangles per frame.
  var CAST_NAMES = {
    'CustomHospitalBed': 1, 'TrayInsert': 1, 'ScanWall:bedHead': 1,
    'Model:tools%20tray': 1, 'Model:infusionStand': 1,
    'Model:cornerCabinet': 1, 'Model:cornerMonitor': 1
  };
  function shadowFlags(o, toolSet) {
    if (!o || !o.isMesh || !o.material) return;
    var name = String(o.name || '');
    if (name.indexOf('SunBlocker') === 0) { o.castShadow = true; o.receiveShadow = false; return; }
    var mats = Array.isArray(o.material) ? o.material : [o.material];
    var ok = !(NO_SHADOW_NAMES[name] || name.indexOf('ceilingPanel') >= 0);
    for (var i = 0; ok && i < mats.length; i++) {
      var m = mats[i];
      if (!m || m.isMeshBasicMaterial || m.transparent || m.visible === false) ok = false;
    }
    o.receiveShadow = ok;
    o.castShadow = ok && !!(CAST_NAMES[name] || name.indexOf('Model:patient') === 0 || (toolSet && toolSet.has(o)));
  }
  function applyShadowFlags(root) {
    var sim = window.sim, tray = sim && sim.tray;
    var toolSet = null;
    if (tray && tray.toolsById && tray.toolsById.forEach) {
      toolSet = new Set();
      tray.toolsById.forEach(function (tool) {
        if (tool && tool.group) tool.group.traverse(function (o) { if (o.isMesh) toolSet.add(o); });
      });
    }
    if (root && root.traverse) root.traverse(function (o) { shadowFlags(o, toolSet); });
  }
  function tuneShadows(app) {
    [app.roomShadows, app.equipmentShadows].forEach(function (holder) {
      if (!holder || !holder.mesh) return;
      var mats = Array.isArray(holder.mesh.material) ? holder.mesh.material : [holder.mesh.material];
      mats.forEach(function (m) {
        if (!m) return;
        m.visible = false;
        m.needsUpdate = true;
      });
      holder.mesh.visible = false;
    });
    var r = app.renderer;
    if (r && r.shadowMap) {
      r.shadowMap.enabled = true;
      r.shadowMap.needsUpdate = true;
    }
    if (app.scene) applyShadowFlags(app.scene);
  }

  // Interior light balance for the real shadows: the room's two fill directional
  // lights (2.2 and 0.7) and its hemisphere sky are softened a little so the
  // ceiling lamp spot and the sun read as the light sources: shadows stay visible
  // and the sun patch on the floor is not washed out by flat fill light. The room
  // group holds the hemisphere, the two fill directionals, the lamp spot and the
  // fill spot; SunLight is added to the scene later and is not touched here.
  function tuneRoomLights(app) {
    var group = app.room && app.room.group;
    if (!group || !group.children) return;
    var dirs = [];
    group.children.forEach(function (o) {
      if (o.isHemisphereLight) {
        o.intensity = 0.9;
        if (o.groundColor) o.groundColor.setHex(0x9aa2ab);
      } else if (o.isDirectionalLight) dirs.push(o);
    });
    if (dirs[0]) dirs[0].intensity = 1.2;
    if (dirs[1]) dirs[1].intensity = 0.5;
  }

  // Sunlight through the window on the back wall. The scanned back wall is one
  // painted skin with no hole for the window, so an invisible shadow-only mask
  // (colorWrite off, never seen by the camera) stands in the wall plane: it blocks
  // the sun everywhere except the glazed opening and carries the white frame bars,
  // centre mullion and transom (same sizes as tools/make_scan_walls.py), so the
  // sun falls through the panes and draws the cross bars on the floor. The warm
  // low directional light comes from behind the back wall, aimed so the patch
  // lands on the open floor in front of the tray (the bed-head trunking blocks
  // the upper-left panes), and casts real shadows from everything in its path
  // (tray stand, bed, patient, props). Returns its numbers for status.notes.
  function addSunlight(app, proto) {
    if (!app || !app.scene || !proto || !proto.Mesh || !proto.BoxGeo) return null;
    var fill = null;
    app.scene.traverse(function (o) { if (!fill && o.isDirectionalLight) fill = o; });
    if (!fill) return null;
    var DirCtor = fill.constructor;
    // window on the back wall: wall-local 4.90..7.50 from x = -4.30, y 1.44..2.60,
    // frame 65 mm, mullion 50 mm at x = 1.90, transom 44 mm at y = 2.10
    var W = { x0: 0.60, x1: 3.20, y0: 1.44, y1: 2.60, fw: 0.065, mx: 0.025, tr: 0.022, ym: 2.10, z: -5.80 };
    // the loaded glass pane (ScanWall:window, x 0.65..3.14, y 1.50..2.55) must sit
    // inside the mask opening; if the wall scans are rebuilt with another window,
    // notes.sun.mismatch says so
    var mismatch = false;
    var glass = app.scene.getObjectByName('ScanWall:window');
    if (glass && glass.geometry) {
      if (!glass.geometry.boundingBox && glass.geometry.computeBoundingBox) glass.geometry.computeBoundingBox();
      var gb = glass.geometry.boundingBox;
      if (gb && (Math.abs(gb.min.x - 0.65) > 0.08 || Math.abs(gb.max.x - 3.14) > 0.08 ||
                 Math.abs(gb.min.y - 1.50) > 0.08 || Math.abs(gb.max.y - 2.55) > 0.08)) mismatch = true;
    }
    var dx = -0.36, dy = -1.30, dz = 3.05;                      // sun direction into the room
    var dl = Math.sqrt(dx * dx + dy * dy + dz * dz);
    dx /= dl; dy /= dl; dz /= dl;
    var wcx = (W.x0 + W.x1) / 2, wcy = (W.y0 + W.y1) / 2;
    var tf = wcy / -dy;                                          // window centre -> floor
    var tx = wcx + dx * tf, tz = W.z + dz * tf;                  // sun patch centre on the floor
    var sun = new DirCtor(0xffd39a, 5.0);
    sun.name = 'SunLight';
    sun.position.set(tx - dx * 16, 0.4 - dy * 16, tz - dz * 16);
    sun.target.position.set(tx, 0.4, tz);
    sun.castShadow = true;
    if (sun.shadow) {
      sun.shadow.mapSize.set(2048, 2048);
      sun.shadow.camera.left = -7; sun.shadow.camera.right = 7;
      sun.shadow.camera.top = 7; sun.shadow.camera.bottom = -7;
      sun.shadow.camera.near = 1; sun.shadow.camera.far = 34;
      sun.shadow.camera.updateProjectionMatrix();
      sun.shadow.bias = -0.0006;
      sun.shadow.normalBias = 0.03;
      sun.shadow.radius = 2.2;
    }
    app.scene.add(sun);
    app.scene.add(sun.target);
    // invisible shadow mask in the back-wall plane with the window opening
    var accent = app.scene.getObjectByName('MedicalRoom:accent');
    var maskMat = accent && accent.material ? accent.material.clone() : null;
    var boxes = [];
    function mbox(x0, x1, y0, y1, z0, z1) { boxes.push([x0, x1, y0, y1, z0, z1]); }
    if (maskMat) {
      maskMat.name = 'SunBlockerMat';
      maskMat.colorWrite = false;
      maskMat.depthWrite = false;
      maskMat.vertexColors = false;
      maskMat.toneMapped = true;
      maskMat.side = 2;
      maskMat.needsUpdate = true;
      // wall around the opening (0.15 m thick, front face on the wall plane)
      mbox(-5.2, W.x0, -0.6, 4.6, W.z - 0.15, W.z);
      mbox(W.x1, 5.2, -0.6, 4.6, W.z - 0.15, W.z);
      mbox(W.x0, W.x1, -0.6, W.y0, W.z - 0.15, W.z);
      mbox(W.x0, W.x1, W.y1, 4.6, W.z - 0.15, W.z);
      // window frame bars, centre mullion and transom (70 mm deep, as the scan)
      var zf1 = W.z + 0.070;
      mbox(W.x0, W.x0 + W.fw, W.y0, W.y1, W.z, zf1);
      mbox(W.x1 - W.fw, W.x1, W.y0, W.y1, W.z, zf1);
      mbox(W.x0 + W.fw, W.x1 - W.fw, W.y0, W.y0 + W.fw, W.z, zf1);
      mbox(W.x0 + W.fw, W.x1 - W.fw, W.y1 - W.fw, W.y1, W.z, zf1);
      mbox(wcx - W.mx, wcx + W.mx, W.y0 + W.fw, W.y1 - W.fw, W.z, zf1);
      mbox(W.x0 + W.fw, W.x1 - W.fw, W.ym - W.tr, W.ym + W.tr, W.z, zf1);
      boxes.forEach(function (b, i) {
        var m = new proto.Mesh(new proto.BoxGeo(1, 1, 1), maskMat);
        m.name = 'SunBlocker' + (i + 1);
        m.position.set((b[0] + b[1]) / 2, (b[2] + b[3]) / 2, (b[4] + b[5]) / 2);
        m.scale.set(b[1] - b[0], b[3] - b[2], b[5] - b[4]);
        m.castShadow = true;
        m.receiveShadow = false;
        m.matrixAutoUpdate = false;
        m.updateMatrix();
        app.scene.add(m);
      });
    }
    app.scene.updateMatrixWorld(true);
    return {
      color: '#' + sun.color.getHexString(), intensity: sun.intensity,
      from: sun.position.toArray().map(function (v) { return +v.toFixed(2); }),
      floor: [+tx.toFixed(2), 0, +tz.toFixed(2)], blocker: !!maskMat, mask: boxes.length, mismatch: mismatch
    };
  }

  // The vitals screen (the patient monitor, a child of the drip-stand group) sits
  // right under the scenario panel that shows the next steps. The app turns the
  // panel to the player every frame (panel.faceCamera), so this runs every frame
  // after it (renderer.render wrapper): the monitor screen gets the panel's centre
  // x/z, the panel's yaw and no tilt, with the top of its housing (0.28 m half
  // height) a small gap below the panel's bottom edge/mount, so the two screens
  // read as one stacked unit. The stand, pole and arm stay where they are; the
  // FLOOR_WALK entry for the screen column keeps the player from walking into it.
  function alignMonitorUnderPanel(app) {
    var panel = app && app.panel, mon = app && app.monitor;
    if (!panel || !panel.group || !mon || !mon.screenGroup || !mon.group) return;
    var pg = panel.group, sg = mon.screenGroup, mg = mon.group;
    // panel frame is 0.9975 m tall (half 0.49875); keep the monitor housing 0.11 m
    // below the frame bottom -> its hanger brackets meet the panel mount (the
    // mount block reaches 0.07..0.14 m below the frame bottom)
    var screenY = pg.position.y - 0.9975 / 2 - 0.11 - 0.28;
    sg.position.set(pg.position.x - mg.position.x, screenY - mg.position.y, pg.position.z - mg.position.z);
    sg.rotation.set(0, pg.rotation.y, 0);
  }

  // The scanned ceiling lamp (models/main celing light.glb) is a jointed arm with a
  // round head; its glass diffuser is the round plate on the underside of the head.
  // The room's surgical spotlight and accent point light were set for the old
  // built-in lamp head (0, 2.53, -2.12), so the light came from a spot the new lamp
  // does not cover. This finds the diffuser from the mesh itself (the cluster of
  // downward-facing triangles above the handle tip and below the arm), turns those
  // triangles into a glowing lens that emits the lamp's own texture, and moves the
  // light onto the diffuser: the spot just under the glass, aimed straight down at
  // the bed and casting real shadows, and in place of the old point light (which
  // lit the ceiling above the lamp) a wide fill spot aimed straight down. If the
  // scan does not match that shape, the lights still move to the centroid of the
  // head's downward faces and the result carries fallback: true. Returns the
  // measured diffuser (world centre, radius) for status.notes, or null if the
  // model has no usable faces.
  function tuneCeilingLamp(app, model, proto) {
    if (!model || !model.geometry || !model.geometry.index || !proto.Geo) return null;
    model.updateMatrixWorld(true);
    var g = model.geometry, pos = g.attributes.position.array, idx = g.index.array, me = model.matrixWorld.elements;
    var nV = pos.length / 3, i, k;
    var wx = new Float64Array(nV), wy = new Float64Array(nV), wz = new Float64Array(nV);
    var minY = Infinity;
    for (i = 0; i < nV; i++) {
      var x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
      wx[i] = me[0] * x + me[4] * y + me[8] * z + me[12];
      wy[i] = me[1] * x + me[5] * y + me[9] * z + me[13];
      wz[i] = me[2] * x + me[6] * y + me[10] * z + me[14];
      if (wy[i] < minY) minY = wy[i];
    }
    // downward-facing triangles of the head: above the handle tip (minY + 0.07)
    // and below the arm (minY + 0.17)
    var faces = [];
    for (i = 0; i < idx.length; i += 3) {
      var a = idx[i], b = idx[i + 1], c = idx[i + 2];
      var e1x = wx[b] - wx[a], e1y = wy[b] - wy[a], e1z = wz[b] - wz[a];
      var e2x = wx[c] - wx[a], e2y = wy[c] - wy[a], e2z = wz[c] - wz[a];
      var nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x;
      var len = Math.sqrt(nx * nx + ny * ny + nz * nz);
      if (len < 1e-12 || ny / len > -0.96) continue;
      var cy0 = (wy[a] + wy[b] + wy[c]) / 3;
      if (cy0 < minY + 0.07 || cy0 > minY + 0.17) continue;
      faces.push({ tri: i, x: (wx[a] + wx[b] + wx[c]) / 3, y: cy0, z: (wz[a] + wz[b] + wz[c]) / 3, a: len / 2 });
    }
    if (faces.length < 10) return null;
    // start on the largest downward face and mean-shift to the round diffuser centre
    var seed = faces[0];
    faces.forEach(function (f) { if (f.a > seed.a) seed = f; });
    var cx = seed.x, cy = seed.y, cz = seed.z, R = 0.135, tot, sx, sy, sz, lens = [];
    for (k = 0; k < 8; k++) {
      tot = 0; sx = 0; sy = 0; sz = 0;
      faces.forEach(function (f) {
        var dx = f.x - cx, dz = f.z - cz;
        if (dx * dx + dz * dz <= R * R) { tot += f.a; sx += f.x * f.a; sy += f.y * f.a; sz += f.z * f.a; }
      });
      if (tot <= 0) return null;
      cx = sx / tot; cy = sy / tot; cz = sz / tot;
    }
    tot = 0; sx = 0; sy = 0; sz = 0; lens = [];
    faces.forEach(function (f) {
      var dx = f.x - cx, dz = f.z - cz;
      if (dx * dx + dz * dz <= R * R) { lens.push(f); tot += f.a; sx += f.x * f.a; sy += f.y * f.a; sz += f.z * f.a; }
    });
    var radius = Math.sqrt(tot / Math.PI);
    cx = sx / tot; cy = sy / tot; cz = sz / tot;
    var found = radius > 0.04 && radius < 0.2;
    if (!found) {
      // unexpected scan: keep the lights on the head (all downward faces above
      // the handle), not on the old built-in spot; no lens glow in that case
      tot = 0; sx = 0; sy = 0; sz = 0;
      faces.forEach(function (f) { tot += f.a; sx += f.x * f.a; sy += f.y * f.a; sz += f.z * f.a; });
      cx = sx / tot; cy = sy / tot; cz = sz / tot; radius = 0; lens = [];
    }
    if (found) {
      // split the diffuser triangles off the lamp mesh; the lens copy emits the
      // lamp texture (same UV map), so the glass glows in its real shape
      var isLens = {};
      lens.forEach(function (f) { isLens[f.tri] = 1; });
      var lensIdx = [], bodyIdx = [];
      for (i = 0; i < idx.length; i += 3) {
        var dst = isLens[i] ? lensIdx : bodyIdx;
        dst.push(idx[i], idx[i + 1], idx[i + 2]);
      }
      var IA = proto.IndexAttr || proto.Attr;
      var lg = g.clone();
      lg.setIndex(new IA(new Uint32Array(lensIdx), 1));
      lg.computeBoundingBox(); lg.computeBoundingSphere();
      g.setIndex(new IA(new Uint32Array(bodyIdx), 1));
      g.computeBoundingBox(); g.computeBoundingSphere();
      var lm = model.material.clone();
      if (lm.map) lm.emissiveMap = lm.map;
      if (lm.emissive) lm.emissive.setRGB(LAMP_GLOW, LAMP_GLOW * 0.965, LAMP_GLOW * 0.875);
      lm.needsUpdate = true;
      var lensMesh = new proto.Mesh(lg, lm);
      lensMesh.name = 'Model:mainCeilingLightLens';
      lensMesh.castShadow = false; lensMesh.receiveShadow = false;
      model.add(lensMesh);
    }
    // move the room lights onto the diffuser: the surgical spot just under the
    // glass (it casts the real lamp shadows on the bed and floor) and a wide fill
    // spot aimed straight down in place of the old point light. The point light at
    // the lamp head lit the ceiling right above the lamp, so the light looked as
    // if it also came out of the ceiling; the downward spot keeps every ray below
    // the diffuser, so the light leaves the lamp model only.
    var out = { lens: [cx, cy, cz].map(function (v) { return +v.toFixed(3); }), radius: +radius.toFixed(3), tris: lens.length };
    if (!found) out.fallback = true;
    var oldPoint = null;
    app.scene.traverse(function (o) {
      if (o.isSpotLight) {
        o.position.set(cx, cy - 0.02, cz);
        if (o.target) {
          o.target.position.set(cx, 0.82, cz);
          o.target.updateMatrixWorld(true);
        }
        o.castShadow = true;
        if (o.shadow) {
          o.shadow.mapSize.set(1024, 1024);
          o.shadow.camera.near = 0.15;
          o.shadow.camera.far = 6.0;
          o.shadow.bias = -0.0008;
          o.shadow.normalBias = 0.02;
          o.shadow.radius = 5;
        }
        o.intensity = 11;
        o.updateMatrixWorld(true);
        out.spot = [cx, cy - 0.02, cz].map(function (v) { return +v.toFixed(3); });
        out.aim = [cx, 0.82, cz].map(function (v) { return +v.toFixed(3); });
        out.spotShadow = true;
      } else if (o.isPointLight) {
        oldPoint = o;
      }
    });
    if (oldPoint) {
      var SpotCtor = app.room && app.room.surgicalLight && app.room.surgicalLight.constructor;
      var parent = oldPoint.parent;
      if (SpotCtor && parent) {
        var fill = new SpotCtor(oldPoint.color.getHex(), 6.5, 12, 1.15, 0.95, 2);
        fill.name = 'CeilingLampFill';
        fill.position.set(cx, cy - 0.05, cz);
        fill.target.position.set(cx, 0.30, cz);
        fill.castShadow = false;
        parent.add(fill);
        parent.add(fill.target);
        fill.target.updateMatrixWorld(true);
        fill.updateMatrixWorld(true);
        parent.remove(oldPoint);
        app.room.accentLight = fill;
        out.accent = [cx, cy - 0.05, cz].map(function (v) { return +v.toFixed(3); });
        out.accentAim = [cx, 0.30, cz].map(function (v) { return +v.toFixed(3); });
        out.accentSpot = true;
      } else {
        oldPoint.position.set(cx, cy - 0.05, cz);
        oldPoint.updateMatrixWorld(true);
        out.accent = [cx, cy - 0.05, cz].map(function (v) { return +v.toFixed(3); });
      }
    }
    return out;
  }

  function hideProcedural(group) {
    group.traverse(function (o) {
      if (o !== group && o.isMesh) o.visible = false;
    });
  }

  // The procedural IV line tube (rethemed colour 0xd3d2c4 in MedicalRoom:lit) was
  // drawn for the old person. Bend its free end (tube vertices with x < 0.70, smooth
  // blend) so the last ring ends on the scanned patient's ivArm site (world [x, y, z]).
  function tuneIvTube(app, target) {
    var mesh = app.scene.getObjectByName('MedicalRoom:lit');
    if (!mesh || !target || !mesh.geometry || !mesh.geometry.index || !mesh.geometry.attributes.color) return 0;
    var g = mesh.geometry, pos = g.attributes.position, col = g.attributes.color, idx = g.index.array;
    var tube = {}, other = {}, i, v, k;
    for (i = 0; i < idx.length; i += 3) {
      var isTube = true;
      for (v = 0; v < 3; v++) {
        k = idx[i + v];
        var c = (Math.round(col.getX(k) * 255) << 16) | (Math.round(col.getY(k) * 255) << 8) | Math.round(col.getZ(k) * 255);
        if (c !== 0xd3d2c4) { isTube = false; break; }
      }
      for (v = 0; v < 3; v++) (isTube ? tube : other)[idx[i + v]] = 1;
    }
    var XMAX = 0.70, xmin = 1e9, cx = 0, cy = 0, cz = 0, n = 0;
    Object.keys(tube).forEach(function (s) { if (!other[s] && pos.getX(+s) < xmin) xmin = pos.getX(+s); });
    Object.keys(tube).forEach(function (s) {
      if (other[s]) return;
      var x = pos.getX(+s);
      if (x < xmin + 0.03) { cx += x; cy += pos.getY(+s); cz += pos.getZ(+s); n++; }
    });
    if (!n || xmin >= XMAX) return 0;
    var dx = target[0] - cx / n, dy = target[1] - cy / n, dz = target[2] - cz / n, moved = 0;
    Object.keys(tube).forEach(function (s) {
      if (other[s]) return;
      var x = pos.getX(+s);
      var w = Math.min(1, Math.max(0, (XMAX - x) / (XMAX - xmin)));
      if (w <= 0) return;
      w = w * w * (3 - 2 * w);
      pos.setXYZ(+s, x + dx * w, pos.getY(+s) + dy * w, pos.getZ(+s) + dz * w);
      moved++;
    });
    pos.needsUpdate = true;
    g.computeBoundingBox();
    g.computeBoundingSphere();
    return moved;
  }

  function start() {
    var sim = window.sim;
    var app = sim && sim.app;
    if (!app || !app.scene) return false;
    var proto = pickConstructors(app.scene);
    if (!proto.Mesh || !proto.Geo || !proto.Attr) { status.failed.push('constructors'); flush(); return true; }
    status.notes.indexAttr = proto.IndexAttr ? proto.IndexAttr.name : 'MISSING';

    var tray = sim.tray;
    if (tray && tray.group) proto.Group = tray.group.constructor;
    var jobs = [];
    rethemeRoom(app);
    tuneShadows(app);
    try { tuneRoomLights(app); } catch (e) { status.failed.push('room lights: ' + e.message); }
    var ctx = { bedGroup: null };

    // 1. tray tools
    try { status.notes.epipenUpright = standUpEpipen(tray); } catch (e) { status.failed.push('epipen upright: ' + e.message); }
    TOOL_MODELS.forEach(function (entry) {
      var tool = tray && tray.toolsById && tray.toolsById.get(entry.id);
      if (!tool || !tool.group) { status.failed.push(entry.file + ' (no tool ' + entry.id + ')'); return; }
      jobs.push(loadGLB(MODEL_DIR + encodeURIComponent(entry.file), proto).then(function (model) {
        var procBox = bboxOfGroup(tool.group, proto);
        var fit = fitInto(model, procBox, entry.rot);
        var flat = placeModelFlat(model, tool.group, entry.rot, fit.scale, proto);
        hideProcedural(tool.group);
        tool.group.add(model);
        tool.modelMesh = model;
        status.loaded.push(entry.file);
        status.notes[entry.id] = { scale: +fit.scale.toFixed(3), size: flat.size.map(function (v) { return +v.toFixed(3); }), proc: fit.target.map(function (v) { return +v.toFixed(3); }) };
      }).catch(function (e) { status.failed.push(entry.file + ': ' + e.message); }));
    });

    // 2. tool tray
    if (tray && tray.group) {
      var trayMesh = tray.group.children.filter(function (c) { return c.name === 'ToolTray'; })[0];
      if (trayMesh) {
        jobs.push(loadGLB(MODEL_DIR + encodeURIComponent(TRAY_FILE), proto).then(function (model) {
          // The splat tray is modelled with Z up (height), X width, Y depth. Rotate -90deg
          // about X so Z becomes world Y, then put its base on the floor and its top
          // surface at the procedural tray height (0.955), widened to the 1.04 m top.
          model.rotation.x = -Math.PI / 2;
          // With the -90deg X rotation: local X -> world X, local Y -> world -Z,
          // local Z -> world Y. Scale is applied in LOCAL axes, so map them accordingly:
          // local x = width 1.32, local y = depth 0.94, local z = height 0.955.
          var rb0 = rotatedModelBox(model);
          var ex = rb0.max[0] - rb0.min[0];
          var ey = rb0.max[1] - rb0.min[1]; // world Y extent at scale 1 (= local Z)
          var ez = rb0.max[2] - rb0.min[2]; // world Z extent at scale 1 (= local Y)
          model.scale.set(1.32 / ex, 0.94 / ez, 0.955 / ey);
          var rb = rotatedModelBox(model);
          var cx = (rb.max[0] + rb.min[0]) / 2, cz = (rb.max[2] + rb.min[2]) / 2;
          model.position.set(-cx, -rb.min[1], -cz);
          // plain white tray: neutralise the splat colours (keep only the shading)
          var wcol = model.geometry && model.geometry.attributes && model.geometry.attributes.color;
          if (wcol) {
            var wa = wcol.array;
            for (var wi = 0; wi + 2 < wa.length; wi += 3) {
              var wl = 0.2126 * wa[wi] + 0.7152 * wa[wi + 1] + 0.0722 * wa[wi + 2];
              var wn = 0.80 + 0.20 * Math.min(1, Math.max(0, wl));
              wa[wi] = wn; wa[wi + 1] = wn; wa[wi + 2] = wn;
            }
            wcol.needsUpdate = true;
          }
          trayMesh.visible = false;
          tray.group.add(model);
          tray.modelMesh = model;
          var insert = makeTrayInsert(proto);
          tray.group.add(insert);
          tray.insertMesh = insert;
          status.loaded.push(TRAY_FILE);
          status.notes.tray = { localScale: [model.scale.x, model.scale.y, model.scale.z].map(function (v) { return +v.toFixed(3); }) };
        }).catch(function (e) { status.failed.push(TRAY_FILE + ': ' + e.message); }));
      } else {
        status.failed.push(TRAY_FILE + ' (no ToolTray mesh)');
      }
    }

    // 3. hospital bed: the clean modelled bed back in place of the room's built-in bed
    jobs.push(loadGLB(MODEL_DIR + encodeURIComponent(BED_FILE), proto).then(function (model) {
      // Bed frame: X = width, Y = length (headboard at -Y), Z = up. Apply -90deg about X
      // (Z up -> world Y) then 180deg about Y so the headboard lands at the far (-Z) end,
      // matching the patient's head and the room's built-in bed.
      model.rotation.order = 'YXZ';
      model.rotation.set(-Math.PI / 2, Math.PI, 0);
      var rb = rotatedModelBox(model);
      // After the rotation local X is world X, local Y is world Z (length) and
      // local Z is world Y (height). Width and height keep the 2.06 m fit scale;
      // the length uses BED_LEN so the head end stays at BED_HEAD_Z and the foot
      // end moves out under the patient's feet.
      var len0 = rb.max[2] - rb.min[2];
      var bscale = 2.06 / len0;
      var blen = BED_LEN / len0;
      var bx = (rb.max[0] + rb.min[0]) / 2;
      model.scale.set(bscale, blen, bscale);
      model.position.set(-bx * bscale, -rb.min[1] * bscale, BED_HEAD_Z - rb.min[2] * blen);
      model.name = 'CustomHospitalBed';
      app.scene.add(model);
      ctx.bedGroup = model;
      status.loaded.push(BED_FILE);
      status.notes.bed = { scale: +bscale.toFixed(3), lengthScale: +blen.toFixed(3), width: +((rb.max[0] - rb.min[0]) * bscale).toFixed(3), height: +((rb.max[1] - rb.min[1]) * bscale).toFixed(3), length: BED_LEN };
      try { installWalkSolids(app); } catch (e) { status.failed.push('walk solids: ' + e.message); }
    }).catch(function (e) { status.failed.push(BED_FILE + ': ' + e.message); }));

    // 4. drop the room's built-in bed (only the custom bed above stays)
    try { status.notes.oldBed = stripOldBed(app, proto); } catch (e) { status.failed.push('old bed: ' + e.message); }

    // 5. patient: split body + head scans (proportions untouched); the head is
    //    attached to the head pivot so the airway chin lift tilts the real head
    jobs.push(Promise.all([
      loadGLB(MODEL_DIR + encodeURIComponent(BODY_FILE), proto),
      loadGLB(MODEL_DIR + encodeURIComponent(HEAD_FILE), proto),
    ]).then(function (meshes) {
      status.notes.targets = placePatient(app, meshes[0], meshes[1], proto);
      status.loaded.push(BODY_FILE, HEAD_FILE);
    }).catch(function (e) { status.failed.push(BODY_FILE + '+' + HEAD_FILE + ': ' + e.message); }));

    // 6. scanned props that replace the room's built-in ones: strip the built-in
    //    triangles from the room mesh first (corner cart, monitor, gas bottles,
    //    hose, chair, stool; right-wall door, shelf, wall cabinet; left-side clock,
    //    sink run, bin, cart, plant, first-aid sign), then load the corner set
    //    (rolling cabinet with the screen on top, oxygen stand, armchair, rolling
    //    stool) and the wall/floor props (door, vent, wire rack, wall cabinet,
    //    clock, sink counter, bin, rolling cart, plant, first-aid cabinet)
    try { status.notes.strips = stripProps(app, proto); } catch (e) { status.failed.push('strip props: ' + e.message); }
    loadProps(app, proto, status, jobs, CORNER);
    loadProps(app, proto, status, jobs, WALL_PROPS);

    // sun through the window on the back wall (real shadows from the sun light)
    try { status.notes.sun = addSunlight(app, proto); } catch (e) { status.failed.push('sunlight: ' + e.message); }

    // 7. scanned-style walls: drop the built-in flat wall finish (wall slabs,
    //    wainscot, trims, window frame, bed-head panel, accent strips, switch,
    //    poster, wall cabinet), then load the painted wall models, the glowing
    //    window view, the bed-head unit and the wall cabinet
    try { status.notes.oldWalls = stripOldWalls(app, proto); } catch (e) { status.failed.push('strip walls: ' + e.message); }
    loadWalls(app, proto, status, jobs);

    respaceTools(tray);
    Promise.all(jobs).then(function () {
      // bend the free end of the procedural IV line onto the scanned fore-arm
      try {
        var pg = app.patientModel && app.patientModel.group;
        var iv = status.notes.targets && status.notes.targets.sites && status.notes.targets.sites.ivArm;
        if (pg && iv) {
          pg.updateMatrixWorld(true);
          var ip = new (app.scene.position.constructor)(iv[0], iv[1], iv[2]).applyMatrix4(pg.matrixWorld);
          status.notes.ivTube = { target: [+ip.x.toFixed(3), +ip.y.toFixed(3), +ip.z.toFixed(3)], moved: tuneIvTube(app, [ip.x, ip.y, ip.z]) };
        }
      } catch (e) { status.failed.push('iv tube: ' + e.message); }
      try { installOcclusion(app, ctx); } catch (e) { status.failed.push('occlusion: ' + e.message); }
      // real shadow flags for every loaded scan, prop, tool, the bed and the patient
      try { applyShadowFlags(app.scene); } catch (e) { status.failed.push('shadows: ' + e.message); }
      flush();
    });

    // the chest zone symbol sits on the needle site for the chest needle and on the
    // chest tube site for the chest tube (real-life insertion points differ)
    function requiredToolId() {
      var sc = sim.scenario;
      if (!sc || sc.state !== 'running' || !sc.scenario) return null;
      var stage = sc.currentStage, step = sc.currentStep;
      if (step && step.tool) return step.tool;
      var i, j;
      if (stage && stage.steps) {
        for (i = sc.stepIndex; i < stage.steps.length; i++) if (stage.steps[i].tool) return stage.steps[i].tool;
      }
      var stages = sc.scenario.stages || [];
      for (j = sc.stageIndex + 1; j < stages.length; j++) {
        var st = stages[j];
        if (!st.steps) continue;
        for (i = 0; i < st.steps.length; i++) if (st.steps[i].tool) return st.steps[i].tool;
      }
      return null;
    }
    var qTmp = new (app.scene.quaternion.constructor)();
    var qTmp2 = new (app.scene.quaternion.constructor)();
    var xTmp = new (app.scene.position.constructor)(1, 0, 0);
    var yTmp = new (app.scene.position.constructor)(0, 1, 0);
    var lastOrient = {};
    function toolForZone(entry, held, reqId) {
      if (held && entry.acceptedTools.has(held.id)) return held;
      if (reqId && entry.acceptedTools.has(reqId)) return sim.tray.toolsById.get(reqId);
      return null;
    }
    function updateSites() {
      var ps = window.__patientSites;
      var heldTool = sim.interaction && sim.interaction.held;
      var reqTool = requiredToolId();
      var which = 'needle';
      if (ps && ps.setChestSite) {
        var tool = (heldTool && (heldTool.id === 'chestNeedle' || heldTool.id === 'chestTube')) ? heldTool.id : reqTool;
        which = tool === 'chestTube' ? 'tube' : 'needle';
        ps.setChestSite(which);
      }
      // placed-tool orientation: flat tray pose rotated by the zone yaw for the tool
      // that is about to be placed (group rotation E = yaw * tool.homeQuaternion)
      if (!tray || !tray.targets) return;
      tray.targets.forEach(function (entry) {
        var tl = toolForZone(entry, heldTool, reqTool);
        if (!tl || !tl.homeQuaternion) return;
        var key = tl.id + ':' + (entry.id === 'chest' ? which : '');
        if (lastOrient[entry.id] === key) return;
        lastOrient[entry.id] = key;
        var yaw = entry.id === 'chest' ? (which === 'tube' ? PLACE_YAW.chestTube : PLACE_YAW.chestNeedle) : PLACE_YAW[entry.id];
        if (yaw === undefined) yaw = 0;
        qTmp.setFromAxisAngle(xTmp, PLACE_PITCH[entry.id] || 0);
        qTmp.multiply(qTmp2.setFromAxisAngle(yTmp, yaw));
        qTmp.multiply(tl.homeQuaternion);
        entry.placeEuler.setFromQuaternion(qTmp);
      });
    }
    if (!app.__sitesWrapped) {
      app.__sitesWrapped = true;
      try { alignMonitorUnderPanel(app); } catch (e) { status.failed.push('monitor layout: ' + e.message); }
      var origRender = app.renderer.render;
      app.renderer.render = function (scene, camera) {
        try { updateSites(); } catch (e) {}
        try { alignMonitorUnderPanel(app); } catch (e) {}
        return origRender.call(this, scene, camera);
      };
    }
    return true;
  }

  var tries = 0;
  var timer = setInterval(function () {
    tries += 1;
    if (window.__modelsDisabled || tries > 200) { clearInterval(timer); return; }
    if (start()) {
      clearInterval(timer);
    }
  }, 50);
})();
