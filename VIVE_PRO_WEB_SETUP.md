# Running the web build on an HTC Vive Pro (SteamVR)

This covers only the **built web app** in `dist/`. The Unity build is deliberately untouched.

## 1. What changed

Three files, all additive:

| File | Change | Why |
|---|---|---|
| `dist/vive-pro.js` | **New.** ~180-line compatibility layer | Gives Vive wands a working simulation menu and tool reset |
| `dist/index.html` | **One line added** before the app bundle | Loads the layer before the app starts |
| `dist/sw.js` | Cache name bumped to `v2`, layer added to the shell list | So installed copies pick the new file up and still work offline |

Not changed: `dist/assets/index-D3tMPePb.js` (the app itself), the CSS, icons, manifest,
`scripts/serve.mjs`, and everything under `unity/`. The app bundle's hash is still
`D3tMPePb`, so nothing was rebuilt or patched inside it.

**Hard-reload once after updating.** The service worker serves previously cached files first,
so a browser that has already run the app can keep using the old copy for one load — which
looks like "the change didn't work". Press `Ctrl+F5`, or in DevTools update/unregister the
service worker. The cache name in `sw.js` was bumped so the new shell replaces the old one
automatically on the load after that.

## 2. Why the app needed anything at all

Reading the shipped bundle shows how input is handled:

- **Trigger and grip already work.** The app listens for three.js XR `select` (trigger) and
  reads `gamepad.buttons[1]` (squeeze/grip). A Vive wand has both, so grabbing a tool and
  actuating it work out of the box.
- **The menu did not.** The menu is opened by `gamepad.buttons[4]` or `buttons[5]` — A/X and
  B/Y on an Oculus Touch controller — or by pressing `M` on a keyboard. A Vive wand has no
  A/B/Y/X buttons, and there is no keyboard in a headset, so **the menu and "reset tools"
  were unreachable on Vive.** That is the entire gap, and it is what the new file closes.

## 3. One-time PC setup

1. Install **SteamVR** and confirm the headset tracks (SteamVR window shows the headset and
   both wands green).
2. In SteamVR, open the menu (≡, top-left of the desktop SteamVR window) → **Settings** →
   **OpenXR** → **Set SteamVR as OpenXR runtime**. Without this, the browser finds no OpenXR
   runtime and "Enter VR" does nothing.
3. Confirm it took: SteamVR **Settings → Developer → Current OpenXR Runtime** should read
   `SteamVR`.
4. If a menu item named **Meta Plugin Compatibility** exists, leave it **Off** — it makes
   SteamVR impersonate a Meta runtime and confuses non-Meta apps.
5. Use a current SteamVR build. Community bug reports document WebXR being broken in the
   `2.0.8` release and working again in `2.0.10`+, so avoid odd intermediate versions if
   "Enter VR" misbehaves.

## 4. Start the server

From the project root:

```bash
node scripts/serve.mjs dist --http --port=3000
```

Then open **http://localhost:3000** in a browser **on the same PC** the headset is plugged
into.

`localhost` counts as a secure context, so WebXR is allowed over plain HTTP — no certificate
prompt, unlike serving to a headset across the LAN (where the script's default HTTPS mode is
still the right choice).

## 5. Browser choice

| Browser | Status on SteamVR | Notes |
|---|---|---|
| **Chrome / Edge** | **Use this.** WebXR is on by default on Windows since Chrome 79, and Chromium's OpenXR backend is wired up for Windows | Needs SteamVR as the active OpenXR runtime |
| **Firefox** | **No longer works** — Mozilla removed WebXR, so no Enter VR button appears | Older community reports recommending Firefox predate the removal |
| Chrome with the Oculus runtime selected | Fails | The active OpenXR runtime must be SteamVR |

If an older Chromium build refuses to offer a session, the legacy workaround is the XR sandbox flag:

```bat
"C:\Program Files\Google\Chrome\Application\chrome.exe" --disable-features=XRSandbox http://localhost:3000
```

Click **Enter VR** (a real click is required — browsers refuse to start an immersive session
without a user gesture). Once the session starts, the app appears in the headset and the
browser is listed as the running application in the SteamVR dashboard.

## 6. Controls on a Vive Pro

| Wand input | Effect | Source |
|---|---|---|
| Trigger | Select / actuate / click the tablet | Native |
| Grip (squeeze) | Grab and hold a tool | Native |
| **Trackpad press** | **Open / close the simulation menu** | Added by `vive-pro.js` |
| **Trackpad press (index 3)** | **Reset tools to the tray** | Added by `vive-pro.js` |
| System / menu button | Opens the SteamVR dashboard | Reserved by SteamVR |
| Keyboard W A S D | Move | Only used in desktop mode — see below |

**On movement:** the bundle applies WASD only when *not* presenting in XR, so in the headset
there is no artificial locomotion by design — you walk to the patient physically, room-scale.
That is unchanged behaviour, not a Vive limitation.

## 7. Confirm the layer is working

Append `?viveShim=debug` to the URL:

```
http://localhost:3000/?viveShim=debug
```

The console then logs each detected wand, the button-to-key mapping, every synthesised key
press, and the 90 Hz request. If pressing the trackpad logs `[Vive] sent KeyM` and the menu
opens, the layer is doing its job.

You can also read its state directly at any time, with or without the debug flag:

```js
window.__medsimViveShim
// { loaded: true, patched: ['requestSession', ...], sessions: 1, keysSent: ['KeyM'] }
```

`patched` lists the XR entry points it wrapped, `sessions` counts immersive sessions it has
seen, and `keysSent` is the last 20 keys it synthesised. If `patched` is empty, the browser
refused to let it wrap XR session creation and the wand buttons will do nothing.

If your wands report the trackpad on a different button index than `2`, override the mapping
without editing any file:

```
http://localhost:3000/?viveKeys=2:KeyR,3:KeyM
```

## 8. Quest 2, Quest 3 and desktop are unchanged

- The layer only acts on a controller that has **no** `buttons[4]`/`buttons[5]` but **does**
  have a trackpad or thumbstick press. Oculus Touch controllers report `[4]`/`[5]`, so on
  Quest the layer never fires.
- Desktop mouse and keyboard paths are untouched.
- `?viveShim=off` disables the layer completely for any browser.
- Full rollback: delete the single `<script defer src="./vive-pro.js"></script>` line from
  `dist/index.html`. Everything else keeps working.

## 9. Getting the best experience on Vive Pro

- The panel is 2880×1600 at 90 Hz. Leave SteamVR's render resolution at 100% unless the frame
  rate is solid; raise it only if you have headroom.
- The layer asks for a 90 Hz target frame rate once per session, best-effort — a runtime that
  refuses simply keeps its own default.
- Close other GPU-heavy apps; SteamVR compositing competes for the same GPU.
- Run at native scale: don't drop the browser window resolution, since XR uses the panel
  resolution rather than the window.

## 10. What was verified, and what needs your headset

Verified here, without a headset:

- The layer is syntactically valid (`node --check`) and served with the right content type.
- `index.html` loads it before the bundle, and the bundle hash is unchanged.
- The button indices and event names it targets are exactly the ones the shipped bundle reads.
- The service worker serves the new file and still caches the shell.

**Not verified** — I have no Vive Pro attached, so these need your hardware:

- That SteamVR reports the wand trackpad as `buttons[2]`. `?viveShim=debug` will tell you
  immediately, and `?viveKeys=` fixes it without a code change.
- That the menu opens in-headset from a trackpad press.
- Frame rate and comfort at the panel's native resolution.
