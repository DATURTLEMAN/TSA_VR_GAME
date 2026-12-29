/**
 * Mystical floating-artifact highlight for the tools resting in the tray.
 *
 *   - Hovering the crosshair over a tray item activates that item: it rises smoothly,
 *     levitates 3-4.6 cm above the liner, drifts in a slow figure-eight and rocks a
 *     little on the tray X/Z axes (only tool.group is moved; home stays).
 *   - Only the item directly under the crosshair activates: the crosshair ray must
 *     hit the item's visible mesh. The crosshair is shown only while the mouse is
 *     captured during a running scenario; with a free cursor nothing activates.
 *     Looking near an item does nothing, and all other tools rest at home. In a
 *     headset a controller pointing at an item counts as hover instead.
 *   - An invisible box wraps each resting item and grows up to its floating pose. The
 *     hover ray sees the boxes only for the item already hovered (the same set the app
 *     pick ray tests), so the crosshair stays on an item while it rises, a click on
 *     the floating item still lands, and no invisible box hides another item.
 *   - Hover, pick, place and hold reach 8 m, so the player can use the tray items and
 *     the patient targets from anywhere in the room (the app's own ray stops at 1.3 m).
 *   - Each patient target ring gets an invisible hit box (a cube centred on the ring,
 *     as wide as the ring plus 3 cm on each side), exposed as ring.__padRaycast.
 *     custom-models.js owns the ring raycast (visibility and occluder rules) and calls
 *     that hook; the box only counts while the held tool belongs on that target. So a
 *     click on the marked site works from a few steps back (the ring itself is a 1 cm
 *     thin torus).
 *   - An EpiPen-style "hold on the target" step also counts while the pointing ray is
 *     on the target of the held tool, not only when the held item touches the
 *     patient's body box: on desktop that is the crosshair (pointer captured,
 *     scenario running, menu closed); in a headset it is the controller ray. The
 *     target ring lights up while the ray is on it. In a headset a trigger release
 *     while pointing at a target ring also places the held tool there (for place
 *     steps); a hold step is never placed early by a click. In a headset the
 *     controller beam stretches to the target while the ray is on it, the target
 *     ring is shown even when hint rings are hidden, and during a hold step the
 *     ring swells and closes in as the hold fills.
 *   - A hold step (the EpiPen on the thigh) fills only while the player keeps the
 *     button down - the left mouse button on desktop, the trigger in a headset -
 *     and the tool is on its target (held in contact, or the pointing ray is on the
 *     target). Like the chin lift, letting the button go pauses the progress and it
 *     drops back to zero after the app's short grace time. A click or trigger
 *     release never gives the tool up during a hold step, even off the target, so
 *     the EpiPen stays in the hand until the hold completes. The step text tells the
 *     player to hold the button.
 *   - In practice (training) mode with "Training hints" on, a small golden arrow
 *     hovers and bobs above the tool the current step needs, pointing down at it.
 *     It hides when the tool is in the hand, in certification / hard runs, when
 *     hints are off, and on steps that need no tool.
 *   - A warm golden-orange Fresnel rim is added to the tool material (soft pulsing
 *     emissive edge, injected through onBeforeCompile - no rebuild needed).
 *   - Two thin golden rune rings (outer octagon, inner 12-gon) counter-rotate and orbit
 *     around the tool, with small ember points drifting slowly upward.
 *   - While the item is hovered its rings are tight, the rim is bright and the bobbing
 *     is slow; bringing a hand near it tightens them a little more.
 *   - While a tool is held (interaction.held): the hand + forearm model (models/hand.glb,
 *     palm up, sleeve on) appears on the holding hand, rings fade out smoothly, the
 *     tool floats above the palm and keeps emitting embers (+ a soft rim).
 *   - Fly-to-hand: when the player picks a tray item (interaction._attachToHand), the
 *     item flies from the pose it had in the tray at that moment to the hand float
 *     spot on a small upward arc, turning smoothly from the tray pose into the hand
 *     pose, in 0.38 s with a smooth ease in and out. So there is no jump; the hand
 *     opens to its palm-up pose while the item arrives. The flight ends in the normal
 *     held pose (and follows the magnet if a target locks during it). A release, a
 *     placement or a reset during the flight ends it.
 *   - The EpiPen stands up while it is held: needle end down, blue end up, above the
 *     palm (it no longer lies along the hand). When it is held over its target (the
 *     pointing ray is on the target ring, or the hand reaches the target), it stands
 *     on the leg in the same upright pose the app gives it when it places it there
 *     after the hold, like a pen pressed down on the thigh.
 *   - Magnet lock while an item is held: when the held item is over a site that takes
 *     it - the pointing ray (desktop crosshair / headset controller beam) is on the
 *     target ring, or the holding hand is at the target box - it snaps onto the site
 *     in the exact pose the app gives it when placed, with a golden pulse ring, a
 *     click and a bright rim flash. It stays locked while the player keeps it there.
 *     When the ray leaves the ring or the hand moves off the target, the lock lets
 *     go and the item snaps back into the hand. The lock never places the item: a
 *     click or trigger release still does that, and a hold step is unchanged. Any
 *     tool the player holds follows this magnet, not only the EpiPen.
 *   - When a tool is put on the patient (interaction._place): the hand model moves
 *     from its rest spot to the placement point on the patient, lets the tool go
 *     (it appears there when the hand arrives), and then comes back to its rest
 *     spot in front of the player.
 *
 * Runtime only: the app bundle and the GLBs are not changed.
 */
(function () {
  'use strict';

  var state = { ready: false, count: 0, frames: 0, focused: [], holding: null, hovered: null, hand: false, handModel: false, handPose: 0, farUseError: null, arrow: null, holdDown: false, magnet: null, magnetError: null, fly: null, flyError: null };
  window.__artifactHighlight = state;

  // tuning
  var HOVER_BASE = 0.030;   // levitation above the resting spot (m)
  var HOVER_AMP = 0.016;    // -> 3.0..4.6 cm above the liner
  var ROI_FIG8 = 0.013;     // figure-eight drift amplitude (m)
  var ROCK = 0.045;         // rocking tilt about tray X/Z (rad, about 2.6 deg)
  var HOVER_DIST = 8.0;     // pointing-ray reach for tray items and patient targets: hover, pick, place, hold (m)
  var HAND_NEAR = 0.26;     // hand/controller proximity radius (m)
  var MAG_IN = 20;          // magnet: lock-in ease rate (1/s), a fast pull onto the target
  var MAG_OUT = 14;         // magnet: release ease rate (1/s), a quick snap back into the hand
  var MAG_GRACE = 0.16;     // magnet: seconds the hold survives after the ray leaves the target (s)
  var MAG_PULL = 0.10;      // magnet: the holding hand within this distance of the target box counts as over it (m)
  var MAG_RELEASE = 0.18;   // magnet: the holding hand must move this far from the target box to let go (m)
  var FLY_DUR = 0.38;       // pick: seconds for the picked item to fly from the tray to the hand
  var FLY_ARC = 0.12;       // pick: upward arc of the flight at mid-way (m)
  var EMBERS = 12;          // ember points per tool
  var EMBER_RISE = 0.115;   // ember travel height (m)
  var RIM_COLOR = [1.0, 0.47, 0.12]; // linear-space golden-orange
  var RING_OUTER = 0xff9a2a;
  var RING_INNER = 0xffc15a;
  var EMBER_COLOR = 0xff9a20;
  // normal blending: additive gold vanishes on the bright tray liner
  var BLENDING_SOFT = 1;
  var ARROW_COLOR = 0xffd23f; // practice-mode "needed tool" arrow
  var ARROW_GAP = 0.15;     // arrow tip above the top of the tool (m)
  var ARROW_BOB = 0.022;    // up-down drift of the arrow (m)
  var uid = 0;

  function noop() {}

  function rand(n) {
    var x = Math.sin(n * 12.9898) * 43758.5453;
    return x - Math.floor(x);
  }

  // Unit cube centered at the origin (non-indexed; used for invisible pick boxes).
  function makeUnitBox(Geo, Attr) {
    var p = [
      -0.5, 0.5, -0.5, 0.5, 0.5, -0.5, 0.5, 0.5, 0.5, -0.5, 0.5, -0.5, 0.5, 0.5, 0.5, -0.5, 0.5, 0.5,
      -0.5, -0.5, -0.5, 0.5, -0.5, 0.5, 0.5, -0.5, -0.5, -0.5, -0.5, -0.5, -0.5, -0.5, 0.5, 0.5, -0.5, 0.5,
      0.5, -0.5, -0.5, 0.5, 0.5, -0.5, 0.5, 0.5, 0.5, 0.5, -0.5, -0.5, 0.5, 0.5, 0.5, 0.5, -0.5, 0.5,
      -0.5, -0.5, -0.5, -0.5, -0.5, 0.5, -0.5, 0.5, 0.5, -0.5, -0.5, -0.5, -0.5, 0.5, 0.5, -0.5, 0.5, -0.5,
      -0.5, -0.5, 0.5, 0.5, -0.5, 0.5, 0.5, 0.5, 0.5, -0.5, -0.5, 0.5, 0.5, 0.5, 0.5, -0.5, 0.5, 0.5,
      -0.5, -0.5, -0.5, -0.5, 0.5, -0.5, 0.5, 0.5, -0.5, -0.5, -0.5, -0.5, 0.5, 0.5, -0.5, 0.5, -0.5, -0.5,
    ];
    var g = new Geo();
    g.setAttribute('position', new Attr(new Float32Array(p), 3));
    g.computeBoundingSphere();
    return g;
  }

  function init() {
    var sim = window.sim;
    var app = sim && sim.app;
    if (!app || !app.scene || !app.renderer || !app.camera) return false;
    var tray = sim.tray;
    if (!tray || !tray.group || !tray.toolsGroup || !tray.tools || !tray.targets) return false;
    var anyTarget = null;
    tray.targets.forEach(function (t) { if (!anyTarget && t.ring) anyTarget = t; });
    if (!anyTarget) return false;

    // Plain BufferGeometry (not the torus geometry of the target rings: its index and
    // UV/normal attributes would not match our own vertex list).
    var bleedPts = app.bleed && app.bleed.points;
    var bgSrc = (bleedPts && bleedPts.geometry) || (tray.insertMesh && tray.insertMesh.geometry) || null;
    if (!bgSrc) return false;

    // constructors taken from objects the app already created
    var C = {
      Vec3: app.scene.position.constructor,
      Quat: app.scene.quaternion.constructor,
      Group: app.rig.constructor,
      Mesh: anyTarget.ring.constructor,
      BasicMat: anyTarget.ring.material.constructor,
      Geo: bgSrc.constructor,
      Attr: bgSrc.attributes.position.constructor,
      Points: null,
      PointsMat: null,
      RBox: null,
      BoxGeo: null,
      LitMat: null,
      litPhong: false,
    };
    if (bleedPts && bleedPts.isPoints && bleedPts.material) {
      C.Points = bleedPts.constructor;
      C.PointsMat = bleedPts.material.constructor;
    }
    var geoTypes = {}, litSrc = null;
    app.scene.traverse(function (o) {
      if (o.geometry && o.geometry.index && !C.IndexAttr) C.IndexAttr = o.geometry.index.constructor;
      if (o.geometry && o.geometry.type && !geoTypes[o.geometry.type]) geoTypes[o.geometry.type] = o.geometry.constructor;
      if (!litSrc && o.isMesh && o.material && !Array.isArray(o.material) &&
        (o.material.isMeshPhongMaterial || o.material.isMeshStandardMaterial)) litSrc = o.material;
    });
    C.RBox = geoTypes.RoundedBoxGeometry || null;
    C.BoxGeo = geoTypes.BoxGeometry || null;
    if (litSrc) {
      C.LitMat = litSrc.constructor;
      C.litPhong = !!litSrc.isMeshPhongMaterial;
    }

    var toolsGroup = tray.toolsGroup;

    // Thin rune ring in the XZ plane: band segments broken by diamond glyphs.
    function makeRingGeometry(radius, band, sides, gapEvery) {
      var pos = [];
      function tri(a, b, c) { pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]); }
      function quad(a, b, c, d) { tri(a, b, c); tri(a, c, d); }
      function pt(r, a) { return [Math.cos(a) * r, 0, Math.sin(a) * r]; }
      var step = Math.PI * 2 / sides;
      var r0 = radius - band * 0.5, r1 = radius + band * 0.5;
      for (var i = 0; i < sides; i++) {
        var a0 = i * step;
        if (gapEvery && i % gapEvery === gapEvery - 1) {
          var am = a0 + step * 0.5;
          var rx = Math.cos(am), rz = Math.sin(am);
          var tx = -rz, tz = rx;
          var w = band * 0.8;
          var lit = radius + band * 1.5, lin = radius - band * 1.5;
          var c = pt(radius, am);
          quad(
            [rx * lit, 0, rz * lit],
            [c[0] + tx * w, 0, c[2] + tz * w],
            [rx * lin, 0, rz * lin],
            [c[0] - tx * w, 0, c[2] - tz * w]
          );
        } else {
          var a1 = a0 + step * 0.93;
          quad(pt(r0, a0), pt(r0, a1), pt(r1, a1), pt(r1, a0));
        }
      }
      var g = new C.Geo();
      g.setAttribute('position', new C.Attr(new Float32Array(pos), 3));
      g.computeBoundingSphere();
      return g;
    }

    // Fresnel rim glow added to the tool's lit material.
    function installRim(material, colorU, strengthU, id) {
      material.onBeforeCompile = function (shader) {
        shader.uniforms.uArtRimColor = colorU;
        shader.uniforms.uArtRim = strengthU;
        shader.fragmentShader = 'uniform vec3 uArtRimColor;\nuniform float uArtRim;\n' + shader.fragmentShader;
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <opaque_fragment>',
          '{\n\tfloat artNV = clamp( dot( normalize( normal ), normalize( vViewPosition ) ), 0.0, 1.0 );\n\toutgoingLight += uArtRimColor * pow( 1.0 - artNV, 2.6 ) * uArtRim;\n}\n#include <opaque_fragment>'
        );
      };
      // unique key so every tool material gets its own compiled program + uniforms
      material.customProgramCacheKey = function () { return 'artifactRim' + id; };
      material.needsUpdate = true;
    }

    // Build rings, embers and rim uniforms for one tool (uses its loaded GLB size).
    function buildFx(tool, index) {
      var model = tool.modelMesh;
      if (!model || !model.geometry || !tool.homePosition || !tool.homeQuaternion) return null;
      var gb = model.geometry.boundingBox;
      if (!gb) {
        model.geometry.computeBoundingBox();
        gb = model.geometry.boundingBox;
      }
      if (!gb) return null;

      // tray-frame bounding box of the model (for ring size / heights)
      tool.group.updateWorldMatrix(true, true);
      toolsGroup.updateWorldMatrix(true, false);
      var v = new C.Vec3();
      var mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
      for (var i = 0; i < 8; i++) {
        v.set(i & 1 ? gb.max.x : gb.min.x, i & 2 ? gb.max.y : gb.min.y, i & 4 ? gb.max.z : gb.min.z);
        v.applyMatrix4(model.matrixWorld);
        toolsGroup.worldToLocal(v);
        if (v.x < mn[0]) mn[0] = v.x;
        if (v.x > mx[0]) mx[0] = v.x;
        if (v.y < mn[1]) mn[1] = v.y;
        if (v.y > mx[1]) mx[1] = v.y;
        if (v.z < mn[2]) mn[2] = v.z;
        if (v.z > mx[2]) mx[2] = v.z;
      }
      var sx = mx[0] - mn[0], sy = Math.max(0.012, mx[1] - mn[1]), sz = mx[2] - mn[2];
      // compact enough to stay inside the tool's compartment, still around the object
      var rOuter = Math.min(0.085, Math.max(0.052, 0.31 * Math.max(sx, sz) + 0.012));
      var rInner = rOuter * 0.68;
      var yOuter = 0.012 + 0.04 * sy;

      // model centre in the tool's own group frame (ember origin when held)
      model.updateMatrix();
      var lmn = [Infinity, Infinity, Infinity], lmx = [-Infinity, -Infinity, -Infinity];
      for (i = 0; i < 8; i++) {
        v.set(i & 1 ? gb.max.x : gb.min.x, i & 2 ? gb.max.y : gb.min.y, i & 4 ? gb.max.z : gb.min.z);
        v.applyMatrix4(model.matrix);
        if (v.x < lmn[0]) lmn[0] = v.x;
        if (v.x > lmx[0]) lmx[0] = v.x;
        if (v.y < lmn[1]) lmn[1] = v.y;
        if (v.y > lmx[1]) lmx[1] = v.y;
        if (v.z < lmn[2]) lmn[2] = v.z;
        if (v.z > lmx[2]) lmx[2] = v.z;
      }
      var centerLocal = new C.Vec3((lmn[0] + lmx[0]) / 2, (lmn[1] + lmx[1]) / 2, (lmn[2] + lmx[2]) / 2);
      // top centre of the model in the tool.group frame (diagnostics only: the practice
      // arrow anchors on the tool mesh's world bounding box, see toolTopWorld)
      var topLocal = new C.Vec3(centerLocal.x, lmx[1], centerLocal.z);

      var fx = { id: ++uid, tool: tool };
      var group = new C.Group();
      group.name = 'ArtifactFX:' + tool.id;
      group.visible = false;

      // Invisible pick/hover pad: wraps the model at rest and grows upward with the
      // float. The app pick ray and the hover ray both test it (the raycaster does not
      // skip hidden objects), so the crosshair stays on the item while it rises and a
      // click on the floating item still lands.
      var padX0 = mn[0] - 0.006, padX1 = mx[0] + 0.006;
      var padZ0 = mn[2] - 0.006, padZ1 = mx[2] + 0.006;
      var padBox = {
        cx: (padX0 + padX1) / 2, cz: (padZ0 + padZ1) / 2,
        y0: mn[1] - 0.004, yTop: mx[1] + 0.008,
        w: padX1 - padX0, d: padZ1 - padZ0,
      };
      var pad = new C.Mesh(makeUnitBox(C.Geo, C.Attr), new C.BasicMat({ visible: false, side: 2 }));
      pad.name = 'HoverPad';
      pad.visible = false;
      pad.frustumCulled = false;
      pad.raycast = noop;   // turned on for the hovered tool only (see update)
      var padQ0 = tool.homeQuaternion.clone().invert();
      pad.quaternion.copy(padQ0);
      pad.scale.set(padBox.w, padBox.yTop - padBox.y0, padBox.d);
      pad.position.set(padBox.cx, (padBox.y0 + padBox.yTop) / 2, padBox.cz).sub(tool.homePosition).applyQuaternion(padQ0);
      tool.group.add(pad);

      var matA = new C.BasicMat({ color: RING_OUTER, transparent: true, opacity: 0, depthWrite: false, blending: BLENDING_SOFT, toneMapped: false, side: 2 });
      var matB = new C.BasicMat({ color: RING_INNER, transparent: true, opacity: 0, depthWrite: false, blending: BLENDING_SOFT, toneMapped: false, side: 2 });
      var meshA = new C.Mesh(makeRingGeometry(rOuter, 0.0075, 8, 4), matA);
      meshA.raycast = noop;
      meshA.frustumCulled = false;
      meshA.renderOrder = 5;
      var meshB = new C.Mesh(makeRingGeometry(rInner, 0.0055, 12, 3), matB);
      meshB.raycast = noop;
      meshB.frustumCulled = false;
      meshB.renderOrder = 5;
      var ringA = new C.Group();
      ringA.add(meshA);
      ringA.position.y = yOuter;
      var ringB = new C.Group();
      ringB.add(meshB);
      ringB.position.y = yOuter + 0.032 + 0.45 * sy;
      group.add(ringA);
      group.add(ringB);

      var pMat = null, pGeo = null, points = null, embers = null, pArr = null;
      if (C.Points && C.PointsMat) {
        pArr = new Float32Array(EMBERS * 3);
        embers = [];
        for (var e = 0; e < EMBERS; e++) {
          embers.push({
            a: (e / EMBERS) * Math.PI * 2 + index * 0.37,
            r: rOuter * (0.55 + 0.40 * rand(e * 3.1 + index)),
            life: EMBER_RISE * rand(e * 7.7 + index * 1.3),
            speed: 0.034 + 0.030 * rand(e * 5.3 + index * 2.1),
            swirl: (rand(e * 2.9 + index) - 0.5) * 1.6,
          });
        }
        pGeo = new C.Geo();
        pGeo.setAttribute('position', new C.Attr(pArr, 3));
        pMat = new C.PointsMat({ color: EMBER_COLOR, size: 0.0095, sizeAttenuation: true, transparent: true, opacity: 0, depthWrite: false, blending: BLENDING_SOFT, toneMapped: false });
        points = new C.Points(pGeo, pMat);
        points.name = 'ArtifactEmbers';
        points.frustumCulled = false;
        points.raycast = noop;
        points.renderOrder = 6;
        group.add(points);
      }

      var rimColor = { value: new C.Vec3(RIM_COLOR[0], RIM_COLOR[1], RIM_COLOR[2]) };
      var rimStrength = { value: 0 };
      var toolMat = model.material;
      var rimInstalled = !!(toolMat && (toolMat.isMeshStandardMaterial || toolMat.isMeshPhongMaterial));
      if (rimInstalled) installRim(toolMat, rimColor, rimStrength, fx.id);

      fx.group = group;
      fx.ringA = ringA;
      fx.ringB = ringB;
      fx.matA = matA;
      fx.matB = matB;
      fx.points = points;
      fx.pMat = pMat;
      fx.pGeo = pGeo;
      fx.pArr = pArr;
      fx.embers = embers;
      fx.rimColor = rimColor;
      fx.rimStrength = rimStrength;
      fx.rimInstalled = rimInstalled;
      fx.rOuter = rOuter;
      fx.rInner = rInner;
      fx.centerLocal = centerLocal;
      fx.topLocal = topLocal;
      fx.pad = pad;
      fx.padBox = padBox;
      // padded world box of the resting tool: cheap prefilter for the hover ray
      var wmn = [Infinity, Infinity, Infinity], wmx = [-Infinity, -Infinity, -Infinity];
      for (var w = 0; w < 8; w++) {
        v.set(w & 1 ? mx[0] : mn[0], w & 2 ? mx[1] : mn[1], w & 4 ? mx[2] : mn[2]);
        toolsGroup.localToWorld(v);
        if (v.x < wmn[0]) wmn[0] = v.x;
        if (v.x > wmx[0]) wmx[0] = v.x;
        if (v.y < wmn[1]) wmn[1] = v.y;
        if (v.y > wmx[1]) wmx[1] = v.y;
        if (v.z < wmn[2]) wmn[2] = v.z;
        if (v.z > wmx[2]) wmx[2] = v.z;
      }
      fx.aabb = [wmn[0] - 0.07, wmn[1] - 0.07, wmn[2] - 0.07, wmx[0] + 0.07, wmx[1] + 0.07, wmx[2] + 0.07];
      fx.lift = 0;        // 0 = resting on the tray, 1 = fully floating
      fx.fade = 0;        // rings + levitation
      fx.emberFade = 0;   // ember points (stay while held)
      fx.rimFade = 0;     // rim glow (stays, softer, while held)
      fx.heldMix = 0;     // 0 in tray, 1 floating in the hand
      fx.tight = 0;
      fx.bob = index * 1.73;
      fx.spinA = index * 0.9;
      fx.spinB = index * 1.4;
      fx.phase = index * 1.91;
      fx.active = false;
      fx.resting = false;
      fx.holdBase = null;

      // world-space FX group: follows the tool in the tray and in the hand
      app.scene.add(group);
      tool.__artifactFx = fx;
      state.count += 1;
      return fx;
    }

    // Procedural hand + forearm shown while a tool is held: palm up (+Y), fingers
    // toward -Z, forearm and sleeve sloping back toward the player.
    function litMat(hex) {
      if (!C.LitMat) return null;
      var opts = { color: hex };
      if (C.litPhong) { opts.shininess = 16; if (C.litPhong) opts.specular = 0x262626; }
      else { opts.roughness = 0.7; opts.metalness = 0.0; }
      var m = new C.LitMat(opts);
      m.vertexColors = false;
      return m;
    }

    function buildHand() {
      var g = new C.Group();
      g.name = 'HeldHandFX';
      g.visible = false;
      var skin = litMat(0xd9a585);
      var sleeve = litMat(0x9fc6d8);
      function mesh(geo, mat) {
        var m = new C.Mesh(geo, mat);
        m.raycast = noop;
        m.frustumCulled = false;
        return m;
      }
      function rbox(w, h, d, r) {
        if (C.RBox) return new C.RBox(w, h, d, 3, Math.min(r, Math.min(w, h, d) * 0.45));
        return new C.BoxGeo(w, h, d);
      }
      if (!skin || !C.RBox || !C.BoxGeo) return g;

      var palm = mesh(rbox(0.082, 0.022, 0.090, 0.010), skin);
      palm.position.set(0, -0.038, -0.072);
      g.add(palm);

      // four fingers, slightly cupped up
      var fingers = [
        [-0.0285, 0.056, 0.26],
        [-0.0095, 0.070, 0.18],
        [0.0095, 0.074, 0.16],
        [0.0285, 0.064, 0.20],
      ];
      fingers.forEach(function (f) {
        var len = f[1];
        var fg = mesh(rbox(0.0165, 0.017, len, 0.008), skin);
        fg.position.set(f[0], -0.038, -0.117 - len / 2 + 0.006);
        fg.rotation.x = f[2];
        g.add(fg);
      });

      // thumb on the outer (+X) side, angled forward and out
      var th = mesh(rbox(0.019, 0.018, 0.064, 0.009), skin);
      th.position.set(0.052, -0.036, -0.075);
      th.rotation.set(0.12, -0.72, 0);
      g.add(th);

      // wrist
      var wrist = mesh(rbox(0.060, 0.030, 0.055, 0.012), skin);
      wrist.position.set(0, -0.046, -0.020);
      g.add(wrist);

      // forearm and sleeve sloping back and down
      var arm = new C.Group();
      arm.position.set(0, -0.048, -0.010);
      arm.rotation.set(0.52, 0.08, 0);
      var fore = mesh(rbox(0.066, 0.060, 0.360, 0.024), skin);
      fore.position.set(0, 0, 0.190);
      arm.add(fore);
      var slv = mesh(rbox(0.080, 0.074, 0.250, 0.028), sleeve);
      slv.position.set(0, 0.002, 0.285);
      arm.add(slv);
      g.add(arm);
      return g;
    }

    var handFx = { group: buildHand(), s: 1, visible: false, hold: 0 };
    state.hand = !!handFx.group.children.length;
    // pose while NOT holding: the hand stays at the same spot in front of the player,
    // rolled palm-inward with the fingers pointing forward-down (relaxed)
    var relaxX = new C.Vec3(1, 0, 0), relaxY = new C.Vec3(0, 1, 0), relaxZ = new C.Vec3(0, 0, 1);
    handFx.qHold = new C.Quat();
    handFx.qRelax = new C.Quat().setFromAxisAngle(relaxX, -0.30);
    handFx.qRelax.premultiply(new C.Quat().setFromAxisAngle(relaxY, 0.22));
    handFx.qRelax.premultiply(new C.Quat().setFromAxisAngle(relaxZ, 1.05));
    handFx.pHold = new C.Vec3(0, 0, 0);
    handFx.pRelax = new C.Vec3(0.015, -0.040, 0.060);

    // ---- placement reach: when a tool is put on the patient, the hand model moves
    //      from its rest spot to the placement point, lets the tool go, then comes
    //      back to its rest spot once the tool is in place.
    var interaction = sim.interaction;
    var reach = {
      active: false, phase: 0, t: 0, holder: null, tool: null, isDesktop: false,
      from: new C.Vec3(), to: new C.Vec3(), addTo: new C.Vec3(), add: new C.Vec3(), zero: new C.Vec3(),
      dur: [0.28, 0.12, 0.42],   // reach out, hold on the patient, come back (seconds)
      rest: interaction && interaction.desktopHand && interaction.desktopHand.position
        ? interaction.desktopHand.position.clone() : null,
    };
    state.reach = reach;

    function finishReach() {
      if (reach.isDesktop && reach.holder && reach.holder.position && reach.rest) reach.holder.position.copy(reach.from);
      reach.add.set(0, 0, 0);
      if (reach.tool && reach.tool.group) reach.tool.group.visible = true;
      reach.active = false;
      reach.phase = 0;
      reach.t = 0;
      reach.holder = null;
      reach.tool = null;
    }

    function startReach(tool, zone, holder) {
      var cam = app.camera, inter = sim.interaction;
      if (!tool || !tool.group || !zone) return;
      if (reach.active) finishReach();
      var h = holder || (inter && (inter.hand || inter.desktopHand));
      if (!h) return;
      var T = new C.Vec3();
      if (zone.ring) zone.ring.getWorldPosition(T);
      else if (zone.placePosition) {
        T.copy(zone.placePosition);
        var par = zone.parent || (app.patientModel && app.patientModel.group);
        if (par) par.localToWorld(T);
      } else return;
      T.y += 0.035;   // the palm rests just above the spot where the tool sits
      var isXR = !!(app.renderer.xr && app.renderer.xr.isPresenting);
      if (inter && h === inter.desktopHand && cam && !isXR && reach.rest) {
        // Desktop: the app jumped the hand to the target ring. Put it back at its
        // rest spot and animate the reach toward the patient from there.
        var camLocal = cam.worldToLocal(T.clone());
        // palm top in the hand model frame while the hand is in the hold pose
        reach.to.set(camLocal.x - 0.006, camLocal.y + 0.030, camLocal.z + 0.055);
        reach.from.copy(reach.rest);
        h.position.copy(reach.from);
        h.updateWorldMatrix(true, true);
        reach.isDesktop = true;
      } else {
        // Headset/controller hand: move the visible hand model off the controller
        // toward the placement point (additive offset in the controller frame).
        var tl = h.worldToLocal(T.clone());
        reach.addTo.set(tl.x - 0.006, tl.y + 0.030, tl.z + 0.055);
        reach.add.set(0, 0, 0);
        reach.isDesktop = false;
      }
      reach.active = true;
      reach.phase = 0;
      reach.t = 0;
      reach.holder = h;
      reach.tool = tool;
      tool.group.visible = false;   // the placed tool appears when the hand arrives
    }

    // Every placement (interaction.release -> _place and interaction.placeHeldTool)
    // goes through _place; wrap it once to start the reach-and-return animation.
    if (interaction && !interaction.__reachWrapped) {
      interaction.__reachWrapped = true;
      var origPlace = interaction._place;
      interaction._place = function (tool, zone, holder) {
        var res = origPlace.apply(this, arguments);
        try { startReach(tool, zone, holder); } catch (e) { state.reachError = String((e && e.message) || e); }
        return res;
      };
    }

    // Hand mesh from models/hand.glb: the supplied hand PLY scan, rebuilt as a
    // detailed mesh (blue-gloved hand with fingers, rolled cuff and wrinkled sleeve,
    // palm up, fingers toward -Z). It is already in holder-frame space; it replaces
    // the procedural hand.
    function parseHandGlb(buffer) {
      var dv = new DataView(buffer);
      if (dv.getUint32(0, true) !== 0x46546c67) throw new Error('not a GLB file');
      var jsonLen = dv.getUint32(12, true);
      var bytes = new Uint8Array(buffer, 20, jsonLen), jsonText = '';
      for (var i = 0; i < bytes.length; i++) jsonText += String.fromCharCode(bytes[i]);
      var json = JSON.parse(jsonText);
      var binStart = 20 + jsonLen + 8;
      var prim = json.meshes[0].primitives[0];
      var at = prim.attributes;
      function acc(index) {
        var a = json.accessors[index], bv = json.bufferViews[a.bufferView];
        var comps = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type];
        var Ctor = a.componentType === 5126 ? Float32Array : a.componentType === 5125 ? Uint32Array : a.componentType === 5123 ? Uint16Array : Uint8Array;
        var off = binStart + (bv.byteOffset || 0) + (a.byteOffset || 0);
        var src = new Ctor(buffer, off, a.count * comps);
        var out = new Ctor(a.count * comps);
        out.set(src);
        return { array: out, comps: comps, count: a.count };
      }
      return {
        position: acc(at.POSITION),
        normal: at.NORMAL !== undefined ? acc(at.NORMAL) : null,
        color: at.COLOR_0 !== undefined ? acc(at.COLOR_0) : null,
        index: acc(prim.indices),
      };
    }

    function loadHandGlb() {
      if (typeof fetch !== 'function' || !C.Geo || !C.Attr || !C.Mesh || !C.LitMat) return;
      fetch('./models/hand.glb').then(function (r) {
        if (!r.ok) throw new Error('http ' + r.status);
        return r.arrayBuffer();
      }).then(function (buffer) {
        var d = parseHandGlb(buffer);
        var geo = new C.Geo();
        geo.setAttribute('position', new C.Attr(d.position.array, 3));
        if (d.normal) geo.setAttribute('normal', new C.Attr(d.normal.array, 3));
        if (d.color) {
          var col = d.color.array;
          if (d.color.comps === 4) {
            var rgb = new Float32Array(d.color.count * 3);
            for (var i = 0; i < d.color.count; i++) {
              rgb[i * 3] = col[i * 4];
              rgb[i * 3 + 1] = col[i * 4 + 1];
              rgb[i * 3 + 2] = col[i * 4 + 2];
            }
            col = rgb;
          }
          geo.setAttribute('color', new C.Attr(col, 3));
        }
        geo.setIndex(new (C.IndexAttr || C.Attr)(d.index.array, 1));
        geo.computeBoundingBox();
        geo.computeBoundingSphere();
        var mat = new C.LitMat({ vertexColors: true, color: 0xffffff, flatShading: false, side: 2 });
        mat.vertexColors = true;
        mat.side = 2;
        if (C.litPhong) {
          mat.shininess = 34;
          if (mat.specular) mat.specular.setHex(0x2a2a2a);
        } else {
          mat.roughness = 0.7;
          mat.metalness = 0.0;
        }
        mat.toneMapped = false;
        mat.needsUpdate = true;
        var mesh = new C.Mesh(geo, mat);
        mesh.name = 'HandModel';
        mesh.raycast = noop;
        mesh.frustumCulled = false;
        mesh.castShadow = false;
        mesh.receiveShadow = false;
        // swap the procedural parts for the scanned hand mesh
        var g = handFx.group;
        while (g.children.length) g.remove(g.children[0]);
        g.add(mesh);
        state.hand = true;
        state.handModel = true;
      }).catch(function (e) {
        state.handError = String((e && e.message) || e);
      });
    }
    loadHandGlb();

    // ---- practice-mode arrow: a small golden 3D arrow (shaft + pointed head) that
    //      hovers above the tool the current step needs and points down at it.
    //      One arrow is reused: only one tool is needed at a time.
    function makeArrowGeometry(Geo, Attr) {
      var pos = [];
      var SIDES = 8, hr = 0.046, hy = 0.075, sr = 0.014, sy = 0.170;
      function tri(a, b, c) { pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]); }
      function quad(a, b, c, d) { tri(a, b, c); tri(a, c, d); }
      function ring(r, y, i) {
        var a = (i / SIDES) * Math.PI * 2;
        return [Math.cos(a) * r, y, Math.sin(a) * r];
      }
      var tip = [0, 0, 0];
      for (var i = 0; i < SIDES; i++) {
        tri(tip, ring(hr, hy, i + 1), ring(hr, hy, i));                              // head, tip down
        quad(ring(sr, hy, i), ring(sr, hy, i + 1), ring(sr, sy, i + 1), ring(sr, sy, i)); // shaft
        tri([0, sy, 0], ring(sr, sy, i), ring(sr, sy, i + 1));                       // top cap
      }
      var g = new Geo();
      g.setAttribute('position', new Attr(new Float32Array(pos), 3));
      g.computeBoundingSphere();
      return g;
    }
    var arrowFx = (function () {
      if (!C.Geo || !C.Attr || !C.Mesh || !C.BasicMat || !app.rig) return null;
      var mesh = new C.Mesh(makeArrowGeometry(C.Geo, C.Attr), new C.BasicMat({
        color: ARROW_COLOR, transparent: true, opacity: 0.95, depthWrite: false, toneMapped: false, side: 2,
      }));
      mesh.name = 'PracticeToolArrow';
      mesh.raycast = noop;
      mesh.frustumCulled = false;
      mesh.renderOrder = 8;
      var group = new C.Group();
      group.name = 'PracticeArrowGroup';
      group.add(mesh);
      group.visible = false;
      app.scene.add(group);
      return { group: group, mat: mesh.material, show: 0, x: 0, y: 0, z: 0, has: false };
    })();

    // Crosshair hover helpers. Each resting tool has a padded world box (fx.aabb);
    // only tools whose box the ray crosses go to the mesh ray test. The app's shared
    // ray (pick, place, menu) is lengthened once so tools can be used from farther.
    var hoverTest = null;   // tool hit by the last hover ray test
    var padHitFn = C.Mesh.prototype.raycast;
    var rcHover = sim.interaction && sim.interaction.raycaster ? sim.interaction.raycaster : null;
    var rcHoverFar = rcHover ? Math.max(rcHover.far, HOVER_DIST) : HOVER_DIST;
    if (rcHover) rcHover.far = rcHoverFar;
    function rayHitsBox(o, d, b) {
      var t0 = 0, t1 = HOVER_DIST;
      for (var ax = 0; ax < 3; ax++) {
        var oo = ax === 0 ? o.x : ax === 1 ? o.y : o.z;
        var dd = ax === 0 ? d.x : ax === 1 ? d.y : d.z;
        var inv = 1 / (dd || 1e-9);
        var lo = ((ax === 0 ? b[0] : ax === 1 ? b[1] : b[2]) - oo) * inv;
        var hi = ((ax === 0 ? b[3] : ax === 1 ? b[4] : b[5]) - oo) * inv;
        if (lo > hi) { var sw = lo; lo = hi; hi = sw; }
        if (lo > t0) t0 = lo;
        if (hi < t1) t1 = hi;
        if (t0 > t1) return false;
      }
      return true;
    }
    // Same test as the app pick ray: all resting tool meshes plus the box of the
    // item that is already hovered. So the hovered item keeps the crosshair while its
    // box is nearer than anything behind it, and a click picks the item shown hovered.
    // No other box is tested, so an invisible box never hides another item.
    function castTray(ox, oy, oz, dx, dy, dz, prefer) {
      if (!rcHover) return null;
      rayO.set(ox, oy, oz);
      rayD.set(dx, dy, dz);
      var objs = [], padObj = null;
      for (var k = 0; k < tray.tools.length; k++) {
        var tk = tray.tools[k], fk = tk.__artifactFx;
        if (!fk || !fk.resting || !tk.modelMesh || !fk.aabb) continue;
        if (!rayHitsBox(rayO, rayD, fk.aabb)) continue;
        tk.group.updateWorldMatrix(true, true);
        objs.push(tk.modelMesh);
        if (fk.pad && tk === prefer) { padObj = fk.pad; objs.push(fk.pad); }
      }
      if (!objs.length) return null;
      if (padObj) padObj.raycast = padHitFn;
      rcHover.set(rayO, rayD);
      rcHover.near = 0;
      rcHover.far = HOVER_DIST;
      var hits = rcHover.intersectObjects(objs, true);
      rcHover.far = rcHoverFar;
      if (padObj) padObj.raycast = noop;
      if (!hits.length) return null;
      var o = hits[0].object;
      while (o && !o.userData.toolId) o = o.parent;
      return o ? (tray.toolsById.get(o.userData.toolId) || null) : null;
    }

    var camPos = new C.Vec3(), camDir = new C.Vec3();
    var wp = new C.Vec3(), hv = new C.Vec3(), rayDir = new C.Vec3(), aw = new C.Vec3();
    var rayO = new C.Vec3(), rayD = new C.Vec3();
    var padV = new C.Vec3(), qPad = new C.Quat();
    var X_AXIS = new C.Vec3(1, 0, 0), Z_AXIS = new C.Vec3(0, 0, 1);
    var qA = new C.Quat(), qB = new C.Quat();
    var last = 0, time = 0;

    // ---- far use: patient targets under the crosshair (desktop) -----------------
    // The app's target rings are very thin tori (1 cm tube). From a step or two back
    // the crosshair cannot pick the ring line. Each target gets an invisible hit box
    // (a cube centred on the ring, as wide as the ring plus 3 cm) that is ray-tested
    // together with the torus, only while the held tool belongs on that target. So a
    // click on the marked site, or keeping the crosshair on it, works from farther.
    function installTargetPads() {
      var cubeGeo = makeUnitBox(C.Geo, C.Attr);
      cubeGeo.computeBoundingBox();
      tray.targets.forEach(function (t) {
        var ring = t.ring;
        if (!ring || ring.__farPad || ring.raycast === noop) return;
        var pr = ring.geometry && ring.geometry.parameters && ring.geometry.parameters.radius;
        var padR = (pr || 0.06) + 0.03;
        var pad = new C.Mesh(cubeGeo, new C.BasicMat({ side: 2 }));
        pad.name = 'TargetPad:' + t.id;
        pad.userData.zoneId = ring.userData && ring.userData.zoneId ? ring.userData.zoneId : t.id;
        pad.visible = false;
        pad.matrixAutoUpdate = false;
        ring.__farPad = pad;
        var padScale = new C.Vec3(padR * 2, padR * 2, padR * 2);
        // custom-models.js wraps the ring (visibility rule, occluder filter) and calls
        // this hook right after the torus raycast, so the box hit gets the same rules.
        function padRaycast(raycaster, intersects) {
          var it = sim.interaction;
          if (!it || !it.held || !t.acceptedTools.has(it.held.id)) return;
          for (var i = 0; i < intersects.length; i++) if (intersects[i].object === pad) return;
          pad.matrixWorld.copy(ring.matrixWorld).scale(padScale);
          pad.raycast(raycaster, intersects);
        }
        ring.__padRaycast = padRaycast;
      });
    }
    // Target for the held tool under the pointing ray, or null. Desktop: the view
    // centre while the pointer is captured during a running scenario and the 3D menu
    // is closed. Headset: the controller ray (the same rays that hover the tray).
    // The target ring's own raycast (custom-models.js) adds the hit box around the
    // ring and removes hits behind the patient or the bed. Cached for two rendered
    // frames (the hover paint and the hold-step check both ask, and the occluder test
    // is not free).
    var zoneCache = { frame: -1, held: null, zone: null };
    var pdO = new C.Vec3(), pdD = new C.Vec3(), pdT = new C.Vec3();
    var holdRingScaled = null;
    function presenting() { return !!(app.renderer && app.renderer.xr && app.renderer.xr.isPresenting); }
    // True when the running step is a "hold it on the target" step for `toolId`
    // (the EpiPen on the thigh); `toolId` may be left out to match any tool.
    function isHoldStep(step, toolId) {
      return !!(step && step.action === 'hold' && step.tool && (!toolId || step.tool === toolId));
    }
    // ---- hold-button tracking: left mouse button (desktop) / trigger (headset) ------
    // A hold step (EpiPen on the thigh) fills only while this button stays down, like
    // the chin lift grips. On desktop the pointerdown that gets the mouse capture is
    // re-sent on the canvas by desktop-look.js, so a bubbling window listener sees it.
    var mouseDown = false;
    window.addEventListener('pointerdown', function (e) { if (e.button === 0) mouseDown = true; });
    window.addEventListener('pointerup', function (e) { if (e.button === 0) mouseDown = false; });
    window.addEventListener('pointercancel', function () { mouseDown = false; });
    window.addEventListener('blur', function () { mouseDown = false; });
    function hookControllerButton(ctl) {
      if (!ctl || ctl.__artBtnHooked || typeof ctl.addEventListener !== 'function') return;
      ctl.__artBtnHooked = true;
      ctl.__artTrigger = false;
      ctl.addEventListener('selectstart', function () { ctl.__artTrigger = true; });
      ctl.addEventListener('selectend', function () { ctl.__artTrigger = false; });
      ctl.addEventListener('disconnected', function () { ctl.__artTrigger = false; });
    }
    function holdButtonDown() {
      if (!presenting()) return mouseDown;
      var cs = interaction && interaction.controllers;
      if (!cs) return false;
      var down = false;
      for (var i = 0; i < cs.length; i++) {
        var c = cs[i];
        if (!c) continue;
        hookControllerButton(c);
        if (c.__artTrigger) down = true;
        var gp = c.userData && c.userData.gamepad;
        if (gp && gp.buttons && gp.buttons[0] && gp.buttons[0].pressed) down = true;
      }
      return down;
    }
    function rayZone(heldTool, ox, oy, oz, dx, dy, dz) {
      rcHover.set(rayO.set(ox, oy, oz), rayD.set(dx, dy, dz));
      rcHover.near = 0;
      rcHover.far = HOVER_DIST;
      var best = null, bestD = Infinity;
      tray.targets.forEach(function (t) {
        if (!t.ring || !t.acceptedTools.has(heldTool.id)) return;
        t.ring.updateWorldMatrix(true, false);
        var hits = rcHover.intersectObject(t.ring, false);
        if (hits.length && hits[0].distance < bestD) { bestD = hits[0].distance; best = t; }
      });
      rcHover.far = rcHoverFar;
      return best;
    }
    function zoneUnderPointer(heldTool) {
      if (!rcHover || !heldTool) return null;
      if (sim.menu && sim.menu.visible) return null;
      if (!sim.scenario || sim.scenario.state !== 'running') return null;
      var xr = presenting();
      if (!xr && document.pointerLockElement !== app.renderer.domElement) return null;
      if (zoneCache.held === heldTool && state.frames >= zoneCache.frame && state.frames - zoneCache.frame < 2) return zoneCache.zone;
      var best = null;
      if (xr) {
        var ctrls = interaction && interaction.controllers;
        if (ctrls) {
          for (var ci = 0; ci < ctrls.length && !best; ci++) {
            var ctl = ctrls[ci];
            if (!ctl || !ctl.userData || !('gamepad' in ctl.userData)) continue;   // connected only
            ctl.getWorldPosition(camPos);
            ctl.getWorldDirection(camDir);
            camDir.negate();   // controllers point along -Z
            best = rayZone(heldTool, camPos.x, camPos.y, camPos.z, camDir.x, camDir.y, camDir.z);
          }
        }
      } else {
        var cam = app.camera;
        cam.getWorldPosition(camPos);
        cam.getWorldDirection(camDir);
        best = rayZone(heldTool, camPos.x, camPos.y, camPos.z, camDir.x, camDir.y, camDir.z);
      }
      zoneCache.frame = state.frames;
      zoneCache.held = heldTool;
      zoneCache.zone = best;
      return best;
    }
    // VR feedback for far use: while a tool is held and a controller ray is on its
    // target, the controller beam stretches to the target, the target ring is shown
    // even when hint rings are hidden (certification) and, during a hold step, the
    // ring swells and closes in as the hold fills.
    function beamFeedback() {
      var inter = sim.interaction;
      var heldFb = inter && inter.held;
      var ctrlsFb = inter && inter.controllers;
      var xrFb = presenting();
      var scFb = sim.scenario;
      var runningFb = !!(scFb && scFb.state === 'running' && !(sim.menu && sim.menu.visible));
      var i, ctl, beam;
      if (ctrlsFb) {
        for (i = 0; i < ctrlsFb.length; i++) {
          ctl = ctrlsFb[i];
          if (!ctl) continue;
          beam = ctl.getObjectByName ? ctl.getObjectByName('ControllerBeam') : null;
          var hitZone = null, hitDist = 0;
          if (xrFb && runningFb && heldFb && ctl.userData && 'gamepad' in ctl.userData) {
            ctl.getWorldPosition(pdO);
            ctl.getWorldDirection(pdD);
            pdD.negate();   // controllers point along -Z
            hitZone = rayZone(heldFb, pdO.x, pdO.y, pdO.z, pdD.x, pdD.y, pdD.z);
            if (hitZone && hitZone.ring) {
              hitZone.ring.getWorldPosition(pdT);
              hitDist = pdO.distanceTo(pdT);
            }
          }
          if (beam) {
            var want = hitZone ? Math.max(0.04, Math.min(HOVER_DIST, hitDist) / 1.15) : 1;
            if (Math.abs(beam.scale.z - want) > 0.001) beam.scale.z = want;
          }
          if (hitZone && hitZone.ring) hitZone.ring.visible = true;
        }
      }
      var holdRing = null;
      if (runningFb && heldFb && scFb.currentStep && scFb.currentStep.action === 'hold' && scFb.currentStep.tool === heldFb.id) {
        var hz = tray.targets.get(scFb.currentStep.zone);
        if (hz && hz.ring) {
          var frac = Math.max(0, Math.min(1, (scFb.stepProgress || 0) / (scFb.currentStep.seconds || 1)));
          hz.ring.scale.setScalar(1.45 - 0.65 * frac);
          holdRing = hz.ring;
        }
      }
      if (holdRingScaled !== holdRing) {
        if (holdRingScaled) holdRingScaled.scale.setScalar(1);
        holdRingScaled = holdRing;
      }
    }
    if (interaction && !interaction.__farUseWrapped) {
      interaction.__farUseWrapped = true;
      installTargetPads();
      // "hold it on the target": the app tests whether the held tool's box touches the
      // target zone, which meant walking right up to the patient (on desktop and in a
      // headset). Also count the target as touched while the pointing ray (desktop
      // crosshair or VR controller ray) is on its marked site. A hold step counts
      // only while the button is held down too (mouse button / VR trigger), so the
      // EpiPen asks for a counted hold like the chin lift.
      var origHeldInContact = interaction.isHeldInContact;
      interaction.isHeldInContact = function (zoneId) {
        try {
          var scH = sim.scenario;
          var stH = scH && scH.state === 'running' ? scH.currentStep : null;
          var heldId = this.held && this.held.id;
          if (heldId && isHoldStep(stH, heldId) && !holdButtonDown()) return false;
          if (origHeldInContact.apply(this, arguments)) return true;
          var t = tray.targets.get(zoneId);
          return !!t && zoneUnderPointer(this.held) === t;
        } catch (e) { state.farUseError = String((e && e.message) || e); return false; }
      };
      // light the target ring like the app does when the held tool is over it
      var origUpdateHover = interaction._updateHover;
      interaction._updateHover = function () {
        var res = origUpdateHover.apply(this, arguments);
        try {
          var z = zoneUnderPointer(this.held);
          if (z && tray.paintZones) tray.paintZones(this.held.id, z);
        } catch (e) { state.farUseError = String((e && e.message) || e); }
        return res;
      };
      // Releasing the trigger while pointing at a target ring in a headset places the
      // held tool there, like a click on the ring on desktop. A hold step never gives
      // the tool up on a click or trigger release, on or off the target: the button
      // only drives the hold progress (which waits, then drops back to zero, when the
      // button is let go) and the step finishes after the full hold on the target.
      var origRelease = interaction.release;
      interaction.release = function () {
        try {
          var heldTool = this.held;
          if (heldTool) {
            var sc = sim.scenario;
            var step = sc && sc.state === 'running' ? sc.currentStep : null;
            if (isHoldStep(step, heldTool.id)) return { released: false, held: true };
            // Desktop: a click on a target ring jumps the hand to the ring and then calls
            // release(). Put the tool back at the hand float spot (not at the magnet pose
            // worked out for the old hand spot), or the app's contact test misses the ring.
            if (!presenting()) handPoseForRelease(heldTool, this.hand || heldTool.group.parent);
            var phys = null;
            try { phys = this._zoneUnder(heldTool); } catch (e2) { phys = null; }
            var physOk = !!(phys && phys.acceptedTools.has(heldTool.id));
            var rayZ = physOk ? null : zoneUnderPointer(heldTool);
            var rayOk = !!(rayZ && rayZ.acceptedTools.has(heldTool.id));
            // Headset: the held tool may be magnet-locked on the target by the holding
            // hand (no beam on the ring): a trigger release places it there.
            var magZ = (mag.held === heldTool && mag.locked && mag.zone && mag.zone.acceptedTools.has(heldTool.id)) ? mag.zone : null;
            var zone = physOk ? phys : rayOk ? rayZ : magZ;
            if (zone && presenting() && !physOk && (!step || step.action === 'place')) {
              if (this.placeHeldTool(zone.id)) return { released: true, placed: true, zone: zone.id, tool: heldTool.id };
            }
          }
        } catch (e) { state.farUseError = String((e && e.message) || e); }
        return origRelease.apply(this, arguments);
      };
    }

    // ---- hold-step prompt text: the EpiPen step now asks for a held button ---------
    // The app's own step label says "Do not click again", which is no longer true.
    var HOLD_LABEL = 'Click the EpiPen, then aim at the thigh target and HOLD the button for 3 seconds.';
    var HOLD_SITE_TEXT = 'HOLD THE BUTTON ON THE SITE';
    function patchHoldLabels(sc) {
      if (!sc || !sc.stages) return;
      for (var a = 0; a < sc.stages.length; a++) {
        var steps = sc.stages[a].steps || [];
        for (var b = 0; b < steps.length; b++) {
          var st = steps[b];
          if (st && isHoldStep(st, 'epipen')) st.label = HOLD_LABEL;
        }
      }
    }
    var scenarioSys = sim.scenario;
    if (scenarioSys && !scenarioSys.__holdLabelWrapped) {
      scenarioSys.__holdLabelWrapped = true;
      var origStart = scenarioSys.start;
      scenarioSys.start = function () {
        var res = origStart.apply(this, arguments);
        try {
          patchHoldLabels(this.scenario);
          this._updatePanel();
        } catch (e) { state.farUseError = String((e && e.message) || e); }
        return res;
      };
      var origProgress = scenarioSys._progress;
      scenarioSys._progress = function () {
        var txt = origProgress.apply(this, arguments);
        try {
          var st = this.currentStep;
          var heldId = this.interaction && this.interaction.held && this.interaction.held.id;
          if (heldId && isHoldStep(st, heldId) && txt === 'HOLD THE TOOL') return HOLD_SITE_TEXT;
        } catch (e) {}
        return txt;
      };
    }
    // tray status line while a hold-step tool is in the hand
    if (tray && tray.setHolding && !tray.__holdMsgWrapped) {
      tray.__holdMsgWrapped = true;
      var origSetHolding = tray.setHolding;
      tray.setHolding = function (id) {
        var res = origSetHolding.apply(this, arguments);
        try {
          var scM = sim.scenario, stM = scM && scM.state === 'running' ? scM.currentStep : null;
          if (isHoldStep(stM, id) && this.setMessage) {
            var tkM = this.toolsById.get(id);
            this.setMessage('Holding ' + (tkM ? tkM.label : 'tool') + ' — hold the button on the target for ' + (stM.seconds || 3) + ' s.', 'info');
          }
        } catch (e) { state.farUseError = String((e && e.message) || e); }
        return res;
      };
    }

    // Top centre of a mesh's world-space bounding box -> out; false if it has no geometry.
    function toolTopWorld(mesh, out) {
      if (!mesh || !mesh.geometry) return false;
      if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
      var b = mesh.geometry.boundingBox;
      if (!b) return false;
      mesh.updateWorldMatrix(true, false);
      var x0 = Infinity, x1 = -Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity;
      for (var i = 0; i < 8; i++) {
        wp.set(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z).applyMatrix4(mesh.matrixWorld);
        if (wp.x < x0) x0 = wp.x; if (wp.x > x1) x1 = wp.x;
        if (wp.y > y1) y1 = wp.y;
        if (wp.z < z0) z0 = wp.z; if (wp.z > z1) z1 = wp.z;
      }
      out.set((x0 + x1) / 2, y1, (z0 + z1) / 2);
      return true;
    }

    // ---- magnet lock while an item is held ----------------------------------------
    // The held item is drawn in the holding hand's frame. While it is over a target
    // that accepts it - the pointing ray (desktop crosshair / headset controller beam)
    // is on the target ring, or the holding hand is at the target box - the magnet
    // pulls it, with a fast ease, onto the exact world pose the app gives it when it
    // is placed there. The item stays locked on the target while the player keeps it
    // there; when the ray leaves the ring or the hand moves off the target it snaps
    // out and eases back into the hand. The lock does not place the item: a click or
    // trigger release still does that (see the release wrapper), and a hold step is
    // unchanged. The EpiPen stands upright in the world while it floats in the hand
    // (needle end down, blue end up) and locks onto the thigh like a pen pressed on it.
    var magHP = new C.Vec3(), magZP = new C.Vec3(), magH = new C.Vec3();
    var magWQ = new C.Quat(), magLQ = new C.Quat(), magHQ = new C.Quat(), magZQ = new C.Quat();
    var magParentQ = new C.Quat();
    var mag = { held: null, zone: null, locked: false, mix: 0, grace: 0, pop: 0 };
    // fly-to-hand: when the player picks a tray item, the item is drawn on a short
    // world-space flight from the pose it had in the tray at that moment (fromP/fromQ)
    // to the moving hand float pose, lifted on an arc, then hands over to the normal
    // held pose. Shared by all tools (one item held at a time). Wrap the app's grab to
    // remember the start pose before the app moves the item into the hand.
    var fly = { active: false, t: 0, tool: null, fromP: new C.Vec3(), fromQ: new C.Quat() };
    var flyP = new C.Vec3(), flyQ = new C.Quat();
    if (interaction && interaction._attachToHand && !interaction.__flyWrapped) {
      interaction.__flyWrapped = true;
      var origAttachToHand = interaction._attachToHand;
      interaction._attachToHand = function (tool) {
        try {
          if (tool && tool.group && tool.__artifactFx) {
            tool.group.updateWorldMatrix(true, false);
            fly.fromP.setFromMatrixPosition(tool.group.matrixWorld);
            fly.fromQ.setFromRotationMatrix(tool.group.matrixWorld);
            fly.tool = tool;
            fly.t = 0;
            fly.active = true;
            state.fly = { tool: tool.id, t: 0, k: 0 };
          }
        } catch (eF) { state.flyError = String((eF && eF.message) || eF); }
        return origAttachToHand.apply(this, arguments);
      };
    }
    // float spot above the open palm (in the holding hand's frame), shared by all held tools
    function handFloatSpot(b, phase, out) {
      return out.set(
        0.004 * Math.sin(b * 0.8 + phase),
        0.004 + 0.006 * (0.5 + 0.5 * Math.sin(b * 1.25 + phase)),
        -0.05 + 0.0018 * Math.sin(2 * (b * 0.8 + phase))
      );
    }
    // World pose the app gives the tool when it is on `zone` (the same maths as the
    // app's _place): the placed tool and the magnet-locked tool share one pose.
    function zonePlaceWorld(zone, outPos, outQuat) {
      var par = zone.parent || (app.patientModel && app.patientModel.group) || app.scene;
      par.updateWorldMatrix(true, false);
      outPos.copy(zone.placePosition);
      par.localToWorld(outPos);
      par.getWorldQuaternion(magParentQ);
      if (zone.placeEuler) outQuat.setFromEuler(zone.placeEuler);
      else outQuat.set(0, 0, 0, 1);
      outQuat.premultiply(magParentQ);
      return outPos;
    }
    // Distance from the holding hand to a target's contact box (0 inside it).
    function handZoneDist(holder, zone) {
      tray.updateZoneBox(zone);
      holder.getWorldPosition(magH);
      var b = zone.box;
      var dx = Math.max(b.min.x - magH.x, 0, magH.x - b.max.x);
      var dy = Math.max(b.min.y - magH.y, 0, magH.y - b.max.y);
      var dz = Math.max(b.min.z - magH.z, 0, magH.z - b.max.z);
      return Math.sqrt(dx * dx + dy * dy + dz * dz);
    }
    // Golden pulse ring at the target: expands when the magnet locks, shrinks when it
    // lets go. One ring is shared by all tools (only one is held at a time).
    var lockRing = null;
    if (C.BasicMat && C.Geo && C.Attr && C.Mesh) {
      var lrMat = new C.BasicMat({ color: RING_INNER, transparent: true, opacity: 0, depthWrite: false, depthTest: false, toneMapped: false, side: 2, blending: BLENDING_SOFT });
      var lrMesh = new C.Mesh(makeRingGeometry(1, 0.035, 36, 0), lrMat);
      lrMesh.name = 'MagnetLockPulse';
      lrMesh.raycast = noop;
      lrMesh.frustumCulled = false;
      lrMesh.renderOrder = 7;
      lrMesh.visible = false;
      app.scene.add(lrMesh);
      lockRing = { mesh: lrMesh, mat: lrMat, active: false, t: 0, dur: 0.36, r0: 0, r1: 0, op: 0 };
    }
    function lockFlash(zone, on) {
      if (!lockRing || !zone || !zone.ring) return;
      zone.ring.getWorldPosition(magH);
      magH.y += 0.015;
      lockRing.mesh.position.copy(magH);
      lockRing.mesh.rotation.set(0, 0, 0);
      lockRing.active = true;
      lockRing.t = 0;
      if (on) { lockRing.dur = 0.36; lockRing.r0 = 0.05; lockRing.r1 = 0.24; lockRing.op = 0.95; }
      else { lockRing.dur = 0.24; lockRing.r0 = 0.22; lockRing.r1 = 0.04; lockRing.op = 0.55; }
      lockRing.mesh.visible = true;
    }
    // Short click when the magnet catches / soft pop when it lets go (through the app's
    // own audio object, so the sound setting applies) plus a haptic tap in a headset.
    function magSound(holder, on) {
      try {
        var audio = app.audio || (interaction && interaction.audio);
        if (audio && typeof audio._play === 'function' && typeof audio._tone === 'function') {
          audio._play(function () {
            if (on) {
              audio._tone({ type: 'triangle', freq: 1560, freqEnd: 900, peak: 0.055, attack: 0.002, decay: 0.06 });
              audio._tone({ type: 'sine', freq: 700, freqEnd: 1050, peak: 0.04, attack: 0.003, decay: 0.11, delay: 0.035 });
              if (typeof audio._noise === 'function') audio._noise({ type: 'highpass', freq: 2600, peak: 0.035, attack: 0.001, decay: 0.03 });
            } else {
              audio._tone({ type: 'sine', freq: 640, freqEnd: 420, peak: 0.035, attack: 0.003, decay: 0.09 });
            }
          });
        }
      } catch (e) {}
      try {
        if (presenting() && interaction && typeof interaction._pulse === 'function') interaction._pulse(holder, on ? 0.55 : 0.25, on ? 45 : 20);
      } catch (e) {}
    }
    function magReset() {
      mag.held = null; mag.zone = null; mag.locked = false; mag.mix = 0; mag.grace = 0; mag.pop = 0;
    }
    // Per-frame magnet logic: pick the accepted target the held tool is over, keep the
    // lock through a short grace, ease the blend 0 (in the hand) <-> 1 (on the target).
    function updateMagnet(heldTool, holder, dt) {
      if (!heldTool || !holder || heldTool.group.parent !== holder) {
        if (mag.held || mag.mix > 0 || mag.locked) magReset();
        state.magnet = { held: null, zone: null, locked: false, mix: 0 };
        return;
      }
      if (mag.held !== heldTool) magReset();
      mag.held = heldTool;
      // 1. the accepted target under the pointing ray
      var zRay = null;
      try { zRay = zoneUnderPointer(heldTool); } catch (e1) { zRay = null; }
      if (zRay && !zRay.acceptedTools.has(heldTool.id)) zRay = null;
      var z = zRay;
      // 2. the accepted target at the holding hand (headset: bring the controller to the
      //    target; desktop: walk the hand up to it); the locked target keeps a wider
      //    radius until the hand has really moved off it
      if (!z) {
        var best = null, bestD = Infinity;
        tray.targets.forEach(function (t) {
          if (!t.ring || !t.acceptedTools.has(heldTool.id)) return;
          var lim = (mag.locked && mag.zone === t) ? MAG_RELEASE : MAG_PULL;
          var d = handZoneDist(holder, t);
          if (d <= lim && d < bestD) { bestD = d; best = t; }
        });
        z = best;
      }
      // 3. lock on, stay, or let go after the grace
      if (z) {
        if (!mag.locked || mag.zone !== z) {
          mag.locked = true;
          mag.zone = z;
          mag.pop = 1;
          lockFlash(z, true);
          magSound(holder, true);
        }
        mag.grace = MAG_GRACE;
      } else if (mag.locked) {
        mag.grace -= dt;
        if (mag.grace <= 0) {
          mag.locked = false;
          lockFlash(mag.zone, false);
          if (mag.mix > 0.05) magSound(holder, false);
        }
      }
      // 4. ease the blend: fast pull onto the target, quick spring back into the hand
      var target = mag.locked ? 1 : 0;
      mag.mix += (target - mag.mix) * (1 - Math.exp(-dt * (mag.locked ? MAG_IN : MAG_OUT)));
      if (mag.locked && mag.mix > 0.997) mag.mix = 1;
      if (!mag.locked && mag.mix < 0.003) { mag.mix = 0; mag.zone = null; }
      mag.pop -= mag.pop * (1 - Math.exp(-dt * 7));
      if (mag.pop < 0.01) mag.pop = 0;
      // light the locked target ring like the app does for the ray under the pointer
      if (mag.locked && mag.zone && zRay !== mag.zone && tray.paintZones) {
        try { tray.paintZones(heldTool.id, mag.zone); } catch (e2) {}
      }
      state.magnet = { held: heldTool.id, zone: mag.zone ? mag.zone.id : null, locked: mag.locked, mix: +mag.mix.toFixed(3), pop: +mag.pop.toFixed(2) };
    }
    // Desktop: the app's pointerdown on a target ring moves the hand to the ring and then
    // calls release(). Put the held tool back at the hand float spot for that moment: the
    // magnet pose was worked out for the old hand spot and would put the tool past the
    // ring, so the app's "tool box touches the target box" test would miss.
    function handPoseForRelease(tool, holder) {
      var f = tool && tool.__artifactFx;
      if (!f || !holder || !tool.group || holder === tray.toolsGroup) return;
      f.bob += 0.016;
      handFloatSpot(f.bob, f.phase, magHP);
      tool.group.position.copy(magHP);
      if (tool.id === 'epipen') {
        holder.getWorldQuaternion(magWQ);
        tool.group.quaternion.copy(magWQ).invert();
      } else {
        if (!f.holdBase) f.holdBase = tool.homeQuaternion.clone();
        qA.setFromAxisAngle(X_AXIS, 0.022 * Math.sin(f.bob * 0.9 + f.phase));
        qB.setFromAxisAngle(Z_AXIS, 0.020 * Math.sin(f.bob * 0.75 + f.phase * 0.6));
        tool.group.quaternion.copy(qA.multiply(qB).multiply(f.holdBase));
      }
      tool.group.updateWorldMatrix(true, false);
      if (mag.held === tool) magReset();
    }

    function update() {
      var now = performance.now();
      var dt = last ? Math.min(0.05, Math.max(0.001, (now - last) / 1000)) : 0.016;
      last = now;
      time += dt;
      state.frames += 1;

      var tools = tray.tools;
      var i;
      // lazy setup as soon as a tool GLB has loaded
      for (i = 0; i < tools.length; i++) {
        if (!tools[i].__artifactFx && tools[i].modelMesh) buildFx(tools[i], i);
      }

      // hide the app's original blue highlight box around the required tool
      var outlines = app.highlights && app.highlights.toolOutlines;
      if (outlines) {
        outlines.forEach(function (o) { if (o.visible) o.visible = false; });
      } else {
        for (i = 0; i < tools.length; i++) {
          var ch = tools[i].group.children;
          for (var c = 0; c < ch.length; c++) {
            if (ch[c].name && String(ch[c].name).indexOf('NeonTool:') === 0) ch[c].visible = false;
          }
        }
      }

      var trayVisible = !!(tray.group && tray.group.visible);
      var interaction = sim.interaction;
      var held = interaction && interaction.held;
      var isXR = presenting();
      try { beamFeedback(); } catch (eFb) { state.farUseError = String((eFb && eFb.message) || eFb); }
      state.holdDown = holdButtonDown();

      // ---- practice-mode arrow: hovers above the tool the current step needs and
      //      points down at it. Practice mode with hints on only; hides while that
      //      tool is held.
      if (arrowFx) {
        var needTool = null;
        var scA = sim.scenario;
        if (scA && scA.state === 'running' && scA.hintsEnabled && !(sim.menu && sim.menu.visible)) {
          var stA = scA.currentStep;
          var tkA = stA && stA.tool ? tray.toolsById.get(stA.tool) : null;
          if (tkA && tkA.group && tkA.group.visible && tkA !== held) {
            var inTrayA = tkA.group.parent === tray.toolsGroup;
            if (tkA.placed ? !inTrayA : (inTrayA && trayVisible)) needTool = tkA;
          }
        }
        var wantArrow = false;
        if (needTool) {
          // Anchor = top centre of the tool mesh's world bounding box, so the arrow
          // sits directly above the tool whatever its orientation is.
          wantArrow = toolTopWorld(needTool.modelMesh, aw);
          if (wantArrow) {
            arrowFx.x = aw.x; arrowFx.y = aw.y; arrowFx.z = aw.z;
            arrowFx.has = true;
          }
        }
        arrowFx.show += ((wantArrow ? 1 : 0) - arrowFx.show) * (1 - Math.exp(-dt * 9));
        if (!wantArrow && arrowFx.show < 0.012) arrowFx.show = 0;
        state.arrow = wantArrow ? needTool.id : null;
        if (arrowFx.show > 0.012 && arrowFx.has) {
          arrowFx.group.position.set(arrowFx.x, arrowFx.y + ARROW_GAP + ARROW_BOB * Math.sin(time * 3.1), arrowFx.z);
          arrowFx.group.rotation.set(0.05 * Math.sin(time * 1.3), 0.55 * Math.sin(time * 0.9), 0.06 * Math.sin(time * 1.7));
          arrowFx.group.scale.setScalar(0.72 + 0.28 * arrowFx.show + 0.03 * Math.sin(time * 5.2));
          arrowFx.mat.opacity = 0.95 * Math.min(1, arrowFx.show);
          arrowFx.group.visible = true;
        } else {
          arrowFx.group.visible = false;
        }
      }

      // ---- placement reach state machine: out -> hold -> back
      if (reach.active) {
        var rh = reach.holder;
        if (!reach.tool || !reach.tool.placed || (interaction && interaction.held) || !rh || !rh.parent) {
          finishReach();
        } else {
          reach.t += dt;
          var rd = reach.dur[reach.phase];
          var rk = Math.min(1, reach.t / rd);
          rk = rk * rk * (3 - 2 * rk);
          if (reach.phase === 0) {
            if (reach.isDesktop) rh.position.lerpVectors(reach.from, reach.to, rk);
            else reach.add.lerpVectors(reach.zero, reach.addTo, rk);
            if (reach.t >= rd) {
              reach.phase = 1; reach.t = 0;
              if (reach.tool.group) reach.tool.group.visible = true;   // tool is in place
            }
          } else if (reach.phase === 1) {
            if (reach.t >= rd) { reach.phase = 2; reach.t = 0; }
          } else {
            if (reach.isDesktop) rh.position.lerpVectors(reach.to, reach.from, rk);
            else reach.add.lerpVectors(reach.addTo, reach.zero, rk);
            if (reach.t >= rd) finishReach();
          }
        }
      }
      // Desktop hand base: when nothing is held and no reach is running, bring the
      // hand back to its rest spot in front of the player (also covers a click that
      // hit a target ring but did not place the tool).
      if (interaction && interaction.desktopHand && reach.rest && !isXR && !interaction.held && !(reach.active && reach.isDesktop)) {
        var dp = interaction.desktopHand.position;
        if (dp.distanceToSquared(reach.rest) > 4e-6) dp.lerp(reach.rest, 1 - Math.exp(-dt * 9));
        else dp.copy(reach.rest);
      }

      // hand selection: the holding hand while a tool is held; otherwise the desktop
      // hand (or the right VR controller) stays visible in its relaxed pose; during a
      // placement reach the hand that placed the tool stays visible until it returns
      var holdHand = held && interaction && interaction.hand ? interaction.hand : null;
      // fly-to-hand: drop the flight when the item left the hand (release, place,
      // reset) before it landed
      if (fly.active && (fly.tool !== held || !held || !holdHand || held.group.parent !== holdHand)) {
        fly.active = false; fly.tool = null; state.fly = null;
      }
      var idleHand = null;
      if (interaction) {
        if (isXR && interaction.controllers && interaction.controllers.length) idleHand = interaction.controllers[1] || interaction.controllers[0] || null;
        else idleHand = interaction.desktopHand || null;
      }
      var holder = (reach.active && !reach.isDesktop && reach.holder) ? reach.holder : (holdHand || idleHand);
      state.holding = held ? held.id : null;

      // ---- magnet lock: the held item snaps onto the site it belongs on while the
      //      player holds it there, and snaps back into the hand when moved away
      try { updateMagnet(held, holdHand, dt); } catch (eM) { state.magnetError = String((eM && eM.message) || eM); }
      if (lockRing && lockRing.active) {
        lockRing.t += dt;
        var lrk = Math.min(1, lockRing.t / lockRing.dur);
        var lre = 1 - (1 - lrk) * (1 - lrk) * (1 - lrk);
        var lrr = lockRing.r0 + (lockRing.r1 - lockRing.r0) * lre;
        lockRing.mesh.scale.set(lrr, 1, lrr);
        lockRing.mesh.rotation.y += dt * 2.4;
        lockRing.mat.opacity = lockRing.op * (1 - lrk) * (1 - lrk);
        if (lrk >= 1) { lockRing.active = false; lockRing.mesh.visible = false; }
      }

      // ---- hand + forearm: always shown on the hand; palm-up while holding a tool,
      //      relaxed (rolled inward, fingers down) when the hand is empty
      if (handFx.group.children.length && holder) {
        if (handFx.group.parent !== holder) {
          if (handFx.group.parent) handFx.group.parent.remove(handFx.group);
          holder.add(handFx.group);
          handFx.s = 0.72;
        }
        handFx.s += (1 - handFx.s) * (1 - Math.exp(-dt * 14));
        handFx.group.scale.setScalar(handFx.s);
        handFx.group.visible = true;
        var holdTarget = (holdHand || (reach.active && reach.phase < 2)) ? 1 : 0;
        handFx.hold += (holdTarget - handFx.hold) * (1 - Math.exp(-dt * 9));
        if (!holdTarget && handFx.hold < 0.004) handFx.hold = 0;
        handFx.group.quaternion.slerpQuaternions(handFx.qRelax, handFx.qHold, handFx.hold);
        handFx.group.position.lerpVectors(handFx.pRelax, handFx.pHold, handFx.hold);
        if (reach.active && !reach.isDesktop) handFx.group.position.add(reach.add);
      } else if (handFx.group.visible) {
        handFx.group.visible = false;
      }

      // ---- crosshair hover: only the tray item directly under the crosshair activates.
      //      The desktop crosshair is the centre of the view and is shown only while the
      //      pointer is locked during a running scenario. The ray must hit the item's
      //      visible mesh as it is now (floating included); looking near an item does
      //      nothing. In a headset a controller ray counts as the pointer instead.
      for (i = 0; i < tools.length; i++) {
        var t0 = tools[i], fx0 = t0.__artifactFx;
        if (!fx0) continue;
        fx0.resting = trayVisible && t0.group.parent === toolsGroup && !t0.placed && t0 !== held;
      }
      var canHover = !!(trayVisible && (!interaction || interaction.enabled !== false) &&
        (isXR || (sim.scenario && sim.scenario.state === 'running' &&
          document.pointerLockElement === app.renderer.domElement)));
      if (!canHover) hoverTest = null;
      else if ((state.frames & 1) === 0) {
        var prevHover = hoverTest;
        hoverTest = null;
        if (isXR) {
          if (interaction && interaction.controllers) {
            for (var ci = 0; ci < interaction.controllers.length && !hoverTest; ci++) {
              var ctl = interaction.controllers[ci];
              if (!ctl) continue;
              ctl.getWorldPosition(hv);
              ctl.getWorldDirection(rayDir);
              rayDir.negate();   // controllers point along -Z
              hoverTest = castTray(hv.x, hv.y, hv.z, rayDir.x, rayDir.y, rayDir.z, prevHover);
            }
          }
        } else {
          var camera = app.camera;
          camera.getWorldPosition(camPos);
          camera.getWorldDirection(camDir);
          hoverTest = castTray(camPos.x, camPos.y, camPos.z, camDir.x, camDir.y, camDir.z, prevHover);
        }
      }
      var hoverTool = hoverTest;
      if (hoverTool && (!hoverTool.__artifactFx || !hoverTool.__artifactFx.resting)) hoverTool = null;
      state.hovered = hoverTool ? hoverTool.id : null;
      // the app pick ray tests the boxes too: keep only the hovered item's box live
      // so an invisible box can never steal a click from another item's mesh
      for (i = 0; i < tools.length; i++) {
        var pf = tools[i].__artifactFx;
        if (pf && pf.pad) pf.pad.raycast = tools[i] === hoverTool ? padHitFn : noop;
      }

      // a hand close to the hovered item tightens its rings a little (focus only)
      var nearAmt = 0;
      if (hoverTool) {
        hoverTool.group.getWorldPosition(wp);
        var hands = [];
        if (interaction) {
          if (interaction.desktopHand) hands.push(interaction.desktopHand);
          if (isXR && interaction.controllers) {
            for (i = 0; i < interaction.controllers.length; i++) {
              if (interaction.controllers[i]) hands.push(interaction.controllers[i]);
            }
          }
        }
        for (var s = 0; s < hands.length; s++) {
          hands[s].getWorldPosition(hv);
          var hdx = wp.x - hv.x, hdy = wp.y - hv.y, hdz = wp.z - hv.z;
          var hd = Math.sqrt(hdx * hdx + hdy * hdy + hdz * hdz) || 1e-6;
          if (hd < HAND_NEAR) nearAmt = Math.max(nearAmt, Math.min(1, 0.25 + 1.15 * (1 - hd / HAND_NEAR)));
        }
      }

      // ---- per-tool animation
      var focusList = [];
      for (i = 0; i < tools.length; i++) {
        var tl = tools[i];
        var f = tl.__artifactFx;
        if (!f) continue;
        var act = f.resting && tl === hoverTool;
        f.active = act;
        var isHeld = tl === held;
        var magOn = isHeld && mag.held === tl && !!mag.zone;
        var magMix = magOn && mag.mix > 0 ? mag.mix : 0;
        var magPop = magOn ? mag.pop : 0;
        var tf = 0;
        if (act) tf = Math.max(0.85, nearAmt);
        f.tight += (tf - f.tight) * (1 - Math.exp(-dt * 7.5));
        if (tf === 0 && f.tight < 0.01) f.tight = 0;
        if (f.tight > 0.25) focusList.push(tl.id);

        // fades: rings/levitation only on the hovered item; embers + soft rim stay
        // while the tool floats in the hand
        f.fade += ((act ? 1 : 0) - f.fade) * (1 - Math.exp(-dt * (act ? 3.4 : 9)));
        if (!act && f.fade < 0.006) f.fade = 0;
        f.lift += ((act ? 1 : 0) - f.lift) * (1 - Math.exp(-dt * (act ? 5.0 : 7.0)));
        if (!act && f.lift < 0.004) f.lift = 0;
        var glowOn = act || isHeld;
        f.emberFade += ((glowOn ? 1 : 0) - f.emberFade) * (1 - Math.exp(-dt * (glowOn ? 3.4 : 6)));
        if (!glowOn && f.emberFade < 0.006) f.emberFade = 0;
        f.rimFade += ((glowOn ? 1 : 0) - f.rimFade) * (1 - Math.exp(-dt * (glowOn ? 3.4 : 9)));
        if (!glowOn && f.rimFade < 0.006) f.rimFade = 0;
        f.heldMix += ((isHeld ? 1 : 0) - f.heldMix) * (1 - Math.exp(-dt * 8));
        if (!isHeld && f.heldMix < 0.01) f.heldMix = 0;

        var pulse = 0.5 + 0.5 * Math.sin(time * 2.1 + f.phase * 0.6);

        // soft pulsing rim (kept low so it does not bloom hard in a headset)
        if (f.rimInstalled) {
          f.rimStrength.value = f.rimFade * ((0.55 + 0.20 * pulse + 0.55 * f.tight) * (1 - 0.30 * f.heldMix) + 0.55 * magMix + 1.15 * magPop);
        }

        // hovered item: it rises smoothly, drifts in a figure-eight and rocks gently
        if (act || (f.lift > 0.004 && f.resting)) {
          f.bob += dt * (1 - 0.58 * f.tight) * (0.35 + 0.65 * f.lift);
          var b = f.bob;
          var lift = f.lift;
          var hover = (HOVER_BASE + HOVER_AMP * (0.5 + 0.5 * Math.sin(b * 1.15 + f.phase))) * lift;
          var driftX = ROI_FIG8 * Math.sin(b * 0.78 + f.phase) * lift;
          var driftZ = ROI_FIG8 * 0.55 * Math.sin(2 * (b * 0.78 + f.phase)) * lift;
          var home = tl.homePosition;
          tl.group.position.set(home.x + driftX, home.y + hover, home.z + driftZ);
          var rock = ROCK * lift;
          qA.setFromAxisAngle(X_AXIS, rock * Math.sin(b * 0.9 + f.phase * 1.3));
          qB.setFromAxisAngle(Z_AXIS, rock * 0.85 * Math.sin(b * 0.72 + f.phase * 0.7));
          qA.multiply(qB).multiply(tl.homeQuaternion);
          tl.group.quaternion.copy(qA);
          if (act) {
            tl.group.getWorldPosition(wp);
            f.group.position.copy(wp);
            f.group.rotation.set(0.02 * Math.sin(b * 0.55 + f.phase), 0, 0.02 * Math.cos(b * 0.47 + f.phase));
          }
        } else if (isHeld && holder && tl.group.parent === holder) {
          f.bob += dt;
          var hb = f.bob;
          // magnet blend: 0 = floating above the palm, 1 = locked on the target pose
          var mk = magOn && mag.mix > 0 ? mag.mix : 0;
          holder.getWorldQuaternion(magWQ);
          handFloatSpot(hb, f.phase, magHP);
          if (tl.id === 'epipen') {
            // stands upright in the world: needle end down, blue end up
            magLQ.copy(magWQ).invert();
          } else {
            // floating above the open palm (flat, same orientation as in the tray)
            if (!f.holdBase) f.holdBase = tl.homeQuaternion.clone();
            qA.setFromAxisAngle(X_AXIS, 0.022 * Math.sin(hb * 0.9 + f.phase));
            qB.setFromAxisAngle(Z_AXIS, 0.020 * Math.sin(hb * 0.75 + f.phase * 0.6));
            magLQ.copy(qA.multiply(qB).multiply(f.holdBase));
          }
          // the float pose in the world, then pulled onto the target pose while locked
          magHQ.copy(magWQ).multiply(magLQ);
          holder.localToWorld(magHP);
          if (mk > 0) {
            zonePlaceWorld(mag.zone, magZP, magZQ);
            magHP.lerp(magZP, mk);
            magHQ.slerp(magZQ, mk);
          }
          // world pose -> the group's parent frame (the holding hand)
          magLQ.copy(magWQ).invert().multiply(magHQ);
          tl.group.quaternion.copy(magLQ);
          tl.group.position.copy(magHP);
          holder.worldToLocal(tl.group.position);
          // fly-to-hand: while the arrival runs, draw the item in world space on a
          // smooth blend from the tray pose it was picked at (fly.fromP/fromQ) to the
          // moving hand pose (magHP/magHQ), lifted on a small arc, then hand over to
          // the normal held pose above without a jump.
          if (fly.active && fly.tool === tl) {
            fly.t += dt;
            var flyK = Math.min(1, fly.t / FLY_DUR);
            var flyE = flyK * flyK * (3 - 2 * flyK);
            flyP.copy(magHP);
            flyQ.copy(magHQ);
            magHP.lerpVectors(fly.fromP, flyP, flyE);
            magHP.y += FLY_ARC * Math.sin(Math.PI * flyE);
            magHQ.copy(fly.fromQ).slerp(flyQ, flyE);
            magLQ.copy(magWQ).invert().multiply(magHQ);
            tl.group.quaternion.copy(magLQ);
            tl.group.position.copy(magHP);
            holder.worldToLocal(tl.group.position);
            if (flyK >= 1) { fly.active = false; fly.tool = null; state.fly = null; }
            else state.fly = { tool: tl.id, t: +fly.t.toFixed(3), k: +flyK.toFixed(2) };
          }
          tl.group.updateWorldMatrix(true, false);
          wp.copy(f.centerLocal).applyMatrix4(tl.group.matrixWorld);
          f.group.position.copy(wp);
          f.group.rotation.set(0, 0, 0);
        } else {
          if (!isHeld) f.holdBase = null;
          if (f.resting) {
            // a tool that is no longer required returns smoothly to its home spot
            var kr = 1 - Math.exp(-dt * 6);
            tl.group.position.lerp(tl.homePosition, kr);
            tl.group.quaternion.slerp(tl.homeQuaternion, kr);
          }
        }

        // invisible pad stays at the resting spot in the tray; it grows upward with
        // the float so the space between the spot and the floating item stays in it
        if (f.pad && f.resting) {
          var pb = f.padBox;
          var pLift = Math.max(0, tl.group.position.y - tl.homePosition.y);
          var pTop = pb.yTop + pLift;
          qPad.copy(tl.group.quaternion).invert();
          f.pad.quaternion.copy(qPad);
          f.pad.scale.set(pb.w, pTop - pb.y0, pb.d);
          padV.set(
            pb.cx - tl.group.position.x,
            (pb.y0 + pTop) / 2 - tl.group.position.y,
            pb.cz - tl.group.position.z
          );
          padV.applyQuaternion(qPad);
          f.pad.position.copy(padV);
        }

        var on = f.fade > 0.006 || f.emberFade > 0.006;
        if (f.group.visible !== on) f.group.visible = on;
        if (!on) continue;

        // counter-rotating rune rings, tightened when focused (fade out in hand)
        if (f.fade > 0.006) {
          f.spinA += dt * (0.95 + 0.45 * f.tight);
          f.spinB -= dt * (0.72 + 0.40 * f.tight);
          f.ringA.rotation.y = f.spinA;
          f.ringA.rotation.x = 0.07 + 0.05 * Math.sin(f.bob * 0.45 + f.phase);
          f.ringB.rotation.y = f.spinB;
          f.ringB.rotation.z = -0.09 + 0.06 * Math.sin(f.bob * 0.40 + f.phase * 1.7);
          f.ringA.position.x = 0.005 * Math.sin(f.bob * 0.52 + f.phase);
          f.ringA.position.z = 0.005 * Math.cos(f.bob * 0.46 + f.phase);
          f.ringB.position.x = -0.004 * Math.sin(f.bob * 0.44 + f.phase * 1.4);
          f.ringB.position.z = -0.004 * Math.cos(f.bob * 0.50 + f.phase * 0.8);
          var sA = 1 - 0.16 * f.tight, sB = 1 - 0.24 * f.tight;
          f.ringA.scale.set(sA, 1, sA);
          f.ringB.scale.set(sB, 1, sB);
          f.matA.opacity = Math.min(0.9, f.fade * (0.44 + 0.14 * pulse + 0.30 * f.tight));
          f.matB.opacity = Math.min(0.9, f.fade * (0.36 + 0.13 * (1 - pulse) + 0.30 * f.tight));
        } else {
          f.matA.opacity = 0;
          f.matB.opacity = 0;
        }

        // embers drifting slowly upward from the tool (tray or hand)
        if (f.points && f.emberFade > 0.006) {
          f.pMat.opacity = Math.min(0.95, f.emberFade * (0.50 + 0.16 * pulse + 0.22 * f.tight + 0.18 * magMix + 0.45 * magPop));
          var span = EMBER_RISE;
          var slow = 1 - 0.25 * f.tight + 1.4 * magPop;
          var baseY = 0.010 * (1 - f.heldMix) - 0.035 * f.heldMix;
          var shrink = (1 - 0.13 * f.tight) * (1 - 0.35 * f.heldMix);
          var arr = f.pArr;
          for (var e = 0; e < f.embers.length; e++) {
            var em = f.embers[e];
            em.life += dt * em.speed * slow;
            if (em.life > span) em.life -= span;
            var t = em.life / span;
            var rr = em.r * (1 - 0.30 * t) * shrink;
            var ang = em.a + t * em.swirl + time * 0.12;
            arr[e * 3] = Math.cos(ang) * rr;
            arr[e * 3 + 1] = baseY + em.life;
            arr[e * 3 + 2] = Math.sin(ang) * rr;
          }
          f.pGeo.attributes.position.needsUpdate = true;
        } else if (f.pMat) {
          f.pMat.opacity = 0;
        }
      }
      state.focused = focusList;
      state.handPose = handFx.hold;
    }

    if (state.ready) return true;
    state.ready = true;
    var origRender = app.renderer.render;
    app.renderer.render = function (scene, camera) {
      try { update(); } catch (err) {
        if (!state.error) state.error = String((err && err.message) || err);
      }
      return origRender.call(this, scene, camera);
    };
    return true;
  }

  var tries = 0;
  var timer = setInterval(function () {
    tries += 1;
    if (window.__artifactHighlight === state && state.ready) { clearInterval(timer); return; }
    if (tries > 400) {
      clearInterval(timer);
      if (!state.ready) state.error = state.error || 'timeout';
      return;
    }
    try {
      if (init()) clearInterval(timer);
    } catch (e) {
      clearInterval(timer);
      state.error = String((e && e.message) || e);
    }
  }, 50);
})();
