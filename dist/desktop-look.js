/**
 * Desktop controls: mouse-look with pointer lock, crosshair, free walking.
 *
 * The build already moves the rig with WASD (`InteractionSystem._updateLocomotion`),
 * and the move direction comes from `camera.getWorldDirection()`. The desktop uses the
 * mouse for looking and aiming:
 *
 *   - Click the 3D view while a scenario runs (or after it has ended): the cursor is
 *     captured (pointer lock) and a crosshair appears in the middle of the screen.
 *   - While captured and playing, moving the mouse turns the camera (first-person style,
 *     unlimited turning) and WASD walks wherever the camera looks. A click picks or
 *     places a tool at the crosshair (the app's picking ray is taken from the screen
 *     centre while the cursor is captured).
 *   - Esc frees the cursor again (the browser handles that itself; the page does not
 *     receive that Esc key). When the scenario ends (success or failure) the capture is
 *     KEPT: the cursor stays locked and the view is held still (no turning, no tool
 *     clicks) until the scenario menu is opened with M, Y or B. The crosshair is hidden
 *     while the certification results screen is up (the lock stays). The menu is used
 *     with the free cursor; clicking a scenario row in it starts that scenario and
 *     captures the cursor again on the same click. The HUD "Simulation menu" button
 *     and Esc work with a free cursor, and a VR headset session also frees the cursor.
 *   - Without the capture (cursor free), holding the RIGHT mouse button still looks
 *     around as before, and left click does all of the normal picking/menu work.
 *
 * Nothing here runs during an immersive XR session: the headset owns the camera pose,
 * so the Quest controls are left exactly as they were.
 */
(function () {
  'use strict';

  var SENSITIVITY = 0.0024; // radians per pixel of mouse movement
  var MAX_PITCH = Math.PI / 2 - 0.08; // just short of straight up/down

  var looking = false; // right-button hold look (only when the cursor is free)
  var lastX = 0;
  var lastY = 0;

  function app() {
    return window.sim && window.sim.app;
  }

  function context() {
    var a = app();
    if (!a || !a.camera || !a.renderer) return null;
    return {
      camera: a.camera,
      canvas: a.renderer.domElement,
      xr: a.renderer.xr,
    };
  }

  function presenting() {
    var c = context();
    return !!(c && c.xr && c.xr.isPresenting);
  }

  function locked() {
    var c = context();
    return !!(c && c.canvas && document.pointerLockElement === c.canvas);
  }

  function scenarioState() {
    var sim = window.sim;
    return (sim && sim.scenario && sim.scenario.state) || 'idle';
  }

  // True while a scenario is being played (mouse-look and tool clicks are active).
  function playing() {
    return scenarioState() === 'running';
  }

  // The desktop view can use mouse-look while a scenario runs and after it has ended
  // (success / failure): the lock stays until the scenario menu is opened. Once the menu
  // is showing (or the scenario was stopped back to 'idle') the cursor is free again.
  function canCapture() {
    var sim = window.sim;
    if (!sim || presenting()) return false;
    if (sim.menu && sim.menu.visible) return false;
    var state = scenarioState();
    return state === 'running' || state === 'success' || state === 'failure';
  }

  // ---------- crosshair ----------
  var style = document.createElement('style');
  style.textContent =
    '#crosshair{position:fixed;left:50%;top:50%;width:0;height:0;margin:0;padding:0;pointer-events:none;z-index:40;display:none}' +
    '#crosshair.on{display:block}' +
    '#crosshair i{position:absolute;display:block;border-radius:50%;box-sizing:border-box}' +
    '#crosshair .dot{left:-2px;top:-2px;width:4px;height:4px;background:#fff;border:1px solid rgba(0,0,0,.6)}' +
    '#crosshair .ring{left:-10px;top:-10px;width:20px;height:20px;border:2px solid rgba(255,255,255,.85);box-shadow:0 0 0 1px rgba(0,0,0,.45),inset 0 0 0 1px rgba(0,0,0,.35)}';
  document.head.appendChild(style);
  var cross = document.createElement('div');
  cross.id = 'crosshair';
  cross.setAttribute('aria-hidden', 'true');
  cross.innerHTML = '<i class="ring"></i><i class="dot"></i>';
  (function mount() {
    if (!document.body) { setTimeout(mount, 20); return; }
    document.body.appendChild(cross);
  })();

  function setCrosshair(on) {
    cross.className = on ? 'on' : '';
  }

  // ---------- look ----------
  function turn(camera, dx, dy) {
    var rotation = camera.rotation;
    rotation.order = 'YXZ';
    rotation.z = 0;
    rotation.y -= dx * SENSITIVITY;
    rotation.x -= dy * SENSITIVITY;

    if (rotation.x > MAX_PITCH) rotation.x = MAX_PITCH;
    else if (rotation.x < -MAX_PITCH) rotation.x = -MAX_PITCH;
  }

  function stop() {
    if (!looking) return;
    looking = false;
    var c = context();
    if (c) c.canvas.style.cursor = '';
  }

  function stopHoldLook() {
    stop();
  }

  function onMouseDown(event) {
    if (event.button !== 2) return;
    if (presenting() || locked()) return;
    var c = context();
    if (!c || !c.canvas) return;

    event.preventDefault();
    looking = true;
    lastX = event.clientX;
    lastY = event.clientY;
    c.camera.rotation.order = 'YXZ';
    c.canvas.style.cursor = 'grabbing';
  }

  function onMouseMove(event) {
    var c = context();
    if (!c) {
      looking = false;
      return;
    }
    // A headset session started (or is running): hand the camera back untouched.
    if (presenting()) {
      stop();
      return;
    }

    if (locked()) {
      // Captured cursor: every mouse move turns the camera while a scenario runs. After
      // the scenario has ended the held view does not turn until the menu is opened.
      if (!playing()) return;
      var mx = event.movementX || 0;
      var my = event.movementY || 0;
      if (mx || my) turn(c.camera, mx, my);
      return;
    }

    if (!looking) return;

    var dx = event.clientX - lastX;
    var dy = event.clientY - lastY;
    lastX = event.clientX;
    lastY = event.clientY;
    if (!dx && !dy) return;
    turn(c.camera, dx, dy);
  }

  // Keep a right-button press away from the app's canvas handlers (tool picking, menu
  // clicks, the desktop-hand trigger). Capture phase on window runs before them.
  // While the cursor is captured, the first mouse button is re-sent as a click in the
  // middle of the screen, so picking and placing follow the crosshair.
  function onPointerDownCapture(event) {
    if (event.__desktopLook) return;
    var c = context();
    if (!c || !c.canvas) return;

    if (locked()) {
      event.preventDefault();
      event.stopImmediatePropagation();
      // After the scenario has ended the held view ignores clicks until the menu opens.
      if (event.button !== 0 || !playing()) return;
      var r = c.canvas.getBoundingClientRect();
      var cx = r.left + r.width / 2;
      var cy = r.top + r.height / 2;
      var synth = new PointerEvent('pointerdown', {
        bubbles: true,
        cancelable: true,
        clientX: cx,
        clientY: cy,
        screenX: event.screenX,
        screenY: event.screenY,
        button: event.button,
        buttons: event.buttons,
        pointerId: event.pointerId,
        pointerType: event.pointerType,
        isPrimary: event.isPrimary,
        ctrlKey: event.ctrlKey,
        shiftKey: event.shiftKey,
        altKey: event.altKey,
        metaKey: event.metaKey,
      });
      synth.__desktopLook = true;
      c.canvas.dispatchEvent(synth);
      return;
    }

    if (event.button !== 2) return;
    if (presenting()) return;
    event.stopPropagation();
  }

  // Capture the cursor on a plain left click on the 3D view while a scenario runs or has
  // just finished. Done on pointerup so the click itself (scenario row in the menu, tool
  // pick) still happens at the real cursor position first; a scenario row click starts
  // the scenario on pointerdown, so the capture starts right away on that same click.
  function onPointerUp(event) {
    if (event.__desktopLook) return;
    if (event.button !== 0) return;
    var c = context();
    if (!c || !c.canvas || event.target !== c.canvas) return;
    if (locked() || !canCapture()) return;
    try {
      var p = c.canvas.requestPointerLock();
      if (p && typeof p.catch === 'function') p.catch(function () {});
    } catch (e) {}
  }

  // The certification results screen is up: no aim reticle over the report.
  function debriefShown() {
    var sim = window.sim;
    return !!(sim && sim.app && sim.app.debrief && sim.app.debrief.visible);
  }

  function syncCrosshair() {
    var on = locked() && !debriefShown();
    if (cross.className !== (on ? 'on' : '')) setCrosshair(on);
  }

  function onPointerLockChange() {
    var on = locked();
    syncCrosshair();
    var c = context();
    if (c && c.canvas) c.canvas.style.cursor = on ? 'none' : '';
    if (on) {
      if (looking) stop();
      var cam = c && c.camera;
      if (cam) cam.rotation.order = 'YXZ';
    }
  }

  // Drop the capture when it is no longer useful: scenario menu open, scenario back in
  // the menu (state 'idle'), debrief returned to the menu, VR session.
  setInterval(function () {
    syncCrosshair();
    if (!document.pointerLockElement) return;
    if (canCapture()) return;
    try { document.exitPointerLock(); } catch (e) {}
  }, 150);

  // Menu keys: free the cursor as soon as the scenario menu is visible. The app itself
  // handles M; the on-screen prompt names Y / B (gamepad buttons), so the desktop gives
  // Y and B the same menu toggle as M.
  function freeCursorForMenu() {
    var sim = window.sim;
    if (sim && sim.menu && sim.menu.visible && locked()) {
      try { document.exitPointerLock(); } catch (e) {}
    }
  }

  window.addEventListener('keydown', function (event) {
    if (event.repeat) return;
    var code = event.code;
    if (code !== 'KeyM' && code !== 'KeyY' && code !== 'KeyB') return;
    var target = event.target;
    if (target && target.tagName === 'INPUT') return;
    var sim = window.sim;
    if (!sim || !sim.menu) return;
    if (code === 'KeyM') {
      // The app's own key handler toggles the menu after this listener: check after it.
      setTimeout(freeCursorForMenu, 0);
      return;
    }
    sim.menu.toggle();
    freeCursorForMenu();
  });

  function onContextMenu(event) {
    if (presenting()) return;
    var target = event.target;
    if (target && target.tagName === 'CANVAS') event.preventDefault();
  }

  window.addEventListener('pointerdown', onPointerDownCapture, true);
  window.addEventListener('pointerup', onPointerUp, true);
  window.addEventListener('mousedown', onMouseDown, true);
  window.addEventListener('mousemove', onMouseMove, true);
  window.addEventListener('mouseup', stop, true);
  window.addEventListener('contextmenu', onContextMenu, true);
  window.addEventListener('blur', stopHoldLook);
  document.addEventListener('pointerlockchange', onPointerLockChange);
  document.addEventListener('pointerlockerror', function () { setCrosshair(false); });
})();
