import HouseViewer from './HouseViewer.jsx'
import IslandScene from './island/IslandScene.jsx'

// ?house=<slug> opens the house walk-through; otherwise the floating island.
const params = new URLSearchParams(location.search)

export default function App() {
  return params.has('house') ? <HouseViewer /> : <IslandScene />
}
