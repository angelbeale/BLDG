import * as THREE from 'three'
import { createNoise2D, createNoise3D } from 'simplex-noise'

// A seeded random number generator (mulberry32), so the same seed always
// grows the same island.
export function rng(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

// Island dimensions (metres-ish): a long, skewed slab like a piece cut out of a hillside.
const LENGTH = 11   // half-length along x
const WIDTH = 6     // half-width along z
const SHEAR = 0.35  // skews the outline into a leaning parallelogram

/**
 * The island's shape: outline, top surface, path, planting zones and the soil
 * underneath. Everything else (mesh, vegetation) is built from these functions.
 */
export function makeTerrain(seed = 7) {
  const random = rng(seed)
  const n2 = createNoise2D(random)
  const n3 = createNoise3D(random)
  const fbm = (x, z, octaves = 4) => {
    let sum = 0, amp = 0.5, f = 1
    for (let i = 0; i < octaves; i++) { sum += amp * n2(x * f, z * f); f *= 2; amp *= 0.5 }
    return sum
  }
  const ring = (t, freq, off) => n2(Math.cos(t) * freq + off, Math.sin(t) * freq - off)

  // Outline: radius multiplier around the edge, broad lobes plus a ragged edge.
  const radius = (t) => 1 + 0.13 * ring(t, 1.2, 3) + 0.05 * ring(t, 4, 7) + 0.015 * ring(t, 14, 1)

  // Plan position for angle t and fraction r of the way from the centre to the edge.
  const plan = (t, r) => {
    const z = WIDTH * r * Math.sin(t)
    return [LENGTH * r * Math.cos(t) + SHEAR * z, z]
  }

  // A sandy path winding in from the left end and fading out in the planting.
  const pathZ = (x) => 1.7 * Math.sin(x * 0.28 + 0.6) - 0.4
  const path = (x, z) =>
    smooth(0.95, 0.55, Math.abs(z - pathZ(x))) * smooth(3, 0.5, x)

  // Green planting zone (shrubs, trees): a mound left of centre, ragged at its edges,
  // kept off the dry hill at the right end and off the path.
  const green = (x, z) => {
    const mound = Math.exp(-((x + 0.5) ** 2 / 30 + (z - 0.6) ** 2 / 8))
    const g = smooth(0.25, 0.5, mound + 0.35 * fbm(x * 0.18 + 5, z * 0.18))
    return g * smooth(9, 5.5, x) * (1 - path(x, z))
  }

  // Ground height: rising to a dry hill at the right end, a mound under the trees.
  const height = (x, z) => {
    let h = 5.2 * smooth(-3, 13, x)
      + 0.7 * Math.exp(-((x + 0.5) ** 2 + (z - 0.6) ** 2) / 12)
      + 0.55 * fbm(x * 0.11, z * 0.11)
      + 0.06 * fbm(x * 0.9, z * 0.9, 2)
    return h - 0.1 * path(x, z)
  }

  const normal = (x, z) => {
    const e = 0.05
    return new THREE.Vector3(height(x - e, z) - height(x + e, z), 2 * e, height(x, z - e) - height(x, z + e)).normalize()
  }

  // Soil thickness under the edge: a thin, jagged layer like a slice cut from a hillside.
  const thickness = (t) =>
    1.0 + 0.45 * (0.5 + 0.5 * ring(t, 2, 11)) + 0.35 * Math.abs(ring(t, 9, 3)) + 0.12 * Math.abs(ring(t, 25, 5))

  // Where the soil ends underneath the edge.
  const bottom = (t) => {
    const [x, z] = plan(t, radius(t))
    return height(x, z) - thickness(t)
  }

  /** A point on the top surface: angle t, fraction v (0 centre .. 1 edge). */
  const top = (t, v) => {
    const [x, z] = plan(t, v * radius(t))
    return new THREE.Vector3(x, height(x, z), z)
  }

  /** A random point on the top, evenly spread by area, kept `margin` in from the edge. */
  const randomTop = (rand, margin = 0.04) =>
    top(rand() * Math.PI * 2, Math.sqrt(rand()) * (1 - margin))

  return { n2, n3, fbm, radius, plan, path, green, height, normal, bottom, thickness, top, randomTop, smooth }
}

// Colours (sRGB); THREE.Color converts them for lighting.
const C = (hex) => new THREE.Color(hex)
const STRAW = C('#c9a663'), STRAW_LIGHT = C('#e0c98f'), DIRT = C('#d8c6a0')
const MEADOW = C('#76803f'), PATH = C('#e6d9bb'), RIM = C('#8a6a45')
const TOPSOIL = C('#4e3a2a'), SOIL = C('#866547'), CLAY = C('#a88560'), DEEP = C('#5a4431')

/** The island mesh: top surface, soil cliffs and underside, with painted vertex colours. */
export function buildIslandGeometry(T) {
  const SEG = 360, TOP = 80, SIDE = 30, BOT = 16
  const rows = TOP + 1 + SIDE + BOT
  const pos = new Float32Array(rows * SEG * 3)
  const col = new Float32Array(rows * SEG * 3)
  const c = new THREE.Color()
  let row = 0

  const put = (i, x, y, z, color) => {
    const k = (row * SEG + i) * 3
    pos[k] = x; pos[k + 1] = y; pos[k + 2] = z
    col[k] = color.r; col[k + 1] = color.g; col[k + 2] = color.b
  }

  // Top surface, centre to edge.
  for (let r = 0; r <= TOP; r++, row++) {
    const v = r / TOP
    for (let i = 0; i < SEG; i++) {
      const t = (i / SEG) * Math.PI * 2
      const p = T.top(t, v)
      const n = T.fbm(p.x * 0.35, p.z * 0.35, 3)
      c.copy(STRAW).lerp(STRAW_LIGHT, 0.5 + 0.5 * n)
      c.lerp(DIRT, T.smooth(0.25, 0.55, T.fbm(p.x * 0.2 + 9, p.z * 0.2, 3)) * 0.7)
      c.lerp(MEADOW, T.green(p.x, p.z) * 0.85)
      c.lerp(PATH, T.path(p.x, p.z))
      c.lerp(RIM, T.smooth(0.965, 1, v) * 0.6)
      put(i, p.x, p.y, p.z, c)
    }
  }

  // Soil cliffs, from the top edge down to the jagged bottom edge.
  for (let s = 1; s <= SIDE; s++, row++) {
    const f = s / SIDE
    for (let i = 0; i < SEG; i++) {
      const t = (i / SEG) * Math.PI * 2
      const edge = T.top(t, 1)
      const y = edge.y + (T.bottom(t) - edge.y) * Math.pow(f, 1.1)
      // Cliff face: lumpy, receding a little toward the bottom.
      const out = 1 + 0.02 * T.n3(Math.cos(t) * 6, Math.sin(t) * 6, y * 1.5) + 0.008 * T.n3(Math.cos(t) * 30, Math.sin(t) * 30, y * 6) - 0.03 * f - 0.06 * f ** 3
      const [x, z] = T.plan(t, T.radius(t) * out)
      // Topsoil band, then layered clay, darker toward the underside.
      const depth = edge.y - y
      const strata = 0.5 + 0.5 * Math.sin(y * 9 + 2.5 * T.n3(x * 0.3, y * 0.5, z * 0.3))
      c.copy(SOIL).lerp(CLAY, strata * 0.55)
      c.lerp(TOPSOIL, 1 - T.smooth(0.12, 0.35, depth))
      c.lerp(DEEP, T.smooth(0.55, 1, f) * 0.6)
      c.multiplyScalar(0.88 + 0.2 * T.n3(x * 2.5, y * 2.5, z * 2.5))
      put(i, x, y, z, c)
    }
  }

  // Underside, from the bottom edge to a slightly hanging centre.
  for (let b = 1; b <= BOT; b++, row++) {
    const f = b / BOT
    for (let i = 0; i < SEG; i++) {
      const t = (i / SEG) * Math.PI * 2
      const [x, z] = T.plan(t, T.radius(t) * 0.9 * (1 - f))
      const y = T.height(x, z) - T.thickness(t) - 0.5 * (1 - (1 - f) ** 2) + 0.2 * T.n2(x * 0.4, z * 0.4)
      c.copy(DEEP).multiplyScalar(0.85 + 0.25 * T.n2(x * 1.5, z * 1.5))
      put(i, x, y, z, c)
    }
  }

  // Triangles between each row and the next, wrapping around the seam.
  const index = []
  for (let r = 0; r < rows - 1; r++) {
    for (let i = 0; i < SEG; i++) {
      const a = r * SEG + i, b = r * SEG + ((i + 1) % SEG)
      const c2 = a + SEG, d = b + SEG
      index.push(a, b, c2, b, d, c2) // counter-clockwise seen from outside
    }
  }

  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.BufferAttribute(col, 3))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}
