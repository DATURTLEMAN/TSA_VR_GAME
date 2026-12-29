/**
 * Minimal real-time ray tracing for the floor.
 *
 * The room's floor shader gets a small ray-tracing block (shader injection through
 * onBeforeCompile). For each floor pixel it traces:
 *   - one reflection ray against 3 simple proxies (hospital bed box, instrument tray
 *     box, patient ellipsoid) -> a faint glossy reflection on the floor
 * Floor shadows are real shadow-map shadows now (custom-models.js: the ceiling
 * lamp spot and the sun through the back window), so this script no longer draws
 * a fake floor shadow or contact halo under the bed and tray.
 * The proxies are read from the live scene objects on every frame (renderer.render
 * is wrapped), so the reflections follow the real-time positions.
 * Only the floor is affected; the 3D models are not touched.
 */
(function () {
  'use strict';

  var state = { ready: false, frames: 0 };

  function init() {
    var sim = window.sim;
    var app = sim && sim.app;
    if (!app || !app.scene || !app.renderer) return false;
    var roomMesh = app.scene.getObjectByName('MedicalRoom:lit');
    if (!roomMesh) {
      app.scene.traverse(function (o) {
        if (!roomMesh && o.isMesh && String(o.name).indexOf('MedicalRoom') === 0 && String(o.name).indexOf('lit') !== -1) roomMesh = o;
      });
    }
    if (!roomMesh || !roomMesh.material) return false;
    var material = roomMesh.material;

    var v3 = app.scene.position.clone();
    function vec(x, y, z) { return v3.clone().set(x, y, z); }
    var uniforms = {
      uRtBedMin: { value: vec(1e4, 1e4, 1e4) },
      uRtBedMax: { value: vec(1e4 + 0.001, 1e4 + 0.001, 1e4 + 0.001) },
      uRtTrayMin: { value: vec(1e4, 1e4, 1e4) },
      uRtTrayMax: { value: vec(1e4 + 0.001, 1e4 + 0.001, 1e4 + 0.001) },
      uRtPatC: { value: vec(0, 1.0, -2.2) },
      uRtPatR: { value: vec(0.33, 0.24, 0.95) },
    };

    var FRAG_PARS = [
      'varying vec3 vRtWorld;',
      'varying vec3 vRtNormal;',
      'uniform vec3 uRtBedMin;',
      'uniform vec3 uRtBedMax;',
      'uniform vec3 uRtTrayMin;',
      'uniform vec3 uRtTrayMax;',
      'uniform vec3 uRtPatC;',
      'uniform vec3 uRtPatR;',
      'float rtBox(vec3 ro, vec3 rd, vec3 bmin, vec3 bmax) {',
      '  vec3 inv = 1.0 / (rd + vec3(1e-5));',
      '  vec3 t0 = (bmin - ro) * inv;',
      '  vec3 t1 = (bmax - ro) * inv;',
      '  vec3 tsm = min(t0, t1);',
      '  vec3 tbg = max(t0, t1);',
      '  float tn = max(max(tsm.x, tsm.y), tsm.z);',
      '  float tf = min(min(tbg.x, tbg.y), tbg.z);',
      '  if (tf < max(tn, 0.0)) return -1.0;',
      '  return tn > 0.0 ? tn : (tf > 0.0 ? 0.0 : -1.0);',
      '}',
      'float rtEll(vec3 ro, vec3 rd, vec3 c, vec3 r) {',
      '  vec3 o = (ro - c) / r;',
      '  vec3 d = rd / r;',
      '  float a = dot(d, d);',
      '  float b = dot(o, d);',
      '  float cc = dot(o, o) - 1.0;',
      '  float disc = b * b - a * cc;',
      '  if (disc < 0.0) return -1.0;',
      '  float t = (-b - sqrt(disc)) / a;',
      '  return t > 0.0 ? t : -1.0;',
      '}',
      ''
    ].join('\n');

    var FRAG_BODY = [
      '{',
      '  if (vRtNormal.y > 0.7 && abs(vRtWorld.y) < 0.06) {',
      '    vec3 P = vec3(vRtWorld.x, 0.0, vRtWorld.z);',
      '    vec3 V = normalize(cameraPosition - P);',
      '    vec3 R = reflect(-V, vec3(0.0, 1.0, 0.0));',
      // tiny glossy jitter so the reflection is soft, not a hard mirror
      '    float j = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);',
      '    R = normalize(R + (vec3(j, fract(j * 7.13), fract(j * 3.71)) - 0.5) * 0.035);',
      // reflection rays
      '    float tB = rtBox(P, R, uRtBedMin, uRtBedMax);',
      '    float tT = rtBox(P, R, uRtTrayMin, uRtTrayMax);',
      '    float tP = rtEll(P, R, uRtPatC, uRtPatR);',
      '    vec3 refl = vec3(0.0);',
      '    if (tB > 0.0) refl += vec3(0.84, 0.88, 0.93) * exp(-0.75 * tB);',
      '    if (tT > 0.0) refl += vec3(0.88, 0.93, 0.96) * exp(-0.75 * tT);',
      '    if (tP > 0.0) refl += vec3(0.48, 0.63, 0.80) * exp(-0.75 * tP);',
      '    float fres = 0.03 + 0.50 * pow(1.0 - clamp(V.y, 0.0, 1.0), 3.5);',
      '    gl_FragColor.rgb = gl_FragColor.rgb + refl * fres * 0.55;',
      '  }',
      '}',
      ''
    ].join('\n');

    material.onBeforeCompile = function (shader) {
      for (var k in uniforms) shader.uniforms[k] = uniforms[k];
      shader.vertexShader = 'varying vec3 vRtWorld;\nvarying vec3 vRtNormal;\n' + shader.vertexShader;
      shader.vertexShader = shader.vertexShader
        .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n\tvRtNormal = mat3(modelMatrix) * objectNormal;')
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n\tvRtWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      shader.fragmentShader = FRAG_PARS + shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        '#include <opaque_fragment>\n' + FRAG_BODY
      );
    };
    material.needsUpdate = true;

    function disableBox(mn, mx) { mn.value.set(1e4, 1e4, 1e4); mx.value.set(1e4 + 0.001, 1e4 + 0.001, 1e4 + 0.001); }

    // Bed proxy box = world-space bounding box of the clean bed mesh (name
    // 'CustomHospitalBed', added by custom-models.js): it follows the bed's real
    // size and placement, so the two files never need to agree on numbers.
    var bedBox = null, bedRef = null;
    function syncBedBox() {
      var bed = app.scene.getObjectByName('CustomHospitalBed');
      if (!bed || !bed.geometry) { disableBox(uniforms.uRtBedMin, uniforms.uRtBedMax); return; }
      if (bedRef !== bed) {
        if (!bed.geometry.boundingBox) bed.geometry.computeBoundingBox();
        bedBox = bed.geometry.boundingBox; bedRef = bed;
      }
      if (!bedBox) { disableBox(uniforms.uRtBedMin, uniforms.uRtBedMax); return; }
      bed.updateWorldMatrix(true, false);
      var m = bed.matrixWorld.elements;
      var mn = uniforms.uRtBedMin.value, mx = uniforms.uRtBedMax.value;
      mn.set(Infinity, Infinity, Infinity); mx.set(-Infinity, -Infinity, -Infinity);
      for (var i = 0; i < 8; i++) {
        var x = i & 1 ? bedBox.max.x : bedBox.min.x;
        var y = i & 2 ? bedBox.max.y : bedBox.min.y;
        var z = i & 4 ? bedBox.max.z : bedBox.min.z;
        var wx = m[0] * x + m[4] * y + m[8] * z + m[12];
        var wy = m[1] * x + m[5] * y + m[9] * z + m[13];
        var wz = m[2] * x + m[6] * y + m[10] * z + m[14];
        if (wx < mn.x) mn.x = wx; if (wx > mx.x) mx.x = wx;
        if (wy < mn.y) mn.y = wy; if (wy > mx.y) mx.y = wy;
        if (wz < mn.z) mn.z = wz; if (wz > mx.z) mx.z = wz;
      }
    }

    function sync() {
      var tray = sim.tray;
      var pm = app.patientModel && app.patientModel.group;
      // instrument tray box (live position)
      if (tray && tray.group && tray.group.visible) {
        // exact footprint of the white tray (splat tray + insert): 1.32 x 0.94 m, top 0.96
        var tp = tray.group.position;
        uniforms.uRtTrayMin.value.set(tp.x - 0.66, 0.0, tp.z - 0.476);
        uniforms.uRtTrayMax.value.set(tp.x + 0.66, 0.962, tp.z + 0.464);
      } else {
        disableBox(uniforms.uRtTrayMin, uniforms.uRtTrayMax);
      }
      // bed box follows the live clean bed mesh (real size and placement)
      syncBedBox();
      // patient ellipsoid (live position, hidden in the intro menu)
      if (pm && pm.visible) {
        var p = pm.position;
        uniforms.uRtPatC.value.set(p.x, p.y + 0.19, p.z);
        uniforms.uRtPatR.value.set(0.34, 0.21, 0.95);
      } else {
        disableBox(uniforms.uRtPatC, uniforms.uRtPatR);
      }
    }

    var origRender = app.renderer.render;
    app.renderer.render = function (scene, camera) {
      sync();
      state.frames += 1;
      return origRender.call(this, scene, camera);
    };
    sync();
    state.ready = true;
    state.mesh = roomMesh.name;
    window.__raytrace = state;
    return true;
  }

  var tries = 0;
  var timer = setInterval(function () {
    tries += 1;
    if (tries > 200) { clearInterval(timer); return; }
    try {
      if (init()) clearInterval(timer);
    } catch (e) {
      clearInterval(timer);
      window.__raytrace = { ready: false, error: String(e) };
    }
  }, 50);
})();
