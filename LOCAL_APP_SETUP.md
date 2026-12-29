# Running the simulation locally as an app on SteamVR

The short version: double-click **`run-local.cmd`**, then press **Enter VR** once. To make it
appear in your Steam library and SteamVR dashboard, add the launcher as a non-Steam game (§4).

## 1. What "like an app" can and cannot mean

A WebXR page cannot become a native SteamVR application. SteamVR launches OpenXR executables;
this build is JavaScript that needs a browser engine with an OpenXR backend. There is no
supported wrapper that changes that — Electron and WebView2 shells do not expose WebXR, and
Wolvic (the XR browser) ships for standalone headsets, not Windows desktop.

What you *can* get, and what this setup gives you:

| Goal | How | Result |
|---|---|---|
| Its own window, no tabs or address bar | Chrome/Edge `--app` mode | Looks and behaves like an application |
| In your Steam library and SteamVR dashboard | Add launcher as a non-Steam game | One click from the dashboard |
| Runs with no internet | Assets come from disk; service worker caches the shell | Fully offline |
| Works offline even with the server stopped | Install as an app (§3), then reopen | Served from the service worker cache |
| Not a native OpenXR executable | Would require rebuilding in Unity/Unreal | Not available from this build |

The one unavoidable step is pressing **Enter VR**: browsers may only start an immersive session
in response to a real click (WebXR spec requirement), so nothing can auto-launch into the headset.

## 2. Prerequisites

1. **Node.js** (LTS) on PATH — only used to serve local files; nothing is installed.
2. **Chrome or Edge.** Firefox removed WebXR, so its Enter VR button never appears.
3. **SteamVR** installed, headset tracking, and SteamVR set as the OpenXR runtime:
   SteamVR menu (≡) → **Settings** → **OpenXR** → **Set SteamVR as OpenXR runtime**.
   Confirm under **Settings → Developer → Current OpenXR Runtime** reads `SteamVR`.
4. Start **SteamVR before** launching, otherwise the page reports VR as unsupported.

## 3. Two ways to run it

### A. The launcher (recommended)

Double-click `run-local.cmd`. It:

1. reuses an already-running server on port 3000, or starts one minimised
   (`node scripts\serve.mjs dist --http --port=3000`);
2. waits until the port answers;
3. opens Chrome in app mode, falling back to Edge, then to your default browser.

Plain HTTP is deliberate: `localhost` is a secure context, so WebXR works with no certificate
prompt. The server's HTTPS mode matters only when a headset loads the page over the LAN.

Close the minimised **"MedSim local server"** window to stop serving.

### B. Install it as an app

1. Run the launcher (or the server command) once.
2. In Chrome, open `http://localhost:3000/` and use the install icon in the address bar
   (or ⋮ → *Cast, save and share* → *Install page as app*).
3. It now opens in its own window from the Start menu or desktop.

Because the service worker caches the shell, the installed app **keeps working after you stop the
server** — it serves itself from cache. That is the closest thing to a real local application this
build can be.

## 4. Put it in your SteamVR library

1. In Steam: **Games → Add a Non-Steam Game to My Library…**
2. **Browse** to `run-local.cmd` (or to the installed app's shortcut) and add it.
3. Right-click the new entry → **Properties** → rename it `VR Medical Simulation`.
4. Start SteamVR, open the dashboard, and it is in your library.

Launching it from the dashboard starts the desktop window. Press **Enter VR** (with the mouse, or
via the SteamVR desktop view) and the simulation takes over the headset; SteamVR lists the browser
as the running application.

## 5. If Enter VR is missing or nothing happens

| Symptom | Cause | Fix |
|---|---|---|
| No Enter VR button at all | Active OpenXR runtime is not SteamVR | SteamVR → Settings → OpenXR → set SteamVR |
| Button present, nothing in the headset | SteamVR not running, or runtime mismatch | Start SteamVR first, confirm the Developer tab |
| "VR NOT SUPPORTED" badge | Browser has no XR backend (Firefox, or no headset) | Use Chrome or Edge |
| Page blank | Server not running or port busy | Run `node scripts\serve.mjs dist --http --port=3000` in a terminal |
| Headset shows a black view | Another app owns the runtime | Close other VR apps, relaunch SteamVR |
| Still nothing on older Chromium | Legacy XR sandbox issue | Add `--disable-features=XRSandbox` to the browser launch line |

Useful check: open `http://localhost:3000/` and run `navigator.xr.isSessionSupported('immersive-vr')`
in the console. `true` means the browser and runtime are ready; `false` means the browser or the
OpenXR runtime is the problem, not this build.

## 6. Keeping a copy that always works

The published copy at
`https://site-7fd9006328964ef582875a969aadebfd.freebuff.page` needs no local setup at all — it is
the fallback if the launcher, the server, or the browser misbehaves on the day you need to demo.

For a local fallback, copy the whole `dist` folder somewhere safe. It is self-contained (about
840 KB) and only needs `scripts/serve.mjs`, which has no dependencies.

## 7. What was not tested here

This workspace has no Windows machine, no headset and no SteamVR, so the launcher has been
reviewed and its server command verified, but the Windows flow itself has not been executed.
If `run-local.cmd` misbehaves, the two lines that matter are the server command in step 3 and the
browser `--app` line — running them by hand shows exactly which one failed.
