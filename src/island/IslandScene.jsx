import { Canvas } from '@react-three/fiber'
import { OrbitControls, Float } from '@react-three/drei'
import Island from './Island.jsx'

// ?seed=<number> grows a different island.
// ?view=<degrees> starts from that angle around the island and holds still.
const params = new URLSearchParams(location.search)
const seed = Number(params.get('seed')) || 7
const view = params.has('view') ? (Number(params.get('view')) * Math.PI) / 180 : null
const DIST = Number(params.get('dist')) || 34
const HEIGHT = DIST * 0.38
// Default: start from the side that shows the slope and the planting best.
const angle = view ?? (170 * Math.PI) / 180
const cameraPosition = [Math.sin(angle) * DIST, HEIGHT, Math.cos(angle) * DIST]

export default function IslandScene() {
  return (
    <>
      <Canvas shadows dpr={[1, 2]} camera={{ position: cameraPosition, fov: 32, near: 0.5, far: 300 }}>
        <color attach="background" args={['#f4f2ed']} />
        <hemisphereLight args={['#fffaf0', '#b9a98a', 1.3]} />
        <directionalLight
          position={[14, 22, 10]}
          intensity={2.6}
          color="#fff1dc"
          castShadow
          shadow-mapSize={[2048, 2048]}
          shadow-camera-left={-16}
          shadow-camera-right={16}
          shadow-camera-top={16}
          shadow-camera-bottom={-16}
          shadow-bias={-0.0004}
          shadow-normalBias={0.04}
        />
        <Float enabled={view === null} speed={1.2} rotationIntensity={0.08} floatIntensity={0.6} floatingRange={[-0.3, 0.3]}>
          <Island seed={seed} />
        </Float>
        <OrbitControls
          target={[1, 1, 0]}
          enableDamping
          autoRotate={view === null}
          autoRotateSpeed={0.35}
          minDistance={12}
          maxDistance={70}
          maxPolarAngle={Math.PI * 0.75}
        />
      </Canvas>
      <header className="hud top">
        <span className="title">Island 01</span>
      </header>
      <footer className="hud bottom">Drag to orbit · Scroll to zoom · Right-drag to pan</footer>
    </>
  )
}
