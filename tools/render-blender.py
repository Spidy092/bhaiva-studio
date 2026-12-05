"""Headless finishing pass for an approved GLB exported by Bhaiva Studio."""
import argparse
from pathlib import Path
import math
import sys
import bpy
from mathutils import Vector

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("model", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--width", type=int, default=1200, choices=range(300, 3001), metavar="300–3000")
    parser.add_argument("--samples", type=int, default=32, choices=range(4, 513), metavar="4–512")
    parser.add_argument("--front", choices=["North", "East", "South", "West"], required=True)
    a = parser.parse_args(sys.argv[sys.argv.index("--") + 1:])
    src = a.model.resolve(strict=True)
    out = a.output.resolve()
    if src.suffix.lower() != ".glb" or out.suffix.lower() != ".png":
        parser.error("Use an approved studio .glb and a .png output.")
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(src))
    scene = bpy.context.scene
    mesh = [o for o in scene.objects if o.type == "MESH"]
    if not mesh:
        raise RuntimeError("No modeled geometry in GLB.")
    pts = [o.matrix_world @ Vector(c) for o in mesh for c in o.bound_box]
    lo, hi = [Vector([fn(p[i] for p in pts) for i in range(3)]) for fn in (min, max)]
    center = (lo + hi) / 2
    span = max(2, hi.x - lo.x, hi.y - lo.y, hi.z - lo.z)
    scene.world = bpy.data.worlds.new("Bhaiva ambient")
    scene.world.use_nodes = True
    world = scene.world.node_tree.nodes.get("Background")
    world.inputs["Color"].default_value = (0.68, 0.77, 0.93, 1)
    world.inputs["Strength"].default_value = 0.30
    bpy.ops.mesh.primitive_plane_add(size=span * 145, location=(center.x, center.y, lo.z - .015))
    ground = bpy.context.object
    mat = bpy.data.materials.new("Matte landscaping base")
    mat.diffuse_color = (.41, .48, .42, 1)
    mat.use_nodes = True
    mat.node_tree.nodes.get("Principled BSDF").inputs["Base Color"].default_value = (.41, .48, .42, 1)
    mat.node_tree.nodes.get("Principled BSDF").inputs["Roughness"].default_value = .92
    ground.data.materials.append(mat)
    # glTF project +Z/south imports to Blender -Y; project +Y becomes Blender +Z.
    side = {"South": Vector((0,-1,0)), "North": Vector((0,1,0)), "East": Vector((1,0,0)), "West": Vector((-1,0,0))}[a.front]
    right = Vector((-side.y, side.x, 0))
    def aim(obj, pos):
        obj.rotation_euler = (pos - obj.location).to_track_quat("-Z", "Y").to_euler()
    def light(name, loc, power, size, color):
        data = bpy.data.lights.new(name, "AREA"); data.energy = power; data.shape = "DISK"; data.size = size; data.color = color
        o = bpy.data.objects.new(name, data); scene.collection.objects.link(o); o.location = loc; aim(o, center)
    light("Soft key", center + side * span + right * span + Vector((0, 0, span * 1.7)), 440 * span ** 2, span * 1.4, (1, .91, .78))
    light("Sky fill", center - right * span * 1.3 + Vector((0, 0, span)), 155 * span ** 2, span * 1.8, (.80, .91, 1))
    camera_data = bpy.data.cameras.new("Exterior camera")
    camera = bpy.data.objects.new("Exterior camera", camera_data)
    scene.collection.objects.link(camera)
    camera.location = center + side * span * 1.72 + right * span * .97 + Vector((0, 0, span * .8))
    aim(camera, Vector((center.x, center.y, lo.z + (hi.z - lo.z) * .4)))
    camera.data.lens = 50
    camera.data.clip_end = span * 220
    scene.camera = camera
    scene.render.engine = "CYCLES"
    scene.cycles.samples = a.samples
    scene.cycles.use_denoising = False
    scene.render.resolution_x = a.width
    scene.render.resolution_y = int(a.width * .65)
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.filepath = str(out)
    bpy.ops.render.render(write_still=True)
    if not out.is_file() or out.stat().st_size < 1000:
        raise RuntimeError("No valid render was generated.")

if __name__ == "__main__":
    main()
