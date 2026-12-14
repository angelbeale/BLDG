// A small house built in code, for testing the walker before real models arrive:
// two rooms, a front door, a glazed back wall, entry steps and a raised platform.

const WALL = '#efece6'
const FLOOR = '#b9b5ad'
const GROUND = '#c9c8c2'
const DARK = '#3a3a38'

// A box given by its min and max corners, [x, y, z] in metres.
function Box({ min, max, color = WALL, ...props }) {
  const size = max.map((v, i) => v - min[i])
  const pos = max.map((v, i) => (v + min[i]) / 2)
  return (
    <mesh position={pos} castShadow receiveShadow {...props}>
      <boxGeometry args={size} />
      <meshStandardMaterial color={color} roughness={0.9} />
    </mesh>
  )
}

const F = 0.3   // floor level
const H = 3.3   // top of the walls
const T = 0.2   // wall thickness

export default function SampleHouse() {
  return (
    <group>
      {/* Ground and floor slab */}
      <Box min={[-40, -0.1, -40]} max={[40, 0, 40]} color={GROUND} />
      <Box min={[-6, 0, -4.5]} max={[6, F, 4.5]} color={FLOOR} />
      <Box min={[-1, 0, 4.5]} max={[1, 0.15, 5.1]} color={FLOOR} />

      {/* Front wall with a door */}
      <Box min={[-6, F, 4.5 - T]} max={[-0.6, H, 4.5]} />
      <Box min={[0.6, F, 4.5 - T]} max={[6, H, 4.5]} />
      <Box min={[-0.6, 2.5, 4.5 - T]} max={[0.6, H, 4.5]} />

      {/* Back wall with a large window */}
      <Box min={[-6, F, -4.5]} max={[-3, H, -4.5 + T]} />
      <Box min={[1, F, -4.5]} max={[6, H, -4.5 + T]} />
      <Box min={[-3, F, -4.5]} max={[1, 1.0, -4.5 + T]} />
      <Box min={[-3, 2.8, -4.5]} max={[1, H, -4.5 + T]} />
      <mesh position={[-1, 1.9, -4.4]}>
        <boxGeometry args={[4, 1.8, 0.02]} />
        <meshPhysicalMaterial color="#cfe3e6" transparent opacity={0.25} roughness={0.05} />
      </mesh>

      {/* Side walls */}
      <Box min={[-6, F, -4.5]} max={[-6 + T, H, 4.5]} />
      <Box min={[6 - T, F, -4.5]} max={[6, H, 4.5]} />

      {/* Partition with a doorway */}
      <Box min={[2, F, -4.5]} max={[2 + T, H, -1.2]} />
      <Box min={[2, F, -0.2]} max={[2 + T, H, 4.5]} />
      <Box min={[2, 2.4, -1.2]} max={[2 + T, H, -0.2]} />

      {/* Raised platform with three steps, in the right-hand room */}
      <Box min={[2.2, F, -4.3]} max={[5.8, F + 0.54, -0.6]} color={FLOOR} />
      <Box min={[2.2, F, -0.6]} max={[5.8, F + 0.36, -0.3]} color={FLOOR} />
      <Box min={[2.2, F, -0.3]} max={[5.8, F + 0.18, 0]} color={FLOOR} />

      {/* A table and a bench */}
      <Box min={[-3.5, F + 0.72, -1]} max={[-1, F + 0.76, 0.2]} color={DARK} />
      <Box min={[-3.4, F, -0.9]} max={[-3.3, F + 0.72, 0.1]} color={DARK} />
      <Box min={[-1.2, F, -0.9]} max={[-1.1, F + 0.72, 0.1]} color={DARK} />
      <Box min={[-5.8, F, 2]} max={[-5.2, F + 0.45, 4.2]} color={DARK} />

      {/* Roof */}
      <Box min={[-6.2, H, -4.7]} max={[6.2, H + 0.25, 4.7]} />
    </group>
  )
}
