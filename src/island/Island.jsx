import { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { createNoise3D } from 'simplex-noise'
import { makeTerrain, buildIslandGeometry, rng } from './terrain.js'
import { growVegetation } from './vegetation.js'
import { buildTrees, buildCardCloud } from './plants.js'
import { leafTexture } from './ezTree.js'

const wind = { value: 0 }

// ---- Geometry made once ---------------------------------------------------------

// A grass tuft: thin curved blades fanning out from one spot, dark at the base,
// pale straw at the tips. Height 1; scaled per instance.
function tuftGeometry() {
  const rand = rng(3)
  const BLADES = 9, SEGS = 4
  const pos = [], col = [], idx = []
  const base = new THREE.Color('#6e5530'), tip = new THREE.Color('#f2dfa6'), c = new THREE.Color()
  for (let b = 0; b < BLADES; b++) {
    const ang = (b / BLADES) * Math.PI * 2 + rand() * 0.6
    const lean = 0.2 + rand() * 0.55
    const h = 0.6 + rand() * 0.4
    const w = 0.025 + rand() * 0.015
    const dx = Math.cos(ang), dz = Math.sin(ang)
    const first = pos.length / 3
    for (let s = 0; s <= SEGS; s++) {
      const f = s / SEGS
      const out = Math.sin(lean) * h * f * f + 0.03   // curves outward toward the tip
      const y = Math.cos(lean * f) * h * f
      const half = w * (1 - f * 0.92)
      const cx = dx * out, cz = dz * out
      // two vertices across the blade (perpendicular to its lean)
      pos.push(cx - dz * half, y, cz + dx * half, cx + dz * half, y, cz - dx * half)
      c.copy(base).lerp(tip, Math.pow(f, 0.7))
      col.push(c.r, c.g, c.b, c.r, c.g, c.b)
    }
    for (let s = 0; s < SEGS; s++) {
      const a = first + s * 2
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

function rockGeometry() {
  const g = new THREE.IcosahedronGeometry(1, 6)
  const noise = createNoise3D(rng(5))
  const p = g.attributes.position, v = new THREE.Vector3()
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i)
    v.multiplyScalar(1 + 0.2 * noise(v.x * 1.1, v.y * 1.1, v.z * 1.1) + 0.05 * noise(v.x * 4, v.y * 4, v.z * 4) + 0.015 * noise(v.x * 12, v.y * 12, v.z * 12))
    v.y *= 0.7
    p.setXYZ(i, v.x, v.y, v.z)
  }
  g.computeVertexNormals()
  return g
}

// ---- Instanced plant renderers ------------------------------------------------

function Grass({ tufts }) {
  const ref = useRef()
  const geometry = useMemo(tuftGeometry, [])
  const material = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide })
    // Sway: blade tips move with a slow, travelling gust; bases stay put.
    m.onBeforeCompile = (shader) => {
      shader.uniforms.uWind = wind
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uWind;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vec3 ip = vec3(instanceMatrix[3]);
          float gust = sin(uWind * 1.3 + ip.x * 0.35 + ip.z * 0.2) * 0.6 + sin(uWind * 2.9 + ip.x * 1.7) * 0.25;
          transformed.x += gust * position.y * position.y * 0.18;
          transformed.z += gust * position.y * position.y * 0.07;`)
    }
    return m
  }, [])

  useLayoutEffect(() => {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3()
    const spin = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0)
    tufts.forEach((t, i) => {
      // Stand on the slope, half following it (grass grows mostly upright).
      q.setFromUnitVectors(up, up.clone().lerp(t.lean, 0.5).normalize())
      q.multiply(spin.setFromAxisAngle(up, t.rot))
      s.set(t.scale * 0.8, t.scale, t.scale * 0.8)
      ref.current.setMatrixAt(i, m.compose(t.p, q, s))
      ref.current.setColorAt(i, t.color)
    })
    ref.current.instanceMatrix.needsUpdate = true
    ref.current.instanceColor.needsUpdate = true
  }, [tufts])

  return <instancedMesh ref={ref} args={[geometry, material, tufts.length]} receiveShadow castShadow />
}

// Leaf cards: a painted spray cut out by an alpha test, lit from both sides, swaying a little.
const leafMaterials = {}
function leafMaterial(kind) {
  if (leafMaterials[kind]) return leafMaterials[kind]
  const m = new THREE.MeshStandardMaterial({ map: leafTexture(kind), vertexColors: true, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.85 })
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uWind = wind
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uWind;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float sway = sin(uWind * 1.7 + position.x * 0.9 + position.z * 0.7) + 0.5 * sin(uWind * 3.1 + position.y * 2.3);
        transformed.x += sway * 0.025;
        transformed.z += sway * 0.015;`)
    // Light passing through leaves: a soft lift so shaded crowns stay green, not black.
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\n\ttotalEmissiveRadiance += diffuseColor.rgb * 0.28;',
    )
  }
  return (leafMaterials[kind] = m)
}

function Trees({ trees }) {
  const { wood, leaves } = useMemo(() => buildTrees(trees), [trees])
  return (
    <>
      {wood && (
        <mesh geometry={wood} castShadow receiveShadow>
          <meshStandardMaterial vertexColors roughness={1} />
        </mesh>
      )}
      {Object.entries(leaves).map(([kind, g]) => (
        <mesh key={kind} geometry={g} material={leafMaterial(kind)} castShadow receiveShadow />
      ))}
    </>
  )
}

// Shrubs: leafy volumes filled with small-leaf cards.
function Foliage({ foliage }) {
  const g = useMemo(() => buildCardCloud(foliage, { cardSize: 0.42, perArea: 34, seed: 2 }), [foliage])
  return <mesh geometry={g} material={leafMaterial('small')} castShadow receiveShadow />
}

// Yellow blossom clusters on some shrubs.
function Flowers({ flowers }) {
  const g = useMemo(
    () => buildCardCloud(flowers.map((f) => ({ p: f.p, r: f.size * 0.5, color: f.color })), { cardSize: 0.22, perArea: 30, seed: 3, minCards: 2 }),
    [flowers],
  )
  return <mesh geometry={g} material={leafMaterial('flower')} castShadow />
}

function Rocks({ rocks }) {
  const geometry = useMemo(rockGeometry, [])
  return rocks.map((r, i) => (
    <mesh key={i} geometry={geometry} position={r.p} scale={r.scale} rotation={[0, 1.3, 0.1]} castShadow receiveShadow>
      <meshStandardMaterial color="#a8968f" roughness={0.85} />
    </mesh>
  ))
}

// Two small birds wheeling over the island.
function Birds() {
  const birds = useRef([])
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    birds.current.forEach((b, i) => {
      if (!b) return
      const a = t * 0.25 + i * 0.6
      b.position.set(Math.cos(a) * (9 + i), 6.5 + i * 0.6 + Math.sin(t * 0.7 + i) * 0.3, Math.sin(a) * (6 + i))
      b.rotation.y = -a
      const flap = Math.sin(t * 9 + i * 2) * 0.6
      b.children[0].rotation.x = flap
      b.children[1].rotation.x = -flap
    })
  })
  const wing = (side) => (
    <mesh position={[0, 0, side * 0.18]}>
      <boxGeometry args={[0.12, 0.02, 0.36]} />
      <meshStandardMaterial color="#3b3530" />
    </mesh>
  )
  return [0, 1].map((i) => (
    <group key={i} ref={(el) => (birds.current[i] = el)}>
      {wing(1)}
      {wing(-1)}
    </group>
  ))
}

/** The floating island: terrain slab and everything growing on it. */
export default function Island({ seed = 7 }) {
  const { geometry, plants } = useMemo(() => {
    const T = makeTerrain(seed)
    return { geometry: buildIslandGeometry(T), plants: growVegetation(T, seed) }
  }, [seed])

  useFrame((_, dt) => { wind.value += dt })

  return (
    <group>
      <mesh geometry={geometry} castShadow receiveShadow>
        <meshStandardMaterial vertexColors roughness={1} />
      </mesh>
      <Grass tufts={plants.tufts} />
      <Trees trees={plants.trees} />
      <Foliage foliage={plants.foliage} />
      <Flowers flowers={plants.flowers} />
      <Rocks rocks={plants.rocks} />
      <Birds />
    </group>
  )
}
