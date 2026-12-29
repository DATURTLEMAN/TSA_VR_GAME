#!/usr/bin/env python3
"""
Convert a 3D Gaussian Splat PLY (f_dc / opacity / scale / rot) into a smooth,
closed triangle mesh written as binary glTF (.glb) with per-vertex colours.

    python3 ply2glb.py input.ply output.glb [target_triangles] [poisson_depth] [scale]
    python3 ply2glb.py --all models-in dist/models

Needs: numpy, scipy, open3d, trimesh, shapely.

Pipeline (v3):
  1. read splats (opacity > 0.10), base colour from the SH DC term
  2. surface normal = the splat's thinnest axis, flipped outward from the centroid
  3. statistical outlier removal
  4. screened Poisson surface reconstruction (depth 10-11)
  5. trim: drop the lowest-density 2 % and any surface that balloons further than
     3x the median splat spacing away from the data (kills Poisson "blobs")
  6. keep the large connected parts, then close every open boundary loop with a
     smooth planar patch (Delaunay + interior grid, harmonic-smoothed). Loops that
     already have real surface behind them are left alone so detail is not hidden.
  7. Taubin smoothing (60 passes for sparse clouds) + quadric decimation + light
     Taubin pass -> smooth normals
  8. per-vertex colour = Gaussian-weighted average of nearby splats, smoothed over
     the mesh, then shadow removal: baked lighting is flattened to the local colour
     level and dark areas are lifted, so the models have no baked shadows/patches
  9. write glTF 2.0 binary: POSITION, NORMAL, COLOR_0 (VEC3 float), indices

open3d's Poisson reconstruction can abort on some clouds; --all retries each model
with a different scale/depth until it succeeds.
"""
import os, sys, json, struct, time
import numpy as np
import open3d as o3d
from scipy.spatial import cKDTree, Delaunay
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
import trimesh
from shapely.geometry import Polygon, Point

SH_C0 = 0.28209479177387814
FIELDS = ["x", "y", "z", "nx", "ny", "nz", "dc0", "dc1", "dc2",
          "opacity", "s0", "s1", "s2", "r0", "r1", "r2", "r3"]

def load_splats(path):
    buf = open(path, "rb").read()
    end = buf.index(b"end_header"); end = buf.index(b"\n", end) + 1
    hdr = buf[:end].decode("latin1")
    n = int([l for l in hdr.split("\n") if l.startswith("element vertex")][0].split()[2])
    arr = np.frombuffer(buf, dtype="<f4", count=n * 17, offset=end).reshape(n, 17)
    return {k: arr[:, i].astype(np.float64) for i, k in enumerate(FIELDS)}

def quat_to_mat(w, x, y, z):
    n = np.sqrt(w*w + x*x + y*y + z*z); n[n == 0] = 1
    w, x, y, z = w/n, x/n, y/n, z/n
    R = np.empty((len(w), 3, 3))
    R[:,0,0] = 1-2*(y*y+z*z); R[:,0,1] = 2*(x*y-z*w); R[:,0,2] = 2*(x*z+y*w)
    R[:,1,0] = 2*(x*y+z*w); R[:,1,1] = 1-2*(x*x+z*z); R[:,1,2] = 2*(y*z-x*w)
    R[:,2,0] = 2*(x*z-y*w); R[:,2,1] = 2*(y*z+x*w); R[:,2,2] = 1-2*(x*x+y*y)
    return R

def rgb_to_hsv(rgb):
    r, g, b = rgb[:,0], rgb[:,1], rgb[:,2]
    mx = rgb.max(axis=1); mn = rgb.min(axis=1); d = mx - mn
    h = np.zeros(len(rgb)); m = d > 1e-9
    idx = m & (mx == r); h[idx] = ((g[idx]-b[idx])/d[idx]) % 6
    idx = m & (mx == g); h[idx] = (b[idx]-r[idx])/d[idx] + 2
    idx = m & (mx == b); h[idx] = (r[idx]-g[idx])/d[idx] + 4
    h = h / 6.0
    s = np.where(mx > 1e-9, d/np.maximum(mx, 1e-9), 0)
    return np.stack([h, s, mx], axis=1)

def hsv_to_rgb(hsv):
    h, s, v = hsv[:,0], hsv[:,1], hsv[:,2]
    i = np.floor(h*6.0); f = h*6.0 - i
    p = v*(1-s); q = v*(1-f*s); t = v*(1-(1-f)*s)
    i = i.astype(int) % 6
    out = np.empty((len(h), 3))
    for k, (a, b, c) in enumerate([(v,t,p),(q,v,p),(p,v,t),(p,q,v),(t,p,v),(v,p,q)]):
        m = i == k
        out[m,0] = a[m]; out[m,1] = b[m]; out[m,2] = c[m]
    return out

def write_glb(path, verts, normals, colors, faces):
    v = np.asarray(verts, "<f4"); nrm = np.asarray(normals, "<f4"); col = np.asarray(colors, "<f4")
    idx = np.asarray(faces, "<u4").reshape(-1)
    def pad4(b): return b + b"\x00" * ((4 - len(b) % 4) % 4)
    bv, bn, bc, bi = pad4(v.tobytes()), pad4(nrm.tobytes()), pad4(col.tobytes()), pad4(idx.tobytes())
    blob = bv + bn + bc + bi
    o_v, o_n, o_c, o_i = 0, len(bv), len(bv)+len(bn), len(bv)+len(bn)+len(bc)
    name = os.path.splitext(os.path.basename(path))[0]
    gltf = {
        "asset": {"version": "2.0", "generator": "ply2glb splat-surface v3"},
        "scene": 0, "scenes": [{"nodes": [0]}], "nodes": [{"mesh": 0, "name": name}],
        "meshes": [{"name": name, "primitives": [{"attributes": {"POSITION": 0, "NORMAL": 1, "COLOR_0": 2}, "indices": 3, "material": 0, "mode": 4}]}],
        "materials": [{"name": "vertexColor", "doubleSided": True, "pbrMetallicRoughness": {"baseColorFactor": [1,1,1,1], "metallicFactor": 0.0, "roughnessFactor": 0.6}}],
        "accessors": [
            {"bufferView": 0, "componentType": 5126, "count": len(v), "type": "VEC3", "min": v.min(axis=0).tolist(), "max": v.max(axis=0).tolist()},
            {"bufferView": 1, "componentType": 5126, "count": len(nrm), "type": "VEC3"},
            {"bufferView": 2, "componentType": 5126, "count": len(col), "type": "VEC3"},
            {"bufferView": 3, "componentType": 5125, "count": len(idx), "type": "SCALAR"},
        ],
        "bufferViews": [
            {"buffer": 0, "byteOffset": o_v, "byteLength": len(v)*12, "target": 34962},
            {"buffer": 0, "byteOffset": o_n, "byteLength": len(nrm)*12, "target": 34962},
            {"buffer": 0, "byteOffset": o_c, "byteLength": len(col)*12, "target": 34962},
            {"buffer": 0, "byteOffset": o_i, "byteLength": len(idx)*4, "target": 34963},
        ],
        "buffers": [{"byteLength": len(blob)}],
    }
    js = json.dumps(gltf, separators=(",", ":")).encode("utf-8")
    js += b" " * ((4 - len(js) % 4) % 4)
    total = 12 + 8 + len(js) + 8 + len(blob)
    with open(path, "wb") as f:
        f.write(b"glTF" + struct.pack("<II", 2, total))
        f.write(struct.pack("<I", len(js)) + b"JSON" + js)
        f.write(struct.pack("<I", len(blob)) + b"BIN\x00" + blob)

def fill_boundary_holes(V, F, diag, max_loops=600):
    """Close open boundary loops with smooth planar patches (Delaunay + interior grid).
    Skips loops that already have real surface behind them (avoids hiding detail)."""
    from shapely import contains_xy
    V = np.asarray(V, dtype=np.float64); F = np.asarray(F)
    edges = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]], axis=0)
    key = np.sort(edges, axis=1)
    uk, inv, cnt = np.unique(key, axis=0, return_inverse=True, return_counts=True)
    bdir = edges[cnt[inv] == 1]
    if len(bdir) == 0:
        return V, F, 0, 0
    # reversed boundary edges form closed loops around the holes
    adj = {}
    for u, v in bdir[:, ::-1]:
        adj.setdefault(int(u), []).append(int(v))
    unused = set((int(u), int(v)) for u, vs in adj.items() for v in vs)
    loops = []
    while unused:
        start_e = next(iter(unused))
        loop = [start_e[0]]; cur = start_e[1]; prev = start_e[0]
        unused.discard(start_e)
        while cur != loop[0]:
            loop.append(cur)
            nxts = [w for w in adj.get(cur, []) if (cur, w) in unused]
            if not nxts: break
            w = nxts[0]; unused.discard((cur, w)); cur = w
        if cur == loop[0] and len(loop) >= 3:
            loops.append(loop)
    if not loops:
        return V, F, 0, 0
    loops.sort(key=len, reverse=True)
    loops = loops[:max_loops]
    newV = [list(p) for p in V]
    newF = [list(f) for f in F]
    filled = 0
    for loop in loops:
        P = V[loop]
        c = P.mean(axis=0); Q = P - c
        nrm = np.zeros(3)
        for i in range(len(P)):
            nrm += np.cross(Q[i], Q[(i+1) % len(P)])
        ln = np.linalg.norm(nrm)
        if ln < 1e-14: continue
        nrm /= ln
        e1 = Q[0] - (Q[0] @ nrm) * nrm
        l1 = np.linalg.norm(e1)
        if l1 < 1e-12:
            e1 = np.cross(nrm, [1, 0, 0] if abs(nrm[0]) < 0.9 else [0, 1, 0]); l1 = np.linalg.norm(e1)
        e1 /= l1
        e2 = np.cross(nrm, e1)
        xy = np.stack([Q @ e1, Q @ e2], axis=1)
        area = 0.5 * np.sum(xy[:, 0] * np.roll(xy[:, 1], -1) - np.roll(xy[:, 0], -1) * xy[:, 1])
        if area < 0:
            e2 = -e2; xy[:, 1] = -xy[:, 1]; area = -area
        if area < 1e-9: continue
        poly = Polygon(xy)
        if not poly.is_valid:
            poly = poly.buffer(0)
            if poly.is_empty: continue
        if poly.geom_type == 'MultiPolygon':
            poly = max(poly.geoms, key=lambda g: g.area)
        # skip the loop if a real surface lies just behind it (would hide detail)
        if len(loop) < len(V):
            Qall = V - c
            zz = Qall @ nrm
            near = np.abs(zz) < 0.07 * diag
            if near.any():
                idxs = np.nonzero(near)[0]
                xy_all = np.stack([Qall[idxs] @ e1, Qall[idxs] @ e2], axis=1)
                inset = poly.buffer(-0.02 * diag)
                if not inset.is_empty:
                    inside = contains_xy(inset, xy_all[:, 0], xy_all[:, 1])
                    inside_ids = set(idxs[inside].tolist())
                    inside_ids -= set(loop)
                    if len(inside_ids) > 15:
                        continue
        el = np.linalg.norm(np.roll(P, -1, axis=0) - P, axis=1)
        h = float(np.median(el)) * 0.8
        if h <= 0: continue
        inner = []
        xmin, ymin, xmax, ymax = poly.bounds
        inner_poly = poly.buffer(-0.30 * h)
        if not inner_poly.is_empty:
            ys = np.arange(ymin, ymax + h * 0.5, h * 0.866)
            xs = np.arange(xmin, xmax + h * 0.5, h)
            for j, yy in enumerate(ys):
                off = 0.5 * h if (j % 2) else 0.0
                for xx in xs + off:
                    if inner_poly.contains(Point(xx, yy)):
                        inner.append((xx, yy))
        n_b = len(loop)
        all_xy = np.vstack([xy, np.array(inner)]) if inner else xy
        try:
            tri = Delaunay(all_xy)
        except Exception:
            continue
        simpl = tri.simplices
        cen = all_xy[simpl].mean(axis=1)
        ins = contains_xy(poly, cen[:, 0], cen[:, 1])
        simpl = simpl[ins]
        if len(simpl) == 0: continue
        a = all_xy[simpl[:, 0]]; b = all_xy[simpl[:, 1]]; cc = all_xy[simpl[:, 2]]
        sgn = (b[:, 0] - a[:, 0]) * (cc[:, 1] - a[:, 1]) - (b[:, 1] - a[:, 1]) * (cc[:, 0] - a[:, 0])
        flip = sgn < 0
        simpl[flip] = simpl[flip][:, [0, 2, 1]]
        base = len(newV)
        for (xx, yy) in inner:
            newV.append((c + xx * e1 + yy * e2).tolist())
        gmap = np.empty(len(all_xy), dtype=np.int64)
        gmap[:n_b] = loop
        gmap[n_b:] = np.arange(base, base + len(inner))
        if len(inner) > 0:
            p2 = all_xy.copy()
            nb = [[] for _ in range(len(p2))]
            for s in simpl:
                for k in range(3):
                    nb[s[k]].append(s[(k + 1) % 3]); nb[s[k]].append(s[(k + 2) % 3])
            for _ in range(6):
                for ii in range(n_b, len(p2)):
                    if nb[ii]:
                        p2[ii] = 0.5 * p2[ii] + 0.5 * p2[nb[ii]].mean(axis=0)
            for ii in range(len(inner)):
                newV[base + ii] = (c + p2[n_b + ii, 0] * e1 + p2[n_b + ii, 1] * e2).tolist()
        newF.extend(gmap[simpl].tolist())
        filled += 1
    return np.array(newV), np.array(newF, dtype=np.int64), len(loops), filled

def convert(inp, outp, target_tris, depth, trimq=0.02, distf=3.0, taubin=25, opmin=0.10, scale=1.15):
    t0 = time.time()
    s = load_splats(inp)
    op = 1.0 / (1.0 + np.exp(-s["opacity"]))
    keep = op > opmin
    pts = np.stack([s["x"], s["y"], s["z"]], axis=1)[keep]
    col = np.stack([s["dc0"], s["dc1"], s["dc2"]], axis=1)[keep]
    rgb = np.clip(0.5 + SH_C0 * col, 0.0, 1.0)
    sc = np.exp(np.stack([s["s0"], s["s1"], s["s2"]], axis=1)[keep])
    R = quat_to_mat(s["r0"][keep], s["r1"][keep], s["r2"][keep], s["r3"][keep])
    k = np.argmin(sc, axis=1)
    nrm = R[np.arange(len(pts)), :, k]
    ln = np.linalg.norm(nrm, axis=1); ln[ln == 0] = 1
    nrm /= ln[:, None]
    ctr = pts.mean(axis=0)
    flip = np.einsum("ij,ij->i", nrm, pts - ctr) < 0
    nrm[flip] *= -1

    pcd = o3d.geometry.PointCloud()
    pcd.points = o3d.utility.Vector3dVector(pts)
    pcd.normals = o3d.utility.Vector3dVector(nrm)
    pcd.colors = o3d.utility.Vector3dVector(rgb)
    cl, ind = pcd.remove_statistical_outlier(nb_neighbors=16, std_ratio=3.0)
    if len(ind) > 100:
        pcd = pcd.select_by_index(ind)
    pts = np.asarray(pcd.points); rgb = np.asarray(pcd.colors)

    mesh, dens = o3d.geometry.TriangleMesh.create_from_point_cloud_poisson(pcd, depth=depth, scale=scale, linear_fit=True)
    dens = np.asarray(dens)
    if trimq > 0:
        mesh.remove_vertices_by_mask(dens < np.quantile(dens, trimq))
    tree0 = cKDTree(pts)
    dd, _ = tree0.query(np.asarray(mesh.vertices), k=1)
    nn_sp = tree0.query(pts, k=2)[0][:, 1]
    spacing = float(np.median(nn_sp))
    vmask = dd > distf * spacing
    if vmask.any() and not vmask.all():
        mesh.remove_vertices_by_mask(vmask)
    mesh.remove_degenerate_triangles(); mesh.remove_duplicated_vertices(); mesh.remove_unreferenced_vertices()
    # large connected parts only
    V = np.asarray(mesh.vertices); F = np.asarray(mesh.triangles)
    nv = len(V)
    if nv > 0 and len(F) > 0:
        A = coo_matrix((np.ones(len(F)*3), (np.concatenate([F[:,0],F[:,1],F[:,2]]), np.concatenate([F[:,1],F[:,2],F[:,0]]))), shape=(nv,nv))
        nc, lab = connected_components(A, directed=False)
        e1 = V[F[:,1]]-V[F[:,0]]; e2 = V[F[:,2]]-V[F[:,0]]
        fa = 0.5*np.linalg.norm(np.cross(e1,e2), axis=1)
        flab = lab[F[:,0]]
        comp_area = np.bincount(flab, weights=fa, minlength=nc)
        good = comp_area > comp_area.sum() * 0.004
        F = F[good[flab]]
        used = np.unique(F); remap = -np.ones(nv, dtype=np.int64); remap[used] = np.arange(len(used))
        F = remap[F]; V = V[used]
    print(f"  after trim: verts {len(V)} tris {len(F)}  ({time.time()-t0:.1f}s)")
    # fill holes with smooth patches
    diag = float(np.linalg.norm(V.max(0) - V.min(0)))
    V3, F3, nloops, nfilled = fill_boundary_holes(V, F, diag)
    print(f"  hole fill: {nfilled}/{nloops} loops patched, verts {len(V3)} tris {len(F3)}  ({time.time()-t0:.2f}s)")
    mesh = o3d.geometry.TriangleMesh(o3d.utility.Vector3dVector(V3), o3d.utility.Vector3iVector(F3.astype(np.int32)))
    mesh.remove_degenerate_triangles(); mesh.remove_unreferenced_vertices()
    if len(pts) < 8000:
        taubin = max(taubin, 60)
    mesh = mesh.filter_smooth_taubin(number_of_iterations=taubin, lambda_filter=0.5, mu=-0.53)
    mesh = mesh.simplify_quadric_decimation(int(target_tris))
    mesh = mesh.filter_smooth_taubin(number_of_iterations=8, lambda_filter=0.5, mu=-0.53)
    mesh.remove_unreferenced_vertices(); mesh.compute_vertex_normals()
    V = np.asarray(mesh.vertices); F = np.asarray(mesh.triangles); N = np.asarray(mesh.vertex_normals)
    print(f"  final mesh verts {len(V)} tris {len(F)}  ({time.time()-t0:.1f}s)")

    # colours: smooth gaussian splat average + surface smoothing
    tree = cKDTree(pts)
    diag = np.linalg.norm(pts.max(0) - pts.min(0))
    sigma = diag * 0.018
    K = min(24, len(pts))
    dist, nn = tree.query(V, k=K)
    w = np.exp(-(dist / sigma) ** 2)
    ws = w.sum(axis=1, keepdims=True)
    bad = ws[:, 0] < 1e-12
    w[bad] = 0.0; w[bad, 0] = 1.0
    w /= w.sum(axis=1, keepdims=True)
    C = np.einsum("nk,nkc->nc", w, rgb[nn])
    def mesh_smooth(C, iters=3, lam=0.6):
        n = len(V)
        i = np.concatenate([F[:,0], F[:,1], F[:,2], F[:,1], F[:,2], F[:,0]])
        j = np.concatenate([F[:,1], F[:,2], F[:,0], F[:,0], F[:,1], F[:,2]])
        A = coo_matrix((np.ones(len(i)), (i, j)), shape=(n, n)).tocsr()
        deg = np.maximum(np.asarray(A.sum(axis=1)).ravel(), 1)
        for _ in range(iters):
            C = (1 - lam) * C + lam * ((A @ C) / deg[:, None])
        return C
    C = mesh_smooth(C, 4, 0.65)
    # shadow removal: flatten baked lighting to the local colour level and lift darks
    def luma(c): return 0.2126*c[:,0] + 0.7152*c[:,1] + 0.0722*c[:,2]
    L = luma(C)
    Cg = mesh_smooth(C, 12, 0.7)
    Lg = luma(Cg)
    p90 = lambda x: max(np.percentile(x, 90), 1e-4)
    Lg_l = np.power(np.clip(Lg, 1e-4, 1), 0.62); Lg_l = Lg_l / p90(Lg_l) * 0.86
    L_l = np.power(np.clip(L, 1e-4, 1), 0.62); L_l = L_l / p90(L_l) * 0.86
    L_fin = np.clip(0.75 * Lg_l + 0.25 * L_l, 0, 1)
    hsv_g = rgb_to_hsv(np.clip(Cg, 0, 1)); hsv_l = rgb_to_hsv(np.clip(C, 0, 1))
    hsv_g[:, 1] = np.clip((hsv_l[:, 1] * 0.7 + hsv_g[:, 1] * 0.55) * 1.15, 0, 1)
    hsv_g[:, 2] = L_fin
    C = np.clip(hsv_to_rgb(hsv_g), 0, 1)
    hsv = rgb_to_hsv(C)
    hsv[:, 1] = np.clip(hsv[:, 1] * 1.25, 0, 1)
    hsv[:, 2] = np.clip((hsv[:, 2] - 0.55) * 1.06 + 0.60, 0, 1)
    C = np.clip(hsv_to_rgb(hsv), 0, 1)
    write_glb(outp, V, N, C, F)
    print(f"  done {os.path.basename(outp)} {os.path.getsize(outp)//1024}KB ({time.time()-t0:.1f}s) verts={len(V)} tris={len(F)}")

PLAN = {"tools tray": 36000, "hospital bed": 36000, "anesthetic": 36000, "dressing": 32000, "neck tube": 32000,
        "tourniquet": 32000, "epipen": 26000, "flush": 22000, "IV catheter": 22000, "chest needle": 22000,
        "chest tube": 22000, "ET tube": 22000, "suction": 18000, "swab": 18000, "scalpel": 18000,
        "foreceps": 18000, "needle driver": 18000}
DEPTH = {"chest tube": 10, "scalpel": 10, "swab": 10, "chest needle": 10, "suction": 10, "foreceps": 10,
         "needle driver": 10, "ET tube": 10, "IV catheter": 10, "tools tray": 11, "hospital bed": 11, "dressing": 11}
SCALE = {"neck tube": 1.2, "tourniquet": 1.2}
FALLBACKS = [(0, 1.15), (0, 1.2), (-1, 1.15), (0, 1.25), (-1, 1.2)]


def _one(argv):
    inp, outp, tris, depth, scale = argv[0], argv[1], int(argv[2]), int(argv[3]), float(argv[4])
    convert(inp, outp, tris, depth, scale=scale)


def _all(in_dir, out_dir):
    import subprocess
    os.makedirs(out_dir, exist_ok=True)
    names = sorted(os.path.splitext(f)[0] for f in os.listdir(in_dir) if f.lower().endswith(".ply"))
    done = 0
    for nm in names:
        inp = os.path.join(in_dir, nm + ".ply")
        outp = os.path.join(out_dir, nm + ".glb")
        if os.path.exists(outp):
            os.remove(outp)
        base_depth = DEPTH.get(nm, 10)
        base_scale = SCALE.get(nm, 1.15)
        variants = [(base_depth, base_scale)] + [(base_depth + dd, base_scale if ss == 1.15 else ss)
                                                 for dd, ss in FALLBACKS if (base_depth + dd, ss) != (base_depth, base_scale)]
        ok = False
        for depth, scale in variants:
            r = subprocess.run([sys.executable, os.path.abspath(__file__), "--one", inp, outp,
                                str(PLAN.get(nm, 22000)), str(depth), str(scale)])
            if r.returncode == 0 and os.path.exists(outp):
                print(f"[{nm}] ok depth={depth} scale={scale}")
                ok = True
                break
            print(f"[{nm}] retry (depth={depth} scale={scale} failed)")
        if ok:
            done += 1
        else:
            print(f"[{nm}] FAILED")
    print(f"converted {done}/{len(names)}")


if __name__ == "__main__":
    args = sys.argv[1:]
    if not args:
        print(__doc__)
        sys.exit(1)
    if args[0] == "--all":
        _all(args[1], args[2])
    elif args[0] == "--one":
        _one(args[1:])
    else:
        inp, outp = args[0], args[1]
        tris = int(args[2]) if len(args) > 2 else 22000
        depth = int(args[3]) if len(args) > 3 else 10
        scale = float(args[4]) if len(args) > 4 else 1.15
        convert(inp, outp, tris, depth, scale=scale)
