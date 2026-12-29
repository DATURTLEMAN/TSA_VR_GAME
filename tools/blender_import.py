"""
Rebuild the simulation scene in Blender from scene-dump.json.

USAGE
  Blender UI:  Scripting tab -> open this file -> set DUMP_PATH -> Run Script
  Headless:    blender --background --python blender_import.py -- scene-dump.json
  Dry run:     python3 blender_import.py scene-dump.json --dry-run
               (validates the dump and prints what would be built, no Blender needed)

WHAT IT DOES
  * Rebuilds parametric primitives as real editable meshes (box, cylinder, cone,
    sphere, plane, torus, circle, ico-sphere) from their constructor arguments.
  * Rebuilds everything else from raw vertex data, so nothing is lost.
  * Applies each object's world transform exactly, converting three.js Y-up to
    Blender Z-up.
  * Recreates materials as Principled BSDF with sRGB-correct colours, plus
    emission for the neon accents.
  * Saves the captured canvas screens as PNG files and applies them as textures.
  * Recreates the lights and a camera matching the app's field of view.

Coordinates: the dump is three.js right-handed Y-up in metres. Bpy is Z-up, so a
single rotation maps one to the other; object transforms are baked, not parented.
"""

import base64
import hashlib
import json
import math
import os
import sys

try:
    import bpy
    from mathutils import Matrix, Vector
    HAS_BPY = True
except Exception:  # allows --dry-run without Blender installed
    HAS_BPY = False

# three.js geometry -> how to rebuild it. Anything absent falls back to raw data.
PARAMETRIC = {
    "BoxGeometry", "PlaneGeometry", "SphereGeometry", "CylinderGeometry",
    "ConeGeometry", "TorusGeometry", "CircleGeometry", "IcosahedronGeometry",
}

# three.js addon geometry: a box with bevelled edges, rebuilt as a beveled cube.
BEVELED = {"RoundedBoxGeometry"}


# --------------------------------------------------------------------------
# colour helpers
# --------------------------------------------------------------------------

def srgb_to_linear(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def hex_to_rgba(value, linear=True):
    if not value:
        return (1.0, 1.0, 1.0, 1.0)
    value = value.lstrip("#")
    if len(value) < 6:
        return (1.0, 1.0, 1.0, 1.0)
    channels = [int(value[i:i + 2], 16) / 255.0 for i in (0, 2, 4)]
    if linear:
        channels = [srgb_to_linear(c) for c in channels]
    return (channels[0], channels[1], channels[2], 1.0)


# --------------------------------------------------------------------------
# planning (no Blender required) — used by --dry-run and by build()
# --------------------------------------------------------------------------

def plan_scene(dump):
    """Turn the dump into a list of plain instructions, validating as it goes."""
    plan = {"meshes": [], "lights": [], "problems": []}

    for mesh in dump.get("meshes", []):
        geometry = mesh.get("geometry") or {}
        kind = geometry.get("type")
        entry = {
            "name": mesh.get("name") or "mesh",
            "path": mesh.get("path") or "",
            "visible": mesh.get("visible", True),
            "matrix": mesh.get("matrixWorld"),
            "materials": mesh.get("material"),
        }

        buildable = kind in PARAMETRIC or kind in BEVELED
        if buildable and geometry.get("parameters"):
            entry["kind"] = kind
            entry["params"] = geometry["parameters"]
        elif geometry.get("position"):
            entry["kind"] = "raw"
        else:
            plan["problems"].append("%s: no parameters and no vertex data" % entry["path"])
            continue

        # Keep raw vertices regardless: used as an exact fallback if a parametric
        # rebuild is unavailable at build time.
        if geometry.get("position"):
            entry["position"] = geometry["position"]
            entry["index"] = geometry.get("index")

        if not entry["matrix"] or len(entry["matrix"]) != 16:
            plan["problems"].append("%s: missing transform" % entry["path"])
            continue

        plan["meshes"].append(entry)

    for light in dump.get("lights", []):
        plan["lights"].append(light)

    plan["camera"] = dump.get("camera")
    plan["environment"] = dump.get("scene") or {}

    return plan


def describe(plan):
    kinds = {}
    for mesh in plan["meshes"]:
        kinds[mesh["kind"]] = kinds.get(mesh["kind"], 0) + 1
    textured = 0
    for mesh in plan["meshes"]:
        mats = mesh.get("materials")
        if isinstance(mats, dict):
            mats = [mats]
        for mat in mats or []:
            if isinstance(mat, dict) and mat.get("texture", {}) and mat["texture"].get("png"):
                textured += 1
    return {
        "meshes": len(plan["meshes"]),
        "byKind": dict(sorted(kinds.items(), key=lambda kv: -kv[1])),
        "lights": len(plan["lights"]),
        "texturedMaterials": textured,
        "problems": plan["problems"],
    }


# --------------------------------------------------------------------------
# Blender side
# --------------------------------------------------------------------------

def blender_matrix(elements):
    """three.js stores column-major; Blender wants rows, and Y-up -> Z-up."""
    m3 = Matrix((
        (elements[0], elements[4], elements[8], elements[12]),
        (elements[1], elements[5], elements[9], elements[13]),
        (elements[2], elements[6], elements[10], elements[14]),
        (elements[3], elements[7], elements[11], elements[15]),
    ))
    y_up_to_z_up = Matrix.Rotation(math.radians(90.0), 4, "X")
    return y_up_to_z_up @ m3


def set_input(node, names, value):
    for name in names:
        if name in node.inputs:
            node.inputs[name].default_value = value
            return True
    return False


def make_material(data, texture_dir):
    if not data:
        return None
    mat = bpy.data.materials.new(name=data.get("name") or data.get("type") or "material")
    mat.use_nodes = True
    tree = mat.node_tree
    bsdf = next((n for n in tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
    if bsdf is None:
        return mat

    base = hex_to_rgba(data.get("color"))
    set_input(bsdf, ["Base Color"], base)
    if data.get("roughness") is not None:
        set_input(bsdf, ["Roughness"], float(data["roughness"]))
    if data.get("metalness") is not None:
        set_input(bsdf, ["Metallic"], float(data["metalness"]))

    emissive = data.get("emissive")
    strength = data.get("emissiveIntensity") or 0.0
    if emissive and strength:
        set_input(bsdf, ["Emission Color", "Emission"], hex_to_rgba(emissive))
        set_input(bsdf, ["Emission Strength"], float(strength))

    alpha = data.get("opacity")
    if data.get("transparent") and alpha is not None and alpha < 1.0:
        set_input(bsdf, ["Alpha"], float(alpha))
        if hasattr(mat, "blend_method"):
            mat.blend_method = "BLEND"

    texture = data.get("texture") or {}
    png = texture.get("png")
    if png and png.startswith("data:image/png;base64,"):
        base_name = (data.get("name") or data.get("type") or "screen").replace("/", "_").replace(" ", "_")
        # Several screens share a material name, so the content hash keeps their
        # PNGs from overwriting each other.
        safe = "%s-%s" % (base_name, hashlib.md5(png.encode("utf-8")).hexdigest()[:8])
        path = os.path.join(texture_dir, safe + ".png")
        try:
            with open(path, "wb") as handle:
                handle.write(base64.b64decode(png.split(",", 1)[1]))
        except Exception as exc:
            print("[blender] could not write texture %s: %s" % (path, exc))
        else:
            image = bpy.data.images.load(path, check_existing=True)
            image.colorspace_settings.name = "sRGB"
            node = tree.nodes.new("ShaderNodeTexImage")
            node.image = image
            node.location = (-400, 200)
            tree.links.new(node.outputs["Color"], bsdf.inputs["Base Color"])
            if "Emission Color" in bsdf.inputs:
                tree.links.new(node.outputs["Color"], bsdf.inputs["Emission Color"])
                set_input(bsdf, ["Emission Strength"], 1.0)
            set_input(bsdf, ["Roughness"], 1.0)

    return mat


def build_parametric(entry):
    kind = entry["kind"]
    p = entry["params"] or {}
    if kind == "BoxGeometry":
        bpy.ops.mesh.primitive_cube_add(size=1)
        obj = bpy.context.object
        obj.data.transform(Matrix.Diagonal((p.get("width", 1), p.get("height", 1), p.get("depth", 1), 1)))
    elif kind == "PlaneGeometry":
        bpy.ops.mesh.primitive_plane_add(size=1)
        obj = bpy.context.object
        obj.data.transform(Matrix.Diagonal((p.get("width", 1), p.get("height", 1), 1, 1)))
    elif kind == "SphereGeometry":
        bpy.ops.mesh.primitive_uv_sphere_add(
            segments=int(p.get("widthSegments", 32) or 32),
            ring_count=int(p.get("heightSegments", 16) or 16),
            radius=p.get("radius", 1),
        )
        obj = bpy.context.object
    elif kind in ("CylinderGeometry", "ConeGeometry"):
        radius = p.get("radius", 1)
        bpy.ops.mesh.primitive_cone_add(
            vertices=int(p.get("radialSegments", 32) or 32),
            radius1=p.get("radiusBottom", radius),
            radius2=p.get("radiusTop", radius if kind == "CylinderGeometry" else 0),
            depth=p.get("height", 1),
        )
        obj = bpy.context.object
        # three.js cylinders/cones run along Y, Blender's along Z.
        obj.data.transform(Matrix.Rotation(math.radians(-90.0), 4, "X"))
    elif kind == "TorusGeometry":
        bpy.ops.mesh.primitive_torus_add(
            major_radius=p.get("radius", 1),
            minor_radius=p.get("tube", 0.4),
            major_segments=int(p.get("radialSegments", 12) or 12),
            minor_segments=int(p.get("tubularSegments", 48) or 48),
        )
        obj = bpy.context.object
    elif kind == "CircleGeometry":
        bpy.ops.mesh.primitive_circle_add(
            vertices=int(p.get("segments", 32) or 32),
            radius=p.get("radius", 1),
            fill_type="NGON",
        )
        obj = bpy.context.object
    elif kind == "IcosahedronGeometry":
        bpy.ops.mesh.primitive_ico_sphere_add(
            subdivisions=int(p.get("detail", 0) or 0),
            radius=p.get("radius", 1),
        )
        obj = bpy.context.object
    elif kind == "RoundedBoxGeometry":
        bpy.ops.mesh.primitive_cube_add(size=1)
        obj = bpy.context.object
        obj.data.transform(
            Matrix.Diagonal((p.get("width", 1), p.get("height", 1), p.get("depth", 1), 1))
        )
        bevel = obj.modifiers.new("Rounded edges", "BEVEL")
        bevel.width = float(p.get("radius", 0.02) or 0.02)
        bevel.segments = int(p.get("segments", 4) or 4)
        bevel.limit_method = "ANGLE"
        bpy.context.view_layer.objects.active = obj
        obj.select_set(True)
        bpy.ops.object.modifier_apply(modifier=bevel.name)
    else:
        return None
    return obj


def build_raw(entry):
    position = entry["position"]
    verts = [(position[i], position[i + 1], position[i + 2]) for i in range(0, len(position) - 2, 3)]
    index = entry.get("index")
    if index:
        faces = [(index[i], index[i + 1], index[i + 2]) for i in range(0, len(index) - 2, 3)]
    else:
        faces = [tuple(range(i, i + 3)) for i in range(0, len(verts) - 2, 3)]
    mesh = bpy.data.meshes.new(entry["name"] or "mesh")
    mesh.from_pydata(verts, [], faces)
    mesh.validate()
    mesh.update()
    obj = bpy.data.objects.new(entry["name"] or "mesh", mesh)
    bpy.context.collection.objects.link(obj)
    return obj


def build(plan, dump_path, collection_name="MedSim (from web build)"):
    texture_dir = os.path.join(os.path.dirname(os.path.abspath(dump_path)), "scene-textures")
    os.makedirs(texture_dir, exist_ok=True)

    # Start from an empty scene: Blender's default cube, light and camera would
    # otherwise sit at the origin and contaminate the imported bounds and render.
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete()
    for block in (bpy.data.meshes, bpy.data.materials, bpy.data.lights, bpy.data.cameras):
        for datablock in list(block):
            if datablock.users == 0:
                block.remove(datablock)

    collection = bpy.data.collections.new(collection_name)
    bpy.context.scene.collection.children.link(collection)
    bpy.context.view_layer.active_layer_collection = bpy.context.view_layer.layer_collection.children[collection.name]

    material_cache = {}

    def resolve(mat_data):
        if not mat_data:
            return None
        key = json.dumps({k: v for k, v in mat_data.items() if k != "texture"}, sort_keys=True)
        key += "|" + (mat_data.get("texture", {}) or {}).get("png", "")[:64]
        if key not in material_cache:
            material_cache[key] = make_material(mat_data, texture_dir)
        return material_cache[key]

    built = 0
    for entry in plan["meshes"]:
        if entry["kind"] == "raw":
            obj = build_raw(entry)
        else:
            obj = build_parametric(entry)
            if obj is None and entry.get("position"):
                obj = build_raw(entry)  # exact fallback, never drop a mesh
        if obj is None:
            plan["problems"].append("%s: could not be built" % entry["path"])
            continue
        obj.name = entry["name"] or "mesh"
        obj.matrix_world = blender_matrix(entry["matrix"])
        obj.hide_viewport = not entry["visible"]
        obj.hide_render = not entry["visible"]

        mats = entry.get("materials")
        if isinstance(mats, dict):
            mats = [mats]
        for mat_data in mats or []:
            material = resolve(mat_data)
            if material is not None and material.name not in [m.name for m in obj.data.materials]:
                obj.data.materials.append(material)
        built += 1

    # Each three.js light type maps to the Blender lamp that actually behaves like
    # it. Creating everything as a point light gives a flat, dim room.
    for light in plan["lights"]:
        kind = (light.get("type") or "PointLight").lower()
        pos = light.get("position") or [0, 0, 0]
        location = (pos[0], -pos[2], pos[1])
        colour = hex_to_rgba(light.get("color"))[:3]
        intensity = float(light.get("intensity") or 1.0)
        toward_origin = Vector((0.0, 0.0, 0.0)) - Vector(location)

        if kind == "hemispherelight":
            # No hemisphere lamp in Blender: a wide, soft sun from above plus the
            # world colour stands in for sky/ground fill.
            bpy.ops.object.light_add(type="SUN", location=(0.0, 0.0, max(location[2], 3.0)))
            obj = bpy.context.object
            obj.data.energy = intensity * 0.45
            obj.data.angle = math.radians(90.0)
        elif kind == "directionallight":
            bpy.ops.object.light_add(type="SUN", location=location)
            obj = bpy.context.object
            obj.data.energy = intensity * 1.6
            obj.data.angle = math.radians(6.0)
            obj.rotation_euler = toward_origin.to_track_quat("-Z", "Y").to_euler()
        elif kind == "spotlight":
            bpy.ops.object.light_add(type="SPOT", location=location)
            obj = bpy.context.object
            # three.js spot intensity is candela; Blender wants watts. Capped so the
            # coloured practicals do not drown the neutral key light.
            obj.data.energy = intensity * math.pi * 0.9
            obj.data.spot_size = min(math.pi, max(0.1, float(light.get("angle") or 0.5) * 2.0))
            obj.data.spot_blend = max(0.0, min(1.0, float(light.get("penumbra") or 0.0)))
            if light.get("distance") and hasattr(obj.data, "cutoff_distance"):
                # Blender spots have a cutoff radius, not three.js's linear falloff distance.
                obj.data.use_custom_distance = True
                obj.data.cutoff_distance = float(light["distance"])
            obj.rotation_euler = toward_origin.to_track_quat("-Z", "Y").to_euler()
        else:
            bpy.ops.object.light_add(type="POINT", location=location)
            obj = bpy.context.object
            obj.data.energy = intensity * math.pi
            if light.get("distance"):
                obj.data.shadow_soft_size = float(light["distance"]) * 0.05

        obj.name = light.get("name") or kind
        obj.data.color = colour
        obj.location = location

    camera = plan.get("camera")
    if camera and camera.get("matrixWorld"):
        cam_data = bpy.data.cameras.new("SimulationCamera")
        cam_data.lens_unit = "FOV"
        cam_data.angle = math.radians(float(camera.get("fov") or 65.0))
        cam_data.clip_start = float(camera.get("near") or 0.05)
        cam_data.clip_end = float(camera.get("far") or 60.0)
        cam_obj = bpy.data.objects.new("SimulationCamera", cam_data)
        bpy.context.scene.collection.objects.link(cam_obj)
        cam_obj.matrix_world = blender_matrix(camera["matrixWorld"])
        bpy.context.scene.camera = cam_obj

    return built


def arg_value(argv, flag):
    """Value of `--flag value`, or None."""
    if flag not in argv:
        return None
    index = argv.index(flag)
    return argv[index + 1] if index + 1 < len(argv) else None


def render_view(environment, out_path, resolution=(1280, 720)):
    """Render the imported scene from the recreated camera, for parity checks."""
    # Cycles on the CPU: EEVEE and Workbench need a GPU/EGL context, which a
    # headless Linux box often does not have. Cycles renders fine without one.
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 32
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.use_denoising = True
    try:
        scene.cycles.denoiser = "OPENIMAGEDENOISE"
    except Exception:
        pass
    scene.render.resolution_x, scene.render.resolution_y = resolution
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.filepath = out_path
    # Standard instead of AgX/Filmic: the app uses plain tone mapping, so literal
    # colour reproduction compares more honestly than a filmic look.
    try:
        scene.view_settings.view_transform = "Standard"
        scene.view_settings.look = "None"
    except Exception:
        pass

    world = scene.world or bpy.data.worlds.new("World")
    scene.world = world
    world.use_nodes = True
    background = next((n for n in world.node_tree.nodes if n.type == "BACKGROUND"), None)
    if background is not None:
        colour = environment.get("background")
        background.inputs["Color"].default_value = (
            hex_to_rgba(colour) if colour else (0.02, 0.02, 0.03, 1.0)
        )
        background.inputs["Strength"].default_value = 1.0

    bpy.ops.render.render(write_still=True)
    print("[blender] rendered %s" % out_path)


def main():
    argv = sys.argv[1:]
    if "--" in argv:
        argv = argv[argv.index("--") + 1:]
    args = []
    skip = False
    for token in argv:
        if skip:
            skip = False
            continue
        if token in ("--save", "--render"):
            skip = True  # this flag takes a value; do not treat it as a dump path
            continue
        if token.startswith("--"):
            continue
        args.append(token)
    dry_run = "--dry-run" in argv

    if args:
        dump_path = args[0]
    else:
        dump_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "scene-dump.json")

    with open(dump_path, "r", encoding="utf-8") as handle:
        dump = json.load(handle)

    plan = plan_scene(dump)
    summary = describe(plan)
    print("[blender] dump: %s" % dump_path)
    print("[blender] %s" % json.dumps(summary, indent=2))

    if dry_run:
        print("[blender] dry run only; Blender not required.")
        return
    if not HAS_BPY:
        raise SystemExit("bpy is unavailable. Run this inside Blender, or use --dry-run.")

    built = build(plan, dump_path)
    print("[blender] built %d objects." % built)

    from mathutils import Vector

    meshes = [o for o in bpy.data.objects if o.type == "MESH"]
    lights = [o for o in bpy.data.objects if o.type == "LIGHT"]
    cameras = [o for o in bpy.data.objects if o.type == "CAMERA"]
    low = [float("inf")] * 3
    high = [float("-inf")] * 3
    for obj in meshes:
        for corner in obj.bound_box:
            point = obj.matrix_world @ Vector(corner)
            for axis in range(3):
                low[axis] = min(low[axis], point[axis])
                high[axis] = max(high[axis], point[axis])
    report = {
        "meshObjects": len(meshes),
        "lightObjects": len(lights),
        "cameras": len(cameras),
        "materials": len(bpy.data.materials),
        "images": len(bpy.data.images),
        "bounds": {
            "x": [round(low[0], 2), round(high[0], 2)],
            "y": [round(low[1], 2), round(high[1], 2)],
            "z": [round(low[2], 2), round(high[2], 2)],
        },
        "sizeMeters": [round(high[i] - low[i], 2) for i in range(3)],
        "vertexTotal": sum(len(o.data.vertices) for o in meshes),
    }
    lowest = []
    for obj in meshes:
        bottom = min((obj.matrix_world @ Vector(corner)).z for corner in obj.bound_box)
        lowest.append((round(bottom, 2), obj.name))
    report["lowestObjects"] = sorted(lowest)[:3]
    print("[blender] scene report %s" % json.dumps(report))

    base = os.path.splitext(os.path.abspath(dump_path))[0]
    save_path = arg_value(argv, "--save") or base + ".blend"
    render_path = arg_value(argv, "--render") or base + ".png"

    if "--no-save" not in argv:
        # Embed the screen PNGs so the .blend is portable on its own.
        try:
            bpy.ops.file.pack_all()
        except Exception as exc:
            print("[blender] could not pack textures: %s" % exc)
        bpy.ops.wm.save_as_mainfile(filepath=save_path)
        print("[blender] saved %s" % save_path)

    if "--no-render" not in argv and bpy.context.scene.camera:
        render_view(plan.get("environment") or {}, render_path)
    elif "--no-render" not in argv:
        print("[blender] no camera in dump; skipped render")


if __name__ == "__main__":
    main()
