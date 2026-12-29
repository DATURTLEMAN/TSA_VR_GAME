"""Build dist/models/hospital bed.glb: a clean, modern white hospital bed.

The supplied scan (models-in/hospital bed.ply, 61k Gaussian splats) was meshed by
tools/ply2glb.py, but the splat surface is noisy: the board edges are torn, the
rails and frame are wavy, and there are holes and lumpy "hairy" patches. This
script keeps the design and the measured dimensions of that bed (taken from the
splat cloud, metres) and models every part as clean geometry, styled like a modern
hospital bed:

  - headboard and footboard: gently arched boards with a rounded white rim tube
    around the edge, a pale blue-grey recessed inner panel and two oval handle
    cut-outs with rolled rims;
  - mattress: pale cushion with a white sheet on top, a raised head cushion with
    its own sheet, and a soft white pillow (superellipse plan, seam edge);
  - side rails on both sides: rounded cradle loop on two deck arms, three spindles;
  - steel deck tray under the mattress, box-section upper frame, four lift columns
    with a control box between them, a lower base frame with dark corner bumpers;
  - four casters: swivel stem, fork, dark rubber tyre, light hub and a small orange
    brake pedal.

All parts are closed, so the mesh has no open edges. The run aborts if a part is
open, non-manifold, wound the wrong way, or if the heights the sim places the
patient on change.

Scan frame used by the sim (same as before): X = width, Y = length with the
headboard at -Y, Z = up, floor at Z = 0; 2.06 m long, 0.98 m high.
Run:  python3 tools/make_clean_bed.py [out.glb]
Needs: numpy, mapbox-earcut, scipy (scipy.spatial.cKDTree is used by the closed-mesh check, which runs as an assertion).
"""
import json, os, struct, sys
import numpy as np
import mapbox_earcut as earcut

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'dist', 'models', 'hospital bed.glb')


def srgb(hexstr):
    h = hexstr.lstrip('#')
    c = np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)], float) / 255.0
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def write_glb(path, verts, normals, colors, faces, name='hospital bed'):
    v = np.asarray(verts, '<f4'); nrm = np.asarray(normals, '<f4'); col = np.asarray(colors, '<f4')
    idx = np.asarray(faces, '<u4').reshape(-1)
    def pad4(b): return b + b'\x00' * ((4 - len(b) % 4) % 4)
    bv, bn, bc, bi = pad4(v.tobytes()), pad4(nrm.tobytes()), pad4(col.tobytes()), pad4(idx.tobytes())
    blob = bv + bn + bc + bi
    o_v, o_n, o_c, o_i = 0, len(bv), len(bv) + len(bn), len(bv) + len(bn) + len(bc)
    gltf = {
        'asset': {'version': '2.0', 'generator': 'clean-bed'},
        'scene': 0, 'scenes': [{'nodes': [0]}], 'nodes': [{'mesh': 0, 'name': name}],
        'meshes': [{'name': name, 'primitives': [{'attributes': {'POSITION': 0, 'NORMAL': 1, 'COLOR_0': 2}, 'indices': 3, 'material': 0, 'mode': 4}]}],
        'materials': [{'name': 'vertexColor', 'doubleSided': True, 'pbrMetallicRoughness': {'baseColorFactor': [1, 1, 1, 1], 'metallicFactor': 0.0, 'roughnessFactor': 0.6}}],
        'accessors': [
            {'bufferView': 0, 'componentType': 5126, 'count': len(v), 'type': 'VEC3', 'min': v.min(axis=0).tolist(), 'max': v.max(axis=0).tolist()},
            {'bufferView': 1, 'componentType': 5126, 'count': len(nrm), 'type': 'VEC3'},
            {'bufferView': 2, 'componentType': 5126, 'count': len(col), 'type': 'VEC3'},
            {'bufferView': 3, 'componentType': 5125, 'count': len(idx), 'type': 'SCALAR'},
        ],
        'bufferViews': [
            {'buffer': 0, 'byteOffset': o_v, 'byteLength': len(v) * 12, 'target': 34962},
            {'buffer': 0, 'byteOffset': o_n, 'byteLength': len(nrm) * 12, 'target': 34962},
            {'buffer': 0, 'byteOffset': o_c, 'byteLength': len(col) * 12, 'target': 34962},
            {'buffer': 0, 'byteOffset': o_i, 'byteLength': len(idx) * 4, 'target': 34963},
        ],
        'buffers': [{'byteLength': len(blob)}],
    }
    js = json.dumps(gltf, separators=(',', ':')).encode('utf-8')
    js += b' ' * ((4 - len(js) % 4) % 4)
    total = 12 + 8 + len(js) + 8 + len(blob)
    with open(path, 'wb') as f:
        f.write(b'glTF' + struct.pack('<II', 2, total))
        f.write(struct.pack('<I', len(js)) + b'JSON' + js)
        f.write(struct.pack('<I', len(blob)) + b'BIN\x00' + blob)


# ---------------------------------------------------------------- mesh assembly
PARTS = []          # (verts, normals, colors, faces) with global vertex indices


def emit(V, N, col, F):
    V = np.asarray(V, float); N = np.asarray(N, float); F = np.asarray(F, np.int64).reshape(-1, 3)
    C = np.broadcast_to(srgb(col) if isinstance(col, str) else col, (len(V), 3)).copy()
    base = sum(len(p[0]) for p in PARTS)
    part = (V, N, C, F + base)
    PARTS.append(part)
    return part


def orient(V, N, F):
    """Flip triangles so their geometric normal agrees with the vertex normals."""
    V = np.asarray(V, float); N = np.asarray(N, float); F = np.asarray(F, np.int64).reshape(-1, 3)
    if len(F) == 0:
        return F
    gn = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])
    vn = N[F[:, 0]] + N[F[:, 1]] + N[F[:, 2]]
    flip = np.einsum('ij,ij->i', gn, vn) < 0
    F[flip] = F[flip][:, [0, 2, 1]]
    return F


# ---------------------------------------------------------------- primitives
def grid1d(h, r, ni, ne):
    """Samples along [-h, h], dense in the rounded rim zone [h-r, h]."""
    pos = list(np.linspace(0, h - r, ni + 1)[1:]) + [h - r + r * (k / ne) for k in range(1, ne + 1)]
    return np.array([-p for p in pos[::-1]] + [0.0] + pos)


def rounded_box(center, half, r, col, ni=2, ne=4):
    """Closed box with rounded edges and corners (analytic normals)."""
    c = np.asarray(center, float); h = np.asarray(half, float); r = min(r, float(h.min()) * 0.98)
    gs = [grid1d(h[i], r, ni, ne) for i in range(3)]
    V, N, F = [], [], []
    nv = 0
    for a in range(3):
        b, d = [i for i in range(3) if i != a]
        for sgn in (-1.0, 1.0):
            Wb, Wd = np.meshgrid(gs[b], gs[d], indexing='ij')
            Q = np.zeros(Wb.shape + (3,))
            Q[..., a] = sgn * h[a]; Q[..., b] = Wb; Q[..., d] = Wd
            Pc = np.clip(Q, -(h - r), h - r)
            nn = Q - Pc
            nrm = nn / np.maximum(np.linalg.norm(nn, axis=-1, keepdims=True), 1e-12)
            P = Pc + r * nrm + c
            base = nv; nb, nd = Wb.shape; nv += nb * nd
            V.append(P.reshape(-1, 3)); N.append(nrm.reshape(-1, 3))
            for i in range(nb - 1):
                for j in range(nd - 1):
                    p0 = base + i * nd + j; p1 = p0 + 1; p2 = p0 + nd; p3 = p2 + 1
                    F.append((p0, p1, p2)); F.append((p1, p3, p2))
    V = np.vstack(V); N = np.vstack(N)
    return V, N, srgb(col), orient(V, N, F)


def round_cyl_x(center, r, width, col, rim=0.012, n=30):
    """Closed disc / wheel with its axis along X: flat faces, rounded rim."""
    cx, cy, cz = center
    ang = np.linspace(0, 2 * np.pi, n, endpoint=False) + 0.5 * np.pi   # vertex at 90/270 deg -> touches the floor
    ca, sa = np.cos(ang), np.sin(ang)
    hw = width / 2.0
    prof = [(-hw, r - rim, 'cap-'), (-hw + rim, r, 'rim'), (hw - rim, r, 'rim'), (hw, r - rim, 'cap+')]
    V, N, F = [], [], []
    idx = []
    nv = 0
    for dx, rad, kind in prof:
        P = np.column_stack([np.full(n, cx + dx), cy + rad * ca, cz + rad * sa])
        if kind == 'cap-':
            Nr = np.tile([-1.0, 0.0, 0.0], (n, 1))
        elif kind == 'cap+':
            Nr = np.tile([1.0, 0.0, 0.0], (n, 1))
        else:
            Nr = np.column_stack([np.zeros(n), ca, sa])
        idx.append(nv); V.append(P); N.append(Nr); nv += n
    for q in range(len(prof) - 1):
        b0, b1 = idx[q], idx[q + 1]
        for k in range(n):
            k2 = (k + 1) % n
            F.append((b0 + k, b0 + k2, b1 + k)); F.append((b0 + k2, b1 + k2, b1 + k))
    for dx, nrm in ((-hw, [-1.0, 0, 0]), (hw, [1.0, 0, 0])):
        b0 = nv; V.append(np.array([[cx + dx, cy, cz]])); N.append(np.array([nrm], float)); nv += 1
        ring = idx[0] if dx < 0 else idx[-1]
        for k in range(n):
            F.append((b0, ring + k, ring + (k + 1) % n))
    V = np.vstack(V); N = np.vstack(N)
    return V, N, srgb(col), orient(V, N, F)


def tube(pts, r, col, closed=False, n_rad=10, caps=True, cap_rings=3):
    """Closed round tube swept along a 3D polyline (round end caps)."""
    P = np.asarray(pts, float); m = len(P)
    if closed:
        T = np.roll(P, -1, axis=0) - np.roll(P, 1, axis=0)
    else:
        T = np.zeros_like(P); T[1:-1] = P[2:] - P[:-2]; T[0] = P[1] - P[0]; T[-1] = P[-1] - P[-2]
    T /= np.maximum(np.linalg.norm(T, axis=1, keepdims=True), 1e-12)
    ref = np.array([0.0, 0.0, 1.0]) if abs(T[0][2]) < 0.9 else np.array([1.0, 0.0, 0.0])
    nrm0 = np.zeros_like(P)
    n = np.cross(T[0], ref); n /= np.linalg.norm(n)
    for i in range(m):
        if i > 0:
            n = n - T[i] * np.dot(n, T[i]); n /= np.linalg.norm(n)
        nrm0[i] = n
    ang = np.linspace(0, 2 * np.pi, n_rad, endpoint=False)
    ca, sa = np.cos(ang)[:, None], np.sin(ang)[:, None]
    ring = ca * nrm0[:, None, :] + sa * np.cross(T, nrm0)[:, None, :]     # (m, n_rad, 3)
    V = (P[:, None, :] + r * ring).reshape(-1, 3); N = ring.reshape(-1, 3)
    F = []
    def gid(i, k): return i * n_rad + (k % n_rad)
    segs = m if closed else m - 1
    for i in range(segs):
        i2 = (i + 1) % m
        for k in range(n_rad):
            F.append((gid(i, k), gid(i, k + 1), gid(i2, k)))
            F.append((gid(i, k + 1), gid(i2, k + 1), gid(i2, k)))
    if caps and not closed:
        V = list(V); N = list(N)
        nv_t = len(V)
        for end, sgn in ((0, -1.0), (m - 1, 1.0)):
            prev = [end * n_rad + k for k in range(n_rad)]
            for q in range(1, cap_rings + 1):
                phi = q / (cap_rings + 1.0) * np.pi / 2
                pts = P[end] + T[end] * (r * np.sin(phi) * sgn) + r * np.cos(phi) * ring[end]
                nn = np.cos(phi) * ring[end] + sgn * np.sin(phi) * T[end]
                base = nv_t; V.append(pts); N.append(nn); nv_t += n_rad
                cur = [base + k for k in range(n_rad)]
                for k in range(n_rad):
                    a, b, c, d = prev[k], prev[(k + 1) % n_rad], cur[k], cur[(k + 1) % n_rad]
                    F.append((a, b, c)); F.append((b, d, c))
                prev = cur
            tip = P[end] + T[end] * (r * sgn)
            base = nv_t; V.append(tip[None, :]); N.append((T[end] * sgn)[None, :]); nv_t += 1
            for k in range(n_rad):
                F.append((prev[k], prev[(k + 1) % n_rad], base))
        V = np.vstack(V); N = np.vstack(N)
    return V, N, srgb(col), orient(V, N, F)


# ---------------------------------------------------------------- panels (boards)
def signed_area(pts):
    x, z = pts[:, 0], pts[:, 1]
    return 0.5 * np.sum(x * np.roll(z, -1) - np.roll(x, -1) * z)


def panel(outline, holes, y0, y1, bev, col):
    """Closed board: flat faces at y0/y1 with straight sides; outline and holes
    (2D loops in x-z) get a rounded rim of radius bev and smooth normals."""
    outline = np.asarray(outline, float)
    if signed_area(outline) < 0:
        outline = outline[::-1]
    hs = []
    for hp in holes:
        hp = np.asarray(hp, float)
        if signed_area(hp) > 0:
            hp = hp[::-1]
        hs.append(hp)
    loops = [outline] + hs
    v2 = np.vstack(loops).astype(np.float64)
    ends = np.cumsum([len(l) for l in loops]).astype(np.uint32)
    nv = len(v2)
    nin = np.zeros((nv, 2))
    off = 0
    for lp in loops:
        n = len(lp)
        t = np.roll(lp, -1, axis=0) - np.roll(lp, 1, axis=0)
        nn = np.column_stack([-t[:, 1], t[:, 0]])          # left normal = into the material
        nin[off:off + n] = nn / np.maximum(np.linalg.norm(nn, axis=1, keepdims=True), 1e-12)
        off += n
    p2 = v2 + nin * bev                                    # flat faces are inset by the bevel
    # Triangulate the inset face polygon itself. earcut can emit flipped or
    # overlapping sliver triangles when a hole vertex lies almost on the line
    # through two other vertices; jitter by a fraction of a millimetre and retry
    # until all triangles turn the same way and every directed edge is unique.
    tri = None
    expect = nv + 2 * (len(loops) - 1) - 2
    rng = np.random.default_rng(7)
    for attempt in range(60):
        vv = p2 if attempt == 0 else p2 + (6e-5 * attempt) * rng.standard_normal(p2.shape)
        t = earcut.triangulate_float64(vv, ends).reshape(-1, 3)
        if len(t) != expect or len(np.unique(t)) != nv:
            continue
        ar = (vv[t[:, 1], 0] - vv[t[:, 0], 0]) * (vv[t[:, 2], 1] - vv[t[:, 0], 1]) - \
             (vv[t[:, 1], 1] - vv[t[:, 0], 1]) * (vv[t[:, 2], 0] - vv[t[:, 0], 0])
        if not ((ar > 0).all() or (ar < 0).all()):
            continue
        # the exported face uses the un-jittered points p2: check them too
        ar2 = (p2[t[:, 1], 0] - p2[t[:, 0], 0]) * (p2[t[:, 2], 1] - p2[t[:, 0], 1]) - \
              (p2[t[:, 1], 1] - p2[t[:, 0], 1]) * (p2[t[:, 2], 0] - p2[t[:, 0], 0])
        if not ((ar2 > 0).all() or (ar2 < 0).all()):
            continue
        de = np.vstack([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]])
        keys = de[:, 0].astype(np.int64) * nv + de[:, 1]
        if np.unique(keys).size == len(keys):
            tri = t
            break
    if tri is None:
        raise RuntimeError('panel: no clean triangulation found')
    V, N, F = [], [], []
    nv_c = 0
    def face_layer(y, sgn):
        nonlocal nv_c
        base = nv_c
        V.append(np.column_stack([p2[:, 0], np.full(nv, y), p2[:, 1]]))
        N.append(np.tile([0.0, sgn, 0.0], (nv, 1)))
        nv_c += nv
        return base
    f0 = face_layer(y0, -1.0)
    f1 = face_layer(y1, 1.0)
    F += [tuple(t + f0) for t in tri]
    F += [tuple(t + f1) for t in tri]
    W = np.column_stack([v2[:, 0], np.zeros(nv), v2[:, 1]])
    Wn = np.column_stack([-nin[:, 0], np.zeros(nv), -nin[:, 1]])
    w0 = nv_c; V.append(W.copy()); V[-1][:, 1] = y0 + bev; N.append(Wn.copy()); nv_c += nv
    w1 = nv_c; V.append(W.copy()); V[-1][:, 1] = y1 - bev; N.append(Wn.copy()); nv_c += nv
    off = 0
    for lp in loops:
        n = len(lp)
        for k in range(n):
            i0, i1 = off + k, off + (k + 1) % n
            F += [(f0 + i0, f0 + i1, w0 + i1), (f0 + i0, w0 + i1, w0 + i0)]
            F += [(w0 + i0, w0 + i1, w1 + i1), (w0 + i0, w1 + i1, w1 + i0)]
            F += [(w1 + i0, w1 + i1, f1 + i1), (w1 + i0, f1 + i1, f1 + i0)]
        off += n
    V = np.vstack(V); N = np.vstack(N)
    return V, N, srgb(col), orient(V, N, F)


def ellipse(cx, cz, ax, az, n=26):
    a = np.linspace(0, 2 * np.pi, n, endpoint=False)
    return np.column_stack([cx + ax * np.cos(a), cz + az * np.sin(a)])


def round_polygon(pts, radii, seg=5):
    """Closed polygon with rounded corners (quadratic corner arcs)."""
    P = np.asarray(pts, float); n = len(P)
    out = []
    for i in range(n):
        p0, p1, p2 = P[i - 1], P[i], P[(i + 1) % n]
        r = radii[i] if hasattr(radii, '__len__') else radii
        d0 = p0 - p1; l0 = np.linalg.norm(d0); d0 /= l0
        d2 = p2 - p1; l2 = np.linalg.norm(d2); d2 /= l2
        t = np.linspace(0, 1, seg + 1)[:, None]
        a = p1 + d0 * r
        c = p1 + d2 * r
        out.append((1 - t) ** 2 * a + 2 * (1 - t) * t * p1 + t ** 2 * c)
    return np.vstack(out)


# colours (sRGB hex): a modern white hospital bed - white boards with pale
# blue-grey recessed panels, white sheet and pillow, slate deck, steel frame, dark
# rubber wheels and small orange brake pedals
C_SHEET = '#f8fafc'        # sheet on the mattress and on the raised head cushion
C_SHEET_SIDE = '#dae3ec'   # mattress and cushion sides (cool pale blue-grey)
C_PILLOW = '#fcfdfe'       # pillow top
C_PILLOW_EDGE = '#e0e9f1'  # pillow seam
C_PANEL = '#d3dee8'        # recessed inner panel of the head and foot boards
C_RIM = '#f5f7f9'          # board rims and the rolled rims of the handle holes
C_RAIL = '#eef1f4'         # side rails
C_DECK = '#5a6570'         # steel deck tray under the mattress (slate)
C_FRAME = '#b3bbc2'        # upper frame, lift columns, caster forks (light steel)
C_BASE = '#8a949c'         # lower base frame (mid steel)
C_BUMPER = '#48525b'       # corner bumpers (dark grey)
C_TYRE = '#30353a'         # caster tyres (dark rubber)
C_HUB = '#d4dadd'          # wheel hubs
C_PEDAL = '#d9552c'        # caster brake pedals (orange-red)
C_BOX = '#cdd3d8'          # control box under the frame


def resample_closed(loop2d, n):
    # n points spaced evenly along a closed 2D polyline
    L = np.vstack([loop2d, loop2d[:1]])
    seg = np.linalg.norm(np.diff(L, axis=0), axis=1)
    cum = np.concatenate([[0.0], np.cumsum(seg)])
    tt = np.linspace(0, cum[-1], n, endpoint=False)
    return np.column_stack([np.interp(tt, cum, L[:, k]) for k in range(L.shape[1])])


def arched_board(hw, z0, top_fn, rt, rb, n_arch=49):
    # CCW (x, z) board outline: flat bottom, gently arched top, rounded bottom
    # corners (radius rb) and rounded top corners (radius rt)
    zt = float(top_fn(hw))
    xc = hw - rt
    pts = []
    def qbez(a, p, c, n=9):
        t = np.linspace(0.0, 1.0, n)[:, None]
        return (1 - t) ** 2 * a + 2 * (1 - t) * t * p + t ** 2 * c
    def arc(cx, cz, r, a0, a1, n=9):
        ang = np.linspace(a0, a1, n)
        return np.column_stack([cx + r * np.cos(ang), cz + r * np.sin(ang)])
    pts.append(arc(hw - rb, z0 + rb, rb, -np.pi / 2, 0.0))
    pts.append(qbez(np.array([hw, zt - rt]), np.array([hw, zt]), np.array([xc, top_fn(xc)])))
    xs = np.linspace(xc, -xc, n_arch)[1:-1]
    pts.append(np.column_stack([xs, [top_fn(x) for x in xs]]))
    pts.append(qbez(np.array([-xc, top_fn(-xc)]), np.array([-hw, zt]), np.array([-hw, zt - rt])))
    pts.append(arc(-hw + rb, z0 + rb, rb, np.pi, 1.5 * np.pi))
    return np.vstack(pts)


def moved(part, rot_y, offset):
    # copy of a part rotated about the Y axis and moved by offset
    V, N, C, F = part
    V = np.array(V, float); N = np.array(N, float)
    cy, sy = np.cos(rot_y), np.sin(rot_y)
    def rot(A):
        B = np.empty_like(A)
        B[:, 0] = A[:, 0] * cy + A[:, 2] * sy
        B[:, 1] = A[:, 1]
        B[:, 2] = -A[:, 0] * sy + A[:, 2] * cy
        return B
    return rot(V) + np.array(offset, float), rot(N), C, F


def make_board(hw, z0, top_fn, y_tube, side, rt, rb, holes, rim_r=0.030):
    # head- or foot-board: recessed inner panel with oval handle cut-outs, wrapped
    # in a rounded rim tube (the outer edge of the board). y_tube = the plane of the
    # rim tube centre (= the outer extreme of the bed, +/-1.0 m); side = +1 foot end,
    # -1 head end.
    out2 = arched_board(hw, z0, top_fn, rt, rb)
    ring = np.column_stack([out2[:, 0], np.full(len(out2), y_tube), out2[:, 1]])
    emit(*tube(ring, rim_r, C_RIM, closed=True, n_rad=12))
    y_a, y_b = sorted((y_tube - side * 0.056, y_tube + side * 0.012))
    emit(*panel(out2, holes, y_a, y_b, 0.012, C_PANEL))
    for hp in holes:
        hr = np.column_stack([hp[:, 0], np.full(len(hp), y_tube + side * 0.006), hp[:, 1]])
        emit(*tube(hr, 0.013, C_RIM, closed=True, n_rad=8))


# ---------------------------------------------------------------- soft pillow
def make_pillow(cx, cy, z0, a, c, h, n=3.8, nx=42, ny=30, te=0.016):
    # soft pillow: superellipse plan, puffed top with a thin seam edge, flat bottom
    # fan. It rests on z0 and its top centre reaches z0 + h.
    u = np.linspace(-1, 1, nx); v = np.linspace(-1, 1, ny)
    U, Wm = np.meshgrid(u, v, indexing='xy')
    s_ = np.maximum(np.abs(U), np.abs(Wm))                     # square radius 0..1
    su = np.where(s_ > 0, U / np.maximum(s_, 1e-12), 1.0)
    sv = np.where(s_ > 0, Wm / np.maximum(s_, 1e-12), 0.0)
    den = (np.abs(su / a) ** n + np.abs(sv / c) ** n) ** (1.0 / n)
    rr = s_ / np.maximum(den, 1e-12)
    Xp = cx + rr * su; Yp = cy + rr * sv
    zt = z0 + te + (h - te) * np.clip(1.0 - s_ ** 2.6, 0.0, 1.0) ** 0.6
    Pt3 = np.stack([Xp, Yp, zt], -1)
    dPu = np.gradient(Pt3, axis=1); dPv = np.gradient(Pt3, axis=0)
    Nt = np.cross(dPu, dPv).reshape(-1, 3)
    Nt[Nt[:, 2] < 0] *= -1
    Nt /= np.maximum(np.linalg.norm(Nt, axis=1, keepdims=True), 1e-12)
    ctr, edge = srgb(C_PILLOW), srgb(C_PILLOW_EDGE)
    k = (s_.reshape(-1) ** 4)[:, None]
    Ct = ctr * (1 - k) + edge * k
    Pt = Pt3.reshape(-1, 3)
    per = [(0, i) for i in range(nx)] + [(j, nx - 1) for j in range(1, ny)] + \
          [(ny - 1, i) for i in range(nx - 2, -1, -1)] + [(j, 0) for j in range(ny - 2, 0, -1)]
    nper = len(per)
    tindex = [j * nx + i for j, i in per]
    Pb = np.column_stack([Pt[tindex, 0], Pt[tindex, 1], np.full(nper, z0)])
    P = np.vstack([Pt, Pb, [[cx, cy, z0]]])
    N = np.vstack([Nt, np.tile([0.0, 0.0, -1.0], (nper + 1, 1))])
    C = np.vstack([Ct, np.tile(edge, (nper + 1, 1))])
    F = []
    def ti(j, i): return j * nx + i
    for j in range(ny - 1):
        for i in range(nx - 1):
            F += [(ti(j, i), ti(j, i + 1), ti(j + 1, i)), (ti(j, i + 1), ti(j + 1, i + 1), ti(j + 1, i))]
    nb = ny * nx
    bc = nb + nper
    for q in range(nper):
        q2 = (q + 1) % nper
        a0, a1, b0, b1 = tindex[q], tindex[q2], nb + q, nb + q2
        F += [(a0, b0, b1), (a0, b1, a1), (b0, bc, b1)]
    F = np.asarray(F, np.int64)
    return P, N, C, orient(P, N, F)


# ================================================================ the bed
# Frame: X = width, Y = length (headboard at -Y), Z = up, floor at Z = 0.

# ---- mattress: pale cushion under a white sheet, raised head cushion, pillow
mattress = emit(*rounded_box((0.0, 0.0, 0.616), (0.45, 0.94, 0.066), 0.032, C_SHEET_SIDE, ni=1, ne=3))
sheet = emit(*rounded_box((0.0, 0.0, 0.684), (0.4515, 0.9415, 0.006), 0.006, C_SHEET, ni=1, ne=3))
raised = emit(*rounded_box((0.0, -0.525, 0.703), (0.442, 0.415, 0.027), 0.024, C_SHEET_SIDE, ni=1, ne=3))
raised_sheet = emit(*rounded_box((0.0, -0.525, 0.737), (0.445, 0.417, 0.013), 0.013, C_SHEET, ni=1, ne=3))
pillow = emit(*make_pillow(-0.005, -0.70, 0.750, 0.335, 0.215, 0.098))

# ---- headboard and footboard: recessed pale panel, rolled white rim, oval handles
make_board(0.50, 0.50, lambda x: 0.95 - 0.155 * x * x, -1.0, -1.0, 0.045, 0.030,
           [ellipse(-0.30, 0.795, 0.10, 0.040, 32), ellipse(0.30, 0.795, 0.10, 0.040, 32)])
make_board(0.50, 0.44, lambda x: 0.875 - 0.19 * x * x, 1.0, 1.0, 0.045, 0.030,
           [ellipse(-0.30, 0.735, 0.095, 0.037, 32), ellipse(0.30, 0.735, 0.095, 0.037, 32)])

# ---- side rails (both sides, raised): cradle loop on two deck arms + 3 spindles
loop2d = round_polygon([(-0.765, 0.590), (-0.205, 0.590), (-0.065, 0.765), (-0.165, 0.885),
                        (-0.815, 0.885), (-0.925, 0.765)], [0.04, 0.04, 0.05, 0.05, 0.05, 0.05], seg=5)
for sx in (-1.0, 1.0):
    rx = sx * 0.552
    ring = resample_closed(loop2d, 90)
    emit(*tube(np.column_stack([np.full(len(ring), rx), ring[:, 0], ring[:, 1]]), 0.017, C_RAIL, closed=True, n_rad=10))
    for sy in (-0.675, -0.475, -0.285):
        emit(*tube(np.array([[rx, sy, 0.590], [rx, sy, 0.885]]), 0.011, C_RAIL, n_rad=8))
    for sy in (-0.72, -0.25):
        emit(*tube(np.array([[sx * 0.45, sy, 0.527], [rx, sy, 0.596]]), 0.016, C_FRAME, n_rad=8))

# ---- steel deck tray under the mattress
emit(*rounded_box((0.0, 0.0, 0.526), (0.462, 0.955, 0.0225), 0.012, C_DECK, ni=1, ne=2))

# ---- upper frame: two box side rails and three cross members
for sx in (-1.0, 1.0):
    emit(*rounded_box((sx * 0.435, 0.0, 0.470), (0.035, 0.975, 0.036), 0.012, C_FRAME, ni=1, ne=2))
for sy in (-0.78, 0.10, 0.80):
    emit(*rounded_box((0.0, sy, 0.468), (0.435, 0.032, 0.030), 0.010, C_FRAME, ni=1, ne=1))

# ---- four lift columns and the control box between them
for sx in (-1.0, 1.0):
    for sy in (-0.62, 0.62):
        emit(*rounded_box((sx * 0.30, sy, 0.325), (0.040, 0.050, 0.115), 0.014, C_FRAME, ni=1, ne=1))
emit(*rounded_box((0.0, 0.04, 0.345), (0.155, 0.27, 0.068), 0.018, C_BOX, ni=1, ne=2))

# ---- lower base frame with dark corner bumpers
for s_ in (-1.0, 1.0):
    emit(*rounded_box((s_ * 0.395, 0.0, 0.195), (0.032, 0.866, 0.034), 0.012, C_BASE, ni=1, ne=2))
    emit(*rounded_box((0.0, s_ * 0.868, 0.195), (0.393, 0.032, 0.034), 0.012, C_BASE, ni=1, ne=2))
for sx in (-1.0, 1.0):
    for sy in (-1.0, 1.0):
        emit(*rounded_box((sx * 0.395, sy * 0.868, 0.195), (0.050, 0.050, 0.046), 0.030, C_BUMPER, ni=1, ne=2))

# ---- casters: swivel stem, fork, dark tyre, light hub, orange brake pedal
for sx in (-1.0, 1.0):
    for sy in (-1.0, 1.0):
        cx, cy = sx * 0.395, sy * 0.845
        emit(*tube(np.array([[cx, cy, 0.205], [cx, cy, 0.152]]), 0.019, C_FRAME, n_rad=8))
        emit(*rounded_box((cx, cy, 0.152), (0.054, 0.030, 0.012), 0.008, C_FRAME, ni=1, ne=1))
        for px in (-1.0, 1.0):
            emit(*rounded_box((cx + px * 0.040, cy, 0.108), (0.007, 0.024, 0.042), 0.005, C_FRAME, ni=1, ne=1))
        emit(*round_cyl_x((cx, cy, 0.072), 0.072, 0.046, C_TYRE, rim=0.014, n=28))
        emit(*round_cyl_x((cx, cy, 0.072), 0.024, 0.054, C_HUB, rim=0.007, n=16))
        emit(*moved(rounded_box((0.0, 0.0, 0.0), (0.034, 0.026, 0.008), 0.006, C_PEDAL, ni=1, ne=1),
                    -0.32 * sx, (cx + sx * 0.052, cy, 0.104)))

# ================================================================ finish
V = np.vstack([p[0] for p in PARTS]); N = np.vstack([p[1] for p in PARTS]); C = np.vstack([p[2] for p in PARTS])
F = np.vstack([p[3] for p in PARTS])
N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)
# drop degenerate triangles
a, b, c = V[F[:, 0]], V[F[:, 1]], V[F[:, 2]]
ok = np.linalg.norm(np.cross(b - a, c - a), axis=1) > 1e-12
F = F[ok]

from scipy.spatial import cKDTree


def topology(Vp, Fp, tol=1e-6):
    """(open edges, edges with >2 faces, edges used twice in the same direction)
    after merging vertices closer than tol. All three must be 0 for a clean,
    consistently wound closed surface."""
    n = len(Vp)
    parent = np.arange(n)

    def find(a):
        while parent[a] != a:
            parent[a] = parent[parent[a]]; a = parent[a]
        return a
    for i, j in cKDTree(Vp).query_pairs(tol):
        ri, rj = find(i), find(j)
        if ri != rj:
            parent[ri] = rj
    root = np.array([find(i) for i in range(n)])
    Fw = root[Fp]
    e = np.sort(np.vstack([Fw[:, [0, 1]], Fw[:, [1, 2]], Fw[:, [2, 0]]]), axis=1)
    e = e[e[:, 0] != e[:, 1]]
    _, c = np.unique(e, axis=0, return_counts=True)
    de = np.vstack([Fw[:, [0, 1]], Fw[:, [1, 2]], Fw[:, [2, 0]]])
    de = de[de[:, 0] != de[:, 1]]
    _, dc = np.unique(de[:, 0].astype(np.int64) * n + de[:, 1], return_counts=True)
    return int((c == 1).sum()), int((c > 2).sum()), int((dc > 1).sum())


# ---- contract with dist/custom-models.js: the sim turns the bed so Y becomes
# world Z, scales it to 2.06 m length and puts the patient on these heights
# (P_PIVOT.y = 0.69, P_SUPINE.y = 0.851, head on the pillow top 0.848).
assert abs(V[:, 2].min()) < 1e-6, 'casters must touch the floor (z = 0)'
assert abs(V[:, 2].max() - 0.98) < 1e-3, 'bed height must stay 0.98 m'
assert abs(V[:, 1].min() + 1.03) < 1e-6 and abs(V[:, 1].max() - 1.03) < 1e-6, 'bed length must stay 2.06 m'
assert abs(sheet[0][:, 2].max() - 0.69) < 1e-6, 'mattress top must stay at 0.69 m'
assert abs(raised_sheet[0][:, 2].max() - 0.75) < 1e-6, 'raised head section top must stay at 0.75 m'
assert abs(raised[0][:, 1].max() + 0.11) < 1e-6, 'raised head section must end at y = -0.11 m'
assert abs(pillow[0][:, 2].max() - 0.848) < 1e-3, 'pillow top must stay at 0.848 m'

# ---- every part must be a closed, consistently wound surface on its own
base = 0
for pi, (Vp, Np, Cp, Fp) in enumerate(PARTS):
    Fl = Fp - base; base += len(Vp)
    assert Fl.min() >= 0 and Fl.max() < len(Vp), ('bad face index in part', pi)
    tri = Vp[Fl]
    area = np.linalg.norm(np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]), axis=1)
    st = topology(Vp, Fl[area > 1e-12])
    if st != (0, 0, 0):
        raise RuntimeError(f'part {pi} is not a clean closed surface: open/nonmanifold/same-dir = {st}')
print('parts checked: %d of %d closed, straight-wound' % (len(PARTS), len(PARTS)))

write_glb(OUT, V, N, C, F)
print('wrote', OUT, 'verts', len(V), 'tris', len(F), 'bbox', np.round(V.min(0), 3), np.round(V.max(0), 3))
st = topology(V, F)
print('whole bed: open edges', st[0], '>2-face edges', st[1], 'same-direction edges', st[2], 'size KB:', os.path.getsize(OUT) // 1024)
assert st == (0, 0, 0), 'the whole bed mesh must be closed and consistently wound'
