"""Lights the reef market in Blender (Cycles) and saves the result for the site.

  pip install bpy pillow numpy
  python3 bake.py /tmp/market ../bake

For every point of the market it measures five things: lantern light (red, green,
blue, with light bouncing between shells, jars and rock), how much open water it
sees, and how much sun reaches it. They are stored as five grey pictures stacked
in one WebP: market.webp (one pixel per point) and floor.webp (the sand, from above).
"""
import json, math, sys, time
import numpy as np, bpy
from PIL import Image

src, out, spp = sys.argv[1], sys.argv[2], int(sys.argv[3]) if len(sys.argv) > 3 else 24
SAND, FLOOR = -22.5, dict(x0=-104.0, x1=16.0, z0=-14.0, z1=10.0, w=960, h=192)
load = lambda n, k: np.fromfile(f"{src}/{n}.bin", np.float32).reshape(-1, k)
pos, nor, col, glow = load("pos", 3), load("nor", 3), load("col", 3), load("glow", 1)[:, 0]
idx = np.fromfile(f"{src}/idx.bin", np.uint32).reshape(-1, 3).astype(np.int32); lamps = json.load(open(f"{src}/lamps.json"))

bpy.ops.wm.read_factory_settings(use_empty=True); scene = bpy.context.scene
scene.render.engine = "CYCLES"; C = scene.cycles; C.device = "CPU"; C.samples = spp; C.use_adaptive_sampling = False; C.max_bounces = 4; C.diffuse_bounces = 3; C.sample_clamp_indirect = 3.0; C.use_denoising = False

def mesh(name, verts, faces):
    m = bpy.data.meshes.new(name); m.vertices.add(len(verts)); m.vertices.foreach_set("co", verts.astype(np.float32).ravel())
    m.loops.add(faces.size); m.loops.foreach_set("vertex_index", faces.ravel()); m.polygons.add(len(faces)); m.polygons.foreach_set("loop_start", np.arange(0, faces.size, 3, dtype=np.int32)); m.update(calc_edges=True)
    o = bpy.data.objects.new(name, m); scene.collection.objects.link(o); return o
def material(name, attribute=None):
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); d = t.nodes.new("ShaderNodeBsdfDiffuse"); o = t.nodes.new("ShaderNodeOutputMaterial"); d.inputs[0].default_value = (.5, .45, .36, 1)
    if attribute:
        a = t.nodes.new("ShaderNodeVertexColor"); a.layer_name = attribute; t.links.new(a.outputs[0], d.inputs[0]); e = t.nodes.new("ShaderNodeEmission"); s = t.nodes.new("ShaderNodeAddShader"); g = t.nodes.new("ShaderNodeVertexColor"); g.layer_name = "Glow"
        t.links.new(g.outputs[0], e.inputs[0]); t.links.new(d.outputs[0], s.inputs[0]); t.links.new(e.outputs[0], s.inputs[1]); t.links.new(s.outputs[0], o.inputs[0]); m["emit"] = e.name
    else: t.links.new(d.outputs[0], o.inputs[0])
    return m

# the market itself: it casts shadows, bounces light, and the jars glow
world_mesh = mesh("market", pos, idx); rgba = np.ones((len(pos), 4), np.float32)
rgba[:, :3] = np.clip(col, 0, 1) * .62; world_mesh.data.color_attributes.new("Col", "FLOAT_COLOR", "POINT").data.foreach_set("color", rgba.ravel())
rgba[:, :3] = np.clip(col, 0, 1) * glow[:, None]; world_mesh.data.color_attributes.new("Glow", "FLOAT_COLOR", "POINT").data.foreach_set("color", rgba.ravel()); stuff = material("stuff", "Col"); world_mesh.data.materials.append(stuff)
sand = mesh("sand", np.array([[-160, SAND, -60], [70, SAND, -60], [70, SAND, 40], [-160, SAND, 40]], np.float32), np.array([[0, 2, 1], [0, 3, 2]], np.int32)); sand.data.materials.append(material("sand"))

# one tiny triangle per point, a hair above the surface: that is what gets measured
fx = np.linspace(FLOOR["x0"], FLOOR["x1"], FLOOR["w"]); fz = np.linspace(FLOOR["z0"], FLOOR["z1"], FLOOR["h"]); gx, gz = np.meshgrid(fx, fz)
P = np.concatenate([pos, np.stack([gx.ravel(), np.full(gx.size, SAND), gz.ravel()], 1)]); N = np.concatenate([nor, np.tile([0, 1, 0], (gx.size, 1))]).astype(np.float64)
a = np.cross(N, np.where(np.abs(N[:, 1:2]) < .9, [[0., 1., 0.]], [[1., 0., 0.]])); a /= np.linalg.norm(a, axis=1, keepdims=True) + 1e-9; b = np.cross(N, a); base = P + N * .025; r = .012
tri = np.stack([base + a * r, base - a * r * .5 + b * r * .866, base - a * r * .5 - b * r * .866], 1).reshape(-1, 3); probe = mesh("probe", tri, np.arange(len(tri), dtype=np.int32).reshape(-1, 3)); probe.data.materials.append(material("probe"))
for k in ("diffuse", "glossy", "shadow", "transmission", "volume_scatter"): setattr(probe, f"visible_{k}", False)
probe.data.color_attributes.new("Bake", "FLOAT_COLOR", "CORNER"); probe.data.attributes.active_color_name = "Bake" if hasattr(probe.data.attributes, "active_color_name") else None
probe.data.color_attributes.active_color = probe.data.color_attributes["Bake"]
bpy.context.view_layer.objects.active = probe; probe.select_set(True)

world = bpy.data.worlds.new("w"); scene.world = world; world.use_nodes = True; sky = world.node_tree.nodes["Background"] if "Background" in world.node_tree.nodes else None
if sky is None: sky = world.node_tree.nodes.new("ShaderNodeBackground"); w = world.node_tree.nodes.new("ShaderNodeOutputWorld"); world.node_tree.links.new(sky.outputs[0], w.inputs[0])
sky.inputs[0].default_value = (1, 1, 1, 1); lights = []
for x, y, z, s, cr, cg, cb in lamps:
    l = bpy.data.lights.new("l", "POINT"); l.shadow_soft_size = s * .9; k = max(cr, cg, cb); l.color = (cr / k, cg / k, cb / k); l.energy = 1600 * (s / .52) ** 2.4; o = bpy.data.objects.new("l", l); o.location = (x, SAND + y + (.2 if s > .4 else .1), z); scene.collection.objects.link(o); lights.append(o)
sun = bpy.data.lights.new("sun", "SUN"); sun.energy = math.pi; sun.angle = .05; so = bpy.data.objects.new("sun", sun); scene.collection.objects.link(so)
from mathutils import Vector
so.rotation_mode = "QUATERNION"; so.rotation_quaternion = Vector((-.44, .82, .34)).normalized().to_track_quat("Z", "Y")

def bake(name, lamp, sky_on, sun_on, samples, parts):
    t = time.time(); C.samples = samples; so.hide_render = not sun_on; sky.inputs[1].default_value = 1.0 if sky_on else 0.0; stuff.node_tree.nodes[stuff["emit"]].inputs[1].default_value = 3.0 if lamp else 0.0
    for l in lights: l.hide_render = not lamp
    bpy.ops.object.bake(type="DIFFUSE", pass_filter=parts, target="VERTEX_COLORS"); v = np.empty(len(tri) * 4, np.float32); probe.data.color_attributes["Bake"].data.foreach_get("color", v)
    v = v.reshape(-1, 3, 4)[:, :, :3].mean(1); print(name, f"{time.time() - t:.0f}s", "median", np.median(v, 0).round(3), "99%", np.percentile(v, 99, axis=0).round(3), flush=True); return v
glowing = bake("lanterns", True, False, False, spp, {"DIRECT", "INDIRECT"}); open_ = bake("open water", False, True, False, spp, {"DIRECT", "INDIRECT"}).mean(1); sunny = bake("sun", False, False, True, max(4, spp // 3), {"DIRECT"}).mean(1)

# smooth the last grain away: each point leans on its neighbours that face the same way
n = len(pos); e = np.concatenate([idx[:, [0, 1]], idx[:, [1, 2]], idx[:, [2, 0]]]); w = np.clip((nor[e[:, 0]] * nor[e[:, 1]]).sum(1), 0, 1) ** 4
def smooth(v, times):
    for _ in range(times):
        t, k = v[:n].copy(), np.ones(n)
        for i, j in ((0, 1), (1, 0)): t += np.bincount(e[:, i], w * v[e[:, j]], n); k += np.bincount(e[:, i], w, n)
        v[:n] = t / k
    f = v[n:].reshape(FLOOR["h"], FLOOR["w"]); f[1:-1, 1:-1] = (f[1:-1, 1:-1] * 2 + f[:-2, 1:-1] + f[2:, 1:-1] + f[1:-1, :-2] + f[1:-1, 2:]) / 6
    return v
glowing = np.stack([smooth(glowing[:, k].astype(np.float64), 3) for k in range(3)], 1); open_ = smooth(open_.astype(np.float64), 2); sunny = smooth(sunny.astype(np.float64), 1)
planes = np.stack([*glowing.T / 4.0, open_, sunny]); planes = (np.sqrt(np.clip(planes, 0, 1)) * 255 + .5).astype(np.uint8); n = len(pos)
W = 640; H = math.ceil(n / W); sheet = np.zeros((5, W * H), np.uint8); sheet[:, :n] = planes[:, :n]; Image.fromarray(sheet.reshape(5 * H, W)).save(f"{out}/market.webp", quality=90, method=6)
Image.fromarray(planes[:, n:].reshape(5 * FLOOR["h"], FLOOR["w"])).save(f"{out}/floor.webp", quality=90, method=6); print("points", n, "size", W, H)
