// The houses this viewer can show. Open one with ?house=<slug>.
//
// To add a house:
//   1. Export it as GLB (glTF binary), in metres, Y up.
//   2. Put it in public/houses/<slug>/model.glb
//   3. Add an entry below.
//
// Fields:
//   model        path to the GLB, relative to public/ (null = the built-in sample)
//   scale        multiply the model's size, e.g. 0.001 if it was exported in millimetres
//   spawn        where you start: feet position [x, y, z] in metres, and the
//                direction you face (yaw, degrees; 0 looks toward -z).
//                Open the house with ?debug to read positions off the screen.
//   passThrough  parts you can walk through, matched against mesh names
//                (e.g. door leaves modelled shut, curtains, plants)

export const houses = [
  {
    slug: 'sample',
    title: 'Sample House',
    model: null,
    spawn: { position: [0, 0, 9], yaw: 0 },
  },
  {
    slug: 'house-01',
    title: 'House 01',
    model: 'houses/house-01/model.glb',
    spawn: { position: [-21, 0.76, 30], yaw: 0 }, // front pavilion, looking across the courtyard
  },
]

export const DEFAULT_HOUSE = houses[0].slug
export const getHouse = (slug) => houses.find((h) => h.slug === slug)
