# BLDG

Walk-through viewer for house models. Open a house with `?house=<slug>`;
add `&debug` to show your position (useful for setting spawn points).

## Converting a Rhino FBX

    "C:/Program Files/Blender Foundation/Blender 2.91/blender.exe" -b --factory-startup ^
      --python tools/convert.py -- source/house.fbx public/houses/<slug>/model.glb

Merges objects by material, repairs FBX material mix-ups (roughness maps used as
colour, stone marked as metal), re-maps smeared textures and compresses the result.
Per-material colours and roughness live in the FIX table at the top of the script.

## Debugging (with ?debug)

In the browser console: `bldg.teleport(x, y, z, yaw, pitch, freeze)`,
`bldg.probe()` (distances to walls and floor), `bldg.pick(px, py)` (what is on screen there).

## Adding a house

1. Export the model as **GLB** (glTF binary), in **metres**, **Y up**.
   - Rhino 8: File > Export > glTF (.glb)
   - SketchUp: an exporter extension (e.g. "glTF Export"), or export to Blender
   - Revit / ArchiCAD: export FBX or IFC, convert in Blender (File > Export > glTF)
2. Put it at `public/houses/<slug>/model.glb`. Keep source CAD files in `source/` (not published).
3. Add an entry to `src/houses.js`.

Controls: drag to look, WASD / arrows to walk, Q / E to turn, Shift to run, R to restart.
Touch: drag to look, on-screen stick to walk.
