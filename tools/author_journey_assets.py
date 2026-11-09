"""Blender-native authoring pipeline for the modular Journey Playground assets.

Run with Blender 5.2+ in background mode. It never deletes source GLBs; it
copies them to assets/blender/backups before exporting replacement runtime GLBs.
"""

from __future__ import annotations

import math
import os
import shutil
from pathlib import Path

import bpy
from mathutils import Euler


ROOT = Path(__file__).resolve().parents[1]
CHARACTERS = ROOT / "public" / "assets" / "characters"
ENVIRONMENT = ROOT / "public" / "assets" / "environment"
SOURCE = ROOT / "assets" / "blender" / "source"
BACKUP = ROOT / "assets" / "blender" / "backups"

STAGES = [
    ("sales-handover", "Sales handover", -6.25, 0.95, "#48b88a"),
    ("onboarding-queue", "Onboarding queue", -4.15, -0.72, "#55aa89"),
    ("operations-call", "Operations call", -2.05, 0.40, "#efac42"),
    ("learner-ticket", "Learner ticket", 0.00, -0.62, "#7096e8"),
    ("training-access", "Training access", 2.05, 0.34, "#9b7ce6"),
    ("emi-collections", "EMI collections", 4.15, -0.68, "#42b9d9"),
    ("journey-complete", "Journey complete", 6.25, 0.92, "#58c78c"),
]


def reset_scene() -> None:
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    for datablocks in (bpy.data.meshes, bpy.data.curves, bpy.data.materials, bpy.data.cameras, bpy.data.lights):
        for item in list(datablocks):
            if item.users == 0:
                datablocks.remove(item)
    for action in list(bpy.data.actions):
        bpy.data.actions.remove(action)


def material(name: str, hex_colour: str, metallic: float = 0.0, roughness: float = 0.6, emission: float = 0.0):
    value = hex_colour.lstrip("#")
    colour = tuple(int(value[index:index + 2], 16) / 255 for index in (0, 2, 4)) + (1,)
    result = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    result.use_nodes = True
    bsdf = result.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = colour
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Emission Color"].default_value = colour
    bsdf.inputs["Emission Strength"].default_value = emission
    return result


def finish(obj, name: str, mat=None):
    obj.name = name
    if mat:
        obj.data.materials.append(mat)
    bpy.ops.object.shade_smooth_by_angle()
    return obj


def sphere(name, location, scale, mat):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=16, location=location)
    obj = bpy.context.object
    obj.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return finish(obj, name, mat)


def cylinder(name, location, radius, depth, mat, vertices=32):
    bpy.ops.mesh.primitive_cylinder_add(vertices=vertices, radius=radius, depth=depth, location=location)
    return finish(bpy.context.object, name, mat)


def cube(name, location, scale, mat, bevel=0.08):
    bpy.ops.mesh.primitive_cube_add(location=location)
    obj = bpy.context.object
    obj.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    bevel_mod = obj.modifiers.new("Rounded edges", "BEVEL")
    bevel_mod.width = bevel
    bevel_mod.segments = 3
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier=bevel_mod.name)
    return finish(obj, name, mat)


def text_sign(name, text, location, colour):
    bpy.ops.object.text_add(location=location, rotation=(math.pi / 2, 0, 0))
    obj = bpy.context.object
    obj.name = name
    obj.data.body = text
    obj.data.align_x = "CENTER"
    obj.data.align_y = "CENTER"
    obj.data.size = 0.22
    obj.data.extrude = 0.006
    obj.data.bevel_depth = 0.004
    obj.data.materials.append(colour)
    return obj


def empty(name, location, rotation=(0, 0, 0)):
    bpy.ops.object.empty_add(type="PLAIN_AXES", location=location, rotation=rotation)
    obj = bpy.context.object
    obj.name = name
    obj.empty_display_size = 0.18
    return obj


def tree(name, x, z, kind):
    trunk = cylinder(f"{name}_trunk", (x, 0.55, z), 0.13, 1.1, material("Tree bark", "#72472f", roughness=.9), 16)
    if kind == 0:
        sphere(f"{name}_crown_low", (x - .18, 1.28, z), (.52, .62, .42), material("Leaf fern", "#23745b", roughness=.86))
        sphere(f"{name}_crown_high", (x + .2, 1.48, z - .05), (.6, .7, .5), material("Leaf mint", "#4da76c", roughness=.84))
    elif kind == 1:
        for level, radius in enumerate((.62, .48, .34)):
            bpy.ops.mesh.primitive_cone_add(vertices=16, radius1=radius, radius2=.07, depth=.75, location=(x, 1.05 + level * .42, z))
            finish(bpy.context.object, f"{name}_pine_{level}", material("Leaf pine", "#205e54", roughness=.9))
    else:
        sphere(f"{name}_wide", (x, 1.42, z), (.78, .43, .58), material("Leaf lime", "#67b66b", roughness=.86))
        sphere(f"{name}_side", (x - .34, 1.2, z + .06), (.4, .3, .35), material("Leaf fern", "#23745b", roughness=.86))


def lantern(name, x, z):
    dark = material("Lantern bronze", "#563d2b", metallic=.6, roughness=.35)
    glow = material("Lantern glow", "#ffd77a", roughness=.22, emission=2.2)
    cylinder(f"{name}_post", (x, .62, z), .045, 1.24, dark, 12)
    cube(f"{name}_housing", (x, 1.28, z), (.13, .16, .13), dark, .035)
    sphere(f"{name}_light", (x, 1.28, z), (.09, .11, .09), glow)


def make_station(index, stage):
    key, title, x, z, accent = stage
    base = material(f"{key}_base", "#ecf1e5", roughness=.55)
    trim = material(f"{key}_trim", accent, metallic=.22, roughness=.35)
    window = material("Window cyan", "#164d7a", metallic=.35, roughness=.16, emission=.25)
    sign = material("Sign ivory", "#fff3cc", roughness=.42, emission=.1)
    roof_height = 1.2 + (index % 3) * .08
    cylinder(f"station_{index + 1}_plinth", (x, .12, z), .92, .24, base)
    if index in (0, 3, 6):
        cube(f"station_{index + 1}_body", (x, .62, z), (.56, .5, .48), base, .13)
        sphere(f"station_{index + 1}_roof", (x, roof_height, z), (.72, .28, .62), trim)
    elif index in (1, 4):
        cylinder(f"station_{index + 1}_body", (x, .62, z), .58, .76, base)
        bpy.ops.mesh.primitive_cone_add(vertices=32, radius1=.72, radius2=.12, depth=.58, location=(x, 1.28, z))
        finish(bpy.context.object, f"station_{index + 1}_roof", trim)
    else:
        cylinder(f"station_{index + 1}_body", (x, .56, z), .61, .68, base)
        cube(f"station_{index + 1}_roof", (x, 1.14, z), (.68, .18, .62), trim, .16)
    cube(f"station_{index + 1}_door", (x, .42, z + .53), (.18, .35, .035), material("Door navy", "#23395b", roughness=.45), .03)
    cube(f"station_{index + 1}_window", (x, .74, z + .5), (.28, .18, .025), window, .025)
    # Each destination gets an unmistakable roof landmark from its operational role.
    if index == 0:
        cube(f"station_{index + 1}_handover_banner", (x, 1.55, z), (.2, .16, .55), trim, .05)
    elif index == 1:
        sphere(f"station_{index + 1}_queue_beacon", (x, 1.62, z), (.18, .26, .18), trim)
    elif index == 2:
        cylinder(f"station_{index + 1}_call_dial", (x, 1.42, z), .28, .08, trim, 28)
    elif index == 3:
        cube(f"station_{index + 1}_ticket_stack", (x, 1.4, z), (.32, .11, .25), trim, .035)
    elif index == 4:
        bpy.ops.mesh.primitive_torus_add(major_radius=.3, minor_radius=.055, major_segments=28, minor_segments=10, location=(x, 1.45, z), rotation=(math.pi / 2, 0, 0))
        finish(bpy.context.object, f"station_{index + 1}_access_ring", trim)
    elif index == 5:
        bpy.ops.mesh.primitive_torus_add(major_radius=.26, minor_radius=.07, major_segments=28, minor_segments=10, location=(x, 1.42, z), rotation=(math.pi / 2, 0, 0))
        finish(bpy.context.object, f"station_{index + 1}_collection_ring", trim)
    else:
        bpy.ops.mesh.primitive_torus_add(major_radius=.34, minor_radius=.1, major_segments=32, minor_segments=12, location=(x, 1.36, z), rotation=(math.pi / 2, 0, 0))
        finish(bpy.context.object, f"station_{index + 1}_completion_arch", trim)
    cube(f"{key}_sign_board", (x, 1.47, z + .78), (1.0, .23, .05), material("Sign navy", "#0e284a", metallic=.18, roughness=.35), .05)
    text_sign(f"{key}_sign", title, (x, 1.47, z + .84), sign)
    entrance = (x, .22, z + .98)
    empty(f"{key}_approach", (x, .22, 2.62))
    empty(f"{key}_entrance", entrance)
    empty(f"{key}_wise_interaction", (x - .62, .22, z + 1.42), (0, 0, 0))
    empty(f"{key}_nova_interaction", (x + .72, .22, z + 1.58), (0, 0, 0))
    empty(f"{key}_departure", (x, .22, 2.62))
    empty(f"{key}_building_collision", (x, .7, z))


def make_distinct_station(index, stage):
    """Purpose-shaped destination architecture while keeping the existing route anchors."""
    key, title, x, z, accent = stage
    ivory = material("Architecture ivory", "#edf1e8", roughness=.52)
    navy = material("Architecture navy", "#14365d", metallic=.15, roughness=.34)
    glass = material("Architecture glass", "#4cb9d7", metallic=.28, roughness=.14, emission=.22)
    trim = material(f"{key}_accent", accent, metallic=.2, roughness=.32)
    sign = material("Sign ivory", "#fff3cc", roughness=.42, emission=.1)
    cylinder(f"{key}_foundation", (x, .12, z), 1.1 if index in (1, 4, 6) else .94, .24, ivory)
    if index == 0:  # reception and handover counter
        cube(f"{key}_reception", (x, .65, z), (.7, .52, .48), ivory, .15)
        cube(f"{key}_canopy", (x, 1.3, z + .38), (.88, .12, .3), trim, .08)
        cube(f"{key}_counter", (x, .46, z + .58), (.52, .2, .13), navy, .06)
        for offset in (-.32, 0, .32): cube(f"{key}_document_{offset}", (x + offset, 1.28, z), (.1, .05, .24), glass, .02)
    elif index == 1:  # wide onboarding hub and terminals
        cube(f"{key}_hall", (x, .7, z), (1.0, .56, .5), ivory, .16)
        cube(f"{key}_roof", (x, 1.34, z), (1.16, .14, .64), trim, .12)
        for offset in (-.58, 0, .58):
            cube(f"{key}_terminal_{offset}", (x + offset, .54, z + .57), (.12, .26, .06), glass, .025)
            cube(f"{key}_entry_{offset}", (x + offset, .36, z + .55), (.16, .3, .04), navy, .02)
    elif index == 2:  # communications tower and call pods
        cylinder(f"{key}_tower", (x, .82, z), .48, 1.22, ivory, 40)
        cylinder(f"{key}_signal", (x, 1.55, z), .1, .52, trim, 20)
        for offset in (-.64, .64):
            cylinder(f"{key}_pod_{offset}", (x + offset, .52, z + .12), .28, .66, navy, 28)
            sphere(f"{key}_screen_{offset}", (x + offset, .62, z + .37), (.17, .13, .025), glass)
        bpy.ops.mesh.primitive_torus_add(major_radius=.42, minor_radius=.055, location=(x, 1.67, z), rotation=(math.pi / 2, 0, 0))
        finish(bpy.context.object, f"{key}_signal_ring", trim)
    elif index == 3:  # helpdesk with front-facing service counter
        cube(f"{key}_support_hall", (x, .68, z), (.88, .55, .5), ivory, .14)
        cube(f"{key}_support_desk", (x, .5, z + .62), (.72, .22, .13), navy, .06)
        cube(f"{key}_ticket_display", (x, 1.2, z + .52), (.34, .2, .04), glass, .02)
        for offset in (-.45, .45): cube(f"{key}_service_pillar_{offset}", (x + offset, 1.08, z + .48), (.07, .44, .07), trim, .03)
    elif index == 4:  # academy with a broad classroom roofline
        cube(f"{key}_academy", (x, .68, z), (1.08, .52, .52), ivory, .12)
        bpy.ops.mesh.primitive_cone_add(vertices=4, radius1=1.22, radius2=.82, depth=.48, location=(x, 1.42, z), rotation=(0, math.pi / 4, 0))
        finish(bpy.context.object, f"{key}_academy_roof", trim)
        for offset in (-.62, -.2, .2, .62): cube(f"{key}_class_window_{offset}", (x + offset, .82, z + .54), (.14, .16, .025), glass, .02)
    elif index == 5:  # finance service hall and payment terminals
        cube(f"{key}_finance_hall", (x, .68, z), (.82, .56, .52), ivory, .15)
        cube(f"{key}_finance_roof", (x, 1.38, z), (.94, .14, .64), navy, .1)
        for offset in (-.34, .34):
            cube(f"{key}_payment_terminal_{offset}", (x + offset, .58, z + .58), (.16, .3, .06), glass, .025)
            cylinder(f"{key}_receipt_{offset}", (x + offset, 1.24, z), .08, .28, trim, 16)
    else:  # landmark completion plaza
        for offset in (-.62, .62): cylinder(f"{key}_gateway_pillar_{offset}", (x + offset, .82, z), .18, 1.38, ivory, 28)
        bpy.ops.mesh.primitive_torus_add(major_radius=.63, minor_radius=.14, location=(x, 1.32, z), rotation=(math.pi / 2, 0, 0))
        finish(bpy.context.object, f"{key}_completion_gateway", trim)
        cylinder(f"{key}_milestone", (x, .62, z + .22), .16, .74, navy, 24)
        sphere(f"{key}_milestone_light", (x, 1.08, z + .22), (.2, .2, .2), material("Completion glow", "#ffd76b", roughness=.2, emission=1.7))
    cube(f"{key}_sign_frame", (x, 1.72, z + .78), (1.08, .2, .055), navy, .06)
    text_sign(f"{key}_sign", title, (x, 1.72, z + .845), sign)
    empty(f"{key}_approach", (x, .22, 2.62))
    empty(f"{key}_entrance", (x, .22, z + .98))
    empty(f"{key}_wise_interaction", (x - .62, .22, z + 1.42))
    empty(f"{key}_nova_interaction", (x + .72, .22, z + 1.58))
    empty(f"{key}_departure", (x, .22, 2.62))
    empty(f"{key}_building_collision", (x, .7, z))


def make_world():
    reset_scene()
    grass = material("Island grass", "#4e9f64", roughness=.92)
    cliff = material("Island cliff", "#1e6258", roughness=.88)
    water = material("River water", "#127bb3", metallic=.32, roughness=.18, emission=.08)
    path = material("Journey path", "#ead9a4", roughness=.72)
    bridge = material("Bridge wood", "#8f5632", roughness=.7)
    glow = material("Path glow", "#8cefc0", roughness=.28, emission=.75)
    sphere("island_cliff", (0, -.63, 0), (10.4, .9, 7.25), cliff)
    sphere("island_grass", (0, -.42, 0), (9.96, .62, 6.86), grass)
    cube("river", (0, -.02, -3.2), (9.3, .015, 1.1), water, .02)
    for x in (-7.3, -4.8, -2.3, .2, 2.8, 5.3, 7.6):
        cube(f"river_highlight_{x}", (x, .01, -3.22), (.6, .008, .035), material("Water highlight", "#c5f5ff", roughness=.2, emission=.32), .02)
    curve = bpy.data.curves.new("journey_path_curve", "CURVE")
    curve.dimensions = "3D"
    curve.bevel_depth = .16
    curve.bevel_resolution = 4
    spline = curve.splines.new("BEZIER")
    spline.bezier_points.add(len(STAGES) - 1)
    for point, (_, _, x, z, _) in zip(spline.bezier_points, STAGES):
        point.co = (x, .06, 2.62)
        point.handle_left_type = point.handle_right_type = "AUTO"
    path_obj = bpy.data.objects.new("journey_route", curve)
    bpy.context.collection.objects.link(path_obj)
    path_obj.data.materials.append(path)
    for x in (-.7, .7):
        for z in (-3.92, -2.48):
            cylinder("bridge_post", (x, .5, z), .07, 1.0, bridge, 12)
    for z in (-3.72, -3.3, -2.88):
        cube("bridge_plank", (0, .23, z), (1.1, .08, .14), bridge, .04)
    for x in (-7.9, -6.7, -5.2, -3.8, -1.4, .8, 3.2, 5.7, 7.2):
        lantern(f"lantern_{x}", x, 2.95)
    tree_data = [(-8.4, -2.6), (-7.0, -3.8), (-5.6, -4.25), (-3.75, -4.0), (-1.25, -4.25), (1.25, -4.1), (3.8, -4.2), (5.8, -3.75), (7.5, -3.0), (8.35, -1.85), (-8.45, -1.2)]
    for index, (x, z) in enumerate(tree_data):
        tree(f"perimeter_tree_{index}", x, z, index % 3)
    for index, stage in enumerate(STAGES):
        make_distinct_station(index, stage)
    for index, (_, _, x, _, _) in enumerate(STAGES):
        cylinder(f"journey_marker_{index + 1}", (x, .075, 2.62), .13, .03, glow, 20)
    bpy.context.scene.world.color = (0.015, .05, .12)
    bpy.context.scene["journey_layout_version"] = 1
    bpy.context.scene["vegetation_exclusion"] = "foreground, route, signs, station entrances and interaction anchors"
    SOURCE.mkdir(parents=True, exist_ok=True)
    ENVIRONMENT.mkdir(parents=True, exist_ok=True)
    BACKUP.mkdir(parents=True, exist_ok=True)
    output = ENVIRONMENT / "journey-world.glb"
    backup = BACKUP / "journey-world-before-architecture-refinement.glb"
    if output.exists() and not backup.exists():
        shutil.copy2(output, backup)
    bpy.ops.wm.save_as_mainfile(filepath=str(SOURCE / "Journey_World.blend"))
    bpy.ops.export_scene.gltf(filepath=str(ENVIRONMENT / "journey-world.glb"), export_format="GLB", export_yup=True, export_materials="EXPORT")


def set_pose(armature, rotations, frame):
    bpy.context.scene.frame_set(frame)
    for bone_name, rotation in rotations.items():
        bone = armature.pose.bones.get(bone_name)
        if not bone:
            continue
        bone.rotation_mode = "QUATERNION"
        bone.rotation_quaternion = Euler(rotation, "XYZ").to_quaternion()
        bone.keyframe_insert(data_path="rotation_quaternion", frame=frame)


def make_action(armature, name, poses):
    armature.animation_data_create()
    action = bpy.data.actions.get(name)
    if action:
        bpy.data.actions.remove(action)
    action = bpy.data.actions.new(name)
    armature.animation_data.action = action
    for frame, rotation in poses:
        set_pose(armature, rotation, frame)
    action.frame_range = (poses[0][0], poses[-1][0])


def make_character(source_name, output_name, required_actions):
    reset_scene()
    backup_source = BACKUP / f"{Path(source_name).stem}-before-production-authoring.glb"
    source = backup_source if backup_source.exists() else CHARACTERS / source_name
    bpy.ops.import_scene.gltf(filepath=str(source))
    armature = next(item for item in bpy.context.scene.objects if item.type == "ARMATURE")
    armature.name = output_name.split(".")[0] + "_Skeleton"
    for bone in armature.pose.bones:
        bone.rotation_mode = "QUATERNION"
    walk_poses = []
    for frame, phase in ((1, 0), (7, 1), (13, 0), (19, -1), (25, 0)):
        stride = .46 * phase
        lift_left = max(0, phase)
        lift_right = max(0, -phase)
        walk_poses.append((frame, {
            "pelvis": (.025 * abs(phase), 0, .035 * phase), "spine": (-.025 * abs(phase), 0, -.02 * phase),
            "upperLeg.L": (stride, 0, 0), "upperLeg.R": (-stride, 0, 0),
            "lowerLeg.L": (-.72 * lift_left, 0, 0), "lowerLeg.R": (-.72 * lift_right, 0, 0),
            "foot.L": (.38 * lift_left, 0, 0), "foot.R": (.38 * lift_right, 0, 0),
            "upperArm.L": (-.3 * phase, 0, 0), "upperArm.R": (.3 * phase, 0, 0),
            "foreArm.L": (-.12 * lift_right, 0, 0), "foreArm.R": (-.12 * lift_left, 0, 0), "neck": (0, 0, -.02 * phase),
        }))
    make_action(armature, "FastWalk", walk_poses)
    make_action(armature, "TurnLeft", [(1, {}), (10, {"root": (0, 0, .34), "spine": (0, 0, .12), "head": (0, 0, .12)}), (20, {"root": (0, 0, .62), "spine": (0, 0, .18), "head": (0, 0, .18)})])
    make_action(armature, "TurnRight", [(1, {}), (10, {"root": (0, 0, -.34), "spine": (0, 0, -.12), "head": (0, 0, -.12)}), (20, {"root": (0, 0, -.62), "spine": (0, 0, -.18), "head": (0, 0, -.18)})])
    make_action(armature, "Explain", [(1, {}), (9, {"upperArm.R": (-.54, 0, -.18), "foreArm.R": (-.62, 0, 0), "upperArm.L": (-.18, 0, .1)}), (18, {"upperArm.L": (-.5, 0, .15), "foreArm.L": (-.48, 0, 0), "upperArm.R": (-.22, 0, -.08)}), (27, {})])
    for action in required_actions:
        if bpy.data.actions.get(action) is None:
            make_action(armature, action, [(1, {}), (18, {})])
    SOURCE.mkdir(parents=True, exist_ok=True)
    BACKUP.mkdir(parents=True, exist_ok=True)
    output = CHARACTERS / output_name
    backup = BACKUP / f"{output.stem}-before-production-authoring.glb"
    if not backup.exists():
        shutil.copy2(output, backup)
    bpy.ops.wm.save_as_mainfile(filepath=str(SOURCE / f"{output.stem.title()}.blend"))
    bpy.ops.export_scene.gltf(filepath=str(output), export_format="GLB", export_yup=True, export_animations=True, export_animation_mode="ACTIONS", export_force_sampling=True, export_materials="EXPORT")


def main():
    make_character("wise.glb", "wise.glb", ("Idle", "Walk", "Talk", "Listen", "Wave", "Point", "Celebrate"))
    make_character("nova.glb", "nova.glb", ("Idle", "Walk", "Talk", "Listen", "Think", "Curious", "React", "Wave", "Celebrate"))
    if os.environ.get("JOURNEY_CHARACTERS_ONLY") != "1":
        make_world()
    print("JOURNEY_AUTHORING_COMPLETE", SOURCE, CHARACTERS, ENVIRONMENT)


if __name__ == "__main__":
    main()
