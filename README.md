# BLDG

Walk-through viewer for house models. Open a house with `?house=<slug>`;
add `&debug` to show your position (useful for setting spawn points).

## Adding a house

1. Export the model as **GLB** (glTF binary), in **metres**, **Y up**.
   - Rhino 8: File > Export > glTF (.glb)
   - SketchUp: an exporter extension (e.g. "glTF Export"), or export to Blender
   - Revit / ArchiCAD: export FBX or IFC, convert in Blender (File > Export > glTF)
2. Put it at `public/houses/<slug>/model.glb`. Keep source CAD files in `source/` (not published).
3. Add an entry to `src/houses.js`.

Controls: drag to look, WASD / arrows to walk, Q / E to turn, Shift to run, R to restart.
Touch: drag to look, on-screen stick to walk.
