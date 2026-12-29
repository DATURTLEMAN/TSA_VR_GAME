# Third-party notices

This file must travel with the built app (it is copied into `dist/` by Vite from
`public/`). It satisfies the MIT attribution requirement for the only
third-party code that is shipped and credits nothing else, because everything
else in the simulation is original.

## Shipped code

### three.js

The WebGL/WebXR renderer bundled into the app.

```
The MIT License

Copyright © 2010-2026 three.js authors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.
```

## Build-time only (not shipped)

- **Vite** — MIT, dev server and bundler.
- **@vitejs/plugin-basic-ssl** — MIT, self-signed certificate for the local
  HTTPS dev/preview server, required by WebXR.

## No other third-party content

- No purchased assets, model packs, texture packs, audio libraries or stock
  media of any kind.
- All geometry is generated from primitives in code; every screen, icon and
  effect texture is drawn into a `<canvas>` at runtime.
- All audio is synthesised with WebAudio at runtime; there are no sample files.
- Only system fonts are used; no font files are downloaded or bundled.
- The app makes no network requests at runtime.
