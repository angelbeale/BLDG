"""Convert a Rhino FBX export into a web-ready GLB for the viewer.

    blender -b --factory-startup --python tools/convert.py -- source/house.fbx public/houses/<slug>/model.glb

- Merges all objects into one per material (thousands of draw calls -> a few dozen).
- Repairs materials the FBX translation gets wrong: roughness maps used as colour,
  stone and grass marked as metal, metals that come through black.
- Caps textures at 1024 px and compresses geometry (Draco).
"""
import bpy, bmesh, sys, os

src, dst = sys.argv[sys.argv.index('--') + 1:][:2]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath=src)
scene = bpy.context.scene


def lin(hex_):
    """sRGB hex -> linear RGBA, as Blender's colour inputs expect."""
    c = [int(hex_[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return [v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c] + [1]


# Per-material fixes, by material name. Any field may be left out.
#   color: used when the material has no usable colour texture
#   metal / rough: metallic and roughness values
FIX = {
    'WALLS':        dict(color='#e9e6df', rough=0.85),
    'CEILING':      dict(rough=0.6),
    'WOOD':         dict(color='#9a7350', rough=0.6),
    'WOOD_2':       dict(color='#9a7350', rough=0.6),
    'WOOD_FLOOR':   dict(rough=0.5),
    'WOOD_V':       dict(rough=0.6),
    'WALNUT':       dict(rough=0.55),
    'CLADDING':     dict(rough=0.75),
    'PAVER':        dict(rough=0.85),
    'GRASS':        dict(rough=0.95),
    'MARBLE':       dict(color='#e7e3dc', rough=0.25),
    'MASTER_STONE': dict(color='#e7e3dc', rough=0.3),
    'CARPET':       dict(rough=0.95),
    'BEDDING':      dict(rough=0.9),
    'BEDDING_2':    dict(rough=0.9),
    'PORCELAIN':    dict(rough=0.1),
    'Material_6':   dict(rough=0.6),
    'TIN':          dict(color='#3a3a3a', metal=0.8, rough=0.45),
    'MIRROR':       dict(color='#f2f2f2', metal=1, rough=0.03, notex=True),
    'BRASS':        dict(color='#b58a4a', metal=1, rough=0.35),
    'gold':         dict(color='#c9a24a', metal=1, rough=0.3),
    '/_BRASS':      dict(metal=1, rough=0.4),
}
GLASS = ('GLASS', 'GLASS (1)')

images = {os.path.basename(i.filepath).lower(): i for i in bpy.data.images}
missing = lambda img: img is None or img.size[0] == 0


def colour_version(img):
    """For a roughness map from a texture set, the set's colour map, if it was embedded."""
    name = os.path.basename(img.filepath).lower()
    for a, b in (('_roughness', '_albedo'), ('_rough', '_albedo')):
        if a in name:
            alt = images.get(name.replace(a, b))
            if alt and not missing(alt):
                return alt
    return None


for m in bpy.data.materials:
    if not m.use_nodes:
        continue
    nt = m.node_tree
    bsdf = next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    if not bsdf:
        continue
    fix = FIX.get(m.name, {})
    unlink = lambda inp: [nt.links.remove(l) for l in list(bsdf.inputs[inp].links)]

    # Inputs wired to missing image files: disconnect.
    for inp in ('Base Color', 'Normal', 'Alpha', 'Roughness', 'Metallic'):
        for l in list(bsdf.inputs[inp].links):
            n = l.from_node
            while n.type != 'TEX_IMAGE' and any(i.is_linked for i in n.inputs):
                n = next(i for i in n.inputs if i.is_linked).links[0].from_node
            if n.type == 'TEX_IMAGE' and missing(n.image):
                nt.links.remove(l)

    # Colour: swap a roughness map for its colour map, or fall back to a flat colour.
    base = bsdf.inputs['Base Color']
    if base.is_linked:
        tex = base.links[0].from_node
        if fix.get('notex'):
            unlink('Base Color')
        elif tex.type == 'TEX_IMAGE' and 'rough' in os.path.basename(tex.image.filepath).lower():
            alt = colour_version(tex.image)
            if alt:
                tex.image = alt
                alt.colorspace_settings.name = 'sRGB'
            else:
                unlink('Base Color')
    if not base.is_linked and 'color' in fix:
        base.default_value = lin(fix['color'])

    # Metal and roughness as values; transparency only for glass.
    unlink('Metallic')
    unlink('Roughness')
    bsdf.inputs['Metallic'].default_value = fix.get('metal', 0)
    if 'rough' in fix:
        bsdf.inputs['Roughness'].default_value = fix['rough']
    if m.name not in GLASS:
        unlink('Alpha')
        bsdf.inputs['Alpha'].default_value = 1
        m.blend_method = 'OPAQUE'
    else:
        m.blend_method = 'BLEND'

# Keep only meshes, then one object per material.
for o in list(scene.objects):
    if o.type != 'MESH':
        bpy.data.objects.remove(o, do_unlink=True)
meshes = [o for o in scene.objects if o.type == 'MESH']
bpy.ops.object.select_all(action='DESELECT')
for o in meshes:
    o.select_set(True)
bpy.context.view_layer.objects.active = meshes[0]
bpy.ops.object.make_single_user(object=True, obdata=True)

# Faces whose texture mapping was lost (UVs collapsed or stretched) show
# smeared textures. Give them a box projection at real-world size instead.
TILE = {  # metres per texture repeat
    'MASTER_STONE': 2, 'MARBLE': 2, 'CLADDING': 2, 'PAVER': 1.5, 'GRASS': 4,
    'WOOD': 1.5, 'WOOD_2': 1.5, 'WOOD_FLOOR': 2, 'CEILING': 2, 'WOOD_V': 1.5,
    'WALNUT': 1, 'CARPET': 1, 'WALLS': 2,
}
STRETCH = 6  # a face whose texture is stretched more than this in one direction is re-mapped
DENSITY = (0.1, 20)  # texture repeats per metre outside this range: re-mapped
# Library textures made to tile at real size: always box-projected.
ALWAYS = {'CLADDING', 'PAVER', 'GRASS'}
fixed = 0
for o in [o for o in scene.objects if o.type == 'MESH']:
    me = o.data
    if not me.uv_layers:
        me.uv_layers.new()
    bm = bmesh.new()
    bm.from_mesh(me)
    uv = bm.loops.layers.uv.active
    mw = o.matrix_world
    for f in bm.faces:
        mat = me.materials[f.material_index] if f.material_index < len(me.materials) else None
        size = TILE.get(mat.name if mat else '', 0)
        if not size or f.calc_area() < 1e-6:
            continue
        if mat.name not in ALWAYS:
            # Texture scale along each edge: if it differs a lot between edges the
            # texture is smeared on this face; if it is far too small or large, it
            # is magnified to a blur or shrunk to noise.
            scales = []
            for l in f.loops:
                nxt = l.link_loop_next
                world = ((mw @ nxt.vert.co) - (mw @ l.vert.co)).length
                if world > 1e-4:
                    scales.append((nxt[uv].uv - l[uv].uv).length / world)
            if (scales and min(scales) > 1e-6 and max(scales) / min(scales) < STRETCH
                    and DENSITY[0] < sum(scales) / len(scales) < DENSITY[1]):
                continue  # mapped fine
        n = (mw.to_3x3() @ f.normal).normalized()
        ax = max(range(3), key=lambda i: abs(n[i]))
        a, b = [i for i in range(3) if i != ax]
        for l in f.loops:
            w = mw @ l.vert.co
            l[uv].uv = (w[a] / size, w[b] / size)
        fixed += 1
    bm.to_mesh(me)
    bm.free()
print('== re-mapped faces', fixed)

bpy.ops.object.join()
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.mesh.separate(type='MATERIAL')
bpy.ops.object.mode_set(mode='OBJECT')
for o in scene.objects:
    if o.type == 'MESH' and o.data.materials and o.data.materials[0]:
        o.name = o.data.name = o.data.materials[0].name

for img in bpy.data.images:
    if img.size[0] > 1024 or img.size[1] > 1024:
        img.scale(1024, 1024)
        img.pack()

os.makedirs(os.path.dirname(dst), exist_ok=True)
bpy.ops.export_scene.gltf(
    filepath=dst,
    export_format='GLB',
    export_yup=True,
    export_apply=True,
    export_image_format='JPEG',
    export_draco_mesh_compression_enable=True,
    export_draco_mesh_compression_level=6,
    export_cameras=False,
    export_lights=False,
)
print('== exported', dst, len(scene.objects), 'objects')
