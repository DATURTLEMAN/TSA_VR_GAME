# Getting the simulation onto a Meta Quest 2 (and 3)

The app is a web build, so "installing" it on the Quest means two separate things. It is worth
being clear about which one you want, because the browser only supports one of them.

| What people mean by "install" | Possible on Quest? | How |
|---|---|---|
| Open it from the headset like an app, in VR, full screen | **Yes** | Open the URL in Meta Quest Browser, press **Enter VR**, bookmark it |
| An icon in the Quest app library | **Not from the browser** | Needs repackaging as a PWA and sideloading or store submission (§6) |
| Works without the PC running | **No** | The PC is the web server |

Meta Quest Browser deliberately does not offer "Install app" / "Add to home" for arbitrary
websites — there is no install prompt, and the `beforeinstallprompt` event never fires. The
supported route to an app-library icon is packaging the site as a PWA (a Trusted Web Activity)
and installing the resulting APK, which is a store/sideload workflow, not a browser one.

So the practical target is: **one bookmark, one click, full-screen VR.** That is reached in §2
or §3 below. Both need the same server.

---

## 1. Start the server on the PC (once per session)

Double-click **`run-quest.cmd`**. It starts the HTTPS server on port **8443**, waits for it to
answer, prints this PC's LAN address, and checks the USB link if `adb` is installed.

You can do the same by hand:

```bat
node scripts\serve.mjs dist --port=8443
```

Which prints something like:

```
  VR Medical Simulation — local server
  serving  ...\TSA_VR_GAME\dist

  this machine     https://localhost:8443/
  headset on LAN   https://192.168.1.24:8443/
```

**HTTPS is mandatory.** WebXR only runs in a secure context; `localhost` counts as one, a LAN
address does not. Plain HTTP (`--http`) is fine for the desktop/Vive flow, but a headset opening
`http://192.168.x.x:8443` will show the scene in a flat browser window and no **Enter VR** button.
That difference is the single most common reason this "doesn't work" on a Quest.

### Prerequisites

1. **Node.js LTS** on the PC.
2. **PC and headset on the same Wi-Fi/LAN** (not one on Ethernet behind a different subnet, and
   not a guest network that blocks peer-to-peer traffic).
3. **Windows Firewall**: the first time Node listens, Windows asks whether to allow it. Tick
   **Private networks** and allow. If you dismissed that prompt, add an inbound rule for
   `node.exe` on port 8443.
4. **SteamVR is not involved at all here.** The Quest renders on its own; the PC only serves files.

---

## 2. Open it on the headset (Wi-Fi, recommended)

1. Put the headset on and open **Browser** from the app launcher.
2. In the address bar type the LAN address the server printed — e.g. `192.168.1.24:8443`.
   Type it, do not search for it; the browser will otherwise run a web search.
3. The certificate warning appears once:
   **Advanced → Proceed to 192.168.1.24 (unsafe)**. It is self-signed and generated on your own
   PC, which is why the browser cannot vouch for it. It is remembered per address, so this is a
   one-time step.
4. The simulation loads in a flat browser window. Click **Enter VR**. The page takes over the
   headset; the browser window becomes a mirror.
5. **Bookmark it**: bookmark button in the browser toolbar (`☆`), name it `MedSim VR`. It then
   lives in Browser → menu → **Bookmarks**, which is the closest thing to an app icon the Quest
   browser allows.

To leave, press the **Meta/Oculus button** on the right controller, or close the browser window.

### Making it feel like an app

- Bookmark it and keep the tab: reopening the tab reconnects without retyping the address.
- Save the certificate acceptance once per address (above); after that, one click from bookmark
  to **Enter VR**.
- Reconnect the headset and PC to the same network each session, or give the PC a DHCP
  reservation so the address stops changing. A changed address means a new certificate warning.

---

## 3. Open it over USB instead (no certificate warning)

This reaches the same server as `https://localhost:8443/`, and `localhost` is a secure context
with a certificate that actually matches, so there is no warning at all. It also works when the
Wi-Fi blocks device-to-device traffic.

1. Enable **Developer Mode** for the headset (Meta Horizon app → your headset → Developer Mode).
2. Install **Android Platform Tools** so `adb` is on PATH.
3. Connect the headset by USB and accept the **Allow USB debugging** prompt inside the headset.
4. On the PC:

   ```bat
   adb devices
   adb reverse tcp:8443 tcp:8443
   ```

   `adb reverse` makes the headset's own port 8443 tunnel to the PC's port 8443.

5. Start the server as in §1, then in the headset browser open **`https://localhost:8443/`** and
   press **Enter VR**.

`run-quest.cmd` runs the `adb reverse` line for you when a headset is attached. If the address
stops working, the headset was unplugged or rebooted — run `adb reverse tcp:8443 tcp:8443` again.

---

## 4. Using it in the headset

The app is unchanged from desktop and Vive; on Quest the Touch controllers use the native paths
the build already reads:

| Controller | Effect |
|---|---|
| Trigger | Select / click the tablet, grab and use a tool |
| Grip (squeeze) | Hold a tool |
| A / X or B / Y | Open and close the simulation menu |
| Thumbstick press | Left: reset tools to the tray |
| Physical movement | Walk the room — there is no artificial locomotion in XR |

The tablet is fixed 0.72 m in front and 0.24 m down; the instruction panel sits across the bed at
roughly head height, so a glance left finds it. Both come from `dist/layout.js`, which applies
identically on every platform.

---

## 5. If it does not work

| Symptom | Cause | Fix |
|---|---|---|
| **No Enter VR button**, scene shows flat | Page loaded over plain HTTP, or the origin is not secure | Use `https://` (default port 8443), not `--http` |
| Browser cannot connect at all | Wrong IP, different network, or firewall | Re-read the address the server printed; check both devices are on the same SSID; allow `node.exe` on **Private** networks |
| `ERR_CERT_COMMON_NAME_INVALID` with **no** Proceed button | The certificate was made for a different IP (new DHCP lease) | Delete `scripts\.cert\` and restart the server; it regenerates with the current address |
| Certificate warning appears every visit | Address changed between sessions | Same fix; also give the PC a fixed DHCP reservation |
| Page loads but is stuck on a black scene | Service worker serving an old cached shell | Browser → menu → Settings → Site data → clear for this address, or append `?v=2` to the URL |
| VR starts but is very slow | Quest 2 GPU at default resolution with a 95-mesh scene | It should hold 72 Hz; if not, close other apps — resolution is controlled by the runtime, not this build |
| Menu will not open | Touch controller not detected as Oculus Touch | See `VIVE_PRO_WEB_SETUP.md` §7; `?viveShim=debug` logs controller detection |

**Prove which layer is broken** — in the headset browser on the page, run:

```js
navigator.xr.isSessionSupported('immersive-vr')
```

`true` means the headset browser is fine and the problem is the page or the button; `false` means
the origin is not secure (or WebXR is unavailable on that browser version).

---

## 6. If you really want an icon in the app library

That is PWA packaging, and it is a separate build step, not a browser feature:

```bat
npm install -g @meta-quest/bubblewrap-cli
bubblewrap init --manifest=https://site-7fd9006328964ef582875a969aadebfd.freebuff.page/manifest.webmanifest --metaquest
bubblewrap build
```

The result is an APK that opens the hosted site in a Trusted Web Activity. It still needs the site
reachable over HTTPS (the public URL above works; the local server does not, because the APK
would have to point at a self-signed LAN address), and installing it means sideloading via
`adb install` or distributing it through the Meta Horizon Store. The manifest, icons and
`start_url` needed for this already exist in `dist/`.

---

## 7. What was verified here, and what needs your headset

Verified in this workspace, no headset attached:

- The HTTPS server starts, serves `index.html` and the 709,229-byte bundle with correct types
  (`200`), and generates a certificate whose SAN list contains `localhost`, `127.0.0.1` and the
  machine's LAN address.
- The certificate is regenerated when that address list changes, which is the fix for the
  un-skippable hostname-mismatch error described in §5.
- The app runs and renders in a real browser at the fixed layout, with `window.sim` live and
  `layout.js` applied.
- `run-quest.cmd` and `serve.mjs` pass `node --check`/syntax review.

**Not verified** — this needs your hardware: the Quest 2 opening the LAN address, accepting the
certificate, the immersive session itself, frame rate on Quest 2, and Touch controller behaviour
in the menu. Also untested is Windows Firewall behaviour, which is machine-specific.
