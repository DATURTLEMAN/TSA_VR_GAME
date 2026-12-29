"""Build the scanned-style wall models (dist/models/walls *.glb and wall fixtures).

The room's built-in walls are flat-colour boxes, while the rest of the room is the
user's scanned models: each is one mesh with a 1024x1024 photo texture. This script
models the walls the same way so they match those models:

  walls back.glb / walls left.glb / walls right.glb / walls front.glb
      the wall surface of one side of the room, in room coordinates: painted upper
      wall with soft stains and grime, wipe-clean wainscot sheet with panel seams
      and scuffs, skirting board and dado rail (real profiles, not painted), wall
      sockets, a light switch, a hand-gel dispenser, and on the front wall a panel
      radiator, a patient whiteboard and a paper notice. The back wall also carries
      the white window frame, mullions, transom and sill.
  window view.glb
      the glass: a daylight view (soft sky, distant buildings, haze and glass
      reflections). Loaded as a glowing pane, like the light panels.
  bed head unit.glb
      the service trunking above the bed (3.0 x 1.25 m): gas outlets (oxygen,
      air, vacuum, nitrous oxide), sockets, status display, nurse call plate.
  wall cabinet.glb
      the wall cabinet above the sink (2.0 m wide, two doors, handles).

Every model is a single textured mesh with a 1024x1024 PNG (window view: 1024x512),
like the scans. Run:  python3 tools/make_scan_walls.py [out_dir]
Needs: numpy, scipy, pillow.
"""
import io
import json
import os
import struct
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont
from scipy.ndimage import gaussian_filter

HERE = os.path.dirname(os.path.abspath(__file__))
OUT_DIR = os.path.normpath(os.path.join(HERE, '..', 'dist', 'models'))

# room constants (same as the app's room: Mu / Q in the bundle)
X0, X1 = -4.30, 4.30
Z0, Z1 = -5.80, 1.40
ROOM_H = 3.05

# wall finish heights / depths (d = distance into the room from the wall plane)
WAIN_BOT, WAIN_TOP, WAIN_D = 0.115, 1.015, 0.012
DADO_TOP, DADO_D = 1.062, 0.036
SKIRT_D, SKIRT_H = 0.030, 0.115

FONT_BOLD = '/System/Library/Fonts/Supplemental/Arial Bold.ttf'
FONT_REG = '/System/Library/Fonts/Supplemental/Arial.ttf'


# ---------------------------------------------------------------- small helpers
def srgb(h):
    if isinstance(h, str):
        h = h.lstrip('#')
        return np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)], np.float32) / 255.0
    return np.array(h, np.float32) / 255.0


def field(shape, rng, sig, sig_y=None):
    """Smooth random field, zero mean, unit std (sig = horizontal blur, px)."""
    sy = sig if sig_y is None else sig_y
    n = rng.standard_normal(shape).astype(np.float32)
    if sig > 0.3 or sy > 0.3:
        n = gaussian_filter(n, (sy, sig), mode='reflect')
    n -= n.mean()
    return n / (n.std() + 1e-6)


def soft_rect(shape, x0, y0, x1, y1, blur):
    h, w = shape
    xs = np.arange(w)[None, :]
    ys = np.arange(h)[:, None]
    m = ((xs >= x0) & (xs < x1) & (ys >= y0) & (ys < y1)).astype(np.float32)
    if blur > 0:
        m = gaussian_filter(m, blur, mode='constant')
    return m


def soft_ellipse(shape, cx, cy, rx, ry, blur=0.0):
    h, w = shape
    xs = np.arange(w)[None, :] - cx
    ys = np.arange(h)[:, None] - cy
    m = np.exp(-0.5 * ((xs / max(rx, 0.5)) ** 2 + (ys / max(ry, 0.5)) ** 2)).astype(np.float32)
    if blur > 0:
        m = gaussian_filter(m, blur, mode='constant')
    return m


# ---------------------------------------------------------------- atlas
class Rect:
    def __init__(self, atlas, x0, y0, x1, y1):
        self.atlas = atlas
        self.x0, self.y0, self.x1, self.y1 = x0, y0, x1, y1
        self.w = x1 - x0
        self.h = y1 - y0

    def uv(self, u, v):
        """u: 0..1 left to right, v: 0..1 bottom to top (glTF: v = 0 is the top row)."""
        px = self.x0 + 0.5 + np.clip(u, 0.0, 1.0) * (self.w - 1)
        py = self.y1 - 0.5 - np.clip(v, 0.0, 1.0) * (self.h - 1)
        return (px / self.atlas.W, py / self.atlas.H)

    def uvc(self):
        return self.uv(0.5, 0.5)

    def uvm(self, s, y, s0, s1, y0, y1):
        return self.uv((s - s0) / (s1 - s0), (y - y0) / (y1 - y0))

    def grid(self):
        u = (np.arange(self.w, dtype=np.float32) + 0.5) / self.w
        v = 1.0 - (np.arange(self.h, dtype=np.float32) + 0.5) / self.h
        return u[None, :], v[:, None]           # (1, w), (h, 1)

    def put(self, rgb):
        assert rgb.shape == (self.h, self.w, 3), (rgb.shape, self.h, self.w)
        self.atlas.img[self.y0:self.y1, self.x0:self.x1] = np.clip(rgb, 0.0, 1.0)


class Atlas:
    def __init__(self, w=1024, h=1024, bg=(0.66, 0.65, 0.62)):
        self.W, self.H = w, h
        self.img = np.empty((h, w, 3), np.float32)
        self.img[:] = bg
        self.cx, self.cy, self.rowh = 4, 4, 0

    def alloc(self, w, h, gap=6):
        w = int(w); h = int(h)
        m = 4 if w <= self.W - 12 else 0
        if self.cx + w + gap > self.W and self.cx > m:
            self.cx = m
            self.cy += self.rowh + gap
            self.rowh = 0
        x0, y0 = self.cx, self.cy
        self.cx = x0 + w + gap
        self.rowh = max(self.rowh, h)
        if self.cy + self.rowh > self.H or x0 + w > self.W:
            raise RuntimeError('atlas full (%d x %d)' % (self.W, self.H))
        return Rect(self, x0, y0, x0 + w, y0 + h)


# ---------------------------------------------------------------- mesh + glb
class Mesh:
    def __init__(self):
        self.V, self.N, self.UV, self.F = [], [], [], []
        self.n = 0

    # tri / quad keep the winding so that the geometric face normal points the
    # same way as the given normal (DoubleSide shading flips the normal of back
    # faces), and drop zero-area faces.
    def tri(self, p, uv, n=None):
        p = np.array(p, float); uv = np.array(uv, float)
        c = np.cross(p[1] - p[0], p[2] - p[0])
        area = np.linalg.norm(c)
        if area < 1e-12:
            return
        n = c / area if n is None else np.array(n, float)
        if np.dot(c, n) < 0:
            p = p[[0, 2, 1]]; uv = uv[[0, 2, 1]]
        self.V.append(p); self.N.append(np.tile(n, (3, 1))); self.UV.append(uv)
        self.F += [self.n, self.n + 1, self.n + 2]; self.n += 3

    def quad(self, p, uv, n=None):
        p = np.array(p, float); uv = np.array(uv, float)
        c = np.cross(p[1] - p[0], p[2] - p[0])
        area = np.linalg.norm(c)
        if area < 1e-12:
            return
        n = c / area if n is None else np.array(n, float)
        if np.dot(c, n) < 0:
            p = p[[0, 3, 2, 1]]; uv = uv[[0, 3, 2, 1]]
        self.V.append(p); self.N.append(np.tile(n, (4, 1))); self.UV.append(uv)
        self.F += [self.n, self.n + 1, self.n + 2, self.n, self.n + 2, self.n + 3]
        self.n += 4

    def grid(self, P, N, UV):
        """P, N: (ny, nx, 3); UV: (ny, nx, 2); rows bottom to top, columns left to right."""
        ny, nx = P.shape[:2]
        base = self.n
        self.V.append(P.reshape(-1, 3)); self.N.append(N.reshape(-1, 3)); self.UV.append(UV.reshape(-1, 2))
        idx = base + np.arange(ny * nx).reshape(ny, nx)
        a = idx[:-1, :-1].ravel(); b = idx[:-1, 1:].ravel(); c = idx[1:, 1:].ravel(); d = idx[1:, :-1].ravel()
        self.F.extend(np.column_stack([a, b, c]).ravel().tolist())
        self.F.extend(np.column_stack([a, c, d]).ravel().tolist())
        self.n += ny * nx

    def arrays(self):
        V = np.vstack(self.V); N = np.vstack(self.N); UV = np.vstack(self.UV)
        N = N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)
        return V.astype(np.float32), N.astype(np.float32), UV.astype(np.float32), np.array(self.F, np.uint32)


def write_glb(path, V, N, UV, F, png_bytes, name):
    blob = bytearray()

    def add(data):
        while len(blob) % 4:
            blob.append(0)
        off = len(blob); blob.extend(data)
        return off, len(data)

    o_v, l_v = add(V.tobytes()); o_n, l_n = add(N.tobytes()); o_u, l_u = add(UV.tobytes())
    o_i, l_i = add(F.tobytes()); o_p, l_p = add(png_bytes)
    gltf = {
        'asset': {'version': '2.0', 'generator': 'make_scan_walls.py'},
        'scene': 0, 'scenes': [{'nodes': [0]}],
        'nodes': [{'mesh': 0, 'name': name}],
        'meshes': [{'name': name, 'primitives': [{'attributes': {'POSITION': 0, 'NORMAL': 1, 'TEXCOORD_0': 2}, 'indices': 3, 'material': 0}]}],
        'materials': [{'name': 'scan_paint', 'pbrMetallicRoughness': {'baseColorTexture': {'index': 0, 'texCoord': 0}, 'metallicFactor': 0.0, 'roughnessFactor': 0.92}, 'doubleSided': True}],
        'textures': [{'sampler': 0, 'source': 0}],
        'samplers': [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 33071, 'wrapT': 33071}],
        'images': [{'bufferView': 4, 'mimeType': 'image/png'}],
        'accessors': [
            {'bufferView': 0, 'componentType': 5126, 'count': len(V), 'type': 'VEC3', 'min': [float(v) for v in V.min(0)], 'max': [float(v) for v in V.max(0)]},
            {'bufferView': 1, 'componentType': 5126, 'count': len(N), 'type': 'VEC3'},
            {'bufferView': 2, 'componentType': 5126, 'count': len(UV), 'type': 'VEC2'},
            {'bufferView': 3, 'componentType': 5125, 'count': len(F), 'type': 'SCALAR'},
        ],
        'bufferViews': [
            {'buffer': 0, 'byteOffset': o_v, 'byteLength': l_v, 'target': 34962},
            {'buffer': 0, 'byteOffset': o_n, 'byteLength': l_n, 'target': 34962},
            {'buffer': 0, 'byteOffset': o_u, 'byteLength': l_u, 'target': 34962},
            {'buffer': 0, 'byteOffset': o_i, 'byteLength': l_i, 'target': 34963},
            {'buffer': 0, 'byteOffset': o_p, 'byteLength': l_p},
        ],
        'buffers': [{'byteLength': len(blob)}],
    }
    js = json.dumps(gltf, separators=(',', ':')).encode('utf-8')
    js += b' ' * ((4 - len(js) % 4) % 4)
    total = 12 + 8 + len(js) + 8 + len(blob)
    with open(path, 'wb') as f:
        f.write(b'glTF' + struct.pack('<II', 2, total))
        f.write(struct.pack('<I', len(js)) + b'JSON' + js)
        f.write(struct.pack('<I', len(blob)) + b'BIN\x00' + bytes(blob))


def font(path, size):
    try:
        return ImageFont.truetype(path, size)
    except Exception:
        return ImageFont.load_default()


def pil(w, h, bg, draw_fn, ss=2):
    """Draw with Pillow at ss x supersampling; returns float RGB (h, w, 3)."""
    img = Image.new('RGB', (w * ss, h * ss), bg)
    d = ImageDraw.Draw(img)
    draw_fn(d, img, w * ss, h * ss, ss)
    img = img.resize((w, h), Image.LANCZOS)
    return np.asarray(img, np.float32) / 255.0


def grain(img, rng, amt=0.012, sig=0.7):
    h, w = img.shape[:2]
    return img * (1.0 + amt * field((h, w), rng, sig))[..., None]


# ---------------------------------------------------------------- wall finish paints
def paint_upper(rect, L, ybot, ytop, rng, shadows=(), drips=(), base='#e4dfd4'):
    u, v = rect.grid()
    s = u * L
    y = ybot + v * (ytop - ybot)
    H, W = rect.h, rect.w
    img = np.empty((H, W, 3), np.float32)
    img[:] = srgb(base)
    f1 = field((H, W), rng, 0.09 * W)
    f2 = field((H, W), rng, 0.022 * W)
    fs = field((H, W), rng, 0.004 * W, 0.09 * H)
    f3 = field((H, W), rng, 2.4)
    f4 = field((H, W), rng, 1.1)
    img *= (1.0 + 0.040 * f1 + 0.020 * f2 + 0.013 * fs + 0.008 * f3 + 0.006 * f4)[..., None]
    tint = field((H, W), rng, 0.12 * W)
    img[..., 0] += 0.010 * tint
    img[..., 2] -= 0.012 * tint
    # grime near the ceiling, above the dado rail and at the wall corners
    ceil = np.clip(1.0 - (ytop - y) / 0.30, 0, 1)
    dado = np.clip(1.0 - (y - ybot) / 0.10, 0, 1)
    ends = np.clip(1.0 - np.minimum(s, L - s) / 0.35, 0, 1)
    grime = 0.060 * ceil ** 1.6 + 0.055 * dado ** 1.8 + 0.045 * ends ** 2.0
    img *= (1.0 - grime)[..., None]
    img[..., 2] -= 0.028 * ceil + 0.014 * dado + 0.012 * ends
    # soft grey-brown stains
    for _ in range(5):
        cx = rng.uniform(0.06, 0.94) * W
        cy = rng.uniform(0.12, 0.92) * H
        m = soft_ellipse((H, W), cx, cy, rng.uniform(0.03, 0.09) * W, rng.uniform(0.10, 0.28) * H, blur=5)
        a = rng.uniform(0.018, 0.05)
        img = img * (1 - a * m[..., None]) + srgb('#b5aa95') * (a * m[..., None])
    # drips (thin vertical streaks under the window sill / from the ceiling)
    xs = np.arange(W, dtype=np.float32)[None, :]
    ys = np.arange(H, dtype=np.float32)[:, None]
    for sx, ytm, ln, a in drips:
        cx = sx / L * W
        c0 = (ytop - ytm) / (ytop - ybot) * H
        c1 = c0 + ln / (ytop - ybot) * H
        mx = np.exp(-((xs - cx) / max(0.010 * W, 1.2)) ** 2)
        ramp = np.clip((c1 - ys) / max(c1 - c0, 1.0), 0, 1) * (ys >= c0 - 4)
        img *= (1 - a * mx * ramp ** 1.2)[..., None]
    # soft contact shadows around wall-mounted props
    for s0, s1, y0, y1, a in shadows:
        x0, x1 = s0 / L * W, s1 / L * W
        r0 = (ytop - y1) / (ytop - ybot) * H
        r1 = (ytop - y0) / (ytop - ybot) * H
        inner = soft_rect((H, W), x0, r0, x1, r1, 2.0)
        outer = soft_rect((H, W), x0 - 4, r0 - 2, x1 + 4, r1 + 3, 6.0)
        halo = np.clip(outer - inner, 0, 1)
        img *= (1 - a * halo)[..., None]
    # small scuffs
    for _ in range(12):
        cx = rng.uniform(0.03, 0.97) * W
        cy = rng.uniform(0.08, 0.95) * H
        m = soft_ellipse((H, W), cx, cy, rng.uniform(0.012, 0.045) * W, rng.uniform(0.8, 2.2), 1.2)
        img *= (1 - rng.uniform(0.03, 0.08) * m)[..., None]
    rect.put(img)


def paint_wain(rect, L, ybot, ytop, seams, rng, base='#cdd0c6'):
    u, v = rect.grid()
    s = u * L
    y = ybot + v * (ytop - ybot)
    H, W = rect.h, rect.w
    img = np.empty((H, W, 3), np.float32)
    img[:] = srgb(base)
    # per-panel tone (sheet panels between the seams)
    bounds = [0.0] + list(seams) + [L]
    xs = (np.arange(W, dtype=np.float32) + 0.5) / W * L
    tone = np.zeros(W, np.float32)
    tint = np.zeros(W, np.float32)
    for i in range(len(bounds) - 1):
        m = ((xs >= bounds[i]) & (xs < bounds[i + 1])).astype(np.float32)
        tone += m * rng.uniform(-0.022, 0.022)
        tint += m * rng.uniform(-0.5, 0.5)
    tone = gaussian_filter(tone, 0.8)[None, :]
    tint = gaussian_filter(tint, 0.8)[None, :]
    img *= (1.0 + tone)[..., None]
    img[..., 0] += 0.006 * tint
    img[..., 2] -= 0.008 * tint
    f1 = field((H, W), rng, 0.05 * W)
    f2 = field((H, W), rng, 0.016 * W)
    f3 = field((H, W), rng, 1.0)
    img *= (1.0 + 0.026 * f1 + 0.014 * f2 + 0.009 * f3 + 0.007 * field((H, W), rng, 1.3))[..., None]
    # panel seams: groove, soft shade and a thin lit edge
    dxs = xs[None, :]
    for sx in seams:
        dx = dxs - sx
        img *= (1 - 0.52 * np.exp(-(dx / 0.0035) ** 2) - 0.10 * np.exp(-np.abs(dx) / 0.012))[..., None]
        img += (0.030 * np.exp(-((dx - 0.0075) / 0.004) ** 2))[..., None] * srgb(base)
    # dirt: above the skirting, under the dado rail, at the wall corners
    bot = np.clip(1 - (y - ybot) / 0.16, 0, 1)
    top = np.clip(1 - (ytop - y) / 0.06, 0, 1)
    ends = np.clip(1 - np.minimum(s, L - s) / 0.35, 0, 1)
    img *= (1 - 0.075 * bot ** 1.5 - 0.045 * top ** 1.3 - 0.04 * ends ** 2)[..., None]
    # scuffs, smudges and small specks (hand, trolley, shoe marks)
    for _ in range(int(14 + L * 2.2)):
        cx = rng.uniform(0.02, 0.98) * W
        ym = rng.uniform(0.16, 0.66)
        cy = (ytop - ym) / (ytop - ybot) * H
        rx = rng.uniform(0.012, 0.065) * W
        ry = rng.uniform(0.8, 2.2)
        a = rng.uniform(0.06, 0.22)
        m = soft_ellipse((H, W), cx, cy, rx, ry, 0.8)
        img *= (1 - a * m)[..., None]
    for _ in range(10):
        cx = rng.uniform(0.02, 0.98) * W
        ym = rng.uniform(0.15, 0.75)
        cy = (ytop - ym) / (ytop - ybot) * H
        m = soft_ellipse((H, W), cx, cy, rng.uniform(1.0, 2.6), rng.uniform(1.2, 2.6), 0.5)
        img *= (1 - rng.uniform(0.18, 0.34) * m)[..., None]
    rect.put(img)


def paint_strip(rect, rng, base, dirt_low=0.10, dirt_high=0.0, scuffs=10, highlight_top=0.03):
    """Satin trim paint for the skirting / dado strip: u = along the wall, v = height."""
    _, v = rect.grid()
    H, W = rect.h, rect.w
    img = np.empty((H, W, 3), np.float32)
    img[:] = srgb(base)
    f = 0.55 * field((H, W), rng, 0.004 * W, 0.6) + 0.45 * field((H, W), rng, 2.5, 1.4)
    img *= (1.0 + 0.035 * f - dirt_low * np.clip(1 - v * 2.0, 0, 1) ** 1.5 - dirt_high * np.clip(v * 6.0 - 5.0, 0, 1))[..., None]
    img *= (1.0 + highlight_top * np.exp(-((v - 0.93) / 0.06) ** 2))[..., None]
    for _ in range(scuffs):
        cx = rng.uniform(0, W)
        cy = H * rng.uniform(0.35, 0.95)
        m = soft_ellipse((H, W), cx, cy, rng.uniform(5, 30), rng.uniform(0.9, 2.2), 0.7)
        img *= (1 - rng.uniform(0.07, 0.24) * m)[..., None]
    for _ in range(max(3, scuffs // 3)):
        cx = rng.uniform(0, W)
        cy = H * rng.uniform(0.1, 0.8)
        m = soft_ellipse((H, W), cx, cy, rng.uniform(1.4, 3.4), rng.uniform(0.9, 1.8), 0.5)
        img *= (1 - rng.uniform(0.12, 0.28) * m)[..., None]
    rect.put(img)


def paint_plain(rect, rng, base='#e3e0d7'):
    H, W = rect.h, rect.w
    img = np.empty((H, W, 3), np.float32)
    img[:] = srgb(base)
    img *= (1.0 + 0.03 * field((H, W), rng, 2.0))[..., None]
    rect.put(img)


def paint_upvc(rect, rng, base='#e9e5dc'):
    H, W = rect.h, rect.w
    img = np.empty((H, W, 3), np.float32)
    img[:] = srgb(base)
    f = field((H, W), rng, 0.03 * W, 0.7) * 0.6 + field((H, W), rng, 0.8, 1.5) * 0.4
    img *= (1.0 + 0.03 * f)[..., None]
    rect.put(grain(img, rng, 0.008))


# ---------------------------------------------------------------- small fixture graphics (Pillow)
def draw_socket(d, img, W, H, ss):
    d.rectangle([0, 0, W, H], fill=(146, 145, 140))
    m = 4 * ss
    d.rounded_rectangle([m, m, W - m, H - m], radius=7 * ss, fill=(242, 239, 231), outline=(196, 193, 184), width=ss)
    d.line([m + 2 * ss, H - m - ss, W - m - 2 * ss, H - m - ss], fill=(206, 203, 194), width=ss)
    for gx in (0.27, 0.73):
        cx = W * gx
        cy = H * 0.50
        # earth pin (top), live and neutral (bottom)
        d.rounded_rectangle([cx - 0.024 * W, cy - 0.27 * H, cx + 0.024 * W, cy - 0.08 * H], radius=ss, fill=(44, 44, 46))
        d.rounded_rectangle([cx - 0.085 * W, cy + 0.04 * H, cx - 0.035 * W, cy + 0.27 * H], radius=ss, fill=(44, 44, 46))
        d.rounded_rectangle([cx + 0.035 * W, cy + 0.04 * H, cx + 0.085 * W, cy + 0.27 * H], radius=ss, fill=(44, 44, 46))
        # switch rocker
        rx0, rx1 = cx + 0.105 * W, cx + 0.165 * W
        d.rounded_rectangle([rx0, cy - 0.17 * H, rx1, cy + 0.13 * H], radius=2 * ss, fill=(228, 225, 217), outline=(170, 167, 158), width=ss)
        d.line([rx0 + ss, cy - 0.02 * H, rx1 - ss, cy - 0.02 * H], fill=(150, 147, 140), width=ss)
    for sy in (0.13, 0.87):
        d.ellipse([W * 0.5 - 2.2 * ss, H * sy - 2.2 * ss, W * 0.5 + 2.2 * ss, H * sy + 2.2 * ss], fill=(176, 173, 165))


def draw_switch(d, img, W, H, ss):
    d.rectangle([0, 0, W, H], fill=(146, 145, 140))
    m = 4 * ss
    d.rounded_rectangle([m, m, W - m, H - m], radius=7 * ss, fill=(242, 239, 231), outline=(196, 193, 184), width=ss)
    x0, x1 = W * 0.30, W * 0.70
    y0, y1 = H * 0.22, H * 0.78
    d.rounded_rectangle([x0, y0, x1, y1], radius=3 * ss, fill=(232, 229, 221), outline=(160, 157, 150), width=ss)
    d.rounded_rectangle([x0 + 2 * ss, y0 + 2 * ss, x1 - 2 * ss, (y0 + y1) / 2], radius=2 * ss, fill=(245, 242, 235))
    d.line([x0 + 2 * ss, (y0 + y1) / 2, x1 - 2 * ss, (y0 + y1) / 2], fill=(170, 167, 160), width=ss)
    for sy in (0.10, 0.90):
        d.ellipse([W * 0.5 - 2 * ss, H * sy - 2 * ss, W * 0.5 + 2 * ss, H * sy + 2 * ss], fill=(176, 173, 165))


def draw_gel(d, img, W, H, ss):
    d.rectangle([0, 0, W, H], fill=(150, 148, 142))
    m = 3 * ss
    d.rounded_rectangle([m, m, W - m, H * 0.22], radius=12 * ss, fill=(232, 229, 221), outline=(190, 187, 178), width=ss)
    d.rectangle([m + ss, H * 0.22, W - m - ss, H - m], fill=(234, 231, 223), outline=(190, 187, 178), width=ss)
    # label
    d.rectangle([W * 0.10, H * 0.27, W * 0.90, H * 0.50], fill=(214, 219, 220), outline=(170, 176, 178), width=ss)
    d.rectangle([W * 0.10, H * 0.27, W * 0.90, H * 0.34], fill=(74, 124, 150))
    d.text((W * 0.50, H * 0.305), 'HAND GEL', font=font(FONT_BOLD, 9 * ss), fill=(245, 245, 240), anchor='mm')
    for k, yy in enumerate((0.385, 0.425, 0.465)):
        d.line([W * 0.18, H * yy, W * (0.82 - 0.12 * k), H * yy], fill=(120, 130, 135), width=ss)
    # level window and pump nozzle
    d.rounded_rectangle([W * 0.30, H * 0.56, W * 0.70, H * 0.70], radius=3 * ss, fill=(96, 104, 108), outline=(160, 160, 155), width=ss)
    d.rectangle([W * 0.33, H * 0.56, W * 0.67, H * 0.61], fill=(170, 190, 196))
    d.rounded_rectangle([W * 0.34, H * 0.76, W * 0.66, H * 0.84], radius=3 * ss, fill=(64, 66, 68))
    d.rectangle([W * 0.42, H * 0.84, W * 0.58, H * 0.93], fill=(92, 94, 96))
    d.ellipse([W * 0.46, H * 0.92, W * 0.54, H * 0.96], fill=(70, 72, 74))


def draw_radiator(d, img, W, H, ss):
    d.rectangle([0, 0, W, H], fill=(150, 148, 142))
    m = 3 * ss
    body = [m, m, W - m, H - m]
    d.rounded_rectangle(body, radius=4 * ss, fill=(228, 225, 217), outline=(178, 175, 167), width=ss)
    # top grille band
    gb = H * 0.17
    d.rectangle([m + ss, m + ss, W - m - ss, m + gb], fill=(214, 211, 203), outline=(170, 167, 160), width=ss)
    n = 26
    for k in range(n):
        x = (m + 10 * ss) + (W - 2 * m - 20 * ss) * k / (n - 1)
        d.line([x, m + 5 * ss, x, m + gb - 5 * ss], fill=(120, 118, 112), width=int(2.2 * ss))
    # fins
    top = m + gb + 6 * ss
    bot = H - m - 8 * ss
    nf = 11
    gap = (W - 2 * m - 12 * ss) / nf
    for k in range(nf):
        x0 = m + 6 * ss + k * gap + 2.5 * ss
        x1 = x0 + gap - 5 * ss
        d.rounded_rectangle([x0, top, x1, bot], radius=5 * ss, fill=(226, 223, 215))
        xm = (x0 + x1) / 2
        for q in range(6):
            f = (q + 0.5) / 6
            xx = x0 + (x1 - x0) * f
            v = int(232 - 22 * abs(f - 0.42) * 2)
            d.line([xx, top + 3 * ss, xx, bot - 3 * ss], fill=(v, v - 2, v - 8), width=int(max(1, (x1 - x0) / 8)))
        d.line([xm - (x1 - x0) * 0.38, bot - 3 * ss, xm + (x1 - x0) * 0.38, bot - 3 * ss], fill=(180, 177, 169), width=ss)
    # bottom rail
    d.line([m + 4 * ss, H - m - 4 * ss, W - m - 4 * ss, H - m - 4 * ss], fill=(176, 173, 165), width=2 * ss)


def draw_whiteboard(d, img, W, H, ss):
    # aluminium frame
    d.rectangle([0, 0, W, H], fill=(182, 180, 172))
    f = 8 * ss
    d.rectangle([f, f, W - f, H - f], fill=(242, 241, 235))
    d.rectangle([f, f, W - f, f + 3 * ss], fill=(214, 213, 206))
    d.rectangle([f, H - f - 3 * ss, W - f, H - f], fill=(214, 213, 206))
    d.rectangle([W - f - 3 * ss, f, W - f, H - f], fill=(218, 217, 210))
    # printed header and columns
    d.rectangle([f + 8 * ss, f + 8 * ss, W - f - 8 * ss, f + 44 * ss], fill=(214, 224, 228))
    d.text((f + 18 * ss, f + 26 * ss), 'PATIENT BOARD  -  BED 1', font=font(FONT_BOLD, 15 * ss), fill=(56, 78, 96), anchor='lm')
    cols = [0.10, 0.30, 0.50, 0.66, 0.86]
    heads = ['NAME', 'NURSE', 'DIET', 'MOBILITY', 'NOTES']
    for k, cx in enumerate(cols):
        d.text((W * cx, f + 62 * ss), heads[k], font=font(FONT_BOLD, 9 * ss), fill=(110, 120, 128), anchor='lm')
    yline = f + 78 * ss
    for k in range(1, 5):
        d.line([W * cols[k] - 8 * ss, yline, W * cols[k] - 8 * ss, H - f - 14 * ss], fill=(198, 200, 198), width=ss)
    for j in range(1, 5):
        yy = yline + (H - f - 14 * ss - yline) * j / 5
        d.line([f + 10 * ss, yy, W - f - 10 * ss, yy], fill=(214, 215, 212), width=ss)
    # handwriting-like scribbles (wobbly blue / black strokes)
    rnd = np.random.default_rng(31)
    for row in range(5):
        yy = yline + (H - f - 14 * ss - yline) * (row + 0.5) / 5
        for ci in range(5):
            if rnd.random() < 0.30:
                continue
            x0 = W * cols[ci] + 6 * ss
            x1 = W * (cols[ci + 1] - 0.05) if ci + 1 < len(cols) else W - f - 18 * ss
            cur = x0
            col = (40 + int(rnd.integers(0, 30)), 56 + int(rnd.integers(0, 30)), 120 + int(rnd.integers(0, 40)))
            while cur < x1:
                wlen = rnd.uniform(10, 34) * ss
                n = 6
                pts = []
                for q in range(n + 1):
                    pts.append((cur + wlen * q / n, yy + rnd.uniform(-3.2, 3.2) * ss))
                d.line(pts, fill=col, width=int(1.6 * ss))
                cur += wlen + rnd.uniform(5, 12) * ss
                if rnd.random() < 0.2:
                    break
    # red magnet and a black marker line
    d.ellipse([W - f - 34 * ss, f + 12 * ss, W - f - 16 * ss, f + 30 * ss], fill=(176, 66, 58))
    d.line([f + 16 * ss, H - f - 22 * ss, f + 120 * ss, H - f - 22 * ss], fill=(58, 92, 150), width=int(3 * ss))


def draw_notice(d, img, W, H, ss):
    d.rectangle([0, 0, W, H], fill=(228, 226, 219))
    m = 3 * ss
    d.rectangle([m, m, W - m, H - m], fill=(244, 243, 238), outline=(196, 194, 186), width=ss)
    d.rectangle([m + ss, m + ss, W - m - ss, H * 0.24], fill=(70, 122, 142))
    d.text((W * 0.5, H * 0.145), 'HAND HYGIENE', font=font(FONT_BOLD, 9 * ss), fill=(244, 246, 246), anchor='mm')
    # droplet icon
    cx, cy = W * 0.5, H * 0.42
    d.ellipse([cx - 13 * ss, cy - 4 * ss, cx + 13 * ss, cy + 20 * ss], fill=(110, 160, 190))
    d.polygon([(cx, cy - 20 * ss), (cx - 12 * ss, cy + 2 * ss), (cx + 12 * ss, cy + 2 * ss)], fill=(110, 160, 190))
    # text lines
    for k in range(7):
        yy = H * (0.60 + 0.045 * k)
        d.line([W * 0.14, yy, W * (0.86 - 0.06 * (k % 3)), yy], fill=(120, 124, 128), width=int(1.4 * ss))


def add_paint_noise(arr, rng, shadow=0.10):
    h, w = arr.shape[:2]
    arr = arr * (1.0 + 0.02 * field((h, w), rng, 0.2 * w) + 0.012 * field((h, w), rng, 1.0))[..., None]
    # darker toward the bottom (shelf shadow) on fixtures
    v = np.linspace(1, 0, h, dtype=np.float32)[:, None]
    arr = arr * (1.0 - shadow * np.clip(1 - v * 5, 0, 1))[..., None]
    return np.clip(arr, 0, 1)


# ---------------------------------------------------------------- wall shell builder
class Wall:
    """One wall in room coordinates: local (s = along the wall, y = up, d = into the room)."""

    def __init__(self, name, O, u, n, L):
        self.name = name
        self.O = np.array(O, float)
        self.u = np.array(u, float)
        self.n = np.array(n, float)
        self.L = float(L)
        self.m = Mesh()
        self.A = Atlas()

    def P(self, s, y, d=0.0):
        return self.O + self.u * s + np.array([0.0, 1.0, 0.0]) * y + self.n * d

    def box(self, s0, s1, y0, y1, d0, d1, front, side):
        """Box in wall coordinates; front face uses rect `front` (u across s, v across y), other faces `side`."""
        P = self.P
        u = self.u; n = self.n; Y = np.array([0.0, 1.0, 0.0])
        # front (+n)
        self.m.quad([P(s0, y0, d1), P(s1, y0, d1), P(s1, y1, d1), P(s0, y1, d1)],
                    [front.uv(0, 0), front.uv(1, 0), front.uv(1, 1), front.uv(0, 1)], n)
        # right (+u), left (-u), top (+Y), bottom (-Y)
        self.m.quad([P(s1, y0, d1), P(s1, y0, d0), P(s1, y1, d0), P(s1, y1, d1)],
                    [side.uv(0, 0), side.uv(1, 0), side.uv(1, 1), side.uv(0, 1)], u)
        self.m.quad([P(s0, y0, d0), P(s0, y0, d1), P(s0, y1, d1), P(s0, y1, d0)],
                    [side.uv(0, 0), side.uv(1, 0), side.uv(1, 1), side.uv(0, 1)], -u)
        self.m.quad([P(s0, y1, d1), P(s1, y1, d1), P(s1, y1, d0), P(s0, y1, d0)],
                    [side.uv(0, 0), side.uv(1, 0), side.uv(1, 1), side.uv(0, 1)], Y)
        self.m.quad([P(s0, y0, d0), P(s1, y0, d0), P(s1, y0, d1), P(s0, y0, d1)],
                    [side.uv(0, 0), side.uv(1, 0), side.uv(1, 1), side.uv(0, 1)], -Y)

    def extrude(self, prof, rect, plain, s0=0.0, s1=None, caps=True):
        """Extrude a (d, y) profile along s; rect: u along s, v across the profile height."""
        if s1 is None:
            s1 = self.L
        ys = [p[1] for p in prof]
        y0, y1 = min(ys), max(ys)
        for (d0, py0), (d1, py1) in zip(prof[:-1], prof[1:]):
            pts = [self.P(s0, py0, d0), self.P(s1, py0, d0), self.P(s1, py1, d1), self.P(s0, py1, d1)]
            uvs = [rect.uvm(s0, py0, s0, s1, y0, y1), rect.uvm(s1, py0, s0, s1, y0, y1),
                   rect.uvm(s1, py1, s0, s1, y0, y1), rect.uvm(s0, py1, s0, s1, y0, y1)]
            self.m.quad(pts, uvs)
        if caps:
            # close the profile along the wall line (d = 0), skipping repeated points
            poly = []
            for pt in [(0.0, prof[0][1])] + list(prof) + [(0.0, prof[-1][1])]:
                if not poly or abs(pt[0] - poly[-1][0]) + abs(pt[1] - poly[-1][1]) > 1e-9:
                    poly.append(pt)
            if len(poly) > 1 and abs(poly[0][0] - poly[-1][0]) + abs(poly[0][1] - poly[-1][1]) <= 1e-9:
                poly.pop()
            for sc, nrm in ((s0, -self.u), (s1, self.u)):
                c = (0.0, 0.0)
                for pd, py in poly:
                    c = (c[0] + pd / len(poly), c[1] + py / len(poly))
                for k in range(len(poly)):
                    a = poly[k]; b = poly[(k + 1) % len(poly)]
                    self.m.tri([self.P(sc, c[1], c[0]), self.P(sc, a[1], a[0]), self.P(sc, b[1], b[0])],
                               [plain.uvc(), plain.uvc(), plain.uvc()], nrm)

    def skin(self, rect, y0, y1, d_base, amp, s0=0.0, s1=None, ds=0.22, dy=0.16, y_rect0=None, y_rect1=None, seed=0.0):
        """Displaced wall sheet (subtle plaster waviness), smooth normals."""
        if s1 is None:
            s1 = self.L
        ns = max(2, int(round((s1 - s0) / ds)) + 1)
        ny = max(2, int(round((y1 - y0) / dy)) + 1)
        ss = np.linspace(s0, s1, ns)
        yy = np.linspace(y0, y1, ny)

        def hgt(s, y):
            return d_base + amp * (0.38 * np.sin(0.85 * s + 0.7 * y + 1.1 * seed + 0.3)
                                   + 0.31 * np.sin(1.9 * s - 1.1 * y + 0.5 * seed + 1.7)
                                   + 0.19 * np.sin(4.1 * s + 2.3 * y + 2.3 * seed + 0.9)
                                   + 0.12 * np.sin(7.3 * s - 3.1 * y + 1.3 + seed))
        S, Y = np.meshgrid(ss, yy)
        D = hgt(S, Y)
        P = self.O + self.u * S[..., None] + np.array([0.0, 1.0, 0.0]) * Y[..., None] + self.n * D[..., None]
        e = 1e-3
        Ps = (hgt(S + e, Y) - hgt(S - e, Y)) / (2 * e)
        Py = (hgt(S, Y + e) - hgt(S, Y - e)) / (2 * e)
        dPs = self.u + self.n * Ps[..., None]
        dPy = np.array([0.0, 1.0, 0.0]) + self.n * Py[..., None]
        N = np.cross(dPs, dPy)
        N /= np.maximum(np.linalg.norm(N, axis=-1, keepdims=True), 1e-12)
        yr0 = y0 if y_rect0 is None else y_rect0
        yr1 = y1 if y_rect1 is None else y_rect1
        UV = np.stack([(rect.x0 + 0.5 + ((S - s0) / (s1 - s0)) * (rect.w - 1)) / self.A.W,
                       (rect.y1 - 0.5 - ((Y - yr0) / (yr1 - yr0)) * (rect.h - 1)) / self.A.H], -1)
        self.m.grid(P, N, UV)


def png_bytes_of(atlas):
    arr = (np.clip(atlas.img, 0.0, 1.0) * 255.0 + 0.5).astype(np.uint8)
    buf = io.BytesIO()
    Image.fromarray(arr, 'RGB').save(buf, 'PNG', compress_level=6)
    return buf.getvalue()


def finish(mesh, atlas, out_dir, file, name):
    """Validate the mesh, pack it with the atlas PNG and write the GLB."""
    V, N, UV, F = mesh.arrays()
    assert F.max() < len(V), 'index out of range'
    assert np.isfinite(V).all() and np.isfinite(N).all() and np.isfinite(UV).all()
    assert UV.min() >= 0.0 and UV.max() <= 1.0, (UV.min(), UV.max())
    png = png_bytes_of(atlas)
    out = os.path.join(out_dir, file)
    write_glb(out, V, N, UV, F, png, name)
    return out, len(V), len(F) // 3, len(png), (V.min(0), V.max(0))


def build_wall(spec, out_dir):
    rng = np.random.default_rng(spec['seed'])
    L = spec['L']
    w = Wall(spec['name'], spec['O'], spec['u'], spec['n'], L)
    A = w.A
    pxm = 1024.0 / L
    h_up = int(round((ROOM_H - DADO_TOP) * pxm))
    h_wa = int(round((WAIN_TOP - WAIN_BOT) * pxm))
    # ---- atlas islands (rows, top to bottom)
    r_up = A.alloc(1024, h_up)
    r_wa = A.alloc(1024, h_wa)
    r_sk = A.alloc(1024, 46)
    r_da = A.alloc(1024, 30)
    if spec.get('window'):
        r_sill = A.alloc(1024, 52)
    r_rad = A.alloc(470, 250) if spec.get('radiator') else None
    r_wb = A.alloc(430, 280) if spec.get('whiteboard') else None
    r_not = A.alloc(150, 210) if spec.get('notice') else None
    r_gel = A.alloc(150, 340) if spec.get('gel') else None
    r_pl = A.alloc(72, 72)
    r_upvc = A.alloc(220, 64)
    r_socks = [A.alloc(128, 104) for _ in spec.get('sockets', [])]
    r_sw = A.alloc(104, 104) if spec.get('switch') else None

    # ---- paint
    paint_upper(r_up, L, DADO_TOP, ROOM_H, rng, shadows=spec.get('shadows', ()), drips=spec.get('drips', ()))
    paint_wain(r_wa, L, WAIN_BOT, WAIN_TOP, spec['seams'], rng)
    paint_strip(r_sk, rng, '#e7e3d9', dirt_low=0.11, scuffs=int(12 + L * 2))
    paint_strip(r_da, rng, '#eae6dc', dirt_low=0.0, dirt_high=0.07, scuffs=int(4 + L * 0.8), highlight_top=0.045)
    paint_plain(r_pl, rng)
    paint_upvc(r_upvc, rng)
    if spec.get('window'):
        paint_strip(r_sill, rng, '#e2ded4', dirt_low=0.0, scuffs=14, highlight_top=0.02)
    for r in r_socks:
        arr = pil(r.w, r.h, (150, 149, 144), draw_socket)
        r.put(add_paint_noise(grain(arr, rng, 0.012), rng, 0.05))
    if r_sw is not None:
        arr = pil(r_sw.w, r_sw.h, (150, 149, 144), draw_switch)
        r_sw.put(add_paint_noise(grain(arr, rng, 0.012), rng, 0.05))
    if r_gel is not None:
        arr = pil(r_gel.w, r_gel.h, (150, 148, 142), draw_gel)
        r_gel.put(add_paint_noise(grain(arr, rng, 0.012), rng, 0.04))
    if r_rad is not None:
        arr = pil(r_rad.w, r_rad.h, (150, 148, 142), draw_radiator)
        r_rad.put(add_paint_noise(grain(arr, rng, 0.012), rng, 0.10))
    if r_wb is not None:
        arr = pil(r_wb.w, r_wb.h, (182, 180, 172), draw_whiteboard)
        r_wb.put(add_paint_noise(grain(arr, rng, 0.008), rng, 0.03))
    if r_not is not None:
        arr = pil(r_not.w, r_not.h, (228, 226, 219), draw_notice)
        r_not.put(add_paint_noise(grain(arr, rng, 0.008), rng, 0.03))

    # ---- geometry: wall skin (wainscot band + upper wall)
    w.skin(r_wa, WAIN_BOT, WAIN_TOP, WAIN_D, 0.0016, ds=0.24, dy=0.225, y_rect0=WAIN_BOT, y_rect1=WAIN_TOP, seed=1.0)
    w.skin(r_up, DADO_TOP, ROOM_H, 0.0, 0.0045, ds=0.22, dy=0.20, y_rect0=DADO_TOP, y_rect1=ROOM_H, seed=2.0)
    # skirting + dado profiles
    w.extrude([(0.0, 0.0), (SKIRT_D, 0.0), (SKIRT_D, 0.100), (SKIRT_D - 0.006, 0.110), (WAIN_D, SKIRT_H)], r_sk, r_pl)
    w.extrude([(WAIN_D, WAIN_TOP), (0.030, 1.020), (DADO_D, 1.032), (DADO_D - 0.002, 1.046), (0.022, 1.057), (0.0, DADO_TOP)], r_da, r_pl)
    # ---- sockets / switch / gel dispenser
    for (s_c, y_c), r in zip(spec.get('sockets', []), r_socks):
        w.box(s_c - 0.073, s_c + 0.073, y_c - 0.043, y_c + 0.043, WAIN_D - 0.002, WAIN_D + 0.012, r, r_pl)
    if r_sw is not None:
        s_c, y_c = spec['switch']
        w.box(s_c - 0.043, s_c + 0.043, y_c - 0.043, y_c + 0.043, -0.004, 0.010, r_sw, r_pl)
    if r_gel is not None:
        s_c, y_b = spec['gel']
        w.box(s_c - 0.065, s_c + 0.065, y_b, y_b + 0.30, -0.002, 0.085, r_gel, r_pl)
    if r_rad is not None:
        s0, s1, y0, y1 = spec['radiator']
        w.box(s0, s1, y0, y1, 0.0, 0.070, r_rad, r_pl)
    if r_wb is not None:
        s0, s1, y0, y1 = spec['whiteboard']
        w.box(s0, s1, y0, y1, 0.0, 0.018, r_wb, r_pl)
    if r_not is not None:
        s0, s1, y0, y1 = spec['notice']
        w.box(s0, s1, y0, y1, 0.0, 0.006, r_not, r_pl)
    # ---- window frame + sill (back wall)
    if spec.get('window'):
        s0, s1, y0, y1 = spec['window']
        fw = 0.065
        fd = 0.070
        w.box(s0, s0 + fw, y0, y1, 0.0, fd, r_upvc, r_upvc)
        w.box(s1 - fw, s1, y0, y1, 0.0, fd, r_upvc, r_upvc)
        w.box(s0, s1, y1 - fw, y1, 0.0, fd, r_upvc, r_upvc)
        w.box(s0, s1, y0, y0 + fw, 0.0, fd, r_upvc, r_upvc)
        sm, ym = 0.5 * (s0 + s1), 2.100                  # mullion / transom
        w.box(sm - 0.025, sm + 0.025, y0 + fw, y1 - fw, 0.020, 0.066, r_upvc, r_upvc)
        w.box(s0 + fw, s1 - fw, ym - 0.022, ym + 0.022, 0.020, 0.066, r_upvc, r_upvc)
        # sill: top face + front edge (44 mm thick, 160 mm deep)
        sa, sb, yt, dd = s0 - 0.08, s1 + 0.08, y0, 0.16
        w.m.quad([w.P(sa, yt, 0.0), w.P(sa, yt, dd), w.P(sb, yt, dd), w.P(sb, yt, 0.0)],
                 [r_sill.uvm(sa, 0.0, sa, sb, 0.0, 1.0), r_sill.uvm(sa, 0.72, sa, sb, 0.0, 1.0),
                  r_sill.uvm(sb, 0.72, sa, sb, 0.0, 1.0), r_sill.uvm(sb, 0.0, sa, sb, 0.0, 1.0)])
        w.m.quad([w.P(sa, yt - 0.040, dd), w.P(sb, yt - 0.040, dd), w.P(sb, yt, dd), w.P(sa, yt, dd)],
                 [r_sill.uvm(sa, 0.74, sa, sb, 0.0, 1.0), r_sill.uvm(sb, 0.74, sa, sb, 0.0, 1.0),
                  r_sill.uvm(sb, 1.0, sa, sb, 0.0, 1.0), r_sill.uvm(sa, 1.0, sa, sb, 0.0, 1.0)])
        for sc, nn in ((sa, -w.u), (sb, w.u)):
            w.m.quad([w.P(sc, yt - 0.040, 0.0), w.P(sc, yt - 0.040, dd), w.P(sc, yt, dd), w.P(sc, yt, 0.0)],
                     [r_pl.uvc()] * 4, nn)
    # ---- export
    return finish(w.m, A, out_dir, spec['file'], spec['name'])


# ---------------------------------------------------------------- window view (glass)
def build_window_view(out_dir):
    rng = np.random.default_rng(77)
    vw, vh = 1024, 432
    A = Atlas(1024, 512, bg=(0.80, 0.83, 0.85))
    r = A.alloc(vw, vh)
    # work in a (vh, vw, 3) array: row 0 = top (sky), row vh-1 = bottom (ground)
    ys = np.linspace(0.0, 1.0, vh, dtype=np.float32)[:, None]          # 0 top .. 1 bottom
    xs = np.linspace(0.0, 1.0, vw, dtype=np.float32)[None, :]
    hor = 0.66
    sky_top = srgb('#b9cbdb'); sky_hor = srgb('#eef0ea')
    t = np.clip(ys / hor, 0, 1)
    img = sky_top * (1 - t[..., None]) + sky_hor * t[..., None]
    img = np.broadcast_to(img, (vh, vw, 3)).copy()
    # soft clouds
    for _ in range(9):
        cx = rng.uniform(0.0, 1.0) * vw; cy = rng.uniform(0.05, 0.55) * vh
        m = soft_ellipse((vh, vw), cx, cy, rng.uniform(0.08, 0.2) * vw, rng.uniform(0.02, 0.06) * vh, blur=14)
        img = img * (1 - 0.55 * m[..., None]) + srgb('#f7f8f6') * (0.55 * m[..., None])
    # distant buildings (hazy blue-grey blocks sitting on the horizon)
    d = Image.new('RGB', (vw, vh), (0, 0, 0))
    dr = ImageDraw.Draw(d)
    for (x0, wfrac, hfrac, tone) in [(0.02, 0.09, 0.10, 0), (0.12, 0.06, 0.16, 1), (0.20, 0.12, 0.07, 0),
                                     (0.36, 0.07, 0.13, 1), (0.45, 0.10, 0.09, 0), (0.60, 0.06, 0.17, 1),
                                     (0.68, 0.11, 0.08, 0), (0.82, 0.07, 0.14, 1), (0.90, 0.09, 0.10, 0)]:
        col = srgb('#a9b8c4') if tone == 0 else srgb('#9eafbc')
        y0 = int(hor * vh - hfrac * vh)
        dr.rectangle([int(x0 * vw), y0, int((x0 + wfrac) * vw), int(hor * vh) + 2], fill=tuple(int(v * 255) for v in col))
        # a few pale windows
        for q in range(3):
            xx = int((x0 + wfrac * (0.15 + 0.3 * q)) * vw)
            dr.rectangle([xx, y0 + 6, xx + 6, y0 + 12], fill=(208, 214, 218))
    d = d.filter(ImageFilter.GaussianBlur(2.4))
    bl = np.asarray(d, np.float32) / 255.0
    mask = (bl.sum(-1, keepdims=True) > 0.05).astype(np.float32)
    img = img * (1 - 0.60 * mask) + bl * 0.60
    # tree line / hedge at the bottom
    for _ in range(16):
        cx = rng.uniform(0.0, 1.0) * vw
        m = soft_ellipse((vh, vw), cx, hor * vh + rng.uniform(0.02, 0.10) * vh, rng.uniform(0.04, 0.11) * vw, rng.uniform(0.04, 0.09) * vh, blur=6)
        img = img * (1 - 0.5 * m[..., None]) + srgb('#93a294') * (0.5 * m[..., None])
    # ground band below the horizon
    g = np.clip((ys - hor) / 0.05, 0, 1)
    img = img * (1 - 0.75 * g[..., None]) + srgb('#c3c7c1') * (0.75 * g[..., None])
    # haze band: far objects wash out toward the horizon
    hz = np.exp(-((ys - (hor - 0.02)) / 0.11) ** 2)
    img = img * (1 - 0.42 * hz[..., None]) + srgb('#e8ebe7') * (0.42 * hz[..., None])
    # glass: haze, diagonal reflections, dirt in the corners
    haze = field((vh, vw), rng, 0.12 * vw) * 0.02
    img *= (1.0 + haze)[..., None]
    for (off, wdt, a) in [(-0.15, 0.05, 0.10), (0.10, 0.025, 0.07), (0.42, 0.07, 0.06)]:
        band = np.exp(-(((xs + ys * 0.55 - 0.5 - off) / wdt) ** 2))
        img = img * (1 - a * band[..., None]) + srgb('#ffffff') * (a * band[..., None])
    corner = np.exp(-(((xs - 0.0) / 0.10) ** 2 + ((ys - 1.0) / 0.25) ** 2)) + np.exp(-(((xs - 1.0) / 0.10) ** 2 + ((ys - 1.0) / 0.25) ** 2))
    img = img * (1 - 0.25 * np.clip(corner, 0, 1)[..., None]) + srgb('#8d918e') * (0.25 * np.clip(corner, 0, 1)[..., None])
    img *= (1.0 + 0.012 * field((vh, vw), rng, 0.9))[..., None]
    r.put(img)
    # geometry: single quad at the glass plane, room coordinates
    z = Z0 + 0.025
    x0, x1, y0, y1 = 0.655, 3.145, 1.495, 2.545
    m = Mesh()
    m.quad([[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]],
           [r.uv(0, 0), r.uv(1, 0), r.uv(1, 1), r.uv(0, 1)], (0, 0, 1))
    return finish(m, A, out_dir, 'window view.glb', 'window view')


# ---------------------------------------------------------------- bed head unit
def draw_outlet_cap(d, img, W, H, ss, ring, inner=(176, 178, 176)):
    d.rectangle([0, 0, W, H], fill=(150, 150, 146))
    c = W / 2
    R = W * 0.46
    d.ellipse([c - R, c - R, c + R, c + R], fill=ring, outline=(92, 92, 90), width=ss)
    r2 = W * 0.30
    d.ellipse([c - r2, c - r2, c + r2, c + r2], fill=inner, outline=(110, 112, 110), width=ss)
    # pin holes + centre port
    d.ellipse([c - 4 * ss, c - 4 * ss, c + 4 * ss, c + 4 * ss], fill=(74, 76, 76))
    d.ellipse([c - 15 * ss, c - 11 * ss, c - 8 * ss, c - 4 * ss], fill=(88, 90, 90))
    d.ellipse([c + 8 * ss, c - 11 * ss, c + 15 * ss, c - 4 * ss], fill=(88, 90, 90))
    # highlight arc
    d.arc([c - R * 0.8, c - R * 0.8, c + R * 0.8, c + R * 0.8], 200, 250, fill=(250, 250, 246), width=int(2.5 * ss))


def draw_bedhead_front(d, img, W, H, ss):
    # body
    d.rectangle([0, 0, W, H], fill=(150, 149, 144))
    m = 5 * ss
    d.rounded_rectangle([m, m, W - m, H - m], radius=16 * ss, fill=(233, 230, 221), outline=(188, 185, 177), width=2 * ss)
    # x maps local -1.5..1.5, y local 0..1.25 (bottom -> top)
    def X(lx):
        return (lx + 1.5) / 3.0 * W

    def Y(ly):
        return (1.0 - ly / 1.25) * H

    # panel grooves at the rail lines and a bottom trunking band
    for ly in (0.275, 0.995):
        yy = Y(ly)
        d.line([m + 8 * ss, yy - 3 * ss, W - m - 8 * ss, yy - 3 * ss], fill=(176, 173, 165), width=2 * ss)
        d.line([m + 8 * ss, yy + 1 * ss, W - m - 8 * ss, yy + 1 * ss], fill=(244, 242, 235), width=ss)
    # bottom cable-trunking strip (below the lower rail)
    d.rectangle([m + 2 * ss, Y(0.235), W - m - 2 * ss, H - m - 2 * ss], fill=(224, 221, 212))
    for k in range(13):
        xx = X(-1.38 + 0.23 * k)
        d.line([xx, Y(0.225), xx, H - m - 8 * ss], fill=(186, 183, 175), width=ss)
    d.text((X(-1.32), Y(0.085)), 'MEDICAL GAS  /  230V  /  NURSE CALL', font=font(FONT_BOLD, 8 * ss), fill=(128, 130, 128), anchor='lm')
    # top strip: bed plate, display window, nurse call plate
    d.rounded_rectangle([X(-1.36), Y(1.19), X(-0.92), Y(1.06)], radius=4 * ss, fill=(240, 240, 236), outline=(178, 178, 172), width=ss)
    d.text((X(-1.14), Y(1.125)), 'BED 1', font=font(FONT_BOLD, 13 * ss), fill=(72, 82, 92), anchor='mm')
    d.rounded_rectangle([X(-0.36), Y(1.185), X(0.36), Y(1.045)], radius=5 * ss, fill=(40, 46, 52), outline=(120, 124, 128), width=ss)
    d.text((X(-0.30), Y(1.115)), 'READY', font=font(FONT_BOLD, 12 * ss), fill=(110, 200, 140), anchor='lm')
    d.text((X(0.25), Y(1.115)), '14:32', font=font(FONT_REG, 12 * ss), fill=(150, 196, 170), anchor='mm')
    d.ellipse([X(0.04) - 3 * ss, Y(1.115) - 3 * ss, X(0.04) + 3 * ss, Y(1.115) + 3 * ss], fill=(226, 170, 70))
    d.rounded_rectangle([X(0.70), Y(1.19), X(1.36), Y(1.06)], radius=4 * ss, fill=(238, 236, 230), outline=(178, 178, 172), width=ss)
    d.ellipse([X(0.76) - 6 * ss, Y(1.125) - 6 * ss, X(0.76) + 6 * ss, Y(1.125) + 6 * ss], fill=(176, 54, 46))
    d.text((X(1.10), Y(1.125)), 'NURSE CALL', font=font(FONT_BOLD, 8 * ss), fill=(80, 84, 88), anchor='mm')
    # gas outlet labels (the outlets themselves are raised cylinders in front)
    outlets = [(-1.05, 'OXYGEN', (244, 246, 246)), (-0.35, 'MEDICAL AIR', (70, 72, 74)),
               (0.35, 'VACUUM', (226, 196, 86)), (1.05, 'NITROUS OXIDE', (74, 110, 172))]
    for lx, label, col in outlets:
        cx, cy = X(lx), Y(0.655)
        # painted seat ring + shadow under the raised outlet
        d.ellipse([cx - 34 * ss, cy - 34 * ss, cx + 34 * ss, cy + 34 * ss], fill=(204, 201, 193))
        d.ellipse([cx - 34 * ss, cy - 26 * ss, cx + 34 * ss, cy + 42 * ss], fill=(214, 211, 203))
        d.rectangle([cx - 17 * ss, cy + 46 * ss, cx + 17 * ss, cy + 56 * ss], fill=col, outline=(120, 120, 118), width=ss)
        d.text((cx, cy + 76 * ss), label, font=font(FONT_BOLD, 9 * ss), fill=(96, 100, 104), anchor='mm')
    # sockets row
    for k in range(6):
        lx = -1.05 + 0.42 * k
        cx, cy = X(lx), Y(0.42)
        hw, hh = 13 * ss, 14 * ss
        d.rounded_rectangle([cx - hw, cy - hh, cx + hw, cy + hh], radius=3 * ss, fill=(240, 238, 231), outline=(170, 168, 160), width=ss)
        d.rectangle([cx - 2 * ss, cy - 10 * ss, cx + 2 * ss, cy - 3 * ss], fill=(52, 52, 54))
        d.rectangle([cx - 8 * ss, cy + 2 * ss, cx - 4 * ss, cy + 10 * ss], fill=(52, 52, 54))
        d.rectangle([cx + 4 * ss, cy + 2 * ss, cx + 8 * ss, cy + 10 * ss], fill=(52, 52, 54))
        d.rectangle([cx - hw - 9 * ss, cy - 2 * ss, cx - hw - 4 * ss, cy + 8 * ss], fill=(224, 221, 214), outline=(160, 158, 150), width=ss)


def draw_bedhead_display(d, img, W, H, ss):
    d.rectangle([0, 0, W, H], fill=(28, 32, 36))
    d.rectangle([2 * ss, 2 * ss, W - 2 * ss, H - 2 * ss], fill=(36, 44, 50), outline=(96, 104, 108), width=ss)
    d.text((10 * ss, H * 0.5), 'READY', font=font(FONT_BOLD, 18 * ss), fill=(116, 208, 146), anchor='lm')
    d.text((W - 10 * ss, H * 0.5), '14:32', font=font(FONT_BOLD, 17 * ss), fill=(168, 206, 180), anchor='rm')
    d.ellipse([W * 0.45, H * 0.5 - 4 * ss, W * 0.45 + 8 * ss, H * 0.5 + 4 * ss], fill=(228, 172, 72))


def build_bed_head(out_dir):
    rng = np.random.default_rng(91)
    A = Atlas(1024, 1024)
    r_front = A.alloc(768, 320)
    r_rail = A.alloc(512, 26)
    r_plain = A.alloc(72, 72)
    r_disp = A.alloc(260, 48)
    caps = [A.alloc(104, 104) for _ in range(4)]
    arr = pil(r_front.w, r_front.h, (150, 149, 144), draw_bedhead_front)
    arr = add_paint_noise(grain(arr, rng, 0.010), rng, 0.03)
    # soft grime streaks below the rails
    h, w = arr.shape[:2]
    for yy, a in ((int(h * 0.78), 0.05), (int(h * 0.21), 0.05)):
        m = np.exp(-((np.arange(h, dtype=np.float32)[:, None] - yy) / (0.035 * h)) ** 2) * (np.arange(h)[:, None] > yy)
        arr *= (1 - a * m)[..., None]
    r_front.put(arr)
    paint_strip(r_rail, rng, '#cfd1cd', dirt_low=0.04, scuffs=8, highlight_top=0.05)
    paint_plain(r_plain, rng, '#e4e1d8')
    darr = pil(r_disp.w, r_disp.h, (28, 32, 36), draw_bedhead_display)
    r_disp.put(grain(darr, rng, 0.01))
    ring_cols = [(242, 242, 236), (74, 76, 80), (226, 196, 86), (80, 116, 176)]
    for r, col in zip(caps, ring_cols):
        c_arr = pil(r.w, r.h, (150, 150, 146), lambda d, im, W, H, ss, col=col: draw_outlet_cap(d, im, W, H, ss, col))
        r.put(add_paint_noise(grain(c_arr, rng, 0.01), rng, 0.04))

    # geometry in room coordinates: x -1.5..1.5, y 0.725..1.975, z -3.885..-3.805
    x0, x1 = -1.50, 1.50
    yb, yt = 0.725, 1.975
    z0, z1 = -3.885, -3.805
    m = Mesh()
    P = lambda lx, ly, lz: np.array([lx, yb + ly, z0 + lz])
    # main box: front (+Z) textured, other faces plain
    m.quad([P(x0, 0, 0.08), P(x1, 0, 0.08), P(x1, 1.25, 0.08), P(x0, 1.25, 0.08)],
           [r_front.uv(0, 0), r_front.uv(1, 0), r_front.uv(1, 1), r_front.uv(0, 1)], (0, 0, 1))
    c = r_plain.uvc()
    m.quad([P(x1, 0, 0.08), P(x1, 0, 0.0), P(x1, 1.25, 0.0), P(x1, 1.25, 0.08)], [c] * 4, (1, 0, 0))
    m.quad([P(x0, 0, 0.0), P(x0, 0, 0.08), P(x0, 1.25, 0.08), P(x0, 1.25, 0.0)], [c] * 4, (-1, 0, 0))
    m.quad([P(x0, 1.25, 0.08), P(x1, 1.25, 0.08), P(x1, 1.25, 0.0), P(x0, 1.25, 0.0)], [c] * 4, (0, 1, 0))
    m.quad([P(x0, 0, 0.0), P(x1, 0, 0.0), P(x1, 0, 0.08), P(x0, 0, 0.08)], [c] * 4, (0, -1, 0))
    # two raised service rails (local y 0.253..0.298 and 0.973..1.018, z 0.08..0.10)
    for (ya, yb2) in ((0.253, 0.298), (0.973, 1.018)):
        xa, xb = x0 - 0.03, x1 + 0.03
        m.quad([P(xa, ya, 0.10), P(xb, ya, 0.10), P(xb, yb2, 0.10), P(xa, yb2, 0.10)],
               [r_rail.uv(0, 0), r_rail.uv(1, 0), r_rail.uv(1, 1), r_rail.uv(0, 1)], (0, 0, 1))
        m.quad([P(xa, yb2, 0.10), P(xb, yb2, 0.10), P(xb, yb2, 0.08), P(xa, yb2, 0.08)], [c] * 4, (0, 1, 0))
        m.quad([P(xa, ya, 0.08), P(xb, ya, 0.08), P(xb, ya, 0.10), P(xa, ya, 0.10)], [c] * 4, (0, -1, 0))
        m.quad([P(xa, ya, 0.10), P(xa, ya, 0.08), P(xa, yb2, 0.08), P(xa, yb2, 0.10)], [c] * 4, (-1, 0, 0))
        m.quad([P(xb, ya, 0.08), P(xb, ya, 0.10), P(xb, yb2, 0.10), P(xb, yb2, 0.08)], [c] * 4, (1, 0, 0))
    # status display box (local x -0.33..0.33, y 1.045..1.155, z 0.08..0.092)
    da, db, dya, dyb, dz = -0.33, 0.33, 1.045, 1.155, 0.092
    m.quad([P(da, dya, dz), P(db, dya, dz), P(db, dyb, dz), P(da, dyb, dz)],
           [r_disp.uv(0, 0), r_disp.uv(1, 0), r_disp.uv(1, 1), r_disp.uv(0, 1)], (0, 0, 1))
    m.quad([P(da, dyb, dz), P(db, dyb, dz), P(db, dyb, 0.08), P(da, dyb, 0.08)], [c] * 4, (0, 1, 0))
    m.quad([P(da, dya, 0.08), P(db, dya, 0.08), P(db, dya, dz), P(da, dya, dz)], [c] * 4, (0, -1, 0))
    m.quad([P(da, dya, dz), P(da, dya, 0.08), P(da, dyb, 0.08), P(da, dyb, dz)], [c] * 4, (-1, 0, 0))
    m.quad([P(db, dya, 0.08), P(db, dya, dz), P(db, dyb, dz), P(db, dyb, 0.08)], [c] * 4, (1, 0, 0))
    # gas outlet cylinders (r 0.052, z 0.08..0.102)
    for lx, cap in zip((-1.05, -0.35, 0.35, 1.05), caps):
        cy = 0.655
        n = 14
        ang = np.linspace(0, 2 * np.pi, n, endpoint=False)
        cxw, cyw = lx, yb + cy
        ring0 = [(cxw + 0.052 * np.cos(a), cyw + 0.052 * np.sin(a)) for a in ang]
        for k in range(n):
            a0, a1 = ring0[k], ring0[(k + 1) % n]
            m.quad([[a0[0], a0[1], z1], [a1[0], a1[1], z1], [a1[0], a1[1], z1 + 0.020], [a0[0], a0[1], z1 + 0.020]], [c] * 4)
        zc = z1 + 0.020
        for k in range(n):
            a0, a1 = ring0[k], ring0[(k + 1) % n]
            uv0 = cap.uv(0.5 + 0.052 * np.cos(ang[k]) / 0.104, 0.5 + 0.052 * np.sin(ang[k]) / 0.104)
            uv1 = cap.uv(0.5 + 0.052 * np.cos(ang[(k + 1) % n]) / 0.104, 0.5 + 0.052 * np.sin(ang[(k + 1) % n]) / 0.104)
            m.tri([[cxw, cyw, zc], [a0[0], a0[1], zc], [a1[0], a1[1], zc]], [cap.uv(0.5, 0.5), uv0, uv1], (0, 0, 1))
    return finish(m, A, out_dir, 'bed head unit.glb', 'bed head unit')


# ---------------------------------------------------------------- wall cabinet above the sink
def draw_cabinet_front(d, img, W, H, ss):
    d.rectangle([0, 0, W, H], fill=(146, 145, 140))
    m = 4 * ss
    d.rounded_rectangle([m, m, W - m, H - m], radius=5 * ss, fill=(226, 223, 215), outline=(180, 177, 169), width=2 * ss)
    # two doors
    for k, (u0, u1) in enumerate(((0.025, 0.492), (0.508, 0.975))):
        x0, x1 = W * u0, W * u1
        y0, y1 = H * 0.075, H * 0.925
        d.rectangle([x0, y0, x1, y1], fill=(233, 230, 222), outline=(168, 165, 158), width=2 * ss)
        d.line([x0 + 2 * ss, y0 + 2 * ss, x1 - 2 * ss, y0 + 2 * ss], fill=(244, 242, 236), width=ss)
        d.rectangle([x0 + 12 * ss, y0 + 12 * ss, x1 - 12 * ss, y1 - 12 * ss], outline=(210, 207, 199), width=ss)
        # label holder near the top
        d.rounded_rectangle([(x0 + x1) / 2 - 22 * ss, y0 + 18 * ss, (x0 + x1) / 2 + 22 * ss, y0 + 36 * ss], radius=2 * ss, fill=(240, 240, 236), outline=(176, 176, 170), width=ss)
        d.line([(x0 + x1) / 2 - 14 * ss, y0 + 27 * ss, (x0 + x1) / 2 + 12 * ss, y0 + 27 * ss], fill=(110, 116, 120), width=int(1.6 * ss))


def build_wall_cabinet(out_dir):
    rng = np.random.default_rng(55)
    A = Atlas(1024, 1024)
    r_front = A.alloc(768, 256)
    r_plain = A.alloc(72, 72)
    r_handle = A.alloc(48, 48)
    arr = pil(r_front.w, r_front.h, (146, 145, 140), draw_cabinet_front)
    arr = add_paint_noise(grain(arr, rng, 0.010), rng, 0.04)
    r_front.put(arr)
    paint_plain(r_plain, rng, '#e2dfd6')
    paint_strip(r_handle, rng, '#c2c1bc', dirt_low=0.05, scuffs=2, highlight_top=0.05)
    # room coordinates: x -4.30..-3.94 (front +X), y 1.62..2.28, z -3.80..-1.80
    xb, xf = -4.30, -3.94
    yb, yt = 1.62, 2.28
    z0, z1 = -3.80, -1.80
    m = Mesh()
    c = r_plain.uvc()
    # front face (+X): seen from the room, z decreases? viewer at +X looking -X: right = -Z? (looking -X: right = forward×up = (-1,0,0)×(0,1,0) = (0,0,-1) = -Z)
    # so u (left->right on the picture) runs from z=z1 (front corner) to z=z0 (back side)
    m.quad([[xf, yb, z1], [xf, yb, z0], [xf, yt, z0], [xf, yt, z1]],
           [r_front.uv(0, 0), r_front.uv(1, 0), r_front.uv(1, 1), r_front.uv(0, 1)], (1, 0, 0))
    m.quad([[xb, yb, z0], [xb, yb, z1], [xb, yt, z1], [xb, yt, z0]], [c] * 4, (-1, 0, 0))
    m.quad([[xf, yt, z1], [xf, yt, z0], [xb, yt, z0], [xb, yt, z1]], [c] * 4, (0, 1, 0))
    m.quad([[xb, yb, z1], [xb, yb, z0], [xf, yb, z0], [xf, yb, z1]], [c] * 4, (0, -1, 0))
    m.quad([[xb, yb, z0], [xf, yb, z0], [xf, yt, z0], [xb, yt, z0]], [c] * 4, (0, 0, -1))
    m.quad([[xf, yb, z1], [xb, yb, z1], [xb, yt, z1], [xf, yt, z1]], [c] * 4, (0, 0, 1))
    # two handles near the bottom of the doors (z centres -3.10 and -2.50), 0.16 long, 0.018 tall
    for zc in (-3.10, -2.50):
        x0, x1 = xf, xf + 0.024
        ya, yb2 = 1.705, 1.72
        za, zb = zc - 0.08, zc + 0.08
        m.quad([[x1, ya, za], [x1, ya, zb], [x1, yb2, zb], [x1, yb2, za]],
               [r_handle.uv(0, 0), r_handle.uv(1, 0), r_handle.uv(1, 1), r_handle.uv(0, 1)], (1, 0, 0))
        m.quad([[x1, yb2, zb], [x1, yb2, za], [x0, yb2, za], [x0, yb2, zb]], [c] * 4, (0, 1, 0))
        m.quad([[x0, ya, za], [x0, ya, zb], [x1, ya, zb], [x1, ya, za]], [c] * 4, (0, -1, 0))
        m.quad([[x1, ya, za], [x0, ya, za], [x0, yb2, za], [x1, yb2, za]], [c] * 4, (0, 0, -1))
        m.quad([[x0, ya, zb], [x1, ya, zb], [x1, yb2, zb], [x0, yb2, zb]], [c] * 4, (0, 0, 1))
    return finish(m, A, out_dir, 'wall cabinet.glb', 'wall cabinet')


# ---------------------------------------------------------------- wall specs
def wall_specs():
    return [
        dict(name='walls back', file='walls back.glb', seed=11,
             O=(X0, 0, Z0), u=(1, 0, 0), n=(0, 0, 1), L=X1 - X0,
             seams=[1.3, 2.8, 4.3, 5.8, 7.3],
             sockets=[(2.4, 0.30), (4.3, 0.30), (6.3, 0.30)],
             window=(4.90, 7.50, 1.44, 2.60),
             shadows=[(1.36, 2.04, 1.80, 2.44, 0.09)],
             drips=[(4.98, 1.42, 0.36, 0.085), (6.15, 1.42, 0.24, 0.06), (7.42, 1.42, 0.42, 0.09),
                    (5.45, 2.62, 0.30, 0.05), (7.72, 1.40, 0.20, 0.055)]),
        dict(name='walls left', file='walls left.glb', seed=12,
             O=(X0, 0, Z1), u=(0, 0, -1), n=(1, 0, 0), L=Z1 - Z0,
             seams=[1.44, 2.88, 4.32, 5.76],
             sockets=[(0.25, 0.30), (1.60, 0.30)],
             shadows=[(1.915, 2.285, 2.04, 2.41, 0.08), (3.20, 5.20, 1.62, 2.28, 0.10), (3.40, 5.00, 0.0, 1.67, 0.07)],
             drips=[(4.0, 3.0, 0.25, 0.05)]),
        dict(name='walls right', file='walls right.glb', seed=13,
             O=(X1, 0, Z0), u=(0, 0, 1), n=(-1, 0, 0), L=Z1 - Z0,
             seams=[1.44, 2.88, 4.32, 5.76],
             sockets=[(5.25, 0.30), (7.04, 0.30)],
             switch=(6.96, 1.15),
             gel=(5.32, 1.17),
             shadows=[(1.94, 3.66, 1.40, 2.32, 0.10), (3.83, 4.93, 0.0, 1.80, 0.07),
                      (5.68, 6.85, 0.0, 2.05, 0.08), (5.60, 6.90, 2.40, 2.95, 0.08)],
             drips=[(6.30, 2.78, 0.30, 0.06), (2.3, 3.0, 0.22, 0.05)]),
        dict(name='walls front', file='walls front.glb', seed=14,
             O=(X1, 0, Z1), u=(-1, 0, 0), n=(0, 0, -1), L=X1 - X0,
             seams=[1.43, 2.87, 4.30, 5.73, 7.17],
             sockets=[(0.60, 0.30), (7.90, 0.30)],
             radiator=(5.40, 6.60, 0.14, 0.74),
             whiteboard=(2.275, 3.225, 1.22, 1.82),
             notice=(0.80, 1.10, 1.28, 1.70),
             shadows=[],
             drips=[(1.8, 3.0, 0.22, 0.05), (6.9, 3.0, 0.18, 0.045)]),
    ]


def main():
    out_dir = sys.argv[1] if len(sys.argv) > 1 else OUT_DIR
    reports = []
    for spec in wall_specs():
        reports.append(build_wall(spec, out_dir))
    reports.append(build_window_view(out_dir))
    reports.append(build_bed_head(out_dir))
    reports.append(build_wall_cabinet(out_dir))
    for r in reports:
        out, nv, nt, npng = r[0], r[1], r[2], r[3]
        extra = ''
        if len(r) > 4:
            mn, mx = r[4]
            extra = ' bbox [%s] [%s]' % (' '.join('%.2f' % v for v in mn), ' '.join('%.2f' % v for v in mx))
        print('%-26s %6d KB  verts %5d  tris %5d  png %5d KB%s' % (os.path.basename(out), os.path.getsize(out) // 1024, nv, nt, npng // 1024, extra))


if __name__ == '__main__':
    main()
