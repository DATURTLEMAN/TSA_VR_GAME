"""Build dist/models/patient.glb from models-in/person_0 (1).glb.

- reads the HumanMesh scan (mesh 0 of the GLB)
- lays the man supine, head toward -Z, face up, scaled to a realistic 1.75 m
- re-poses him from the slouched standing scan into a relaxed supine pose with
  smooth skin weights (so the neck, shoulders and legs stay round and smooth):
    * neck extended onto the pillow, head lying level on it
    * the arm that hung at his side is laid along the body on the mattress
    * the arm whose hand rests on the belly is kept there, relaxed
    * both legs straightened flat on the mattress, feet relaxed, turned out a bit
- colours him like a real patient: skin, short hair, calm face (brows, lips),
  plain short-sleeved hospital gown (crew neck, hem above the knee), white socks
- adds a pillow under the head
Output vertices are in patient-group local space (origin = bed top centre).
"""
import heapq, json, os, struct, sys
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
SRC = os.path.join(ROOT, 'models-in', 'person_0 (1).glb')
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'dist', 'models', 'patient.glb')

HEIGHT = 1.75            # standing height of the posed patient (metres)
YBED = -0.022            # mattress top in patient-local space (bed top 0.76 world, patient group at y 0.78)
Z_FEET = 0.92            # toe tip, patient-local z (inside the mattress end at 0.96)

# ---------------- GLB io ----------------
def read_glb(path):
    b = open(path, 'rb').read()
    jl = struct.unpack_from('<I', b, 12)[0]
    j = json.loads(b[20:20 + jl]); bs = 20 + jl + 8
    def acc(i):
        a = j['accessors'][i]; bv = j['bufferViews'][a['bufferView']]
        comps = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]
        dt = {5126: '<f4', 5125: '<u4', 5123: '<u2', 5121: 'u1'}[a['componentType']]
        off = bs + bv.get('byteOffset', 0) + a.get('byteOffset', 0)
        arr = np.frombuffer(b, dtype=dt, count=a['count'] * comps, offset=off)
        return arr.reshape(a['count'], comps).copy() if comps > 1 else arr.copy()
    return j, acc

def write_glb(path, verts, normals, colors, faces, name='mesh'):
    v = np.asarray(verts, '<f4'); nrm = np.asarray(normals, '<f4'); col = np.asarray(colors, '<f4')
    idx = np.asarray(faces, '<u4').reshape(-1)
    def pad4(b): return b + b'\x00' * ((4 - len(b) % 4) % 4)
    bv, bn, bc, bi = pad4(v.tobytes()), pad4(nrm.tobytes()), pad4(col.tobytes()), pad4(idx.tobytes())
    blob = bv + bn + bc + bi
    o_v, o_n, o_c, o_i = 0, len(bv), len(bv) + len(bn), len(bv) + len(bn) + len(bc)
    gltf = {
        'asset': {'version': '2.0', 'generator': 'patient-prep'},
        'scene': 0, 'scenes': [{'nodes': [0]}], 'nodes': [{'mesh': 0, 'name': name}],
        'meshes': [{'name': name, 'primitives': [{'attributes': {'POSITION': 0, 'NORMAL': 1, 'COLOR_0': 2}, 'indices': 3, 'material': 0, 'mode': 4}]}],
        'materials': [{'name': 'vertexColor', 'doubleSided': True, 'pbrMetallicRoughness': {'baseColorFactor': [1, 1, 1, 1], 'metallicFactor': 0.0, 'roughnessFactor': 0.8}}],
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

def srgb(hexstr):
    h = hexstr.lstrip('#')
    c = np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)], float) / 255.0
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)

def sstep(x, e0, e1):
    t = np.clip((x - e0) / (e1 - e0), 0.0, 1.0)
    return t * t * (3 - 2 * t)

def Rx(a):
    c, s = np.cos(a), np.sin(a)
    return np.array([[1.0, 0, 0], [0, c, -s], [0, s, c]])

def Rz(a):
    c, s = np.cos(a), np.sin(a)
    return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1.0]])

def rot_between(a, b):
    """Smallest rotation matrix taking direction a to direction b."""
    a = np.asarray(a, float); b = np.asarray(b, float)
    a = a / np.linalg.norm(a); b = b / np.linalg.norm(b)
    v = np.cross(a, b); c = float(a @ b)
    nv = np.linalg.norm(v)
    if nv < 1e-9:
        return np.eye(3) if c > 0 else np.diag([1.0, -1.0, -1.0])
    vx = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    return np.eye(3) + vx + vx @ vx * (1.0 / (1.0 + c))

# ---------------- extract & align ----------------
def load_human():
    j, acc = read_glb(SRC)
    nodes = j['nodes']
    def mat(n):
        return np.array(n['matrix'], dtype=np.float64).reshape(4, 4).T if 'matrix' in n else np.eye(4)
    hnode = next(i for i, n in enumerate(nodes) if n.get('mesh') == 0)
    parent = {}
    for i, n in enumerate(nodes):
        for c in n.get('children', []):
            parent[c] = i
    M = np.eye(4); cur = hnode
    while cur is not None:
        M = mat(nodes[cur]) @ M; cur = parent.get(cur)
    pos = acc(0).astype(np.float64); nrm = acc(1).astype(np.float64); idx = acc(2).astype(np.int64).reshape(-1, 3)
    V = (M[:3, :3] @ pos.T).T + M[:3, 3]
    N = (M[:3, :3] @ nrm.T).T
    # principal frame: +Z = head -> feet, +Y = front (face side), +X = left/right
    # (eigh picks this sign for the scan; the face ends up toward +Y, checked below)
    ctr = V.mean(0)
    w, vec = np.linalg.eigh(np.cov((V - ctr).T)); o = np.argsort(w)[::-1]
    ez = vec[:, o[0]]; ey = vec[:, o[2]]
    ex = np.cross(ey, ez); ex /= np.linalg.norm(ex); ey = np.cross(ez, ex)
    R = np.stack([ex, ey, ez], 0)
    return (V - ctr) @ R.T, N @ R.T, idx

V0, N0, F = load_human()
n = len(V0)
X, Y, Z = V0[:, 0], V0[:, 1], V0[:, 2]
print('aligned bbox', V0.min(0).round(3), V0.max(0).round(3))
assert Y[Z < -0.45].max() > 0.10, 'face is not toward +Y in the aligned frame'
assert Z[np.argmin(Z)] < -0.6 and Z[np.argmax(Z)] > 0.9, 'unexpected head/feet direction'

# ---------------- mesh graph & geodesic regions ----------------
E = np.vstack([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]])
_ad = np.linalg.norm(V0[E[:, 0]] - V0[E[:, 1]], axis=1)
# Edge weights add up over every triangle side (the same as the sparse sum this table
# replaces), so the geodesic regions and weights stay as they were.
_wsum = {}
for _a, _b, _d in zip(E[:, 0].tolist(), E[:, 1].tolist(), _ad.tolist()):
    _k = (_a, _b) if _a < _b else (_b, _a)
    _wsum[_k] = _wsum.get(_k, 0.0) + _d
_adj = [[] for _ in range(n)]
for (_a, _b), _d in _wsum.items():
    _adj[_a].append((_b, _d)); _adj[_b].append((_a, _d))
def dijkstra(_g, indices, min_only=True):
    """Shortest edge distance from a set of seed vertices (multi-source Dijkstra)."""
    dist = np.full(n, np.inf)
    heap = []
    for s in indices:
        if dist[s] > 0:
            dist[s] = 0.0; heap.append((0.0, int(s)))
    heapq.heapify(heap)
    while heap:
        d, u = heapq.heappop(heap)
        if d > dist[u]: continue
        for v, w in _adj[u]:
            nd = d + w
            if nd < dist[v]:
                dist[v] = nd; heapq.heappush(heap, (nd, v))
    return dist
_g = None                                   # adjacency is in _adj (kept as the first argument)

# arm A: the arm bent across the belly (hand lies on the belly in the scan)
erA = np.hypot((X + 0.088) / 0.100, (Z - 0.000) / 0.062)
seedsA = np.where((erA < 0.85) & (Y > 0.015) & (Z > -0.105))[0]
gA = dijkstra(_g, indices=seedsA, min_only=True)
# arm B: the arm hanging at the side (hand beside the hip)
seedsB = np.where((X > 0.15) & (Z > 0.16) & (Z < 0.27))[0]
gB = dijkstra(_g, indices=seedsB, min_only=True)
# legs, from the two feet
feetL = np.where((Z > 0.86) & (X < -0.03))[0]
feetR = np.where((Z > 0.86) & (X >= -0.03))[0]
gL = dijkstra(_g, indices=feetL, min_only=True)
gR = dijkstra(_g, indices=feetR, min_only=True)

# ---------------- skeleton: joints (source aligned frame) ----------------
# leg joints sit on the mid-line of each leg's cross-section in the scan
_nl = (gA > 0.9) & (gB > 0.9)
def _legmid(side, zc, hw=0.014):
    s = _nl & ((gL < gR) if side == 'L' else (gL >= gR)) & (np.abs(Z - zc) < hw)
    return np.array([0.5 * (X[s].min() + X[s].max()), 0.5 * (Y[s].min() + Y[s].max()), zc])
J = {
    'pelvis': np.array([-0.040, -0.130, 0.100]),
    'spine':  np.array([-0.040, -0.130, 0.100]),
    'neck':   np.array([-0.015, -0.100, -0.400]),
    'head':   np.array([-0.012, -0.020, -0.475]),
    'armBU':  np.array([0.190, -0.078, -0.295]),
    'armBF':  np.array([0.245, -0.093, -0.105]),
    'armBH':  np.array([0.228, -0.055, 0.095]),
    'thighL': _legmid('L', 0.250),
    'shinL':  _legmid('L', 0.500),
    'footL':  _legmid('L', 0.820),
    'thighR': _legmid('R', 0.250),
    'shinR':  _legmid('R', 0.500),
    'footR':  _legmid('R', 0.820),
}
NK = 4                                                     # neck bend sub-bones
_nax = J['head'] - J['neck']; NECK_L = float(np.linalg.norm(_nax)); _dax = _nax / NECK_L
for _i in range(NK):
    J['neck%d' % _i] = J['neck'] + (_i / (NK - 1.0)) * _nax
NECKS = ['neck%d' % k for k in range(NK)]
TORSO_B = ['pelvis', 'spine'] + NECKS + ['head']
parent = {'pelvis': None, 'spine': 'pelvis', 'head': NECKS[-1],
          'armBU': 'spine', 'armBF': 'armBU', 'armBH': 'armBF',
          'thighL': 'pelvis', 'shinL': 'thighL', 'footL': 'shinL',
          'thighR': 'pelvis', 'shinR': 'thighR', 'footR': 'shinR'}
parent[NECKS[0]] = 'spine'
for _i in range(1, NK): parent[NECKS[_i]] = NECKS[_i - 1]
ORDER = TORSO_B + ['armBU', 'armBF', 'armBH', 'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR']

# ---------------- skin weights ----------------
W = {}
# torso: pelvis and spine (spine pivot at the small of the back, z ~ 0.10)
t_sp = sstep(Z, 0.02, 0.13)
W['pelvis'] = t_sp.copy()
W['spine'] = 1.0 - t_sp

# neck & head.  h = head-ness (1 = rigid skull and face, 0 = neck).
# Cut plane (seen from the side): it runs from the mid-throat (y .04, z -.415),
# under the chin (y .06, z -.425), to the mid-nape (y -.13, z -.45) and the
# occiput (y -.10, z -.47):  e = 0.206*(Y - 0.04) - (Z + 0.415).
lat = 1.0 - sstep(np.abs(X + 0.015), 0.070, 0.120)          # neck column vs shoulders
c_col = sstep(-Z, 0.385, 0.425) * lat
e_cut = 0.206 * (Y - 0.04) - (Z + 0.415)
h = sstep(e_cut, -0.012, 0.012)
h = np.where(Z < -0.36, h, 0.0)
w_nk = (1.0 - h) * c_col
W['head'] = h
s_ax = np.clip(((V0 - J['neck']) @ _dax) / NECK_L, 0.0, 1.0) * (NK - 1.0)
for _i in range(NK):
    W['neck%d' % _i] = w_nk * np.clip(1.0 - np.abs(s_ax - _i), 0.0, 1.0)
_rest = 1.0 - h - w_nk
W['spine'] *= _rest; W['pelvis'] *= _rest

# legs: split by nearest foot, then thigh / shin / foot along the leg
sideL = gL < gR
t_hip = sstep(Z, 0.215, 0.300)
t_knee = sstep(Z, 0.465, 0.575)
t_ankle = sstep(Z, 0.790, 0.865)
W['thighL'] = np.where(sideL, t_hip * (1 - t_knee), 0.0)
W['shinL'] = np.where(sideL, t_hip * t_knee * (1 - t_ankle), 0.0)
W['footL'] = np.where(sideL, t_hip * t_knee * t_ankle, 0.0)
W['thighR'] = np.where(~sideL, t_hip * (1 - t_knee), 0.0)
W['shinR'] = np.where(~sideL, t_hip * t_knee * (1 - t_ankle), 0.0)
W['footR'] = np.where(~sideL, t_hip * t_knee * t_ankle, 0.0)
for k in ('pelvis', 'spine') + tuple(NECKS) + ('head',):
    W[k] = W[k] * (1.0 - t_hip)

# arm B: hand -> forearm -> upper arm -> torso along its geodesic
a_h = sstep(gB, 0.11, 0.20)          # hand -> forearm (wrist)
a_e = sstep(gB, 0.50, 0.68)          # forearm -> upper arm (elbow)
a_s = sstep(gB, 0.90, 1.08)          # upper arm -> torso (shoulder)
guard = ((X > 0.148) | (Z < 0.02)).astype(float)     # keep the hip next to the hand out
A = (1.0 - a_s) * guard
W['armBH'] = (1.0 - a_h) * guard
W['armBF'] = a_h * (1.0 - a_e) * guard
W['armBU'] = a_h * a_e * (1.0 - a_s) * guard
for k in ('pelvis', 'spine') + tuple(NECKS) + ('head', 'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR'):
    W[k] = W[k] * (1.0 - A)

# arm A lies on the belly without being moved: its vertices keep the torso weights
tot = np.zeros(n)
for k in W: tot += W[k]
print('weight sum min/max', tot.min().round(4), tot.max().round(4))
assert abs(tot.min() - 1.0) < 1e-3 and abs(tot.max() - 1.0) < 1e-3, 'weights do not sum to 1'

Q = {}
Q['pelvis'] = np.eye(3)
Q['spine'] = Rx(-0.065)                                   # flatten the slouched upper back
PHI_NECK = np.radians(12.0)                               # neck leaves the shoulders almost along the bed
nv = J['head'] - J['neck']
ang_src = np.arctan2(nv[1], -nv[2])                       # 59 deg: the scanned neck cranes forward
TOT_N = -(ang_src - PHI_NECK)                             # total neck bend: base 0 -> skull base TOT_N
for _i, _nk in enumerate(NECKS):
    Q[_nk] = Rx(TOT_N * _i / (NK - 1.0))
Q['head'] = Rx(0.05)                                      # head level, chin a touch down

JT_OFFSET = {}                                  # target joint shifts (scan frame) for posed joints

def fk(prefix=ORDER, Qd=None):
    Qd = Qd or Q
    jT = {}
    for b in prefix:
        p = parent[b]
        jT[b] = J[b].copy() if p is None else jT[p] + Qd[p] @ (J[b] - J[p] + JT_OFFSET.get(b, np.zeros(3)))
    return jT

TORSO = tuple(TORSO_B)
jT = fk(TORSO)
# bed contact plane from the posed torso (pelvis + spine + neck + head only)
Vt = np.zeros_like(V0)
for b in TORSO:
    Vt += W[b][:, None] * (jT[b] + (V0 - J[b]) @ Q[b].T)
torso_m = (t_hip == 0) & (gA > 0.98) & (gB > 0.98) & (h < 0.02) & (np.abs(X + 0.035) < 0.21) & (Z < 0.212)
BACK = float(Vt[torso_m, 1].min())
print('bed contact plane BACK', round(BACK, 4), 'torso verts', int(torso_m.sum()))
for _b in ORDER[len(TORSO):]:
    Q[_b] = np.eye(3)
jT = fk()

def aim(src_a, src_b, tgt_a, y_t, dx):
    """Rotation taking bone vector src_a->src_b to a target vector of the same length
    that ends at height y_t with lateral offset dx, pointing toward the feet (+Z)."""
    L = np.linalg.norm(J[src_b] - J[src_a])
    dy = y_t - tgt_a[1]
    dz2 = L * L - dx * dx - dy * dy
    assert dz2 > 1e-6, ('unreachable target', src_b, L, dy, dx)
    tgt_b = tgt_a + np.array([dx, dy, np.sqrt(dz2)])
    return rot_between(J[src_b] - J[src_a], tgt_b - tgt_a), tgt_b

# arm B (hanging arm) -> lying along the side on the mattress
sh = jT['armBU']
Q['armBU'], elbow_t = aim('armBU', 'armBF', sh, BACK + 0.048, 0.046)
Q['armBF'], wrist_t = aim('armBF', 'armBH', elbow_t, BACK + 0.038, -0.004)
Q['armBH'] = Q['armBF']
# legs -> straight on the mattress.  The scan's pelvis is thick: its thigh joint sits
# far above the bed, so the upper thigh hovers near the hip.  Each thigh joint is
# moved down in the pose until the thigh itself rests on the bed: the hip blend lets
# the pelvis side stay up while the thigh lies on the mattress.
THIGH_CLEAR, FOOT_CLEAR = 0.004, 0.004
MATTRESS_SOFT = 0.030                           # soft mattress contact zone (m)

# Each foot is posed from its own anatomical frame (long axis heel -> toes, instep =
# the standing leg's up direction projected square to it): toes toward the foot end,
# turned out and fallen onto its outer edge, so heel and outer border rest on the
# mattress.  Returns how far the lowest point of the foot lies below the ankle, so the
# ankle height can put the foot on the mattress.
def foot_frame(s):
    A = J['foot' + s]
    rel = V0[W['foot' + s] > 0.6] - A
    ev, vec = np.linalg.eigh(np.cov(rel.T))
    u = vec[:, int(np.argmax(ev))]                          # long axis
    if u[2] < 0: u = -u                                     # toward the toes
    d = np.array([0.0, 0.0, -1.0]); d -= (d @ u) * u        # instep
    d /= np.linalg.norm(d)
    return u, np.cross(d, u), d

def foot_pose(s, yaw, fall, roll):
    u_s, w_s, d_s = foot_frame(s)
    sx = 1.0 if s == 'R' else -1.0
    sa, ca, sf, cf = sx * np.sin(yaw), np.cos(yaw), np.sin(fall), np.cos(fall)
    u_t = np.array([sa * sf, cf, ca * sf])                  # toes up, fallen toward the feet, turned out
    d_t = np.array([-sa * cf, sf, -ca * cf])                # instep faces the head
    w_t = np.cross(d_t, u_t)
    d_r = d_t * np.cos(roll) + sx * w_t * np.sin(roll)      # roll onto the outer edge
    w_r = np.cross(d_r, u_t)
    Q['foot' + s] = np.stack([u_t, w_r, d_r], 1) @ np.stack([u_s, w_s, d_s], 1).T
    return float(-np.min((rel_foot(s) @ Q['foot' + s].T)[:, 1]))

def rel_foot(s):
    return V0[W['foot' + s] > 0.6] - J['foot' + s]

def leg_low(bones, idx):
    """Lowest posed y of the vertices idx for the given (bone, joint target) list."""
    y = np.zeros(len(idx))
    for b, jp in bones:
        y += W[b][idx] * (jp[1] + ((V0[idx] - J[b]) @ Q[b].T)[:, 1])
    return float(y.min())

FOOT_YAW, FOOT_FALL, FOOT_ROLL, KNEE_H = np.radians(27.0), np.radians(84.0), np.radians(80.0), 0.070
for s in ('L', 'R'):
    hip_t = jT['thigh' + s].copy()
    hip_h = float(hip_t[1] - BACK)
    knee_h = KNEE_H
    ankle_h = foot_pose(s, FOOT_YAW, FOOT_FALL, FOOT_ROLL)
    dxh, dxa = (-0.014, -0.010) if s == 'L' else (0.014, 0.010)
    th_up = np.where((W['thigh' + s] > 0.6) & (Z >= 0.27) & (Z <= 0.36))[0]   # thigh near the hip
    th_lo = np.where((W['thigh' + s] > 0.6) & (Z >= 0.38) & (Z <= 0.48))[0]   # thigh near the knee
    ft_idx = np.where(W['foot' + s] > 0.6)[0]
    # Joint heights: the hip and knee are set so the thigh's underside touches the bed
    # along its length (the scanned thigh is bowed, so both ends are fitted), and the
    # ankle so the foot rests.  The calf is pressed into the soft mattress afterwards.
    for _it in range(80):
        hip_t[1] = BACK + hip_h
        Q['thigh' + s], knee_t = aim('thigh' + s, 'shin' + s, hip_t, BACK + knee_h, dxh)
        Q['shin' + s], ankle_t = aim('shin' + s, 'foot' + s, knee_t, BACK + ankle_h, dxa)
        e_up = leg_low([('thigh' + s, hip_t)], th_up) - (BACK + THIGH_CLEAR)
        e_lo = leg_low([('thigh' + s, hip_t)], th_lo) - (BACK + THIGH_CLEAR)
        e_ft = leg_low([('shin' + s, knee_t), ('foot' + s, ankle_t)], ft_idx) - (BACK + FOOT_CLEAR)
        if max(abs(e_up), abs(e_lo), abs(e_ft)) < 1e-4: break
        hip_h -= 0.6 * e_up
        knee_h -= 0.6 * e_lo
        ankle_h -= 0.6 * e_ft
    hip_t[1] = BACK + hip_h
    Q['thigh' + s], knee_t = aim('thigh' + s, 'shin' + s, hip_t, BACK + knee_h, dxh)
    Q['shin' + s], ankle_t = aim('shin' + s, 'foot' + s, knee_t, BACK + ankle_h, dxa)
    JT_OFFSET['thigh' + s] = hip_t - J['thigh' + s]
    print('leg', s, 'iters', _it, 'hip', round(hip_h, 4), 'knee_h', round(knee_h, 4), 'ankle_h', round(ankle_h, 4),
          'knee z', round(float(knee_t[2]), 4), 'ankle z', round(float(ankle_t[2]), 4))

jT = fk()

# ---------------- skinning ----------------
V = np.zeros_like(V0)
for b in ORDER:
    w = W[b]
    if w.max() <= 0: continue
    V += w[:, None] * (jT[b] + (V0 - J[b]) @ Q[b].T)
# normals: rotate with the blended rotation (renormalised)
N = np.zeros_like(N0)
for b in ORDER:
    w = W[b]
    if w.max() <= 0: continue
    N += w[:, None] * (N0 @ Q[b].T)
N /= (np.linalg.norm(N, axis=1, keepdims=True) + 1e-12)

# Soft mattress: the bed takes the shape of the leg.  The scanned calf is thick and
# sinks in below the bed plane, the bowed thigh's underside hovers a few millimetres;
# leg vertices close to the bed plane are pinned smoothly onto it from either side.
_legw = np.zeros(n)
for _b in ORDER:
    if _b.startswith(('thigh', 'shin', 'foot')):
        _legw += W[_b]
_legw *= (Z < 0.78)                             # thigh, knee and calf; the foot is posed on top
_mt = BACK + 0.002
_dy = (V[:, 1] - _mt) / MATTRESS_SOFT            # > 0: hover, < 0: sunk into the bed
_t = np.clip(np.abs(_dy), 0.0, 1.0)
_ss = _t * _t * (3.0 - 2.0 * _t)
_pin = np.where(_dy >= 0.0, _dy * _ss, np.where(_dy > -1.0, (_dy + 1.0) ** 2 * _dy, 0.0))
V[:, 1] += _legw * ((_mt + MATTRESS_SOFT * _pin) - V[:, 1])

# distortion check: edge stretch relative to the scan
_e1 = V[E[:, 0]] - V[E[:, 1]]; _l1 = np.linalg.norm(_e1, axis=1)
_rat = _l1 / np.maximum(_ad, 1e-9)
print('edge stretch percentiles 1/50/99/max:', np.percentile(_rat, [1, 50, 99]).round(3), round(float(_rat.max()), 3))

# ---------------- placement: mirror (patient's right = +X), scale, centre ----------------
Vm = V.copy(); Vm[:, 0] *= -1.0
Nm = N.copy(); Nm[:, 0] *= -1.0
Fm = F[:, ::-1].copy()
# centre x on the torso (not on the bent arm)
torso_x = np.median(Vm[torso_m & (np.abs(Vm[:, 2] + 0.1) < 0.3), 0])
# Scale by the scan's standing length (crown of the posed head to the scanned toe tip),
# not by the posed toes, so the pose of the feet cannot change the body size.
_legs_w = sum(W[b] for b in ORDER if b.startswith(('thigh', 'shin', 'foot')))
crown_z = float(V[np.logical_and.reduce([_legs_w < 0.01, V[:, 2] < 0.0]), 2].min())
toe_z = float(V0[:, 2].max())
S = HEIGHT / (toe_z - crown_z)
print('scale', round(S, 4), 'raw length', round(toe_z - crown_z, 3), 'posed toe z', round(float(V[:, 2].max()), 3))
M = np.zeros_like(Vm)
M[:, 0] = (Vm[:, 0] - torso_x) * S
M[:, 1] = (Vm[:, 1] - BACK) * S + (YBED + 0.002)
M[:, 2] = (Vm[:, 2] - toe_z) * S + Z_FEET
print('local bbox', M.min(0).round(3), M.max(0).round(3), 'torso x shift', round(float(torso_x), 4))

# ---------------- colours (source aligned frame V0) ----------------
SKIN = srgb('#d8ab8c')
HAIR = srgb('#3a2b21'); BROW = srgb('#4b3a2e'); LIP = srgb('#b98074')
GOWN = srgb('#8cb9d1'); GOWN_D = srgb('#6f9db7'); GOWN_L = srgb('#b2d3e4')
SOCK = srgb('#e6eaec'); SOCK_D = srgb('#c7cfd4')
col = np.tile(SKIN, (n, 1))
def mix(base, colour, w):
    w = np.clip(w, 0, 1)[:, None]
    return base * (1 - w) + colour * w

# bare skin of the arms (below the short sleeves), by geodesic from the hands
G_CUFF_A, G_CUFF_B = 0.80, 0.78
bareA = 1.0 - sstep(gA, G_CUFF_A - 0.03, G_CUFF_A + 0.03)
bareB = 1.0 - sstep(gB, G_CUFF_B - 0.03, G_CUFF_B + 0.03)
bare = np.clip(bareA + bareB, 0, 1)

# gown: torso, hips, thighs to just above the knee, and the short sleeves
G_TOP, G_HEM = -0.402, 0.395
gown_w = sstep(Z, G_TOP - 0.008, G_TOP + 0.012) * (1.0 - sstep(Z, G_HEM - 0.012, G_HEM + 0.012)) * (1.0 - bare)
# nothing below the neck column gets gown on the head
gown_w = np.where(Z < -0.40, 0.0, gown_w)
col = mix(col, GOWN, gown_w)
# soft fabric shading: darker along the sides of the torso and under the chest
sidew = gown_w * sstep(np.abs(X + 0.035), 0.105, 0.165) * 0.40
col = mix(col, GOWN_D, sidew)
# hem band at the bottom of the gown and around the sleeve cuffs
hem = gown_w * sstep(Z, G_HEM - 0.030, G_HEM - 0.016) * (1.0 - sstep(Z, G_HEM - 0.006, G_HEM + 0.004))
col = mix(col, GOWN_D, hem * 0.85)
cuffA = sstep(gA, G_CUFF_A - 0.030, G_CUFF_A + 0.004) * (1.0 - sstep(gA, G_CUFF_A + 0.018, G_CUFF_A + 0.050))
cuffB = sstep(gB, G_CUFF_B - 0.030, G_CUFF_B + 0.004) * (1.0 - sstep(gB, G_CUFF_B + 0.018, G_CUFF_B + 0.050))
col = mix(col, GOWN_D, np.clip(cuffA + cuffB, 0, 1) * 0.85)
# crew-neck binding: a slightly lighter rolled band around the neckline
neck_band = gown_w * (1.0 - sstep(Z, G_TOP + 0.006, G_TOP + 0.022)) * (gown_w > 0.02)
col = mix(col, GOWN_L, neck_band * 0.85)
# darker fold under the gown where it meets the near arm and at the armpit are skipped on purpose

# socks: from the ankle down
SOCK_Z = 0.862
sock_w = sstep(Z, SOCK_Z - 0.012, SOCK_Z + 0.012)
col = mix(col, SOCK, sock_w)
sole = sock_w * (1.0 - sstep(Y, np.percentile(Y[Z > 0.88], 16), np.percentile(Y[Z > 0.88], 30)))
col = mix(col, SOCK_D, sole * 0.8)

# hair: a normal short haircut.  The head lies with the crown at z ~ -0.66, the
# forehead toward +Y; the hairline runs across the forehead (z ~ -0.587), above
# the ears at the sides (z ~ -0.560) and down to the nape at the back (z ~ -0.51).
zl = np.where(Y >= 0.0, -0.560 - 0.25 * Y, -0.560 - 0.45 * Y)
ear = (np.abs(X + 0.015) > 0.074) & (Z > -0.578) & (Z < -0.503) & (Y > -0.048) & (Y < 0.042)
hair_w = (h > 0.5) * (1.0 - sstep(Z, zl - 0.008, zl + 0.008)) * (1.0 - ear)
col = mix(col, HAIR, hair_w)

# calm face: eyebrows and lips (soft colour so the sculpted features read)
# brows: z -0.540..-0.524, x -0.062..-0.018 and +0.014..+0.062; lips: z -0.454..-0.441, |x| < 0.028
xd = np.abs(X + 0.004)
brow = sstep(Z, -0.541, -0.535) * (1.0 - sstep(Z, -0.529, -0.523)) * \
       sstep(xd, 0.008, 0.016) * (1.0 - sstep(xd, 0.052, 0.062)) * (Y > 0.085) * (h > 0.9)
col = mix(col, BROW, brow * 0.70)
lip = sstep(Z, -0.455, -0.451) * (1.0 - sstep(Z, -0.444, -0.440)) * \
      (1.0 - sstep(np.abs(X + 0.001), 0.020, 0.030)) * (Y > 0.070) * (h > 0.9)
col = mix(col, LIP, lip * 0.55)

# smooth colour boundaries over the mesh graph (2 passes) to remove stair-steps
E2 = np.vstack([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]])
E2 = np.vstack([E2, E2[:, ::-1]])
deg = np.bincount(E2[:, 0], minlength=n).astype(float) + 1e-9
for _ in range(2):
    acc = np.zeros_like(col)
    for k in range(3):
        acc[:, k] = np.bincount(E2[:, 0], weights=col[E2[:, 1], k], minlength=n) / deg
    col = col * 0.62 + acc * 0.38
print('colour pass done; hair', int((hair_w > 0.5).sum()), 'bare', int((bare > 0.5).sum()), 'gown', int((gown_w > 0.5).sum()))

# ---------------- pillow ----------------
def make_pillow(cx, cy, cz, a, c, h, n=3.4, nx=26, nz=22):
    """Closed pillow: top and bottom layer plus side walls along the rim."""
    us = np.linspace(-1, 1, nx); vs = np.linspace(-1, 1, nz)
    U, Wm = np.meshgrid(us, vs, indexing='xy')
    Xp = cx + a * U; Zp = cz + c * Wm
    rho = (np.abs(U) ** n + np.abs(Wm) ** n) ** (1.0 / n)
    yt = cy + h * np.clip(1 - rho ** 2.6, 0, 1) ** 0.52
    yb = np.full_like(yt, cy - 0.004)
    P = np.stack([Xp, yt, Zp], -1).reshape(-1, 3)
    dYdU = np.gradient(yt, axis=1) / (2 * a / (nx - 1)); dYdW = np.gradient(yt, axis=0) / (2 * c / (nz - 1))
    nrm = np.stack([-dYdU, np.ones_like(yt), -dYdW], -1).reshape(-1, 3)
    nrm /= (np.linalg.norm(nrm, axis=1, keepdims=True) + 1e-9)
    Pb = np.stack([Xp, yb, Zp], -1).reshape(-1, 3)
    Nb = np.tile([0, -1.0, 0], (len(Pb), 1))
    ctr = srgb('#f4f6f7'); edge = srgb('#dfe6ea')
    cc = np.tile(ctr, (len(P), 1))
    shade = np.clip(rho.reshape(-1), 0, 1) ** 3
    cc = cc * (1 - 0.35 * shade[:, None]) + edge * (0.35 * shade[:, None])
    cb = np.tile(srgb('#d5dde2'), (len(Pb), 1))
    P = np.vstack([P, Pb]); nrm = np.vstack([nrm, Nb]); cc = np.vstack([cc, cb])
    faces = []
    def gid(i, j, layer): return layer * nx * nz + j * nx + i
    for layer in (0, 1):
        for j in range(nz - 1):
            for i in range(nx - 1):
                a0, b0, c0, d0 = gid(i, j, layer), gid(i + 1, j, layer), gid(i, j + 1, layer), gid(i + 1, j + 1, layer)
                if layer == 0:
                    faces += [[a0, c0, b0], [b0, c0, d0]]
                else:
                    faces += [[a0, b0, c0], [b0, d0, c0]]
    ring = [(i, 0) for i in range(nx)] + [(nx - 1, j) for j in range(1, nz)] + \
           [(i, nz - 1) for i in range(nx - 2, -1, -1)] + [(0, j) for j in range(nz - 2, 0, -1)]
    base = len(P)
    for i, j in ring:
        k = j * nx + i
        P = np.vstack([P, P[k]])
        nrm = np.vstack([nrm, [0, 0, 0]])
        cc = np.vstack([cc, cb[k]])
    for q in range(len(ring)):
        i, j = ring[q]
        ki = j * nx + i
        side_a = base + q; side_b = base + (q + 1) % len(ring)
        faces += [[ki, side_a, side_b], [ki, side_b, gid(i, j, 1)]]
    ring_pts = P[base:]
    rn = ring_pts - np.array([cx, ring_pts[:, 1].mean(), cz])
    rn[:, 1] = 0
    rn /= (np.linalg.norm(rn, axis=1, keepdims=True) + 1e-9)
    nrm[base:] = rn
    return P, nrm, cc, np.array(faces, np.int64)

head_mask = h > 0.6
hz_min, hz_max = float(M[head_mask, 2].min()), float(M[head_mask, 2].max())
hy_min = float(M[head_mask, 1].min())
pil_cz = 0.5 * (hz_min + hz_max) - 0.012
pil_c = 0.5 * (hz_max - hz_min) + 0.072
pil_top = hy_min + 0.004
pil_h = float(np.clip(pil_top - YBED, 0.055, 0.13))
Pp, Np, Cp, Fp = make_pillow(0.0, YBED, pil_cz, 0.275, pil_c, pil_h)
print('head local y min', round(hy_min, 3), 'z', round(hz_min, 3), round(hz_max, 3))
print('pillow', 'center z', round(pil_cz, 3), 'half depth', round(pil_c, 3), 'h', round(pil_h, 3))

allV = np.vstack([M, Pp]); allN = np.vstack([Nm, Np]); allC = np.vstack([col, Cp])
allF = np.vstack([Fm, Fp + len(M)])
write_glb(OUT, allV, allN, allC, allF, 'patient')
print('wrote', OUT, 'verts', len(allV), 'tris', len(allF), 'bbox', allV.min(0).round(3), allV.max(0).round(3))
