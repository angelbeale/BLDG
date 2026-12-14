import * as THREE from 'three'
import { rng } from './terrain.js'

// Plant palettes (sRGB).
const SHRUB_GREENS = ['#4e6a2c', '#637f35', '#3d5a2a', '#7f9343', '#566b3b', '#8b9a5e', '#47602f']
const SILVER = ['#8e9a82', '#9fa893', '#7f8b77']
const TREE_GREENS = ['#3f5a2a', '#4b6830', '#35502a', '#56733a', '#6a8540', '#7d9150']
const SAVANNA = ['#8f9c7b', '#a3ad8f', '#7d8b6c']
const TWIG_LEAF = ['#a39a8f', '#b0a798', '#9a9488']
const FLOWER = ['#d9b43a', '#e3c24a', '#cf9f2e']
const GRASS_DRY = ['#ffffff', '#f3e9d6', '#e9dcc0', '#fff4dc']
const GRASS_GREEN = ['#b7c48a', '#a4b47a', '#c5c98e']

const pick = (rand, list) => new THREE.Color(list[Math.floor(rand() * list.length)])
const UP = new THREE.Vector3(0, 1, 0)

/**
 * Where every plant goes. Returns plain instance lists for the renderers:
 *   tufts:    grass tufts      { p, scale, rot, lean, color }
 *   puffs:    leafy blobs      { p, scale, color }
 *   branches: trunk/branches  { a, b, r }  (segment from a to b, radius r)
 *   rocks:    boulders         { p, scale }
 */
export function growVegetation(T, seed = 7) {
  const rand = rng(seed * 31 + 5)
  const tufts = [], puffs = [], branches = [], rocks = []
  const v3 = (x, y, z) => new THREE.Vector3(x, y, z)

  // ---- Trees and bushes: recursive branches, leaves at the tips ----------------
  function branch(a, dir, len, r, depth, leaf) {
    const b = a.clone().addScaledVector(dir, len)
    branches.push({ a, b, r })
    if (depth === 0) {
      leaf(b, dir)
      return
    }
    const kids = depth > 1 ? 2 + Math.floor(rand() * 2) : 2
    for (let k = 0; k < kids; k++) {
      // Spread around the parent direction, leaning outward and a little up.
      const axis = new THREE.Vector3(rand() - 0.5, 0, rand() - 0.5).normalize()
      const d = dir.clone().applyAxisAngle(axis, 0.35 + rand() * 0.5)
      d.y = Math.max(d.y, 0.25)
      d.normalize()
      branch(b, d, len * (0.62 + rand() * 0.2), r * 0.62, depth - 1, leaf)
    }
  }

  const canopy = (palette, spread, size, count) => (p) => {
    for (let i = 0; i < count; i++) {
      const o = v3(rand() - 0.5, (rand() - 0.4) * 0.9, rand() - 0.5).multiplyScalar(spread)
      puffs.push({ p: p.clone().add(o), scale: size * (0.7 + rand() * 0.6), color: pick(rand, palette) })
    }
  }

  // A tall leafy tree: trunk, a few big limbs, dense dark crowns.
  function leafyTree(x, z, h) {
    const base = v3(x, T.height(x, z) - 0.1, z)
    const trunkTop = base.clone().add(v3((rand() - 0.5) * 0.3, h * 0.22, (rand() - 0.5) * 0.3))
    branches.push({ a: base, b: trunkTop, r: 0.14 * h / 5 })
    const crown = canopy(TREE_GREENS, 1.5, 0.36, 16)
    branch(trunkTop, v3(0, 1, 0), h * 0.3, 0.1 * h / 5, 2, crown)
    // Lower foliage so the crown reaches down toward the shrubs.
    for (let i = 0; i < 2; i++) {
      const ang = rand() * Math.PI * 2
      crown(trunkTop.clone().add(v3(Math.cos(ang) * 0.8, h * 0.1 + rand() * h * 0.15, Math.sin(ang) * 0.8)))
    }
  }

  // A wide, airy tree with a flat crown (like the one on the slope).
  function savannaTree(x, z, h) {
    const base = v3(x, T.height(x, z) - 0.1, z)
    const lean = v3(0.25, 1, 0.1).normalize()
    const top = base.clone().addScaledVector(lean, h * 0.45)
    branches.push({ a: base, b: top, r: 0.12 })
    for (let k = 0; k < 4; k++) {
      const ang = (k / 4) * Math.PI * 2 + rand()
      const d = v3(Math.cos(ang), 0.55, Math.sin(ang)).normalize()
      branch(top, d, h * 0.28, 0.07, 1, (p) => {
        for (let i = 0; i < 7; i++) {
          const o = v3(rand() - 0.5, (rand() - 0.5) * 0.25, rand() - 0.5).multiplyScalar(1.5)
          puffs.push({ p: p.clone().add(o), scale: 0.42 * (0.7 + rand() * 0.6), color: pick(rand, SAVANNA) })
        }
      })
    }
  }

  // A twiggy dry bush: many thin branches, a few small grey leaves.
  function twigBush(x, z, s) {
    const base = v3(x, T.height(x, z) - 0.05, z)
    for (let k = 0; k < 5; k++) {
      const ang = rand() * Math.PI * 2
      const d = v3(Math.cos(ang) * 0.5, 1, Math.sin(ang) * 0.5).normalize()
      branch(base, d, 0.45 * s, 0.025 * s, 3, (p) => {
        if (rand() < 0.45) puffs.push({ p, scale: 0.09 * s * (0.6 + rand() * 0.6), color: pick(rand, TWIG_LEAF) })
      })
    }
  }

  // A shrub: a mound of leafy puffs; some carry yellow flowers.
  function shrub(x, z, s, palette) {
    const y = T.height(x, z)
    const n = 7 + Math.floor(rand() * 10)
    for (let i = 0; i < n; i++) {
      const a = rand() * Math.PI * 2, d = Math.sqrt(rand()) * s
      const px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d
      const r = s * (0.3 + rand() * 0.3)
      puffs.push({ p: v3(px, T.height(px, pz) + r * 0.55, pz), scale: r, color: pick(rand, palette) })
    }
    if (rand() < 0.15) {
      for (let i = 0; i < 10; i++) {
        const a = rand() * Math.PI * 2, d = Math.sqrt(rand()) * s * 1.1
        const px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d
        puffs.push({ p: v3(px, y + s * (0.6 + rand() * 0.5), pz), scale: 0.07 + rand() * 0.05, color: pick(rand, FLOWER) })
      }
    }
  }

  // ---- Place it all -------------------------------------------------------------
  // Trees: a dense group in the planting zone, one airy tree on the dry slope.
  const spots = []
  for (let tries = 0; spots.length < 4 && tries < 400; tries++) {
    const p = T.randomTop(rand, 0.25)
    if (T.green(p.x, p.z) > 0.8 && spots.every((q) => q.distanceTo(p) > 1.4 && q.distanceTo(p) < 4.5)) spots.push(p)
  }
  spots.forEach((p, i) => leafyTree(p.x, p.z, 3 + rand() * 1.6 + (i === 0 ? 1 : 0)))
  for (let tries = 0; tries < 400; tries++) {
    const p = T.randomTop(rand, 0.2)
    if (p.x > 6 && T.green(p.x, p.z) < 0.05 && T.path(p.x, p.z) < 0.05) { savannaTree(p.x, p.z, 3.8); break }
  }

  // Twiggy bushes on the dry grass.
  for (let n = 0, tries = 0; n < 6 && tries < 600; tries++) {
    const p = T.randomTop(rand, 0.08)
    if (T.green(p.x, p.z) < 0.1 && T.path(p.x, p.z) < 0.05) { twigBush(p.x, p.z, 0.9 + rand() * 0.5); n++ }
  }

  // Shrubs fill the planting zone; a few strays out on the grass.
  for (let n = 0, tries = 0; n < 220 && tries < 8000; tries++) {
    const p = T.randomTop(rand, 0.03)
    const g = T.green(p.x, p.z)
    if (rand() < g * g || (rand() < 0.015 && T.path(p.x, p.z) < 0.05)) {
      shrub(p.x, p.z, 0.35 + rand() * 0.45, rand() < 0.2 ? SILVER : SHRUB_GREENS)
      n++
    }
  }

  // A boulder in among the shrubs.
  for (let tries = 0; tries < 300; tries++) {
    const p = T.randomTop(rand, 0.3)
    if (T.green(p.x, p.z) > 0.6 && spots.every((q) => q.distanceTo(p) > 1.5)) {
      rocks.push({ p: v3(p.x, p.y + 0.25, p.z), scale: 0.75 })
      break
    }
  }

  // Grass tufts everywhere but the path; dry straw on the open ground, greener in the planting.
  for (let tries = 0; tufts.length < 9000 && tries < 40000; tries++) {
    const p = T.randomTop(rand, 0.005)
    const path = T.path(p.x, p.z)
    if (rand() < path * 1.3) continue
    const g = T.green(p.x, p.z)
    const lean = T.normal(p.x, p.z)
    tufts.push({
      p,
      scale: (g > 0.5 ? 0.35 : 0.45) + rand() * 0.4 + 0.15 * T.smooth(4, 11, p.x),
      rot: rand() * Math.PI * 2,
      lean,
      color: pick(rand, g > 0.5 ? GRASS_GREEN : GRASS_DRY),
    })
  }

  return { tufts, puffs, branches, rocks }
}

/** Instance matrix for a segment from a to b on a unit cylinder (height 1, along y). */
export function segmentMatrix(a, b, r, m = new THREE.Matrix4()) {
  const dir = b.clone().sub(a)
  const len = dir.length()
  const q = new THREE.Quaternion().setFromUnitVectors(UP, dir.normalize())
  return m.compose(a.clone().add(b).multiplyScalar(0.5), q, new THREE.Vector3(r, len, r))
}
