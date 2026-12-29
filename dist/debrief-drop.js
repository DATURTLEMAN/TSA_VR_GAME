/**
 * Certification debrief: drop the results screen down into view.
 *
 * When a TEST (certification) run ends, the app shows its 3D results panel at a fixed
 * spot in the room: eye height, 2.05 m ahead on the flat look direction, standing
 * upright. If the player was looking down at the patient, the panel sat above the view
 * (cut off, or out of sight).
 *
 * While the results screen is up on the desktop view, this script holds the panel
 * squarely in front of the player, sized to fit the part of the screen not covered by
 * the HUD panel, and drops it down from above the view into place (ease-out, about
 * 0.8 s). It also hides the player's hand and the custom bed, which the app leaves on
 * screen, refits itself when the window is resized and stays in front of the player if
 * a free cursor turns the view. Headset sessions keep the app's own placement.
 */
(function () {
  'use strict';

  var DURATION = 800; // drop time in ms
  var shownAt = 0; // when the results screen opened (ms); 0 = not shown
  var hidden = []; // hand and bed hidden for the results screen

  function easeOut(t) {
    var u = 1 - t;
    return 1 - u * u * u;
  }

  function presenting(a) {
    var r = a && a.renderer;
    return !!(r && r.xr && r.xr.isPresenting);
  }

  // The largest part of the view not covered by the HUD panel: right of a left-side HUD,
  // above a bottom-sheet HUD, and so on. The whole view is used when no side is big
  // enough. Rectangle in CSS pixels.
  function freeRect() {
    var vw = window.innerWidth;
    var vh = window.innerHeight;
    var whole = { left: 0, top: 0, right: vw, bottom: vh };
    var hud = document.getElementById('hud');
    if (!hud || !hud.getBoundingClientRect) return whole;
    var r = hud.getBoundingClientRect();
    if (!(r.width > 0 && r.height > 0)) return whole;
    var sides = [
      { left: r.right, top: 0, right: vw, bottom: vh },
      { left: 0, top: 0, right: r.left, bottom: vh },
      { left: 0, top: 0, right: vw, bottom: r.top },
      { left: 0, top: r.bottom, right: vw, bottom: vh },
    ];
    var best = null;
    var bestArea = 0.3 * vw * vh; // only a side that leaves most of the view free
    for (var i = 0; i < sides.length; i++) {
      var s = sides[i];
      var area = Math.max(0, s.right - s.left) * Math.max(0, s.bottom - s.top);
      if (area > bestArea) {
        bestArea = area;
        best = s;
      }
    }
    return best || whole;
  }

  // Panel size from the app's debrief plane (metres), with a fallback.
  function panelSize(d) {
    var g = d && d.plane && d.plane.geometry && d.plane.geometry.parameters;
    return { w: (g && g.width) || 2.15, h: (g && g.height) || 1.43 };
  }

  // Hold the panel square to the view at the centre of the free rectangle, as large as
  // fits, and lift it above the view for the drop.
  function place(a, now) {
    var cam = a.camera;
    var d = a.debrief;
    if (!cam || !d || !d.group) return;
    var size = panelSize(d);
    var V = cam.position.constructor;
    var camPos = cam.getWorldPosition(new V());
    var camQ = cam.getWorldQuaternion(new cam.quaternion.constructor());
    var fwd = new V(0, 0, -1).applyQuaternion(camQ);
    var right = new V(1, 0, 0).applyQuaternion(camQ);
    var up = new V(0, 1, 0).applyQuaternion(camQ);
    var vw = window.innerWidth;
    var vh = window.innerHeight;
    var tan = Math.tan((cam.fov || 65) * Math.PI / 360);
    var aspect = vw / Math.max(1, vh);
    var rect = freeRect();
    var pad = 14;
    var rectW = Math.max(80, rect.right - rect.left - 2 * pad);
    var rectH = Math.max(80, rect.bottom - rect.top - 2 * pad);
    var wPx = Math.min(rectW * 0.96, rectH * 0.94 * size.w / size.h);
    var ndcX = ((rect.left + pad + rectW / 2) / vw) * 2 - 1;
    var ndcY = 1 - ((rect.top + pad + rectH / 2) / vh) * 2;
    var dist = (size.w / 2) * vw / (tan * aspect * wPx);
    dist = Math.min(4, Math.max(0.7, dist));
    var viewH = dist * tan; // visible half height at the panel (m)
    var viewW = viewH * aspect; // visible half width at the panel (m)
    var pos = camPos.clone()
      .addScaledVector(fwd, dist)
      .addScaledVector(right, ndcX * viewW)
      .addScaledVector(up, ndcY * viewH);
    var t = shownAt ? Math.min(1, Math.max(0, (now - shownAt) / DURATION)) : 1;
    var lift = (viewH + size.h / 2 + 0.12) * (1 - easeOut(t));
    d.group.position.copy(pos).addScaledVector(up, lift);
    d.group.quaternion.copy(camQ);
    d.group.updateMatrixWorld(true);
  }

  // Hide the desktop hand and the custom bed while the results screen is up; the app's
  // own debrief hides the room and the patient but not these two.
  function setLeftovers(a, hide) {
    if (hide) {
      if (hidden.length) return;
      var hand = a.interaction && a.interaction.desktopHand;
      if (hand && hand.visible) {
        hand.visible = false;
        hidden.push(hand);
      }
      var bed = a.scene && a.scene.getObjectByName && a.scene.getObjectByName('CustomBed');
      if (bed && bed.visible) {
        bed.visible = false;
        hidden.push(bed);
      }
    } else if (hidden.length) {
      for (var i = 0; i < hidden.length; i++) hidden[i].visible = true;
      hidden.length = 0;
    }
  }

  // Start the drop in the same frame the app opens the debrief (before it is drawn).
  function patchShow(a) {
    if (!a || typeof a._showDebrief !== 'function' || !a.debrief || a.__debriefDrop) return;
    var orig = a._showDebrief;
    a._showDebrief = function (report) {
      var r = orig.apply(this, arguments);
      if (this.debrief && this.debrief.visible && !presenting(this)) {
        shownAt = performance.now();
        setLeftovers(this, true);
        place(this, shownAt);
      }
      return r;
    };
    a.__debriefDrop = true;
  }

  function tick(now) {
    var a = window.sim && window.sim.app;
    if (a && a.debrief && a.debrief.group) {
      patchShow(a);
      if (a.debrief.visible && !presenting(a)) {
        if (!shownAt) shownAt = now;
        setLeftovers(a, true);
        place(a, now);
      } else {
        shownAt = 0;
        setLeftovers(a, false);
      }
    } else {
      shownAt = 0;
    }
    requestAnimationFrame(tick);
  }

  requestAnimationFrame(tick);
})();
