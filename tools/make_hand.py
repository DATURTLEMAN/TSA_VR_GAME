"""Build dist/models/hand.glb from the supplied hand scan (models-in/hand.ply).

The scan is a Gaussian-splat PLY of a blue-gloved right hand with a rolled cuff
and a wrinkled sleeve. This script rebuilds it as a smooth, closed triangle mesh
(the same pipeline as tools/ply2glb.py, with normals oriented consistently so
the cuff and sleeve stay whole), caps the open sleeve end, copies the splat
colours, and places the hand in the holder frame used by artifact-highlight.js:

  +X = right (thumb side), +Y = up (palm faces +Y),
  -Z = fingers point away from the player, +Z = sleeve back toward the player.
The palm surface sits at y = PALM_TOP so the held tool floats just above it.
The scan's four fingers touch each other, so the rebuilt surface merges them
into one mitten-like block; split_fingers() cuts that block off at the
knuckles, closes the opening with a rounded, forward-bulging knuckle front
(with a bump for every finger root) and builds four clearly separated fingers
on it (the thumb, palm and sleeve stay as scanned).

Run:  python3 tools/make_hand.py [out.glb]
Needs: numpy, scipy, open3d, trimesh, shapely (same packages as tools/ply2glb.py)
"""
import os, sys, time
import numpy as np
import open3d as o3d
from scipy.spatial import cKDTree
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, HERE)
import ply2glb as PL

SRC = os.path.join(ROOT, 'models-in', 'hand.ply')
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'dist', 'models', 'hand.glb')

# holder-frame placement of the palm (tool floats at (0, 0.004..0.01, -0.05))
PALM_TOP = -0.030         # Y of the palm surface under the floating tool
TOOL_Z = -0.050           # Z of the floating tool above the palm
SCALE = 0.42              # scan is ~1 m long -> hand + sleeve ~0.42 m
PALM_Z = 0.220            # scan Z (fingers +Z) that sits under the tool
DEPTH = 10                # Poisson octree depth
TARGET_TRIS = 34000       # final triangle budget


def boundary_loops(F):
    """Open boundary loops of a face list as ordered vertex index lists."""
    E = np.vstack([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]])
    key = np.sort(E, axis=1)
    _, inv, cnt = np.unique(key, axis=0, return_inverse=True, return_counts=True)
    be = E[cnt[inv] == 1]
    nxt = {}
    for a, b in be:
        nxt.setdefault(int(a), []).append(int(b))
    used = set()
    loops = []
    for start in list(nxt):
        if start in used:
            continue
        loop = [start]
        used.add(start)
        cur = start
        while True:
            cand = [b for b in nxt.get(cur, []) if b not in used]
            if not cand:
                break
            cur = cand[0]
            used.add(cur)
            loop.append(cur)
        if len(loop) >= 3:
            loops.append(loop)
    return loops


def cap_boundary_loops(V, F, recess_z=-999.0, recess=0.012):
    """Close every open boundary loop with a triangle fan to its centre.

    The scan ends at the open sleeve mouth. Faces are wound so each new triangle
    continues the winding of the boundary edge it closes; the sleeve-mouth centre
    is pushed into the sleeve a little so the end looks like a closed tube.
    """
    newV = [p for p in V]
    newF = [f for f in F]
    loops = 0
    for loop in boundary_loops(F):
        P = V[loop]
        c = P.mean(axis=0)
        if c[2] < recess_z:
            c[2] += recess
        ci = len(newV)
        newV.append(c)
        n = len(loop)
        for i in range(n):
            a = loop[i]
            b = loop[(i + 1) % n]
            # the existing face uses a -> b, so the cap uses b -> a -> centre
            newF.append([b, a, ci])
        loops += 1
    return np.array(newV), np.array(newF, dtype=np.int64), loops


# ---- finger split -------------------------------------------------------------
# The scan's four fingers lie against each other, so the surface rebuild closes
# the gaps between them into one mitten-like block.  The block is cut off at
# the knuckles (holder frame) and four separate fingers are mounted on the palm
# with real gaps between them.  The thumb, palm and sleeve stay as scanned.
FINGER_X1 = 0.042             # thumb-side X limit of the fused finger block that is cut off
CUT_Z = -0.050                # knuckle cut line on the palm side
CUT_Y = -0.052                # below this Y the cut recedes toward the wrist
CUT_SLOPE = 0.80              # ... with this slope (rounded palm heel)
CAP_COL = np.array([0.005, 0.52, 0.76])       # knuckle cap colour (glove blue, shaded)
GLV_LOW = np.array([0.000, 0.50, 0.74])       # glove colour on the finger underside
GLV_HIGH = np.array([0.055, 0.665, 0.875])    # glove colour on the finger top

# rounded palm front (see round_knuckle_cap): forward bulge of the dome, ring count,
# and the small knuckle bumps that sit on it under the finger roots
KNUCKLE_BULGE = 0.024
KNUCKLE_RINGS = 8
KNUCKLE_BUMP = 0.005
KNUCKLE_BUMP_X = 0.0095
KNUCKLE_BUMP_Y = 0.011
KNUCKLE_BUMP_Z = -0.058
# knuckle flare of each finger near its root (widest a little in front of the palm)
F_KNUCKLE_AMP = 0.10
F_KNUCKLE_T = 0.30
F_KNUCKLE_SIG = 0.17

# Little, ring, middle, index finger.  Each starts inside the palm at (xc, yb, zb),
# runs L long toward -Z while curving up from th0 to th1 degrees, drifts dx in X
# toward the tip and tapers from radius (rx0, ry0) to (rx1, ry1).  The roots fan
# out toward the tips so the gaps between the fingers stay clearly visible.
FINGERS = [
    # xc       dx_tip   zb      yb      L      rx0     ry0     rx1     ry1     th0   th1
    (-0.0695, -0.0045, -0.043, -0.043, 0.079, 0.0098, 0.0116, 0.0078, 0.0082, 31.0, 42.0),
    (-0.0405, -0.0010, -0.041, -0.043, 0.110, 0.0102, 0.0120, 0.0084, 0.0086, 26.0, 39.0),
    (-0.0110, +0.0025, -0.044, -0.046, 0.125, 0.0108, 0.0126, 0.0088, 0.0090, 27.0, 39.0),
    (+0.0190, +0.0060, -0.044, -0.046, 0.120, 0.0102, 0.0122, 0.0086, 0.0088, 23.0, 33.0),
]


def vertex_normals(V, F):
    """Area-weighted vertex normals (same convention as open3d)."""
    fn = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])
    N = np.zeros_like(V)
    for k in range(3):
        np.add.at(N, F[:, k], fn)
    ln = np.linalg.norm(N, axis=1)
    ln[ln == 0] = 1.0
    return N / ln[:, None]


def make_finger(xc0, dx_tip, zb, yb, L, rx0, ry0, rx1, ry1, th0, th1, n_seg=14, n_rad=24, n_tip=8):
    """One curved, tapered, knuckle-flared, round-tipped finger (closed tube)."""
    ts = np.linspace(0.0, 1.0, n_seg + 1)
    th = np.radians(th0 + (th1 - th0) * ts)
    ds = L / n_seg
    cen = np.zeros((n_seg + 1, 3))
    cen[0] = (xc0, yb, zb)
    for i in range(n_seg):
        tm = 0.5 * (th[i] + th[i + 1])
        cen[i + 1] = cen[i] + ds * np.array([0.0, np.sin(tm), -np.cos(tm)])
    ph = np.linspace(0.0, 2.0 * np.pi, n_rad, endpoint=False)
    verts, cols, rings = [], [], []

    def add_ring(c, theta, rx, ry, t):
        r = np.stack([c[0] + rx * np.cos(ph),
                      c[1] + ry * np.sin(ph) * np.cos(theta),
                      c[2] + ry * np.sin(ph) * np.sin(theta)], axis=1)
        b = 0.5 + 0.5 * np.sin(ph)                      # 1 top .. 0 underside
        col = GLV_LOW[None, :] + (GLV_HIGH - GLV_LOW)[None, :] * b[:, None]
        col *= 0.86 + 0.14 * min(1.0, t / 0.22)              # soft shadow at the base
        rings.append(len(verts) * n_rad)
        verts.append(r)
        cols.append(col)

    for i in range(n_seg + 1):
        t = ts[i] ** 1.5
        kn = 1.0 + F_KNUCKLE_AMP * np.exp(-((ts[i] - F_KNUCKLE_T) / F_KNUCKLE_SIG) ** 2)
        add_ring(cen[i], th[i], (rx0 + (rx1 - rx0) * t) * kn, (ry0 + (ry1 - ry0) * t) * kn, ts[i])
        verts[-1][:, 0] += dx_tip * ts[i] ** 1.8
    # rounded tip: half-ellipsoid cap along the last tangent
    te = th[-1]
    T = np.array([0.0, np.sin(te), -np.cos(te)])
    rtip = 0.5 * (rx1 + ry1)
    for j in range(1, n_tip):
        a = (j / n_tip) * (0.5 * np.pi)
        add_ring(cen[-1] + T * rtip * np.sin(a), te, rx1 * np.cos(a), ry1 * np.cos(a), 1.0)
        verts[-1][:, 0] += dx_tip
    col_mid = 0.5 * (GLV_LOW + GLV_HIGH)
    tip_pole = cen[-1] + T * rtip + np.array([dx_tip, 0.0, 0.0])
    base_pole = cen[0] - np.array([0.0, np.sin(th[0]), -np.cos(th[0])]) * 0.003
    allv = np.vstack(verts + [tip_pole[None, :], base_pole[None, :]])
    allc = np.vstack(cols + [col_mid[None, :], col_mid[None, :]])
    npole = len(allv) - 2
    nbase = len(allv) - 1
    faces = []
    nr = len(rings)
    for k in range(nr - 1):
        a0, b0 = rings[k], rings[k + 1]
        for j in range(n_rad):
            a = a0 + j; b = a0 + (j + 1) % n_rad
            c = b0 + (j + 1) % n_rad; d = b0 + j
            faces.append([a, b, c]); faces.append([a, c, d])
    last = rings[-1]
    for j in range(n_rad):
        faces.append([last + j, last + (j + 1) % n_rad, npole])
    first = rings[0]
    for j in range(n_rad):
        faces.append([first + (j + 1) % n_rad, first + j, nbase])
    F = np.array(faces, dtype=np.int64)
    # make the winding outward (positive signed volume)
    vol = float(np.einsum('ij,ij->i', allv[F[:, 0]], np.cross(allv[F[:, 1]], allv[F[:, 2]])).sum())
    if vol < 0:
        F = F[:, [0, 2, 1]]
    return allv, F, allc


def flat_cap_loop(V, C, F, loop, col):
    """Close one boundary loop with a triangle fan (used for small leftover loops)."""
    P = V[loop]
    ci = len(V)
    n = len(loop)
    newF = np.array([[loop[(i + 1) % n], loop[i], ci] for i in range(n)], dtype=np.int64)
    return (np.vstack([V, P.mean(axis=0)[None, :]]), np.vstack([C, col[None, :]]), np.vstack([F, newF]))


def round_knuckle_cap(V, C, F, loop, fingers):
    """Close the knuckle opening with a rounded palm front that bulges forward (-Z).

    A flat fan over the cut loop reads as a ledge from the fingertip side.  Here the
    loop is closed with a dome instead: at the rim it leaves the palm surface along
    the finger direction (so the top, sides and underside blend smoothly into the
    scan) and it swells forward like a rounded knuckle ridge, with one bump under
    each finger root.  The bulge is smaller on the palm side than on the back of the
    hand, so the fingers sit on the front of the palm instead of on a cushion.
    Colours blend from the scan rim colour into the glove colour.  Returns V, C, F.
    """
    P = V[loop].copy()
    for _ in range(3):                      # smooth the rim shape for the inner rings
        P = 0.45 * P + 0.55 * 0.5 * (np.roll(P, 1, axis=0) + np.roll(P, -1, axis=0))
    n = len(loop)
    c = P.mean(axis=0)
    zc = float(c[2])
    y_palm, y_back = float(P[:, 1].max()), float(P[:, 1].min())
    hy = max(y_palm - y_back, 1e-6)
    kx = np.array([f[0] for f in fingers])
    rim_c = C[loop]
    mean_c = rim_c.mean(axis=0)
    newV, newC, newF = [], [], []
    rings = [list(loop)]

    def bulge_at(y):      # bigger on the back-of-hand knuckles than on the palm side
        u = float(np.clip((y - y_back) / hy, 0.0, 1.0))
        return KNUCKLE_BULGE * (0.30 + 0.70 * np.exp(-((u - 0.47) / 0.36) ** 2))

    for k in range(1, KNUCKLE_RINGS):
        phi = (k / KNUCKLE_RINGS) * (np.pi / 2)
        rr, dep = float(np.cos(phi)), float(np.sin(phi))
        idx = []
        for i in range(n):
            p = P[i]
            x = c[0] + rr * (p[0] - c[0])
            y = c[1] + rr * (p[1] - c[1])
            u = float(np.clip((y - y_back) / hy, 0.0, 1.0))
            z = zc + rr * (p[2] - zc) - dep * bulge_at(y)
            w = np.exp(-(((x - kx) ** 2) / (2 * KNUCKLE_BUMP_X ** 2) +
                         ((y - KNUCKLE_BUMP_Z) ** 2) / (2 * KNUCKLE_BUMP_Y ** 2))).sum()
            z -= KNUCKLE_BUMP * dep * rr * min(w, 1.5)
            newV.append((x, y, z))
            col = mean_c * (0.86 + 0.22 * dep) * (0.92 + 0.12 * u)
            newC.append(rim_c[i] * (1.0 - dep) + col * dep)
            idx.append(len(V) + len(newV) - 1)
        rings.append(idx)
    newV.append((c[0], c[1], zc - bulge_at(c[1])))
    newC.append(mean_c * 1.06)
    ci = len(V) + len(newV) - 1
    for k in range(len(rings) - 1):
        A, B = rings[k], rings[k + 1]
        for i in range(n):
            a, b = A[i], A[(i + 1) % n]
            d, e = B[i], B[(i + 1) % n]
            newF.append((b, a, d))
            newF.append((b, d, e))
    last = rings[-1]
    for i in range(n):
        newF.append((last[(i + 1) % n], last[i], ci))
    return (np.vstack([V, np.array(newV)]), np.vstack([C, np.array(newC)]),
            np.vstack([F, np.array(newF, dtype=np.int64)]))


def split_fingers(V, C, F):
    """Cut the fused scan fingers off and mount four separated fingers on the palm.

    The scan fingers are cut away with the knuckle surface z = CUT_Z (plus a
    backward slope below CUT_Y) in the holder frame, x < FINGER_X1.  Triangles
    that cross the surface are split exactly on it, so the knuckle edge is clean.
    The opening is closed with a rounded knuckle front, then the four new fingers
    are added.  The thumb, palm and sleeve stay as scanned.
    """
    V = np.asarray(V, dtype=np.float64); C = np.asarray(C, dtype=np.float64)
    zcut = CUT_Z + np.maximum(0.0, CUT_Y - V[:, 1]) * CUT_SLOPE
    s = V[:, 2] - zcut
    s = np.where(V[:, 0] < FINGER_X1, s, np.maximum(s, 0.01))   # thumb side is never cut
    newV = [p for p in V]; newC = [p for p in C]
    edge_v = {}

    def cut_point(i, j):
        key = (i, j) if i < j else (j, i)
        if key in edge_v:
            return edge_v[key]
        a, b = key
        t = s[a] / (s[a] - s[b])
        if t <= 0.0:
            edge_v[key] = a
            return a
        if t >= 1.0:
            edge_v[key] = b
            return b
        newV.append(V[a] + t * (V[b] - V[a]))
        newC.append(C[a] + t * (C[b] - C[a]))
        edge_v[key] = len(newV) - 1
        return edge_v[key]

    out = []
    ncut = 0
    for tri in F:
        i0, i1, i2 = int(tri[0]), int(tri[1]), int(tri[2])
        ks = (s[i0] >= 0.0, s[i1] >= 0.0, s[i2] >= 0.0)
        nk = int(ks[0]) + int(ks[1]) + int(ks[2])
        if nk == 3:
            out.append((i0, i1, i2))
            continue
        ncut += 1
        if nk == 0:
            continue
        tri3 = (i0, i1, i2)
        if nk == 1:
            k = ks.index(True)
            a = tri3[k]; b = tri3[(k + 1) % 3]; c = tri3[(k + 2) % 3]
            out.append((a, cut_point(a, b), cut_point(a, c)))
        else:
            k = ks.index(False)
            c = tri3[k]; a = tri3[(k + 1) % 3]; b = tri3[(k + 2) % 3]
            bc = cut_point(b, c); ac = cut_point(a, c)
            out.append((a, b, bc)); out.append((a, bc, ac))
    V2 = np.array(newV); C2 = np.array(newC); F2 = np.array(out, dtype=np.int64)
    # close the knuckle opening with a rounded palm front (small leftover loops keep
    # a flat fan)
    ncap = 0
    for lp in boundary_loops(F2):
        P = V2[lp]
        ext = P.max(axis=0) - P.min(axis=0)
        if len(lp) >= 24 and ext[0] > 0.03 and ext[1] > 0.02:
            V2, C2, F2 = round_knuckle_cap(V2, C2, F2, lp, FINGERS)
        else:
            V2, C2, F2 = flat_cap_loop(V2, C2, F2, lp, CAP_COL)
        ncap += 1
    # mount the new fingers
    for p in FINGERS:
        vf, ff, cf = make_finger(*p)
        off = len(V2)
        V2 = np.vstack([V2, vf]); C2 = np.vstack([C2, cf]); F2 = np.vstack([F2, ff + off])
    # drop vertices left over from the removed scan fingers
    used = np.unique(F2)
    remap = -np.ones(len(V2), dtype=np.int64)
    remap[used] = np.arange(len(used))
    print('finger split:', ncut, 'scan tris cut, capped', ncap, 'loops, total verts', len(used), 'tris', len(F2))
    return V2[used], C2[used], remap[F2]


def build():
    t0 = time.time()
    s = PL.load_splats(SRC)
    op = 1.0 / (1.0 + np.exp(-s['opacity']))
    keep = op > 0.10
    pts = np.stack([s['x'], s['y'], s['z']], axis=1)[keep]
    col = np.stack([s['dc0'], s['dc1'], s['dc2']], axis=1)[keep]
    rgb = np.clip(0.5 + PL.SH_C0 * col, 0.0, 1.0)
    sc = np.exp(np.stack([s['s0'], s['s1'], s['s2']], axis=1)[keep])
    R = PL.quat_to_mat(s['r0'][keep], s['r1'][keep], s['r2'][keep], s['r3'][keep])
    k = np.argmin(sc, axis=1)
    nrm = R[np.arange(len(pts)), :, k]
    ln = np.linalg.norm(nrm, axis=1)
    ln[ln == 0] = 1
    nrm /= ln[:, None]
    ctr = pts.mean(axis=0)
    flip = np.einsum('ij,ij->i', nrm, pts - ctr) < 0
    nrm[flip] *= -1

    pcd = o3d.geometry.PointCloud()
    pcd.points = o3d.utility.Vector3dVector(pts)
    pcd.normals = o3d.utility.Vector3dVector(nrm)
    pcd.colors = o3d.utility.Vector3dVector(rgb)
    # the splat normals point every which way in the sleeve folds; make them
    # consistent over the surface before Poisson so the cuff stays closed
    pcd.orient_normals_consistent_tangent_plane(30)
    _, ind = pcd.remove_statistical_outlier(nb_neighbors=16, std_ratio=3.0)
    if len(ind) > 100:
        pcd = pcd.select_by_index(ind)
    pts = np.asarray(pcd.points)
    rgb = np.asarray(pcd.colors)
    print('splats kept', len(pts))

    mesh, dens = o3d.geometry.TriangleMesh.create_from_point_cloud_poisson(pcd, depth=DEPTH, scale=1.15, linear_fit=True)
    dens = np.asarray(dens)
    mesh.remove_vertices_by_mask(dens < np.quantile(dens, 0.02))
    tree0 = cKDTree(pts)
    dd, _ = tree0.query(np.asarray(mesh.vertices), k=1)
    spacing = float(np.median(tree0.query(pts, k=2)[0][:, 1]))
    vm = dd > 3.0 * spacing
    if vm.any() and not vm.all():
        mesh.remove_vertices_by_mask(vm)
    mesh.remove_degenerate_triangles()
    mesh.remove_duplicated_vertices()
    mesh.remove_unreferenced_vertices()
    V = np.asarray(mesh.vertices)
    F = np.asarray(mesh.triangles)
    nv = len(V)
    A = coo_matrix((np.ones(len(F) * 3), (np.concatenate([F[:, 0], F[:, 1], F[:, 2]]),
                                           np.concatenate([F[:, 1], F[:, 2], F[:, 0]]))), shape=(nv, nv))
    nc, lab = connected_components(A, directed=False)
    e1 = V[F[:, 1]] - V[F[:, 0]]
    e2 = V[F[:, 2]] - V[F[:, 0]]
    fa = 0.5 * np.linalg.norm(np.cross(e1, e2), axis=1)
    comp_area = np.bincount(lab[F[:, 0]], weights=fa, minlength=nc)
    good = comp_area > comp_area.sum() * 0.004
    F = F[good[lab[F[:, 0]]]]
    used = np.unique(F)
    remap = -np.ones(nv, dtype=np.int64)
    remap[used] = np.arange(len(used))
    F = remap[F]
    V = V[used]
    print('after trim: verts', len(V), 'tris', len(F), f'({time.time() - t0:.1f}s)')

    diag = float(np.linalg.norm(V.max(0) - V.min(0)))
    V, F, nloops, nfilled = PL.fill_boundary_holes(V, F, diag)
    print('hole fill:', nfilled, '/', nloops, 'loops patched')
    mesh = o3d.geometry.TriangleMesh(o3d.utility.Vector3dVector(V), o3d.utility.Vector3iVector(F.astype(np.int32)))
    mesh.remove_degenerate_triangles()
    mesh.remove_unreferenced_vertices()
    mesh = mesh.filter_smooth_taubin(number_of_iterations=25, lambda_filter=0.5, mu=-0.53)
    mesh = mesh.simplify_quadric_decimation(TARGET_TRIS)
    mesh = mesh.filter_smooth_taubin(number_of_iterations=8, lambda_filter=0.5, mu=-0.53)
    mesh.remove_unreferenced_vertices()
    V = np.asarray(mesh.vertices)
    F = np.asarray(mesh.triangles).astype(np.int64)

    # close the sleeve mouth (the scan ends at z ~ -0.49) and the small hole
    # where the little finger meets the palm
    V, F, ncap = cap_boundary_loops(V, F, recess_z=-0.40, recess=0.012)

    mesh = o3d.geometry.TriangleMesh(o3d.utility.Vector3dVector(V), o3d.utility.Vector3iVector(F.astype(np.int32)))
    mesh.remove_degenerate_triangles()
    mesh.remove_duplicated_vertices()
    mesh.remove_unreferenced_vertices()
    V = np.asarray(mesh.vertices)
    F = np.asarray(mesh.triangles)
    print('final mesh verts', len(V), 'tris', len(F), 'capped loops', ncap, f'({time.time() - t0:.1f}s)')

    # ---- colours: gaussian splat average + surface smoothing + shadow removal ----
    tree = cKDTree(pts)
    diag = np.linalg.norm(pts.max(0) - pts.min(0))
    sigma = diag * 0.018
    K = min(24, len(pts))
    dist, nn = tree.query(V, k=K)
    w = np.exp(-(dist / sigma) ** 2)
    ws = w.sum(axis=1, keepdims=True)
    bad = ws[:, 0] < 1e-12
    w[bad] = 0.0
    w[bad, 0] = 1.0
    w /= w.sum(axis=1, keepdims=True)
    C = np.einsum('nk,nkc->nc', w, rgb[nn])

    def mesh_smooth(C, iters=3, lam=0.6):
        n = len(V)
        i = np.concatenate([F[:, 0], F[:, 1], F[:, 2], F[:, 1], F[:, 2], F[:, 0]])
        j = np.concatenate([F[:, 1], F[:, 2], F[:, 0], F[:, 0], F[:, 1], F[:, 2]])
        Am = coo_matrix((np.ones(len(i)), (i, j)), shape=(n, n)).tocsr()
        deg = np.maximum(np.asarray(Am.sum(axis=1)).ravel(), 1)
        for _ in range(iters):
            C = (1 - lam) * C + lam * ((Am @ C) / deg[:, None])
        return C

    C = mesh_smooth(C, 4, 0.65)

    def luma(c):
        return 0.2126 * c[:, 0] + 0.7152 * c[:, 1] + 0.0722 * c[:, 2]

    L = luma(C)
    Cg = mesh_smooth(C.copy(), 12, 0.7)
    Lg = luma(Cg)
    p90 = lambda x: max(np.percentile(x, 90), 1e-4)
    Lg_l = np.power(np.clip(Lg, 1e-4, 1), 0.62)
    Lg_l = Lg_l / p90(Lg_l) * 0.86
    L_l = np.power(np.clip(L, 1e-4, 1), 0.62)
    L_l = L_l / p90(L_l) * 0.86
    L_fin = np.clip(0.75 * Lg_l + 0.25 * L_l, 0, 1)
    hg = PL.rgb_to_hsv(np.clip(Cg, 0, 1))
    hl = PL.rgb_to_hsv(np.clip(C, 0, 1))
    hg[:, 1] = np.clip((hl[:, 1] * 0.7 + hg[:, 1] * 0.55) * 1.15, 0, 1)
    hg[:, 2] = L_fin
    C = np.clip(PL.hsv_to_rgb(hg), 0, 1)
    hsv = PL.rgb_to_hsv(C)
    hsv[:, 1] = np.clip(hsv[:, 1] * 1.15, 0, 1)
    hsv[:, 2] = np.clip((hsv[:, 2] - 0.55) * 1.00 + 0.58, 0, 1)
    C = np.clip(PL.hsv_to_rgb(hsv), 0, 1)

    # ---- level the palm: fit the palm-side surface and turn its normal to straight -Y ----
    cells = []
    for x0 in np.arange(-0.14, 0.10, 0.02):
        for z0 in np.arange(0.04, 0.24, 0.02):
            cm = (V[:, 0] >= x0) & (V[:, 0] < x0 + 0.02) & (V[:, 2] >= z0) & (V[:, 2] < z0 + 0.02) & (V[:, 1] < 0.0)
            if cm.sum() > 4:
                cells.append([x0 + 0.01, np.percentile(V[cm, 1], 8), z0 + 0.01])
    Cc = np.array(cells)
    A = np.column_stack([Cc[:, 0], Cc[:, 2], np.ones(len(Cc))])
    a, b, _ = np.linalg.lstsq(A, Cc[:, 1], rcond=None)[0]
    n_s = np.array([a, -1.0, b])
    n_s /= np.linalg.norm(n_s)                       # palmar outward normal in scan space
    ax = np.array([b, 0.0, -a]); ax /= np.linalg.norm(ax)
    ang = np.arccos(np.clip(-n_s[1], -1.0, 1.0))
    ca, sa = np.cos(ang), np.sin(ang)
    def rot(P):
        return P * ca + np.cross(ax[None, :], P) * sa + ax[None, :] * (P @ ax)[:, None] * (1 - ca)
    V = rot(V)
    print('palm tilt fixed: %.1f deg (normal %.3f %.3f %.3f)' % (np.degrees(ang), n_s[0], n_s[1], n_s[2]))

    # ---- scan -> holder frame: thumb stays +X, palm -Y -> +Y, fingers +Z -> -Z ----
    zr = (V[:, 2] > 0.06) & (V[:, 2] < 0.20)
    px = float(0.5 * (V[zr, 0].min() + V[zr, 0].max()))
    near = (V[:, 2] > 0.16) & (V[:, 2] < 0.25) & (np.abs(V[:, 0] - px) < 0.045) & (V[:, 1] < 0.0)
    y_palm = float(np.percentile(V[near, 1], 8))       # palm surface under the tool
    x = (V[:, 0] - px) * SCALE
    y = -(V[:, 1] - y_palm) * SCALE + PALM_TOP
    z = -(V[:, 2] - PALM_Z) * SCALE + TOOL_Z
    V2 = np.stack([x, y, z], axis=1)
    print('palm x', round(px, 4), 'palm y', round(y_palm, 4))
    print('holder bbox', V2.min(0).round(3), V2.max(0).round(3))

    # ---- separate the fingers (cut the fused scan fingers off, add four new ones) ----
    V2, C, F = split_fingers(V2, C, F)
    E = np.vstack([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]])
    _, cnt = np.unique(np.sort(E, axis=1), axis=0, return_counts=True)
    A = coo_matrix((np.ones(len(F) * 3), (np.concatenate([F[:, 0], F[:, 1], F[:, 2]]),
                                           np.concatenate([F[:, 1], F[:, 2], F[:, 0]]))), shape=(len(V2), len(V2)))
    ncomp, _ = connected_components(A, directed=False)
    print('split check: components', ncomp, 'open edges', int((cnt == 1).sum()))
    if ncomp < 5 or (cnt == 1).any():
        raise RuntimeError('finger split check failed: %d components, %d open edges' % (ncomp, int((cnt == 1).sum())))
    N2 = vertex_normals(V2, F)
    print('final holder bbox', V2.min(0).round(3), V2.max(0).round(3))
    return V2, N2, np.clip(C, 0.0, 1.0).astype('<f4'), F


def main():
    V, N, C, F = build()
    PL.write_glb(OUT, V, N, C, F)
    print('wrote', OUT, os.path.getsize(OUT) // 1024, 'KB, verts', len(V), 'tris', len(F))


if __name__ == '__main__':
    main()
