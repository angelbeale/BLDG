import HouseViewer from './HouseViewer.jsx'
import { getHouse, DEFAULT_HOUSE } from './houses.js'
import IslandScene from './island/IslandScene.jsx'

// ?house=<slug> opens the house walk-through; otherwise the floating island.
const params = new URLSearchParams(location.search)

export default function App() {
  // (A house that isn't in the list, e.g. an old link, shows the island rather than an error.)
  const house = params.has('house') && getHouse(params.get('house') || DEFAULT_HOUSE)
  return house ? <HouseViewer /> : <IslandScene />
}
